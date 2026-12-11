import { REFERENCE_DATE } from '../data/constants.js';
import { isValidYmdDate } from '../utils/dateTime.js';
import { resolveDateWindows } from './analyticsEngine.js';

const ALLOWED_DEMAND_STATUSES = new Set([
  'fulfilled',
  'partial',
  'unfulfilled',
  'pending',
]);

export function validateAndDeduplicateDemands(records = []) {
  const seenIds = new Set();
  const valid = [];
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const raw of records) {
    if (!raw || typeof raw !== 'object') {
      invalidCount += 1;
      continue;
    }

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const quantityRequested = Number(raw.quantityRequested);
    const quantityFulfilled = Number(raw.quantityFulfilled || 0);
    const inquiryCount = Number(raw.inquiryCount || 0);
    const demandStatus = String(raw.demandStatus || 'pending').toLowerCase();

    if (
      !id ||
      !isValidYmdDate(raw.date) ||
      !Number.isFinite(quantityRequested) ||
      quantityRequested <= 0 ||
      !Number.isFinite(quantityFulfilled) ||
      quantityFulfilled < 0 ||
      quantityFulfilled > quantityRequested ||
      !ALLOWED_DEMAND_STATUSES.has(demandStatus)
    ) {
      invalidCount += 1;
      continue;
    }

    if (seenIds.has(id)) {
      duplicateCount += 1;
      continue;
    }

    seenIds.add(id);
    const quantityUnfulfilled = quantityRequested - quantityFulfilled;
    valid.push({
      ...raw,
      id,
      quantityRequested,
      quantityFulfilled,
      quantityUnfulfilled,
      inquiryCount: Number.isFinite(inquiryCount) && inquiryCount >= 0 ? inquiryCount : 0,
      demandStatus,
    });
  }

  return { valid, duplicateCount, invalidCount };
}

