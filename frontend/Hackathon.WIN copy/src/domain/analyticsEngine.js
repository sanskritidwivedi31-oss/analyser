import { PRODUCT_CATALOG, REFERENCE_DATE } from '../data/constants.js';
import { normalizeTransactionCurrency, convertRecordAmountToInr } from './currencyEngine.js';

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_TX_STATUSES = new Set([
  'completed',
  'pending',
  'failed',
  'refunded',
  'cancelled',
  'partial_return',
]);
const ALLOWED_CURRENCIES = new Set(['INR', 'USD']);

export function isValidYmdDate(dateStr) {
  if (typeof dateStr !== 'string' || !VALID_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function addDaysYmd(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function daysBetweenInclusive(startStr, endStr) {
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000) + 1;
}

export function validateAndDeduplicateTransactions(records = []) {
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
    const amount = Number(raw.amount);
    const units = raw.units === undefined ? 1 : Number(raw.units);
    const currency = String(raw.currency || 'INR').toUpperCase();
    const status = String(raw.status || '').toLowerCase();

    if (
      !id ||
      !isValidYmdDate(raw.date) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(units) ||
      units < 0 ||
      !ALLOWED_CURRENCIES.has(currency) ||
      !ALLOWED_TX_STATUSES.has(status)
    ) {
      invalidCount += 1;
      continue;
    }

    if (seenIds.has(id)) {
      duplicateCount += 1;
      continue;
    }

    seenIds.add(id);
    valid.push({
      ...raw,
      id,
      amount,
      units,
      currency,
      status,
      returnAmount: Number.isFinite(Number(raw.returnAmount))
        ? Math.max(0, Number(raw.returnAmount))
        : 0,
    });
  }

  return { valid, duplicateCount, invalidCount };
}

export function validateAndDeduplicateExpenses(records = []) {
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
    const amount = Number(raw.amount);
    const currency = String(raw.currency || 'INR').toUpperCase();

    if (
      !id ||
      !isValidYmdDate(raw.date) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !ALLOWED_CURRENCIES.has(currency)
    ) {
      invalidCount += 1;
      continue;
    }

    if (seenIds.has(id)) {
      duplicateCount += 1;
      continue;
    }

    seenIds.add(id);
    valid.push({
      ...raw,
      id,
      amount,
      currency,
    });
  }

  return { valid, duplicateCount, invalidCount };
}

export function resolveDateWindows(
  dateRange = '30d',
  comparisonMode = 'prev_period',
  referenceDate = REFERENCE_DATE,
  customStart = null,
  customEnd = null
) {
  let currentEnd = referenceDate;
  const [refYear] = referenceDate.split('-').map(Number);

  let currentStart;
  if (
    dateRange === 'custom' &&
    isValidYmdDate(customStart) &&
    isValidYmdDate(customEnd) &&
    customStart <= customEnd
  ) {
    currentStart = customStart;
    currentEnd = customEnd;
  } else if (dateRange === '90d') {
    currentStart = addDaysYmd(currentEnd, -89);
  } else if (dateRange === 'qtd') {
    // Q4 starts Oct 1 of reference year
    currentStart = `${refYear}-10-01`;
  } else if (dateRange === 'ytd') {
    currentStart = `${refYear}-01-01`;
  } else {
    currentStart = addDaysYmd(currentEnd, -29);
  }

  const spanDays = daysBetweenInclusive(currentStart, currentEnd);

  let compStart;
  let compEnd;

  if (comparisonMode === 'prior_year') {
    const [sy, sm, sd] = currentStart.split('-').map(Number);
    const [ey, em, ed] = currentEnd.split('-').map(Number);
    compStart = `${sy - 1}-${String(sm).padStart(2, '0')}-${String(sd).padStart(2, '0')}`;
    compEnd = `${ey - 1}-${String(em).padStart(2, '0')}-${String(ed).padStart(2, '0')}`;
  } else if (comparisonMode === 'rolling_avg') {
    // 90-day trailing baseline prior to currentEnd scaled by span ratio when comparing totals
    compEnd = addDaysYmd(currentStart, -1);
    compStart = addDaysYmd(compEnd, -(Math.max(spanDays, 90) - 1));
  } else {
    compEnd = addDaysYmd(currentStart, -1);
    compStart = addDaysYmd(compEnd, -(spanDays - 1));
  }

  const compSpanDays = daysBetweenInclusive(compStart, compEnd);
  const normalizationFactor =
    comparisonMode === 'rolling_avg' && compSpanDays > 0
      ? spanDays / compSpanDays
      : 1;

  return {
    currentStart,
    currentEnd,
    compStart,
    compEnd,
    spanDays,
    compSpanDays,
    normalizationFactor,
  };
}

