import { PRODUCT_CATALOG } from './constants.js';
import { toUtcIsoString, DEFAULT_BUSINESS_TIMEZONE } from '../utils/dateTime.js';

const SOURCES = ['Website', 'Store', 'Marketplace', 'Phone', 'Other'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildDeterministicDemands() {
  const demands = [];
  let seq = 1;

  const periods = [];
  for (let month = 9; month <= 11; month++) {
    periods.push({ year: 2026, month, passes: 1, maxDay: 28 });
  }
  // Prior year Oct–Dec 2025 baseline for prior_year comparison
  for (let month = 10; month <= 12; month++) {
    periods.push({ year: 2025, month, passes: 1, maxDay: 28 });
  }
  // Current active month Dec 2026 up to Dec 11
  periods.push({ year: 2026, month: 12, passes: 2, maxDay: 11 });

  for (const period of periods) {
    const { year, month, passes, maxDay } = period;
    for (let pass = 0; pass < passes; pass++) {
      PRODUCT_CATALOG.forEach((product, skuIdx) => {
        const highDemandSku = skuIdx === 0 || skuIdx === 1 || skuIdx === 6;
        const constrainedSku = skuIdx === 2 || skuIdx === 3;

        const baseReq = 8 + ((skuIdx * 3 + month + pass * 2) % 9);
        const quantityRequested =
          year === 2026
            ? highDemandSku
              ? baseReq + 9
              : constrainedSku
                ? baseReq + 6
                : baseReq + 2
            : baseReq;

        // Constrained SKUs leave meaningful unfulfilled demand
        const fulfillmentRatio = constrainedSku
          ? 0.58
          : highDemandSku
            ? 0.89
            : 0.94;
        const quantityFulfilled = Math.min(
          quantityRequested,
          Math.max(1, Math.round(quantityRequested * fulfillmentRatio))
        );
        const quantityUnfulfilled = quantityRequested - quantityFulfilled;

        const day =
          year === 2026 && month === 12
            ? 1 + ((skuIdx * 2 + pass * 5) % maxDay)
            : 2 + ((skuIdx * 4 + month * 3) % (maxDay - 2));
        const date = `${year}-${pad2(month)}-${pad2(day)}`;
        const time = `${pad2(9 + ((skuIdx + pass) % 10))}:${pad2((skuIdx * 11) % 60)}`;
        const demandSource = SOURCES[(seq + skuIdx) % SOURCES.length];

        const demandStatus =
          quantityUnfulfilled === 0
            ? 'fulfilled'
            : quantityFulfilled === 0
              ? 'unfulfilled'
              : 'partial';

        const inquiryCount = quantityRequested + 4 + ((seq + skuIdx) % 7);

        demands.push({
          id: `DEM-${year}${pad2(month)}-${String(seq).padStart(4, '0')}`,
          productId: product.id,
          sku: product.sku,
          productName: product.name,
          category: product.category,
          date,
          time,
          timezone: DEFAULT_BUSINESS_TIMEZONE,
          timestampUtc: toUtcIsoString(date, time, DEFAULT_BUSINESS_TIMEZONE),
          quantityRequested,
          quantityFulfilled,
          quantityUnfulfilled,
          demandSource,
          inquiryCount,
          demandStatus,
          notes:
            quantityUnfulfilled > 0
              ? `${quantityUnfulfilled} units waitlisted for restock via ${demandSource}`
              : `Fulfilled in full via ${demandSource}`,
          userId: 'demo-workspace',
          sourceType: 'Demo Fixture',
          recordOrigin: 'demo',
          createdAt: toUtcIsoString(date, time, DEFAULT_BUSINESS_TIMEZONE),
          updatedAt: toUtcIsoString(date, time, DEFAULT_BUSINESS_TIMEZONE),
        });
        seq += 1;
      });
    }
  }

  return demands.sort((a, b) =>
    a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)
  );
}

export const DEMO_DEMANDS = buildDeterministicDemands();