function getBucketKey(dateStr, granularity) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (granularity === 'monthly') {
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  if (granularity === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dt.getUTCDay() || 7;
    const monday = new Date(dt);
    monday.setUTCDate(dt.getUTCDate() - dayOfWeek + 1);
    return `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
  }
  return dateStr;
}

function formatBucketLabel(key, granularity) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (granularity === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    return `${months[m - 1]} ${String(y).slice(2)}`;
  }
  if (granularity === 'weekly') {
    const [, m, d] = key.split('-').map(Number);
    return `Wk ${months[m - 1]} ${d}`;
  }
  const [, m, d] = key.split('-').map(Number);
  return `${months[m - 1]} ${d}`;
}

function buildDemandSeries(demands, completedSalesTx, granularity) {
  const bucketMap = new Map();

  for (const d of demands) {
    const key = getBucketKey(d.date, granularity);
    const entry = bucketMap.get(key) || {
      bucketKey: key,
      requestedUnits: 0,
      fulfilledUnits: 0,
      unfulfilledUnits: 0,
      actualUnitsSold: 0,
    };
    entry.requestedUnits += d.quantityRequested;
    entry.fulfilledUnits += d.quantityFulfilled;
    entry.unfulfilledUnits += d.quantityUnfulfilled;
    bucketMap.set(key, entry);
  }

  for (const tx of completedSalesTx) {
    const key = getBucketKey(tx.date, granularity);
    const entry = bucketMap.get(key) || {
      bucketKey: key,
      requestedUnits: 0,
      fulfilledUnits: 0,
      unfulfilledUnits: 0,
      actualUnitsSold: 0,
    };
    entry.actualUnitsSold += Number(tx.units || 0);
    bucketMap.set(key, entry);
  }

  return Array.from(bucketMap.values())
    .sort((a, b) => a.bucketKey.localeCompare(b.bucketKey))
    .map((entry) => ({
      ...entry,
      period: formatBucketLabel(entry.bucketKey, granularity),
    }));
}

export function computeDemandAnalytics({
  rawDemands = [],
  completedSalesTx = [],
  catalogProducts = [],
  dateRange = '30d',
  comparisonMode = 'prev_period',
  customStart = null,
  customEnd = null,
  referenceDate = REFERENCE_DATE,
}) {
  const validation = validateAndDeduplicateDemands(rawDemands);
  const windows = resolveDateWindows(
    dateRange,
    comparisonMode,
    referenceDate,
    customStart,
    customEnd
  );

  const inRange = (d) => d.date >= windows.currentStart && d.date <= windows.currentEnd;
  const inCompRange = (d) => d.date >= windows.compStart && d.date <= windows.compEnd;

  const currentDemands = validation.valid.filter(inRange);
  const compDemands = validation.valid.filter(inCompRange);
  const currentSales = completedSalesTx.filter(inRange);

  const totalProductDemand = currentDemands.reduce((s, d) => s + d.quantityRequested, 0);
  const totalFulfilledDemand = currentDemands.reduce((s, d) => s + d.quantityFulfilled, 0);
  const totalUnfulfilledDemand = currentDemands.reduce((s, d) => s + d.quantityUnfulfilled, 0);
  const totalInquiries = currentDemands.reduce((s, d) => s + d.inquiryCount, 0);

  // Separate Purchase Intent (wishlist + cart additions) vs Estimated/Requested Demand
  const intentTypes = new Set(['wishlist', 'cart_add']);
  const purchaseIntentUnits = currentDemands
    .filter((d) => intentTypes.has(String(d.demandType || d.intentType || '').toLowerCase()))
    .reduce((s, d) => s + d.quantityRequested, 0);
  const estimatedDemandUnits = Math.max(0, totalProductDemand - purchaseIntentUnits);

  // Strict separation: Actual units sold come ONLY from completed sales transactions
  const totalUnitsSold = currentSales.reduce((s, t) => s + Number(t.units || 0), 0);

  const fulfillmentRatePct =
    totalProductDemand > 0
      ? Number(((totalFulfilledDemand / totalProductDemand) * 100).toFixed(1))
      : 0;
  const conversionRatePct =
    totalUnitsSold + totalProductDemand > 0
      ? Number(((totalUnitsSold / (totalUnitsSold + totalProductDemand)) * 100).toFixed(1))
      : 0;

  const compDemandTotal = Math.round(
    compDemands.reduce((s, d) => s + d.quantityRequested, 0) * windows.normalizationFactor
  );
  const demandGrowthPct =
    compDemandTotal > 0
      ? Number((((totalProductDemand - compDemandTotal) / compDemandTotal) * 100).toFixed(1))
      : 0;

  // Per-product demand vs. actual units sold summary
  const productSummaryMap = new Map();
  for (const prod of catalogProducts) {
    productSummaryMap.set(prod.sku, {
      productId: prod.id,
      sku: prod.sku,
      productName: prod.name,
      category: prod.category,
      requestedUnits: 0,
      fulfilledUnits: 0,
      unfulfilledUnits: 0,
      inquiryCount: 0,
      actualUnitsSold: 0,
      demandRecordsCount: 0,
    });
  }

  for (const d of currentDemands) {
    const existing = productSummaryMap.get(d.sku) || {
      productId: d.productId,
      sku: d.sku,
      productName: d.productName,
      category: d.category || 'Uncategorized',
      requestedUnits: 0,
      fulfilledUnits: 0,
      unfulfilledUnits: 0,
      intentUnits: 0,
      inquiryCount: 0,
      actualUnitsSold: 0,
      demandRecordsCount: 0,
    };
    existing.requestedUnits += d.quantityRequested;
    existing.fulfilledUnits += d.quantityFulfilled;
    existing.unfulfilledUnits += d.quantityUnfulfilled;
    if (intentTypes.has(String(d.demandType || d.intentType || '').toLowerCase())) {
      existing.intentUnits = (existing.intentUnits || 0) + d.quantityRequested;
    }
    existing.inquiryCount += d.inquiryCount;
    existing.demandRecordsCount += 1;
    productSummaryMap.set(d.sku, existing);
  }

  for (const tx of currentSales) {
    const existing = productSummaryMap.get(tx.sku);
    if (existing) {
      existing.actualUnitsSold += Number(tx.units || 0);
    }
  }

  // Comparison demand per SKU to identify declining demand products
  const compSkuDemand = new Map();
  for (const d of compDemands) {
    compSkuDemand.set(d.sku, (compSkuDemand.get(d.sku) || 0) + d.quantityRequested);
  }

  const productDemandSummary = Array.from(productSummaryMap.values())
    .map((item) => {
      const compReq = Math.round((compSkuDemand.get(item.sku) || 0) * windows.normalizationFactor);
      const demandGrowthPctSku =
        compReq > 0
          ? Number((((item.requestedUnits - compReq) / compReq) * 100).toFixed(1))
          : 0;
      const conversionPct =
        item.actualUnitsSold + item.requestedUnits > 0
          ? Number(
              ((item.actualUnitsSold / (item.actualUnitsSold + item.requestedUnits)) * 100).toFixed(1)
            )
          : 0;

      return {
        ...item,
        comparisonRequestedUnits: compReq,
        demandGrowthPct: demandGrowthPctSku,
        conversionPct,
        fulfillmentPct:
          item.requestedUnits > 0
            ? Number(((item.fulfilledUnits / item.requestedUnits) * 100).toFixed(1))
            : 0,
      };
    })
    .sort((a, b) => b.requestedUnits - a.requestedUnits);

  const activeDemandProducts = productDemandSummary.filter((p) => p.requestedUnits > 0);
  const mostDemandedProducts = activeDemandProducts.slice(0, 4);
  const leastDemandedProducts = [...activeDemandProducts]
    .sort((a, b) => a.requestedUnits - b.requestedUnits)
    .slice(0, 4);
  const decliningDemandProducts = [...activeDemandProducts]
    .filter((p) => p.demandGrowthPct < 0)
    .sort((a, b) => a.demandGrowthPct - b.demandGrowthPct)
    .slice(0, 4);

  // Source breakdown
  const sourceMap = new Map();
  for (const d of currentDemands) {
    const src = d.demandSource || 'Other';
    const entry = sourceMap.get(src) || {
      source: src,
      requestedUnits: 0,
      fulfilledUnits: 0,
      unfulfilledUnits: 0,
      inquiries: 0,
    };
    entry.requestedUnits += d.quantityRequested;
    entry.fulfilledUnits += d.quantityFulfilled;
    entry.unfulfilledUnits += d.quantityUnfulfilled;
    entry.inquiries += d.inquiryCount;
    sourceMap.set(src, entry);
  }
  const demandBySource = Array.from(sourceMap.values()).sort(
    (a, b) => b.requestedUnits - a.requestedUnits
  );

  return {
    summary: {
      totalProductDemand,
      purchaseIntentUnits,
      estimatedDemandUnits,
      totalFulfilledDemand,
      totalUnfulfilledDemand,
      fulfillmentRatePct,
      conversionRatePct,
      totalUnitsSold,
      totalInquiries,
      comparisonDemandTotal: compDemandTotal,
      demandGrowthPct,
      recordsCount: currentDemands.length,
    },
    mostDemandedProducts,
    leastDemandedProducts,
    decliningDemandProducts,
    productDemandSummary,
    demandBySource,
    seriesByGranularity: {
      daily: buildDemandSeries(currentDemands, currentSales, 'daily'),
      weekly: buildDemandSeries(currentDemands, currentSales, 'weekly'),
      monthly: buildDemandSeries(currentDemands, currentSales, 'monthly'),
    },
    demandsInWindow: currentDemands,
    integrity: {
      validDemands: validation.valid.length,
      duplicateDemandsSkipped: validation.duplicateCount,
      invalidDemandsSkipped: validation.invalidCount,
    },
  };
}
