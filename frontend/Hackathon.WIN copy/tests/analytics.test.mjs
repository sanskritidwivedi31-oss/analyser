import test from 'node:test';
import assert from 'node:assert/strict';

import { DEMO_TRANSACTIONS, DEMO_EXPENSES } from '../src/data/demoLedger.js';
import {
  normalizeTransactionCurrency,
  convertRecordAmountToInr,
} from '../src/domain/currencyEngine.js';
import {
  validateAndDeduplicateTransactions,
  computeAnalyticsFromLedger,
  paginateTransactions,
} from '../src/domain/analyticsEngine.js';
import {
  fetchDemoDashboard,
  fetchDemoTransactionsPage,
  createDemoSale,
  updateDemoSale,
  deleteDemoSale,
  createDemoProduct,
  createDemoExpense,
  deleteDemoExpense,
  createDemoDemand,
  deleteDemoDemand,
  configureDemoIntegration,
  triggerDemoIntegrationSync,
  simulateDemoAutomationEvent,
  retryDemoFailedEvent,
  importDemoCsvBatch,
  deleteOrAnonymizeDemoCustomer,
} from '../src/providers/demoDataProvider.js';
import { clearManualStore } from '../src/services/manualEntryStore.js';
import { clearAutomationStore } from '../src/services/automationStore.js';
import { findCustomerByVerifiedIdentifier } from '../src/domain/customerEngine.js';
import {
  computeSaleTotal,
  validateSaleInput,
  validateProductInput,
  validateDemandInput,
} from '../src/domain/recordSchemas.js';
import { computeDemandAnalytics } from '../src/domain/demandEngine.js';
import {
  toUtcIsoString,
  formatDisplayDateDmy,
  formatDisplayTime12h,
} from '../src/utils/dateTime.js';
import { PRODUCT_CATALOG } from '../src/data/constants.js';
import {
  fetchLiveDashboard,
  fetchLiveTransactionsPage,
} from '../src/providers/liveDataProvider.js';
import { LiveBackendError } from '../src/services/apiClient.js';

test('Currency Engine: preserves original currency/amount and never double-converts INR', () => {
  const inrTx = { id: 'T1', amount: 25000, currency: 'INR', recordedFxRate: null };
  const usdRecordedTx = { id: 'T2', amount: 100, currency: 'USD', recordedFxRate: 90.5 };
  const usdLiveTx = { id: 'T3', amount: 100, currency: 'USD', recordedFxRate: null };

  const normInr = normalizeTransactionCurrency(inrTx, 92.75);
  assert.equal(normInr.amountInr, 25000);
  assert.equal(normInr.originalAmount, 25000);
  assert.equal(normInr.originalCurrency, 'INR');
  assert.equal(normInr.appliedFxRate, 1);

  const normRecorded = normalizeTransactionCurrency(usdRecordedTx, 92.75);
  assert.equal(normRecorded.amountInr, 9050);
  assert.equal(normRecorded.originalAmount, 100);
  assert.equal(normRecorded.originalCurrency, 'USD');

  assert.equal(convertRecordAmountToInr(usdLiveTx, 92.75), 9275);
});

test('Validation & Deduplication: skips duplicates, missing IDs, invalid dates, and non-positive amounts', () => {
  const sample = [
    { id: 'TXN-1', date: '2026-12-01', amount: 1000, currency: 'INR', status: 'completed', units: 1 },
    { id: 'TXN-1', date: '2026-12-01', amount: 9999, currency: 'INR', status: 'completed', units: 1 }, // duplicate ID
    { id: '', date: '2026-12-01', amount: 500, currency: 'INR', status: 'completed' }, // missing ID
    { id: 'TXN-2', date: '2026-02-30', amount: 500, currency: 'INR', status: 'completed' }, // invalid calendar date
    { id: 'TXN-3', date: '2026-12-02', amount: -200, currency: 'INR', status: 'completed' }, // negative amount
    { id: 'TXN-4', date: '2026-12-03', amount: 1200, currency: 'EUR', status: 'completed' }, // unsupported currency
    { id: 'TXN-5', date: '2026-12-04', amount: 3000, currency: 'INR', status: 'pending', units: 2 },
  ];

  const res = validateAndDeduplicateTransactions(sample);
  assert.equal(res.valid.length, 2);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.invalidCount, 4);
  assert.deepEqual(
    res.valid.map((t) => t.id),
    ['TXN-1', 'TXN-5']
  );
});