function inDateRange(dateStr, startStr, endStr) {
  return dateStr >= startStr && dateStr <= endStr;
}

function isCompletedRevenue(tx) {
  return tx.status === 'completed' || tx.status === 'partial_return';
}

function getBucketKey(dateStr, granularity) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (granularity === 'yearly') {
    return `${y}`;
  }
  if (granularity === 'monthly') {
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  if (granularity === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dt.getUTCDay() || 7;
    const monday = new Date(dt);
    monday.setUTCDate(dt.getUTCDate() - dayOfWeek + 1);
    const wy = monday.getUTCFullYear();
    const wm = String(monday.getUTCMonth() + 1).padStart(2, '0');
    const wd = String(monday.getUTCDate()).padStart(2, '0');
    return `${wy}-${wm}-${wd}`;
  }
  return dateStr; // daily
}

function formatBucketLabel(key, granularity) {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (granularity === 'yearly') return key;
  if (granularity === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    return `${monthNames[m - 1]} ${String(y).slice(2)}`;
  }
  if (granularity === 'weekly') {
    const [, m, d] = key.split('-').map(Number);
    return `Wk ${monthNames[m - 1]} ${d}`;
  }
  const [, m, d] = key.split('-').map(Number);
  return `${monthNames[m - 1]} ${d}`;
}

function buildTimeSeries(
  currentTx,
  compTx,
  currentExp = [],
  granularity = 'weekly',
  normalizationFactor = 1
) {
  const currentCompleted = currentTx.filter(isCompletedRevenue);
  const compCompleted = compTx.filter(isCompletedRevenue);

  const currentMap = new Map();
  const txCountMap = new Map();
  const completedTxCountMap = new Map();

  for (const tx of currentTx) {
    const key = getBucketKey(tx.date, granularity);
    txCountMap.set(key, (txCountMap.get(key) || 0) + 1);
  }

  for (const tx of currentCompleted) {
    const key = getBucketKey(tx.date, granularity);
    currentMap.set(key, (currentMap.get(key) || 0) + tx.amountInr);
    completedTxCountMap.set(key, (completedTxCountMap.get(key) || 0) + 1);
  }

  const expenseMap = new Map();
  for (const exp of currentExp) {
    const key = getBucketKey(exp.date, granularity);
    expenseMap.set(key, (expenseMap.get(key) || 0) + (exp.amountInr || 0));
  }

  const allKeySet = new Set([
    ...currentMap.keys(),
    ...expenseMap.keys(),
    ...txCountMap.keys(),
  ]);
  const sortedCurrentKeys = Array.from(allKeySet).sort();

  const compMap = new Map();
  for (const tx of compCompleted) {
    const key = getBucketKey(tx.date, granularity);
    compMap.set(key, (compMap.get(key) || 0) + tx.amountInr);
  }
  const sortedCompValues = Array.from(compMap.keys())
    .sort()
    .map((k) => Math.round(compMap.get(k) * normalizationFactor));

  const totalCompRevenue = Math.round(
    compCompleted.reduce((sum, tx) => sum + tx.amountInr, 0) * normalizationFactor
  );
  const avgCompPerBucket =
    sortedCurrentKeys.length > 0
      ? Math.round(totalCompRevenue / sortedCurrentKeys.length)
      : 0;

  return sortedCurrentKeys.map((key, idx) => {
    const currentRevenueInr = currentMap.get(key) || 0;
    const comparisonRevenueInr =
      sortedCompValues[idx] !== undefined ? sortedCompValues[idx] : avgCompPerBucket;
    const expensesInr = expenseMap.get(key) || 0;
    const transactionVolume = txCountMap.get(key) || 0;
    const completedVolume = completedTxCountMap.get(key) || 0;
    const deltaPct =
      comparisonRevenueInr > 0
        ? Number(
            (((currentRevenueInr - comparisonRevenueInr) / comparisonRevenueInr) * 100).toFixed(1)
          )
        : 0;

    return {
      bucketKey: key,
      period: formatBucketLabel(key, granularity),
      currentRevenueInr,
      comparisonRevenueInr,
      expensesInr,
      netProfitInr: currentRevenueInr - expensesInr,
      transactionVolume,
      completedVolume,
      deltaPct,
    };
  });
}

