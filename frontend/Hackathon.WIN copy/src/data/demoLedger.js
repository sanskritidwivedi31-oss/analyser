import { PRODUCT_CATALOG } from './constants.js';
import { toUtcIsoString, DEFAULT_BUSINESS_TIMEZONE } from '../utils/dateTime.js';

/**
 * Deterministic Demo Mode Ledger (2025-01-01 to 2026-12-11).
 *
 * - Strictly deterministic: zero Math.random(), identical on every refresh.
 * - Mixed currencies: domestic INR records and cross-border USD records with
 *   historical recordedFxRate values (never double-converting INR records).
 * - Realistic statuses: completed, pending, failed, cancelled, partial_return.
 */

const CITIES = ['Mumbai', 'Bengaluru', 'New Delhi', 'Pune', 'Hyderabad', 'Chennai'];
const EXPENSE_CATEGORIES = [
  { category: 'Inventory COGS', baseMonthlyInr: 1950000, desc: 'Artisanal supplier restock batch' },
  { category: 'Fulfillment & Shipping', baseMonthlyInr: 420000, desc: 'Express regional & studio logistics' },
  { category: 'Performance Marketing', baseMonthlyInr: 360000, desc: 'Search & editorial catalog acquisition' },
  { category: 'Payment Gateway Fees', baseMonthlyInr: 145000, desc: 'UPI, card & cross-border settlement fees' },
  { category: 'Warehouse & Ops', baseMonthlyInr: 285000, desc: 'Climate-controlled storage & QA packing' },
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDateYmd(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function getRecordedFxForMonth(year, month) {
  // Deterministic historical USD->INR curve from 84.10 (Jan 2025) to ~92.40 (late 2026)
  const monthsSinceStart = (year - 2025) * 12 + (month - 1);
  return Number((84.1 + monthsSinceStart * 0.36).toFixed(2));
}

function buildDeterministicTransactions() {
  const records = [];
  let seq = 1;

  // Monthly schedule across 2025 (months 1..12) and 2026 (months 1..12 up to Dec 11)
  const schedule = [];
  for (let month = 1; month <= 12; month++) {
    schedule.push({ year: 2025, month, maxDay: 28, ordersPerSkuBucket: 1 });
  }
  for (let month = 1; month <= 11; month++) {
    schedule.push({ year: 2026, month, maxDay: 28, ordersPerSkuBucket: month >= 9 ? 2 : 1 });
  }
  // Current active month Dec 2026 up to Dec 11 (dense daily coverage for Daily/30d views)
  schedule.push({ year: 2026, month: 12, maxDay: 11, ordersPerSkuBucket: 4 });

  for (const period of schedule) {
    const { year, month, maxDay, ordersPerSkuBucket } = period;
    const is2026 = year === 2026;
    const isRecentQuarter = is2026 && month >= 10;
    const recordedFx = getRecordedFxForMonth(year, month);

    for (let pass = 0; pass < ordersPerSkuBucket; pass++) {
      PRODUCT_CATALOG.forEach((product, skuIdx) => {
        // Growth / contraction dynamics across SKUs so Top Growing & Declining are realistic
        // sku-107 (Brass Taper), sku-102 (Ceramic Pour-Over), sku-101 (Linen Throw) expand strongly in 2026
        // sku-106 (Overshirt), sku-108 (Field Tote), sku-109 (Diffuser) contract in recent periods
        const isExpanding = skuIdx === 0 || skuIdx === 1 || skuIdx === 4 || skuIdx === 6;
        const isContracting = skuIdx === 5 || skuIdx === 7 || skuIdx === 8;
        const highCancelSku = skuIdx === 2 || skuIdx === 3; // Merino Crewneck & Weekender

        // Deterministic unit quantity
        let units = 2 + ((skuIdx + month + pass) % 4);
        if (is2026 && isExpanding) units += isRecentQuarter ? 3 : 2;
        if (is2026 && isContracting && month >= 9) units = Math.max(1, units - 1);
        if (year === 2026 && month === 12) units += 1;

        // Spread dates cleanly across the month, including exact daily buckets in Nov/Dec 2026
        const day =
          month === 12 && year === 2026
            ? 1 + ((skuIdx * 3 + pass * 2) % maxDay)
            : 1 + ((skuIdx * 5 + pass * 7 + month) % maxDay);
        const txDate = formatDateYmd(year, month, day);

        // ~30% cross-border USD transactions, ~70% domestic INR transactions
        const isUsdOrder = (skuIdx + pass + month) % 3 === 0;
        const currency = isUsdOrder ? 'USD' : 'INR';
        const unitPrice = isUsdOrder ? product.usdUnitPrice : product.inrUnitPrice;
        const amount = Number((units * unitPrice).toFixed(2));

        // Deterministic transaction status distribution:
        // - Mostly completed
        // - Realistic pending & failed orders (excluded from completed revenue!)
        // - Higher cancelled rate on highCancelSku so Gross vs Net rankings visibly shift
        let status = 'completed';
        const selector = (seq + skuIdx * 3 + month) % 24;
        if (highCancelSku && selector % 5 === 0) {
          status = 'cancelled';
        } else if (highCancelSku && selector === 7) {
          status = 'partial_return';
        } else if (selector === 11) {
          status = 'pending';
        } else if (selector === 19) {
          status = 'failed';
        } else if (selector === 23) {
          status = 'cancelled';
        }

        const returnAmount =
          status === 'partial_return' ? Number((amount * 0.35).toFixed(2)) : 0;

        // Deterministic customer attribution (~78% identified customers)
        const hasCustomer = (seq + skuIdx) % 9 !== 0 && (seq + month) % 11 !== 0;
        const customerId = hasCustomer
          ? `CUST-${100 + ((seq * 7 + skuIdx * 13) % 160)}`
          : null;

        const city = CITIES[(seq + skuIdx) % CITIES.length];
        const channel = isUsdOrder ? 'Cross-border Studio Order' : `Online Storefront · ${city}`;

        const time = `${pad2(9 + ((seq + skuIdx) % 11))}:${pad2((seq * 13) % 60)}`;
        records.push({
          id: `TXN-${year}${pad2(month)}-${String(seq).padStart(4, '0')}`,
          date: txDate,
          time,
          timezone: DEFAULT_BUSINESS_TIMEZONE,
          timestampUtc: toUtcIsoString(txDate, time, DEFAULT_BUSINESS_TIMEZONE),
          sku: product.sku,
          productId: product.id,
          productName: product.name,
          category: product.category,
          units,
          unitPrice,
          discount: 0,
          tax: 0,
          amount,
          currency,
          recordedFxRate: isUsdOrder ? recordedFx : null,
          paymentMethod: isUsdOrder ? 'International Card' : 'UPI',
          status,
          returnAmount,
          customerId,
          description: `${channel} · ${product.name} (${units}u)`,
          userId: 'demo-workspace',
          sourceType: 'Demo Fixture',
          recordOrigin: 'demo',
          createdAt: toUtcIsoString(txDate, time, DEFAULT_BUSINESS_TIMEZONE),
          updatedAt: toUtcIsoString(txDate, time, DEFAULT_BUSINESS_TIMEZONE),
        });

        seq += 1;
      });
    }
  }

  // Add focused late-Nov / Dec 2026 daily transactions so Last 30 Days has rich daily granularity
  const novDecExtras = [
    { id: 'TXN-202611-9001', date: '2026-11-14', skuIdx: 0, units: 5, currency: 'INR', status: 'completed', customerId: 'CUST-104' },
    { id: 'TXN-202611-9002', date: '2026-11-17', skuIdx: 1, units: 7, currency: 'INR', status: 'completed', customerId: 'CUST-112' },
    { id: 'TXN-202611-9003', date: '2026-11-19', skuIdx: 2, units: 4, currency: 'USD', status: 'cancelled', customerId: 'CUST-119' },
    { id: 'TXN-202611-9004', date: '2026-11-21', skuIdx: 6, units: 8, currency: 'INR', status: 'completed', customerId: 'CUST-125' },
    { id: 'TXN-202611-9005', date: '2026-11-23', skuIdx: 3, units: 3, currency: 'USD', status: 'cancelled', customerId: 'CUST-133' },
    { id: 'TXN-202611-9006', date: '2026-11-25', skuIdx: 1, units: 6, currency: 'INR', status: 'pending', customerId: 'CUST-141' },
    { id: 'TXN-202611-9007', date: '2026-11-27', skuIdx: 4, units: 7, currency: 'INR', status: 'completed', customerId: 'CUST-149' },
    { id: 'TXN-202611-9008', date: '2026-11-29', skuIdx: 2, units: 3, currency: 'INR', status: 'failed', customerId: 'CUST-156' },
    { id: 'TXN-202612-9009', date: '2026-12-02', skuIdx: 6, units: 9, currency: 'INR', status: 'completed', customerId: 'CUST-162' },
    { id: 'TXN-202612-9010', date: '2026-12-04', skuIdx: 0, units: 6, currency: 'USD', status: 'completed', customerId: 'CUST-168' },
    { id: 'TXN-202612-9011', date: '2026-12-06', skuIdx: 2, units: 5, currency: 'INR', status: 'cancelled', customerId: 'CUST-174' },
    { id: 'TXN-202612-9012', date: '2026-12-08', skuIdx: 3, units: 2, currency: 'INR', status: 'pending', customerId: 'CUST-181' },
    { id: 'TXN-202612-9013', date: '2026-12-09', skuIdx: 1, units: 8, currency: 'INR', status: 'completed', customerId: 'CUST-187' },
    { id: 'TXN-202612-9014', date: '2026-12-10', skuIdx: 5, units: 2, currency: 'INR', status: 'failed', customerId: null },
    { id: 'TXN-202612-9015', date: '2026-12-11', skuIdx: 6, units: 6, currency: 'INR', status: 'completed', customerId: 'CUST-192' },
  ];

  novDecExtras.forEach((item) => {
    const product = PRODUCT_CATALOG[item.skuIdx];
    const isUsd = item.currency === 'USD';
    const unitPrice = isUsd ? product.usdUnitPrice : product.inrUnitPrice;
    const amount = Number((item.units * unitPrice).toFixed(2));
    const [yr, mo] = item.date.split('-').map(Number);

    const time = `${pad2(10 + (item.skuIdx % 9))}:${pad2((item.units * 7) % 60)}`;
    records.push({
      id: item.id,
      date: item.date,
      time,
      timezone: DEFAULT_BUSINESS_TIMEZONE,
      timestampUtc: toUtcIsoString(item.date, time, DEFAULT_BUSINESS_TIMEZONE),
      sku: product.sku,
      productId: product.id,
      productName: product.name,
      category: product.category,
      units: item.units,
      unitPrice,
      discount: 0,
      tax: 0,
      amount,
      currency: item.currency,
      recordedFxRate: isUsd ? getRecordedFxForMonth(yr, mo) : null,
      paymentMethod: isUsd ? 'International Card' : 'UPI',
      status: item.status,
      returnAmount: 0,
      customerId: item.customerId,
      description: `${isUsd ? 'Cross-border Studio Order' : 'Flagship Storefront'} · ${product.name} (${item.units}u)`,
      userId: 'demo-workspace',
      sourceType: 'Demo Fixture',
      recordOrigin: 'demo',
      createdAt: toUtcIsoString(item.date, time, DEFAULT_BUSINESS_TIMEZONE),
      updatedAt: toUtcIsoString(item.date, time, DEFAULT_BUSINESS_TIMEZONE),
    });
  });

  // Sort newest first deterministically
  return records.sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));
}