test('Analytics Engine: pending, failed, and cancelled transactions are excluded from completed revenue', () => {
  const tx = [
    { id: 'A1', date: '2026-12-10', sku: 'RP-LIN-01', productName: 'Stonewashed Linen Throw', category: 'Home Textiles', units: 2, amount: 20000, currency: 'INR', status: 'completed', customerId: 'C1' },
    { id: 'A2', date: '2026-12-11', sku: 'RP-CER-04', productName: 'Matte Ceramic Pour-Over Set', category: 'Kitchen & Tabletop', units: 1, amount: 100, currency: 'USD', recordedFxRate: 90, status: 'completed', customerId: 'C2' },
    { id: 'A3', date: '2026-12-11', sku: 'RP-CER-04', productName: 'Matte Ceramic Pour-Over Set', category: 'Kitchen & Tabletop', units: 4, amount: 50000, currency: 'INR', status: 'pending', customerId: 'C3' },
    { id: 'A4', date: '2026-12-11', sku: 'RP-APP-12', productName: 'Merino Ribbed Crewneck', category: 'Apparel', units: 2, amount: 30000, currency: 'INR', status: 'failed', customerId: 'C4' },
    { id: 'A5', date: '2026-12-11', sku: 'RP-APP-12', productName: 'Merino Ribbed Crewneck', category: 'Apparel', units: 1, amount: 15000, currency: 'INR', status: 'cancelled', customerId: 'C5' },
  ];
  const exp = [
    { id: 'E1', date: '2026-12-10', category: 'Inventory COGS', amount: 12000, currency: 'INR' },
  ];

  const out = computeAnalyticsFromLedger({
    rawTransactions: tx,
    rawExpenses: exp,
    dateRange: '30d',
    comparisonMode: 'prev_period',
    granularity: 'daily',
    liveUsdToInrRate: 92,
  });

  // Only A1 (20,000) + A2 (100 * 90 = 9,000) = 29,000
  assert.equal(out.financialSummary.totalRevenueInr, 29000);
  assert.equal(out.financialSummary.totalExpensesInr, 12000);
  assert.equal(out.financialSummary.netProfitInr, 17000);
  assert.equal(out.financialSummary.avgTransactionValueInr, 14500);
  assert.equal(out.financialSummary.transactionCounts.completed, 2);
  assert.equal(out.financialSummary.transactionCounts.pending, 1);
  assert.equal(out.financialSummary.transactionCounts.failed, 1);
  assert.equal(out.financialSummary.transactionCounts.cancelled, 1);
  assert.equal(out.cancellationSummary.grossTotalInr, 44000); // 29,000 + 15,000 cancelled
  assert.equal(out.cancellationSummary.netTotalInr, 29000);
});