function pctChange(current, previous) {
  if (!previous || previous <= 0) return 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function computeAnalyticsFromLedger({
  rawTransactions = [],
  rawExpenses = [],
  catalogProducts = PRODUCT_CATALOG,
  dateRange = '30d',
  comparisonMode = 'prev_period',
  granularity = 'weekly',
  customStart = null,
  customEnd = null,
  liveUsdToInrRate = 84.5,
  referenceDate = REFERENCE_DATE,
}) {
  const txValidation = validateAndDeduplicateTransactions(rawTransactions);
  const expValidation = validateAndDeduplicateExpenses(rawExpenses);

  const normalizedTransactions = txValidation.valid.map((tx) =>
    normalizeTransactionCurrency(tx, liveUsdToInrRate)
  );
  const normalizedExpenses = expValidation.valid.map((exp) => ({
    ...exp,
    amountInr: convertRecordAmountToInr(exp, liveUsdToInrRate),
  }));

  const windows = resolveDateWindows(
    dateRange,
    comparisonMode,
    referenceDate,
    customStart,
    customEnd
  );

  const currentTx = normalizedTransactions.filter((tx) =>
    inDateRange(tx.date, windows.currentStart, windows.currentEnd)
  );
  const compTx = normalizedTransactions.filter((tx) =>
    inDateRange(tx.date, windows.compStart, windows.compEnd)
  );

  const isActiveExpense = (exp) => String(exp.status || 'posted').toLowerCase() !== 'void';
  const currentExp = normalizedExpenses.filter(
    (exp) => inDateRange(exp.date, windows.currentStart, windows.currentEnd) && isActiveExpense(exp)
  );
  const compExp = normalizedExpenses.filter(
    (exp) => inDateRange(exp.date, windows.compStart, windows.compEnd) && isActiveExpense(exp)
  );

  // Strict status filtering: pending, failed, refunded, and cancelled are NEVER counted in completed revenue
  const completedTx = currentTx.filter(isCompletedRevenue);
  const compCompletedTx = compTx.filter(isCompletedRevenue);

  const transactionCounts = {
    total: currentTx.length,
    completed: currentTx.filter((t) => t.status === 'completed').length,
    partialReturn: currentTx.filter((t) => t.status === 'partial_return').length,
    pending: currentTx.filter((t) => t.status === 'pending').length,
    failed: currentTx.filter((t) => t.status === 'failed').length,
    refunded: currentTx.filter((t) => t.status === 'refunded').length,
    cancelled: currentTx.filter((t) => t.status === 'cancelled').length,
  };
  const fulfilledOrdersCount = transactionCounts.completed + transactionCounts.partialReturn;

  const totalRevenueInr = completedTx.reduce((sum, tx) => sum + tx.amountInr, 0);
  const comparisonRevenueInr = Math.round(
    compCompletedTx.reduce((sum, tx) => sum + tx.amountInr, 0) * windows.normalizationFactor
  );

  const totalExpensesInr = currentExp.reduce((sum, exp) => sum + exp.amountInr, 0);
  const comparisonExpensesInr = Math.round(
    compExp.reduce((sum, exp) => sum + exp.amountInr, 0) * windows.normalizationFactor
  );

  const netProfitInr = totalRevenueInr - totalExpensesInr;
  const comparisonNetProfitInr = comparisonRevenueInr - comparisonExpensesInr;
  const profitMarginPct =
    totalRevenueInr > 0 ? Number(((netProfitInr / totalRevenueInr) * 100).toFixed(1)) : 0;

  const revenueGrowthPct = pctChange(totalRevenueInr, comparisonRevenueInr);
  const avgTransactionValueInr =
    fulfilledOrdersCount > 0 ? Math.round(totalRevenueInr / fulfilledOrdersCount) : 0;

  const compFulfilledCount = Math.max(
    1,
    Math.round(compCompletedTx.length * windows.normalizationFactor)
  );
  const prevAvgTransactionValueInr =
    compCompletedTx.length > 0 ? Math.round(comparisonRevenueInr / compFulfilledCount) : 0;

  const totalUnitsSold = completedTx.reduce((sum, tx) => sum + tx.units, 0);
  const compUnitsSold = Math.round(
    compCompletedTx.reduce((sum, tx) => sum + tx.units, 0) * windows.normalizationFactor
  );

  const uniqueCustomers = new Set(
    completedTx.map((t) => t.customerId).filter(Boolean)
  ).size;
  const compUniqueCustomers = Math.round(
    new Set(compCompletedTx.map((t) => t.customerId).filter(Boolean)).size *
      windows.normalizationFactor
  );

  // Daily, Weekly, Monthly, Yearly revenue series (using full valid dataset for Yearly so multi-year comparison works!)
  const dailySeries = buildTimeSeries(currentTx, compTx, currentExp, 'daily', windows.normalizationFactor);
  const weeklySeries = buildTimeSeries(currentTx, compTx, currentExp, 'weekly', windows.normalizationFactor);
  const monthlySeries = buildTimeSeries(currentTx, compTx, currentExp, 'monthly', windows.normalizationFactor);
  const yearlySeries = buildTimeSeries(
    normalizedTransactions,
    [],
    normalizedExpenses.filter(isActiveExpense),
    'yearly',
    1
  );

  const seriesByGranularity = {
    daily: dailySeries,
    weekly: weeklySeries,
    monthly: monthlySeries,
    yearly: yearlySeries,
  };
  const activeSeries = seriesByGranularity[granularity] || weeklySeries;

  // Category-wise revenue breakdown
  const categoryMap = new Map();
  for (const tx of completedTx) {
    const entry = categoryMap.get(tx.category) || {
      category: tx.category,
      revenueInr: 0,
      orders: 0,
      units: 0,
    };
    entry.revenueInr += tx.amountInr;
    entry.orders += 1;
    entry.units += tx.units;
    categoryMap.set(tx.category, entry);
  }
  const compCategoryMap = new Map();
  for (const tx of compCompletedTx) {
    compCategoryMap.set(
      tx.category,
      (compCategoryMap.get(tx.category) || 0) + tx.amountInr
    );
  }
  const categoryBreakdown = Array.from(categoryMap.values())
    .map((cat) => {
      const prevRev = Math.round(
        (compCategoryMap.get(cat.category) || 0) * windows.normalizationFactor
      );
      return {
        ...cat,
        sharePct:
          totalRevenueInr > 0
            ? Number(((cat.revenueInr / totalRevenueInr) * 100).toFixed(1))
            : 0,
        comparisonRevenueInr: prevRev,
        growthPct: pctChange(cat.revenueInr, prevRev),
      };
    })
    .sort((a, b) => b.revenueInr - a.revenueInr);

  // Product / SKU Performance & Cancellation Impact from exact transaction records
  const rawProducts = catalogProducts.map((product) => {
    const skuCurrentAll = currentTx.filter((t) => t.sku === product.sku);
    const skuCompCompleted = compCompletedTx.filter((t) => t.sku === product.sku);

    const skuCompleted = skuCurrentAll.filter(isCompletedRevenue);
    const skuCancelled = skuCurrentAll.filter((t) => t.status === 'cancelled');

    const netRevenueInr = skuCompleted.reduce((s, t) => s + t.amountInr, 0);
    const cancelledRevenueInr = skuCancelled.reduce((s, t) => s + t.amountInr, 0);
    const partialReturnsInr = skuCompleted.reduce((s, t) => s + t.returnAmountInr, 0);
    const grossRevenueInr = netRevenueInr + cancelledRevenueInr;
    const adjustedRevenueInr = Math.max(0, netRevenueInr - partialReturnsInr);

    const comparisonRevenueSku = Math.round(
      skuCompCompleted.reduce((s, t) => s + t.amountInr, 0) * windows.normalizationFactor
    );

    const absoluteChangeInr = netRevenueInr - comparisonRevenueSku;
    const percentChange = pctChange(netRevenueInr, comparisonRevenueSku);
    const cancellationRate =
      grossRevenueInr > 0
        ? Number(((cancelledRevenueInr / grossRevenueInr) * 100).toFixed(1))
        : 0;

    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      grossRevenueInr,
      cancelledRevenueInr,
      partialReturnsInr,
      netRevenueInr,
      adjustedRevenueInr,
      comparisonRevenueInr: comparisonRevenueSku,
      absoluteChangeInr,
      percentChange,
      orders: skuCompleted.length + skuCancelled.length,
      cancelledOrders: skuCancelled.length,
      netOrders: skuCompleted.length,
      unitsSold: skuCompleted.reduce((s, t) => s + t.units, 0),
      identifiedCustomers: new Set(skuCompleted.map((t) => t.customerId).filter(Boolean)).size,
      cancellationRate,
    };
  });

  const grossRanked = [...rawProducts].sort((a, b) => b.grossRevenueInr - a.grossRevenueInr);
  const netRanked = [...rawProducts].sort((a, b) => b.netRevenueInr - a.netRevenueInr);
  const adjustedRanked = [...rawProducts].sort((a, b) => b.adjustedRevenueInr - a.adjustedRevenueInr);

  const grossRankMap = Object.fromEntries(grossRanked.map((p, i) => [p.id, i + 1]));
  const netRankMap = Object.fromEntries(netRanked.map((p, i) => [p.id, i + 1]));
  const adjustedRankMap = Object.fromEntries(adjustedRanked.map((p, i) => [p.id, i + 1]));

  const products = rawProducts.map((p) => {
    const grossRank = grossRankMap[p.id];
    const netRank = netRankMap[p.id];
    const adjustedRank = adjustedRankMap[p.id];
    return {
      ...p,
      grossRank,
      netRank,
      adjustedRank,
      netRankShift: grossRank - netRank,
      adjustedRankShift: grossRank - adjustedRank,
    };
  });

  const growingProducts = [...products]
    .filter((p) => p.absoluteChangeInr > 0)
    .sort((a, b) => b.percentChange - a.percentChange);
  const decliningProducts = [...products]
    .filter((p) => p.absoluteChangeInr < 0)
    .sort((a, b) => a.percentChange - b.percentChange);

  const totalGrossRevenueInr = products.reduce((s, p) => s + p.grossRevenueInr, 0);
  const totalCancelledRevenueInr = products.reduce((s, p) => s + p.cancelledRevenueInr, 0);
  const totalAdjustedRevenueInr = products.reduce((s, p) => s + p.adjustedRevenueInr, 0);

  const cancellationSummary = {
    grossTotalInr: totalGrossRevenueInr,
    netTotalInr: totalRevenueInr,
    adjustedTotalInr: totalAdjustedRevenueInr,
    cancelledTotalInr: totalCancelledRevenueInr,
    cancellationRatePct:
      totalGrossRevenueInr > 0
        ? Number(((totalCancelledRevenueInr / totalGrossRevenueInr) * 100).toFixed(1))
        : 0,
    totalGrossOrders: fulfilledOrdersCount + transactionCounts.cancelled,
    totalCancelledOrders: transactionCounts.cancelled,
    rankingShiftsCount: products.filter((p) => p.netRankShift !== 0).length,
  };

  // KPI summary derived 100% from transactions & expenses
  const kpis = [
    {
      id: 'total_sales',
      label: 'Total Revenue (INR)',
      value: totalRevenueInr,
      previousValue: comparisonRevenueInr,
      changePct: revenueGrowthPct,
      format: 'currency',
      note: `${fulfilledOrdersCount} completed · ${transactionCounts.pending} pending / ${transactionCounts.failed} failed excl.`,
    },
    {
      id: 'total_orders',
      label: 'Completed Orders',
      value: fulfilledOrdersCount,
      previousValue: compFulfilledCount,
      changePct: pctChange(fulfilledOrdersCount, compFulfilledCount),
      format: 'number',
      note: `${transactionCounts.cancelled} cancelled · ${transactionCounts.total} total txns`,
    },
    {
      id: 'products_sold',
      label: 'Products Sold',
      value: totalUnitsSold,
      previousValue: compUnitsSold,
      changePct: pctChange(totalUnitsSold, compUnitsSold),
      format: 'number',
      note: `ATV ₹${avgTransactionValueInr.toLocaleString('en-IN')} across ${products.length} SKUs`,
    },
    {
      id: 'identified_customers',
      label: 'Identified Customers',
      value: uniqueCustomers,
      previousValue: compUniqueCustomers,
      changePct: pctChange(uniqueCustomers, compUniqueCustomers),
      format: 'number',
      note: `${Math.round((uniqueCustomers / Math.max(1, fulfilledOrdersCount)) * 100)}% customer attribution`,
    },
  ];

  // Evidence-based insights computed directly from real ledger aggregations
  const topGrower = growingProducts[0] || products[0];
  const topDecliner = decliningProducts[0] || products[products.length - 1];
  const highestCancelled = [...products].sort((a, b) => b.cancellationRate - a.cancellationRate)[0];
  const biggestRankDrop = [...products].sort((a, b) => a.netRankShift - b.netRankShift)[0];
  const biggestRankGain = [...products].sort((a, b) => b.netRankShift - a.netRankShift)[0];
  const rankDropCount = Math.abs(biggestRankDrop?.netRankShift || 0);
  const rankShiftLabel = `${rankDropCount} ${rankDropCount === 1 ? 'rank position' : 'rank positions'}`;

  const insights = [
    {
      id: 'ins-growth',
      category: 'Growth Driver',
      tone: 'sage',
      title: `${topGrower.name} leads period expansion`,
      evidenceType: 'growth',
      metrics: {
        percentChange: topGrower.percentChange,
        currentInr: topGrower.netRevenueInr,
        comparisonInr: topGrower.comparisonRevenueInr,
      },
      affectedProducts: Array.from(
        new Set([topGrower.name, growingProducts[1]?.name].filter(Boolean))
      ),
      summary: `Derived from ${topGrower.netOrders} completed orders (${topGrower.unitsSold.toLocaleString('en-IN')} units) in ${topGrower.category}, maintaining a ${topGrower.cancellationRate}% cancellation rate.`,
      actions: [
        `Prioritize inventory replenishment buffer on ${topGrower.sku} ahead of next cycle.`,
        `Bundle ${topGrower.name} with complementary Tabletop or Home Accents items to lift ATV.`,
      ],
    },
    {
      id: 'ins-cancellation',
      category: 'Cancellation Risk',
      tone: 'mustard',
      title: `Cancellations shift ${highestCancelled.category} rankings`,
      evidenceType: 'cancellation',
      metrics: {
        productName: highestCancelled.name,
        cancellationRate: highestCancelled.cancellationRate,
        cancelledInr: highestCancelled.cancelledRevenueInr,
        grossRank: highestCancelled.grossRank,
        netRank: highestCancelled.netRank,
      },
      affectedProducts: Array.from(
        new Set(
          [highestCancelled.name, biggestRankDrop?.name, biggestRankGain?.name].filter(Boolean)
        )
      ),
      summary: `Under Gross reporting, ${highestCancelled.name} ranks #${highestCancelled.grossRank}, but excluding ${highestCancelled.cancelledOrders} cancelled orders shifts it ${rankShiftLabel} while ${biggestRankGain?.name} holds #${biggestRankGain?.netRank}.`,
      actions: [
        `Audit sizing, lead-time expectations, and pre-dispatch stock holds for ${highestCancelled.sku}.`,
        'Standardize merchandising targets on Net Revenue (₹) rather than Gross bookings.',
      ],
    },
    {
      id: 'ins-profitability',
      category: 'Operating Margin',
      tone: netProfitInr >= 0 ? 'sage' : 'terracotta',
      title: `Net profit stands at ${profitMarginPct}% margin after ledger expenses`,
      evidenceType: 'profit',
      metrics: {
        revenueInr: totalRevenueInr,
        expensesInr: totalExpensesInr,
        netProfitInr,
        profitMarginPct,
      },
      affectedProducts: [categoryBreakdown[0]?.category].filter(Boolean),
      summary: `Calculated directly from ${fulfilledOrdersCount} completed orders minus ${currentExp.length} posted expense records (${categoryBreakdown[0]?.category || 'Catalog'} contributes ${categoryBreakdown[0]?.sharePct || 0}% of revenue).`,
      actions: [
        'Track fulfillment and marketing expense ratios alongside weekly revenue pacing.',
        'Protect margin by monitoring high-return SKUs in Apparel and Carry & Travel.',
      ],
    },
    {
      id: 'ins-decline',
      category: 'Assortment Watch',
      tone: 'terracotta',
      title: `${topDecliner.name} shows softer period velocity`,
      evidenceType: 'decline',
      metrics: {
        percentChange: topDecliner.percentChange,
        deltaInr: topDecliner.absoluteChangeInr,
        currentInr: topDecliner.netRevenueInr,
        comparisonInr: topDecliner.comparisonRevenueInr,
      },
      affectedProducts: [topDecliner.name, decliningProducts[1]?.name].filter(Boolean),
      summary: `${topDecliner.name} (${topDecliner.category}) recorded ${topDecliner.netOrders} completed orders in the active window against ${topDecliner.comparisonRevenueInr > 0 ? 'comparison baseline' : 'prior baseline'}.`,
      actions: [
        `Review price elasticity and PDP conversion funnel for ${topDecliner.sku} before committing to restock.`,
        'Re-engage identified repeat buyers in this category with curated bundle offers.',
      ],
    },
  ];

  return {
    windows,
    financialSummary: {
      totalRevenueInr,
      comparisonRevenueInr,
      revenueGrowthPct,
      totalExpensesInr,
      comparisonExpensesInr,
      netProfitInr,
      comparisonNetProfitInr,
      profitMarginPct,
      avgTransactionValueInr,
      prevAvgTransactionValueInr,
      transactionCounts,
    },
    kpis,
    salesSummary: {
      granularity,
      currentTotalInr: totalRevenueInr,
      comparisonTotalInr: comparisonRevenueInr,
      absoluteChangeInr: totalRevenueInr - comparisonRevenueInr,
      percentChange: revenueGrowthPct,
      series: activeSeries,
      seriesByGranularity,
    },
    categoryBreakdown,
    products,
    growingProducts,
    decliningProducts,
    cancellationSummary,
    insights,
    transactionsInWindow: currentTx,
    allNormalizedTransactions: normalizedTransactions,
    allNormalizedExpenses: normalizedExpenses,
    completedTransactionsInWindow: completedTx,
    expensesInWindow: currentExp,
    integrity: {
      validTransactions: txValidation.valid.length,
      duplicateTransactionsSkipped: txValidation.duplicateCount,
      invalidTransactionsSkipped: txValidation.invalidCount,
      validExpenses: expValidation.valid.length,
      duplicateExpensesSkipped: expValidation.duplicateCount,
      invalidExpensesSkipped: expValidation.invalidCount,
    },
  };
}

export function paginateTransactions({
  transactions = [],
  statusFilter = 'all',
  search = '',
  page = 1,
  pageSize = 8,
}) {
  const q = search.trim().toLowerCase();
  const filtered = transactions.filter((tx) => {
    const matchesStatus = statusFilter === 'all' || tx.status === statusFilter;
    const matchesQuery =
      !q ||
      tx.id.toLowerCase().includes(q) ||
      tx.productName.toLowerCase().includes(q) ||
      tx.category.toLowerCase().includes(q) ||
      tx.description.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;

  return {
    items: filtered.slice(startIdx, startIdx + pageSize),
    pagination: {
      page: safePage,
      pageSize,
      totalItems,
      totalPages,
    },
  };
}