function buildDeterministicExpenses() {
  const expenses = [];
  let seq = 1;

  for (let year = 2025; year <= 2026; year++) {
    const maxMonth = 12;
    for (let month = 1; month <= maxMonth; month++) {
      const seasonalMultiplier =
        month >= 10 ? 1.14 : month >= 6 ? 1.03 : 0.96;
      const yearMultiplier = year === 2026 ? 1.08 : 1.0;

      // Scale down Dec 2026 slightly since it is partial (through Dec 11)
      const partialFactor = year === 2026 && month === 12 ? 0.55 : 1.0;

      EXPENSE_CATEGORIES.forEach((exp, idx) => {
        const day = year === 2026 && month === 12 ? 2 + idx * 2 : 5 + idx * 5;
        const amount = Math.round(
          exp.baseMonthlyInr * seasonalMultiplier * yearMultiplier * partialFactor * 0.42
        );
        const expDate = formatDateYmd(year, month, day);
        const expTime = `${pad2(10 + idx)}:15`;
        expenses.push({
          id: `EXP-${year}${pad2(month)}-${String(seq).padStart(3, '0')}`,
          date: expDate,
          time: expTime,
          timezone: DEFAULT_BUSINESS_TIMEZONE,
          timestampUtc: toUtcIsoString(expDate, expTime, DEFAULT_BUSINESS_TIMEZONE),
          category: exp.category,
          amount,
          currency: 'INR',
          paymentMethod: 'Bank Transfer (NEFT/IMPS)',
          description: `${exp.desc} (${year}-${pad2(month)})`,
          status: 'posted',
          notes: '',
          userId: 'demo-workspace',
          sourceType: 'Demo Fixture',
          recordOrigin: 'demo',
          createdAt: toUtcIsoString(expDate, expTime, DEFAULT_BUSINESS_TIMEZONE),
          updatedAt: toUtcIsoString(expDate, expTime, DEFAULT_BUSINESS_TIMEZONE),
        });
        seq += 1;
      });
    }
  }

  return expenses.sort((a, b) => b.date.localeCompare(a.date));
}

export const DEMO_TRANSACTIONS = buildDeterministicTransactions();
export const DEMO_EXPENSES = buildDeterministicExpenses();