test('Demo Mode: deterministic ledger totals match category breakdown and time-series buckets', async () => {
  const run1 = await fetchDemoDashboard({
    dateRange: '30d',
    comparisonMode: 'prev_period',
    granularity: 'weekly',
    liveUsdToInrRate: 92.75,
  });
  const run2 = await fetchDemoDashboard({
    dateRange: '30d',
    comparisonMode: 'prev_period',
    granularity: 'weekly',
    liveUsdToInrRate: 92.75,
  });

  // Deterministic across calls
  assert.deepEqual(run1.financialSummary, run2.financialSummary);
  assert.equal(run1.meta.isDemoMode, true);
  assert.equal(run1.meta.sourceLabel, 'DEMO MODE');

  // Verify ledger contains non-empty valid records with unique IDs
  assert.ok(DEMO_TRANSACTIONS.length > 200);
  assert.ok(DEMO_EXPENSES.length > 100);
  assert.equal(run1.meta.integrity.duplicateTransactionsSkipped, 0);
  assert.equal(run1.meta.integrity.invalidTransactionsSkipped, 0);

  const totalRevenue = run1.financialSummary.totalRevenueInr;
  const kpiRevenue = run1.kpis.find((k) => k.id === 'total_sales').value;
  assert.equal(kpiRevenue, totalRevenue);

  // Sum of category breakdown equals Total Revenue
  const categorySum = run1.categoryBreakdown.reduce((s, c) => s + c.revenueInr, 0);
  assert.equal(categorySum, totalRevenue);

  // Sum of SKU net revenue equals Total Revenue
  const productSum = run1.products.reduce((s, p) => s + p.netRevenueInr, 0);
  assert.equal(productSum, totalRevenue);

  // Daily, Weekly, and Monthly series in the active 30d window each sum to Total Revenue
  for (const gran of ['daily', 'weekly', 'monthly']) {
    const bucketSum = run1.salesSummary.seriesByGranularity[gran].reduce(
      (s, b) => s + b.currentRevenueInr,
      0
    );
    assert.equal(bucketSum, totalRevenue, `${gran} series sum should equal totalRevenueInr`);
  }

  // Yearly series includes both 2025 and 2026
  assert.ok(run1.salesSummary.seriesByGranularity.yearly.length >= 2);

  // Pagination check
  const page1 = await fetchDemoTransactionsPage({
    transactionsInWindow: run1.transactionsInWindow,
    statusFilter: 'completed',
    page: 1,
    pageSize: 5,
  });
  assert.equal(page1.items.length, 5);
  assert.ok(page1.items.every((t) => t.status === 'completed'));

  const directPaginated = paginateTransactions({
    transactions: run1.transactionsInWindow,
    statusFilter: 'pending',
    page: 1,
    pageSize: 10,
  });
  assert.equal(directPaginated.pagination.totalItems, run1.financialSummary.transactionCounts.pending);
});

test('Live Mode: uses live API payload cleanly and throws LiveBackendError without falling back to demo data', async () => {
  const mockLivePayload = {
    meta: { datasetLabel: 'Production PostgreSQL' },
    financialSummary: {
      totalRevenueInr: 150000,
      totalExpensesInr: 45000,
      netProfitInr: 105000,
      profitMarginPct: 70,
      avgTransactionValueInr: 15000,
      transactionCounts: { total: 12, completed: 10, pending: 1, failed: 1, cancelled: 0, partialReturn: 0 },
    },
    kpis: [
      { id: 'total_sales', label: 'Total Revenue (INR)', value: 150000, previousValue: 120000, changePct: 25, format: 'currency', note: 'Live PostgreSQL' },
    ],
    salesSummary: {
      granularity: 'weekly',
      currentTotalInr: 150000,
      comparisonTotalInr: 120000,
      absoluteChangeInr: 30000,
      percentChange: 25,
      series: [],
      seriesByGranularity: { daily: [], weekly: [], monthly: [], yearly: [] },
    },
    categoryBreakdown: [],
    products: [],
    growingProducts: [],
    decliningProducts: [],
    cancellationSummary: {
      grossTotalInr: 150000,
      netTotalInr: 150000,
      adjustedTotalInr: 150000,
      cancelledTotalInr: 0,
      cancellationRatePct: 0,
      totalGrossOrders: 10,
      totalCancelledOrders: 0,
      rankingShiftsCount: 0,
    },
    insights: [],
    transactions: [],
  };

  let requestedUrl = '';
  const liveOk = await fetchLiveDashboard({
    dateRange: '30d',
    comparisonMode: 'prev_period',
    granularity: 'monthly',
    baseUrlOverride: 'https://api.example.com',
    fetchImpl: async (url) => {
      requestedUrl = url;
      return new Response(JSON.stringify(mockLivePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  assert.match(requestedUrl, /\/api\/v1\/analytics\/dashboard/);
  assert.match(requestedUrl, /display_currency=INR/);
  assert.equal(liveOk.meta.isLiveMode, true);
  assert.equal(liveOk.meta.sourceLabel, 'LIVE DATA');
  assert.equal(liveOk.financialSummary.totalRevenueInr, 150000);

  // Failure case: must throw LiveBackendError, NEVER fall back to demo data
  await assert.rejects(
    () =>
      fetchLiveDashboard({
        baseUrlOverride: 'https://api.example.com',
        fetchImpl: async () =>
          new Response(JSON.stringify({ message: 'Database unavailable' }), { status: 503 }),
      }),
    (err) => err instanceof LiveBackendError && err.status === 503
  );

  await assert.rejects(
    () =>
      fetchLiveTransactionsPage({
        baseUrlOverride: '',
      }),
    (err) => err instanceof LiveBackendError && err.code === 'API_BASE_URL_MISSING'
  );
});

test('Date/Time & Schemas: Asia/Kolkata UTC conversion, DD/MM/YYYY format, and sale formula validation', () => {
  const utc = toUtcIsoString('2026-12-11', '13:05', 'Asia/Kolkata');
  assert.equal(utc, '2026-12-11T07:35:00.000Z');
  assert.equal(formatDisplayDateDmy('2026-12-11'), '11/12/2026');
  assert.equal(formatDisplayTime12h('13:05'), '01:05 PM');
  assert.equal(formatDisplayTime12h('00:15'), '12:15 AM');

  // Sale total = (Qty * Price) - Discount + Tax
  assert.equal(
    computeSaleTotal({ quantity: 3, unitPrice: 1000, discount: 250, tax: 150 }),
    2900
  );

  const saleCheck = validateSaleInput(
    {
      id: 'TXN-TEST-1',
      productId: 'sku-101',
      sku: 'RP-LIN-01',
      productName: 'Stonewashed Linen Throw',
      category: 'Home Textiles',
      quantity: 2,
      unitPrice: 10800,
      discount: 600,
      tax: 200,
      currency: 'INR',
      status: 'completed',
      date: '2026-12-11',
      time: '13:05',
      paymentMethod: 'UPI',
    },
    PRODUCT_CATALOG,
    new Set(['TXN-EXISTING'])
  );
  assert.equal(saleCheck.isValid, true);
  assert.equal(saleCheck.totalAmount, 21200);

  const dupProductCheck = validateProductInput(
    {
      name: 'Duplicate SKU Item',
      sku: 'RP-LIN-01',
      category: 'Home Textiles',
      unitPurchaseCost: 1000,
      unitSellingPrice: 2000,
      currentStock: 10,
      minStockThreshold: 5,
      launchDate: '2026-12-11',
      status: 'active',
    },
    PRODUCT_CATALOG
  );
  assert.equal(dupProductCheck.isValid, false);
  assert.ok(dupProductCheck.errors.sku);

  const demandCheck = validateDemandInput(
    {
      id: 'DEM-TEST-1',
      productId: 'sku-101',
      date: '2026-12-11',
      time: '13:05',
      quantityRequested: 15,
      quantityFulfilled: 9,
      demandSource: 'Website',
      inquiryCount: 18,
      demandStatus: 'partial',
    },
    PRODUCT_CATALOG
  );
  assert.equal(demandCheck.isValid, true);
  assert.equal(demandCheck.quantityUnfulfilled, 6);
});

test('Demand Engine & Accounting Rules: separates requested demand from sales and excludes refunded sales', () => {
  const tx = [
    { id: 'S1', date: '2026-12-10', sku: 'RP-LIN-01', productName: 'Stonewashed Linen Throw', category: 'Home Textiles', units: 4, amount: 40000, currency: 'INR', status: 'completed' },
    { id: 'S2', date: '2026-12-10', sku: 'RP-LIN-01', productName: 'Stonewashed Linen Throw', category: 'Home Textiles', units: 2, amount: 20000, currency: 'INR', status: 'refunded' },
  ];
  const out = computeAnalyticsFromLedger({
    rawTransactions: tx,
    rawExpenses: [],
    dateRange: '30d',
    liveUsdToInrRate: 92,
  });
  // Refunded transaction S2 must NOT count toward revenue
  assert.equal(out.financialSummary.totalRevenueInr, 40000);
  assert.equal(out.financialSummary.transactionCounts.refunded, 1);

  const demand = computeDemandAnalytics({
    rawDemands: [
      { id: 'D1', productId: 'sku-101', sku: 'RP-LIN-01', productName: 'Stonewashed Linen Throw', category: 'Home Textiles', date: '2026-12-10', quantityRequested: 20, quantityFulfilled: 14, demandSource: 'Website', inquiryCount: 25, demandStatus: 'partial' },
    ],
    completedSalesTx: out.completedTransactionsInWindow,
    catalogProducts: PRODUCT_CATALOG,
    dateRange: '30d',
  });
  assert.equal(demand.summary.totalProductDemand, 20);
  assert.equal(demand.summary.totalFulfilledDemand, 14);
  assert.equal(demand.summary.totalUnfulfilledDemand, 6);
  assert.equal(demand.summary.fulfillmentRatePct, 70);
  // Actual units sold strictly from completed sale S1 (4 units), NOT demand D1 (20 units)
  assert.equal(demand.summary.totalUnitsSold, 4);
});

test('Demo Mode CRUD: manual sales, products, expenses, and demand feed into dashboard totals cleanly', async () => {
  clearManualStore();
  const baseline = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });

  const prod = await createDemoProduct({
    name: 'Handwoven Wool Rug',
    sku: 'RP-RUG-99',
    category: 'Home Textiles',
    description: 'Artisan hand-knotted rug',
    unitPurchaseCost: 8000,
    unitSellingPrice: 15000,
    currentStock: 20,
    minStockThreshold: 5,
    launchDate: '2026-12-10',
    status: 'active',
  });

  const sale = await createDemoSale({
    id: 'TXN-MAN-UNIT-1',
    productId: prod.id,
    sku: prod.sku,
    productName: prod.name,
    category: prod.category,
    quantity: 2,
    unitPrice: 15000,
    discount: 1000,
    tax: 500,
    currency: 'INR',
    date: '2026-12-11',
    time: '13:05',
    paymentMethod: 'UPI',
    status: 'completed',
  });
  // Total = (2 * 15000) - 1000 + 500 = 29500
  assert.equal(sale.amount, 29500);

  const exp = await createDemoExpense({
    id: 'EXP-MAN-UNIT-1',
    category: 'Warehouse & Ops',
    description: 'Custom crating',
    amount: 4500,
    currency: 'INR',
    paymentMethod: 'UPI',
    date: '2026-12-11',
    time: '13:10',
    status: 'posted',
  });

  const dem = await createDemoDemand({
    id: 'DEM-MAN-UNIT-1',
    productId: prod.id,
    date: '2026-12-11',
    time: '13:15',
    quantityRequested: 12,
    quantityFulfilled: 7,
    demandSource: 'Store',
    inquiryCount: 15,
    demandStatus: 'partial',
  });

  const afterCreate = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  assert.equal(
    afterCreate.financialSummary.totalRevenueInr,
    baseline.financialSummary.totalRevenueInr + 29500
  );
  assert.equal(
    afterCreate.financialSummary.totalExpensesInr,
    baseline.financialSummary.totalExpensesInr + 4500
  );
  assert.equal(
    afterCreate.financialSummary.netProfitInr,
    baseline.financialSummary.netProfitInr + 25000
  );
  assert.equal(
    afterCreate.demandAnalytics.summary.totalProductDemand,
    baseline.demandAnalytics.summary.totalProductDemand + 12
  );

  // Updating sale status to refunded must remove its 29,500 from recognized revenue
  await updateDemoSale(sale.id, { status: 'refunded' });
  const afterRefund = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  assert.equal(
    afterRefund.financialSummary.totalRevenueInr,
    baseline.financialSummary.totalRevenueInr
  );

  await deleteDemoSale(sale.id);
  await deleteDemoExpense(exp.id);
  await deleteDemoDemand(dem.id);
  clearManualStore();
  clearAutomationStore();
});

test('Customer Engine: matches strictly by verified ID/email/phone and never by name similarity', () => {
  const sampleCustomers = [
    { id: 'CUST-1', name: 'Aarav Sharma', email: 'aarav1@example.in', phone: '+91-9811112222' },
  ];

  // Same name, different email -> MUST NOT match
  const byNameOnly = findCustomerByVerifiedIdentifier(sampleCustomers, {
    name: 'Aarav Sharma',
    email: 'other.aarav@example.in',
  });
  assert.equal(byNameOnly.match, null);

  // Matching normalized email -> matches
  const byEmail = findCustomerByVerifiedIdentifier(sampleCustomers, {
    email: ' AARAV1@example.in ',
  });
  assert.equal(byEmail.match?.id, 'CUST-1');
  assert.equal(byEmail.matchedBy, 'email');

  // Matching normalized phone -> matches
  const byPhone = findCustomerByVerifiedIdentifier(sampleCustomers, {
    phone: '+91 98111 12222',
  });
  assert.equal(byPhone.match?.id, 'CUST-1');
  assert.equal(byPhone.matchedBy, 'phone');
});

test('Automation Pipeline & Real-Time Analytics: idempotency, retry recovery, intent separation, low-stock alert, CSV import, and privacy', async () => {
  clearManualStore();
  clearAutomationStore();

  const baseline = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  // Time-series includes expensesInr and transactionVolume for real Expense vs Revenue & Volume charts
  const sampleBucket = baseline.salesSummary.seriesByGranularity.weekly[0];
  assert.equal(typeof sampleBucket.expensesInr, 'number');
  assert.equal(typeof sampleBucket.transactionVolume, 'number');

  // Honesty rule: all 9 integrations start disconnected
  assert.equal(baseline.automationSnapshot.integrations.length, 9);
  assert.ok(
    baseline.automationSnapshot.integrations.every(
      (i) => i.status === 'disconnected' && i.enabled === false && i.recordsImported === 0
    )
  );

  // Syncing an unconfigured integration must fail
  const blockedSync = await triggerDemoIntegrationSync('int-ecommerce');
  assert.equal(blockedSync.ok, false);

  // Configure & enable E-Commerce integration, then trigger manual sync
  const configured = await configureDemoIntegration('int-ecommerce', {
    endpointHint: 'https://retailpulse-store.myshopify.com',
    syncFrequency: 'Every 5 min',
    enableNow: true,
  });
  assert.equal(configured.status, 'connected');
  assert.equal(configured.enabled, true);

  // Simulate new customer checkout + low-stock drop
  const stockProd = await createDemoProduct({
    id: 'sku-test-stock',
    sku: 'RP-TEST-STK',
    name: 'Test Limited Ceramic Vessel',
    category: 'Tableware',
    unitPurchaseCost: 1500,
    unitSellingPrice: 4000,
    currentStock: 12,
    minStockThreshold: 10,
    launchDate: '2026-11-01',
    status: 'active',
  });

  const checkoutEvt = {
    eventId: 'EVT-UNIT-CHECKOUT-1',
    eventType: 'sale.completed',
    integrationId: 'int-ecommerce',
    integrationName: 'E-Commerce Platform',
    payload: {
      id: 'TXN-AUTO-UNIT-1',
      productId: stockProd.id,
      quantity: 3,
      unitPrice: 4000,
      currency: 'INR',
      date: '2026-12-11',
      time: '14:00',
      customerName: 'Nisha Mehta',
      customerEmail: 'nisha.mehta@example.in',
      paymentMethod: 'UPI',
    },
  };

  const firstRun = await simulateDemoAutomationEvent(checkoutEvt);
  assert.equal(firstRun.ok, true);
  assert.equal(firstRun.transaction.amount, 12000);

  // Re-sending exact same eventId MUST be ignored cleanly (idempotency)
  const dupRun = await simulateDemoAutomationEvent(checkoutEvt);
  assert.equal(dupRun.duplicate, true);
  assert.equal(dupRun.status, 'skipped_duplicate');

  // Simulate failed event -> queued -> retry recovers cleanly
  const failingEvt = {
    eventId: 'EVT-UNIT-FAIL-1',
    eventType: 'sale.completed',
    integrationId: 'int-webhooks',
    integrationName: 'Real-Time Webhooks',
    simulateFailure: true,
    payload: {
      id: 'TXN-AUTO-FAIL-1',
      productId: 'sku-101',
      quantity: 1,
      unitPrice: 10800,
      currency: 'INR',
      date: '2026-12-11',
      time: '14:15',
      customerName: 'Tarun Nair',
      customerEmail: 'tarun.nair@example.in',
      paymentMethod: 'UPI',
    },
  };
  const failedRes = await simulateDemoAutomationEvent(failingEvt);
  assert.equal(failedRes.ok, false);
  assert.equal(failedRes.status, 'failed');

  // Verify dashboard has 1 item in failedQueue and 1 low-stock alert for RP-TEST-STK (12 - 3 = 9 <= 10)
  const midSnap = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  assert.equal(midSnap.automationSnapshot.failedQueue.length, 1);
  assert.ok(
    midSnap.automationSnapshot.lowStockAlerts.some((a) => a.sku === 'RP-TEST-STK' && a.currentStock === 9)
  );

  // Retry failed event -> succeeds and clears failedQueue
  const retried = await retryDemoFailedEvent(failedRes.failedEntry.id);
  assert.equal(retried.ok, true);

  // Simulate Wishlist intent -> increases demandAnalytics.summary.purchaseIntentUnits, NOT completed revenue!
  const beforeIntent = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  await simulateDemoAutomationEvent({
    eventId: 'EVT-UNIT-WISHLIST-1',
    eventType: 'demand.wishlist',
    integrationId: 'int-ecommerce',
    integrationName: 'E-Commerce Platform',
    payload: {
      productId: 'sku-101',
      quantityRequested: 5,
      quantityFulfilled: 0,
      demandSource: 'Website',
      date: '2026-12-11',
      time: '14:20',
    },
  });

  // CSV Import test
  const csvResult = await importDemoCsvBatch(
    'external_id,sku,quantity,unit_price,currency,status,date,time,customer_name,customer_email\n' +
      'CSV-1001,RP-LIN-01,2,10800,INR,completed,2026-12-11,15:00,"Sen, Aditi",aditi.sen@example.in'
  );
  assert.equal(csvResult.imported, 1);
  assert.equal(csvResult.failed, 0);

  const afterAll = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  assert.equal(afterAll.automationSnapshot.failedQueue.length, 0);
  // Revenue gain: 12000 (checkoutEvt) + 10800 (retried) + 21600 (csv) = +44400 relative to baseline
  assert.equal(
    afterAll.financialSummary.totalRevenueInr,
    baseline.financialSummary.totalRevenueInr + 44400
  );
  // Wishlist did NOT add revenue beyond 21600 CSV relative to beforeIntent
  assert.equal(
    afterAll.demandAnalytics.summary.purchaseIntentUnits,
    beforeIntent.demandAnalytics.summary.purchaseIntentUnits + 5
  );

  // Anonymize a customer
  const anonTarget = afterAll.customerAnalytics.customers.find(
    (c) => c.email === 'nisha.mehta@example.in'
  );
  assert.ok(anonTarget);
  await deleteOrAnonymizeDemoCustomer(anonTarget.id, { mode: 'anonymize' });
  const afterAnon = await fetchDemoDashboard({ dateRange: '30d', liveUsdToInrRate: 92 });
  const updatedAnon = afterAnon.customerAnalytics.customers.find((c) => c.id === anonTarget.id);
  assert.equal(updatedAnon.email, '');
  assert.equal(updatedAnon.status, 'anonymized');

  clearManualStore();
  clearAutomationStore();
});
