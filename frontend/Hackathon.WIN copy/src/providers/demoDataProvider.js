import { PRODUCT_CATALOG } from '../data/constants.js';
import { DEMO_TRANSACTIONS, DEMO_EXPENSES } from '../data/demoLedger.js';
import { DEMO_DEMANDS } from '../data/demoDemand.js';
import { DEMO_CUSTOMERS } from '../data/demoCustomers.js';
import { computeAnalyticsFromLedger, paginateTransactions } from '../domain/analyticsEngine.js';
import { computeDemandAnalytics } from '../domain/demandEngine.js';
import {
  computeCustomerAnalytics,
  findCustomerByVerifiedIdentifier,
  normalizeEmail,
  normalizePhone,
} from '../domain/customerEngine.js';
import {
  processAutomationEvent,
  retryFailedAutomationEvent,
  importCsvBatch,
  runIntegrationSync,
  recordManualMutationAudit,
} from '../domain/automationEngine.js';
import {
  validateSaleInput,
  validateProductInput,
  validateExpenseInput,
  validateDemandInput,
  stampRecordMetadata,
  generateUniqueRecordId,
} from '../domain/recordSchemas.js';
import { readManualStore, writeManualStore } from '../services/manualEntryStore.js';
import { readAutomationStore, writeAutomationStore } from '../services/automationStore.js';
import { publishRealtimeUpdate } from '../services/realtimeBus.js';
import { DEFAULT_BUSINESS_TIMEZONE } from '../utils/dateTime.js';

/**
 * Demo Data Provider (Data Access Layer).
 *
 * Merges predefined deterministic demo fixtures with persistent user-entered
 * manual records in localStorage, keeping origin metadata strictly separated.
 */

export function getMergedDemoCatalog(manualProducts = []) {
  const overrideMap = new Map(manualProducts.map((p) => [p.id, p]));
  const baseMerged = PRODUCT_CATALOG.map((p) =>
    overrideMap.has(p.id) ? { ...p, ...overrideMap.get(p.id) } : { ...p }
  );
  const baseIds = new Set(PRODUCT_CATALOG.map((p) => p.id));
  const userAdded = manualProducts.filter((p) => !baseIds.has(p.id));
  return [...userAdded, ...baseMerged];
}

export function getMergedDemoCustomers(automationState = readAutomationStore()) {
  const deletedSet = new Set(automationState.deletedCustomerIds || []);
  const storedMap = new Map((automationState.customers || []).map((c) => [c.id, c]));
  const baseMerged = DEMO_CUSTOMERS.filter((c) => !deletedSet.has(c.id)).map((c) =>
    storedMap.has(c.id) ? { ...c, ...storedMap.get(c.id) } : { ...c }
  );
  const baseIds = new Set(DEMO_CUSTOMERS.map((c) => c.id));
  const userAdded = (automationState.customers || []).filter(
    (c) => !baseIds.has(c.id) && !deletedSet.has(c.id)
  );
  return [...userAdded, ...baseMerged];
}

export async function fetchDemoDashboard({
  dateRange = '30d',
  comparisonMode = 'prev_period',
  granularity = 'weekly',
  customStart = null,
  customEnd = null,
  liveUsdToInrRate = 84.5,
  signal,
} = {}) {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const manual = readManualStore();
  const automation = readAutomationStore();
  const catalogProducts = getMergedDemoCatalog(manual.products);
  const mergedTransactions = [...manual.sales, ...DEMO_TRANSACTIONS];
  const mergedExpenses = [...manual.expenses, ...DEMO_EXPENSES];
  const mergedDemands = [...manual.demands, ...DEMO_DEMANDS];
  const mergedCustomers = getMergedDemoCustomers(automation);

  const computed = computeAnalyticsFromLedger({
    rawTransactions: mergedTransactions,
    rawExpenses: mergedExpenses,
    catalogProducts,
    dateRange,
    comparisonMode,
    granularity,
    customStart,
    customEnd,
    liveUsdToInrRate,
  });

  const demandAnalytics = computeDemandAnalytics({
    rawDemands: mergedDemands,
    completedSalesTx: computed.completedTransactionsInWindow,
    catalogProducts,
    dateRange,
    comparisonMode,
    customStart,
    customEnd,
  });

  const customerAnalytics = computeCustomerAnalytics({
    rawCustomers: mergedCustomers,
    allNormalizedTransactions: computed.allNormalizedTransactions,
    dateRange,
    comparisonMode,
    customStart,
    customEnd,
  });

  const logs = automation.executionLogs || [];
  const activeIntegrations = automation.integrations.filter((i) => i.enabled && i.status === 'connected').length;
  const automationSummary = {
    totalEventsReceived: logs.length,
    processedEvents: logs.filter((l) => l.status === 'success' || l.status === 'warning').length,
    failedEvents: automation.failedQueue.length,
    pendingEvents: automation.failedQueue.filter((f) => f.retries > 0).length,
    duplicateSkipped: logs.filter((l) => l.status === 'skipped_duplicate').length,
    activeIntegrations,
    disabledIntegrations: automation.integrations.length - activeIntegrations,
    lastSynchronizedAt: automation.lastSynchronizedAt || manual.updatedAt || null,
  };

  return {
    meta: {
      dataMode: 'demo',
      isDemoMode: true,
      isLiveMode: false,
      sourceLabel: 'DEMO MODE',
      calculationOwner: 'frontend-demo-engine',
      datasetLabel: 'Deterministic Demo Ledger + Persistent Manual & Automated Records',
      dateRange,
      comparisonMode,
      granularity,
      lastSynchronizedAt: automationSummary.lastSynchronizedAt,
      windows: computed.windows,
      integrity: {
        ...computed.integrity,
        ...demandAnalytics.integrity,
      },
      manualCounts: {
        sales: manual.sales.length,
        products: manual.products.length,
        expenses: manual.expenses.length,
        demands: manual.demands.length,
        customers: automation.customers.length,
      },
    },
    financialSummary: computed.financialSummary,
    kpis: computed.kpis,
    salesSummary: computed.salesSummary,
    categoryBreakdown: computed.categoryBreakdown,
    products: computed.products,
    growingProducts: computed.growingProducts,
    decliningProducts: computed.decliningProducts,
    cancellationSummary: computed.cancellationSummary,
    insights: computed.insights,
    catalogProducts,
    demandAnalytics,
    customerAnalytics,
    automationSnapshot: {
      summary: automationSummary,
      integrations: automation.integrations,
      rules: automation.rules,
      executionLogs: automation.executionLogs,
      syncHistory: automation.syncHistory,
      failedQueue: automation.failedQueue,
      lowStockAlerts: automation.lowStockAlerts,
    },
    transactionsInWindow: computed.transactionsInWindow,
    allNormalizedTransactions: computed.allNormalizedTransactions,
    allNormalizedExpenses: computed.allNormalizedExpenses,
    allDemands: mergedDemands,
  };
}

export async function fetchDemoTransactionsPage({
  transactionsInWindow,
  dateRange = '30d',
  comparisonMode = 'prev_period',
  customStart = null,
  customEnd = null,
  liveUsdToInrRate = 84.5,
  statusFilter = 'all',
  search = '',
  page = 1,
  pageSize = 8,
} = {}) {
  let sourceTx = transactionsInWindow;
  if (!sourceTx) {
    const bundle = await fetchDemoDashboard({
      dateRange,
      comparisonMode,
      customStart,
      customEnd,
      liveUsdToInrRate,
    });
    sourceTx = bundle.transactionsInWindow;
  }

  return paginateTransactions({
    transactions: sourceTx,
    statusFilter,
    search,
    page,
    pageSize,
  });
}

// ---------- Manual Entry CRUD Operations (Demo Mode Persistent Store) ----------

export async function createDemoSale(input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const catalog = getMergedDemoCatalog(store.products);
  const existingIds = new Set([
    ...store.sales.map((s) => s.id),
    ...DEMO_TRANSACTIONS.map((s) => s.id),
  ]);

  const check = validateSaleInput(input, catalog, existingIds);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid sale entry.');
    err.validationErrors = check.errors;
    throw err;
  }

  const quantity = Number(input.quantity);
  const unitPrice = Number(input.unitPrice);
  const discount = Number(input.discount || 0);
  const tax = Number(input.tax || 0);
  const currency = String(input.currency || 'INR').toUpperCase();
  const status = String(input.status || 'completed').toLowerCase();

  const record = stampRecordMetadata(
    {
      id: String(input.id).trim(),
      productId: check.matchedProduct.id,
      sku: check.matchedProduct.sku,
      productName: String(input.productName || check.matchedProduct.name).trim(),
      category: String(input.category || check.matchedProduct.category).trim(),
      units: quantity,
      quantity,
      unitPrice,
      discount,
      tax,
      amount: check.totalAmount,
      currency,
      recordedFxRate: currency === 'USD' ? Number(input.recordedFxRate || 92.75) : null,
      date: input.date,
      time: input.time,
      paymentMethod: input.paymentMethod,
      status,
      returnAmount: 0,
      customerId: input.customerRef?.trim() || null,
      customerRef: input.customerRef?.trim() || '',
      notes: input.notes?.trim() || '',
      description:
        input.notes?.trim() ||
        `Manual Sale (${input.paymentMethod}) · ${check.matchedProduct.name} (${quantity}u)`,
    },
    { userId, sourceType: 'Manual', timezone: input.timezone || DEFAULT_BUSINESS_TIMEZONE }
  );

  // Decrement stock on manual product record when completed
  let nextProducts = store.products;
  if (status === 'completed') {
    const existingManualProd = store.products.find((p) => p.id === check.matchedProduct.id);
    if (existingManualProd) {
      nextProducts = store.products.map((p) =>
        p.id === check.matchedProduct.id
          ? { ...p, currentStock: Math.max(0, Number(p.currentStock || 0) - quantity) }
          : p
      );
    }
  }

  writeManualStore({
    ...store,
    products: nextProducts,
    sales: [record, ...store.sales],
  });

  recordManualMutationAudit({
    eventType: `sale.${status}`,
    recordId: record.id,
    entityType: 'transaction',
    status,
    message: `Manual sale ${record.id} recorded (${record.productName} × ${quantity})`,
  });

  return record;
}

export async function updateDemoSale(id, input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const target = store.sales.find((s) => s.id === id);
  if (!target) {
    throw new Error('Only manually entered sales records can be edited in Demo Mode.');
  }

  const catalog = getMergedDemoCatalog(store.products);
  const existingIds = new Set([
    ...store.sales.filter((s) => s.id !== id).map((s) => s.id),
    ...DEMO_TRANSACTIONS.map((s) => s.id),
  ]);

  const check = validateSaleInput({ ...target, ...input, id }, catalog, existingIds);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid sale update.');
    err.validationErrors = check.errors;
    throw err;
  }

  const quantity = Number(input.quantity ?? target.units);
  const unitPrice = Number(input.unitPrice ?? target.unitPrice);
  const discount = Number(input.discount ?? target.discount ?? 0);
  const tax = Number(input.tax ?? target.tax ?? 0);
  const currency = String(input.currency || target.currency || 'INR').toUpperCase();
  const status = String(input.status || target.status).toLowerCase();

  const updated = stampRecordMetadata(
    {
      ...target,
      ...input,
      id,
      productId: check.matchedProduct.id,
      sku: check.matchedProduct.sku,
      productName: String(input.productName || check.matchedProduct.name).trim(),
      category: String(input.category || check.matchedProduct.category).trim(),
      units: quantity,
      quantity,
      unitPrice,
      discount,
      tax,
      amount: check.totalAmount,
      currency,
      status,
      customerId: input.customerRef?.trim() || null,
      description:
        input.notes?.trim() ||
        `Manual Sale (${input.paymentMethod || target.paymentMethod}) · ${check.matchedProduct.name} (${quantity}u)`,
    },
    { userId, sourceType: 'Manual', timezone: input.timezone || target.timezone || DEFAULT_BUSINESS_TIMEZONE, isUpdate: true }
  );

  writeManualStore({
    ...store,
    sales: store.sales.map((s) => (s.id === id ? updated : s)),
  });

  recordManualMutationAudit({
    eventType: status === 'refunded' ? 'sale.refunded' : 'sale.updated',
    recordId: updated.id,
    entityType: 'transaction',
    status,
    message: `Sale ${updated.id} updated (status: ${status})`,
  });

  return updated;
}

export async function deleteDemoSale(id) {
  const store = readManualStore();
  const exists = store.sales.some((s) => s.id === id);
  if (!exists) {
    throw new Error('Predefined demo fixture records are read-only; only manual entries can be deleted.');
  }
  writeManualStore({
    ...store,
    sales: store.sales.filter((s) => s.id !== id),
  });

  recordManualMutationAudit({
    eventType: 'sale.deleted',
    recordId: id,
    entityType: 'transaction',
    status: 'deleted',
    message: `Manual sale ${id} removed from ledger`,
  });

  return { deletedId: id };
}

export async function createDemoProduct(input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const catalog = getMergedDemoCatalog(store.products);
  const check = validateProductInput(input, catalog, null);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid product entry.');
    err.validationErrors = check.errors;
    throw err;
  }

  const sku = String(input.sku).trim().toUpperCase();
  const unitSellingPrice = Number(input.unitSellingPrice);
  const record = stampRecordMetadata(
    {
      id: input.id?.trim() || `sku-man-${Date.now()}`,
      sku,
      name: String(input.name).trim(),
      category: String(input.category).trim(),
      description: String(input.description || '').trim(),
      unitPurchaseCost: Number(input.unitPurchaseCost),
      unitSellingPrice,
      inrUnitPrice: unitSellingPrice,
      usdUnitPrice: Number((unitSellingPrice / 85).toFixed(2)),
      currentStock: Number(input.currentStock),
      minStockThreshold: Number(input.minStockThreshold),
      launchDate: input.launchDate,
      date: input.launchDate,
      status: String(input.status || 'active').toLowerCase(),
    },
    { userId, sourceType: 'Manual' }
  );

  writeManualStore({
    ...store,
    products: [record, ...store.products],
  });
  return record;
}

export async function updateDemoProduct(id, input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const catalog = getMergedDemoCatalog(store.products);
  const existing = catalog.find((p) => p.id === id);
  if (!existing) {
    throw new Error('Product record not found.');
  }

  const mergedInput = { ...existing, ...input };
  const check = validateProductInput(mergedInput, catalog, id);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid product update.');
    err.validationErrors = check.errors;
    throw err;
  }

  const unitSellingPrice = Number(mergedInput.unitSellingPrice);
  const updated = stampRecordMetadata(
    {
      ...existing,
      ...mergedInput,
      id,
      sku: String(mergedInput.sku).trim().toUpperCase(),
      name: String(mergedInput.name).trim(),
      category: String(mergedInput.category).trim(),
      unitPurchaseCost: Number(mergedInput.unitPurchaseCost),
      unitSellingPrice,
      inrUnitPrice: unitSellingPrice,
      currentStock: Number(mergedInput.currentStock),
      minStockThreshold: Number(mergedInput.minStockThreshold),
      status: String(mergedInput.status || 'active').toLowerCase(),
      date: mergedInput.launchDate,
    },
    {
      userId,
      sourceType: existing.recordOrigin === 'demo' ? 'Manual Override' : 'Manual',
      isUpdate: true,
    }
  );

  const existsInManual = store.products.some((p) => p.id === id);
  const nextProducts = existsInManual
    ? store.products.map((p) => (p.id === id ? updated : p))
    : [updated, ...store.products];

  writeManualStore({
    ...store,
    products: nextProducts,
  });
  return updated;
}

export async function createDemoExpense(input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const existingIds = new Set([
    ...store.expenses.map((e) => e.id),
    ...DEMO_EXPENSES.map((e) => e.id),
  ]);
  const check = validateExpenseInput(input, existingIds);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid expense entry.');
    err.validationErrors = check.errors;
    throw err;
  }

  const currency = String(input.currency || 'INR').toUpperCase();
  const record = stampRecordMetadata(
    {
      id: String(input.id).trim(),
      category: String(input.category).trim(),
      description: String(input.description).trim(),
      amount: Number(input.amount),
      currency,
      recordedFxRate: currency === 'USD' ? Number(input.recordedFxRate || 92.75) : null,
      paymentMethod: input.paymentMethod,
      date: input.date,
      time: input.time,
      status: String(input.status || 'posted').toLowerCase(),
      notes: String(input.notes || '').trim(),
    },
    { userId, sourceType: 'Manual', timezone: input.timezone || DEFAULT_BUSINESS_TIMEZONE }
  );

  writeManualStore({
    ...store,
    expenses: [record, ...store.expenses],
  });
  return record;
}

export async function updateDemoExpense(id, input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const target = store.expenses.find((e) => e.id === id);
  if (!target) {
    throw new Error('Only manually entered expense records can be edited in Demo Mode.');
  }

  const existingIds = new Set([
    ...store.expenses.filter((e) => e.id !== id).map((e) => e.id),
    ...DEMO_EXPENSES.map((e) => e.id),
  ]);
  const merged = { ...target, ...input, id };
  const check = validateExpenseInput(merged, existingIds);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid expense update.');
    err.validationErrors = check.errors;
    throw err;
  }

  const updated = stampRecordMetadata(
    {
      ...merged,
      amount: Number(merged.amount),
      currency: String(merged.currency || 'INR').toUpperCase(),
      status: String(merged.status || 'posted').toLowerCase(),
    },
    { userId, sourceType: 'Manual', timezone: merged.timezone || DEFAULT_BUSINESS_TIMEZONE, isUpdate: true }
  );

  writeManualStore({
    ...store,
    expenses: store.expenses.map((e) => (e.id === id ? updated : e)),
  });
  return updated;
}

export async function deleteDemoExpense(id) {
  const store = readManualStore();
  if (!store.expenses.some((e) => e.id === id)) {
    throw new Error('Predefined demo fixture records are read-only; only manual entries can be deleted.');
  }
  writeManualStore({
    ...store,
    expenses: store.expenses.filter((e) => e.id !== id),
  });

  recordManualMutationAudit({
    eventType: 'expense.deleted',
    recordId: id,
    entityType: 'expense',
    status: 'deleted',
    message: `Manual expense ${id} removed from ledger`,
  });

  return { deletedId: id };
}

export async function createDemoDemand(input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const catalog = getMergedDemoCatalog(store.products);
  const existingIds = new Set([
    ...store.demands.map((d) => d.id),
    ...DEMO_DEMANDS.map((d) => d.id),
  ]);

  const check = validateDemandInput(input, catalog, existingIds);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid demand entry.');
    err.validationErrors = check.errors;
    throw err;
  }

  const record = stampRecordMetadata(
    {
      id: String(input.id).trim(),
      productId: check.matchedProduct.id,
      sku: check.matchedProduct.sku,
      productName: check.matchedProduct.name,
      category: check.matchedProduct.category,
      date: input.date,
      time: input.time,
      quantityRequested: Number(input.quantityRequested),
      quantityFulfilled: Number(input.quantityFulfilled || 0),
      quantityUnfulfilled: check.quantityUnfulfilled,
      demandSource: input.demandSource,
      inquiryCount: Number(input.inquiryCount || 0),
      demandStatus: String(input.demandStatus || 'pending').toLowerCase(),
      notes: String(input.notes || '').trim(),
    },
    { userId, sourceType: 'Manual', timezone: input.timezone || DEFAULT_BUSINESS_TIMEZONE }
  );

  writeManualStore({
    ...store,
    demands: [record, ...store.demands],
  });

  recordManualMutationAudit({
    eventType: 'demand.recorded',
    recordId: record.id,
    entityType: 'demand',
    status: record.demandStatus,
    message: `Manual demand ${record.id} recorded (${record.productName} · ${record.quantityRequested} req)`,
  });

  return record;
}

export async function updateDemoDemand(id, input, { userId = 'guest-workspace' } = {}) {
  const store = readManualStore();
  const target = store.demands.find((d) => d.id === id);
  if (!target) {
    throw new Error('Only manually entered demand records can be edited in Demo Mode.');
  }

  const catalog = getMergedDemoCatalog(store.products);
  const existingIds = new Set([
    ...store.demands.filter((d) => d.id !== id).map((d) => d.id),
    ...DEMO_DEMANDS.map((d) => d.id),
  ]);
  const merged = { ...target, ...input, id };
  const check = validateDemandInput(merged, catalog, existingIds);
  if (!check.isValid) {
    const err = new Error(Object.values(check.errors)[0] || 'Invalid demand update.');
    err.validationErrors = check.errors;
    throw err;
  }

  const updated = stampRecordMetadata(
    {
      ...merged,
      productId: check.matchedProduct.id,
      sku: check.matchedProduct.sku,
      productName: check.matchedProduct.name,
      category: check.matchedProduct.category,
      quantityRequested: Number(merged.quantityRequested),
      quantityFulfilled: Number(merged.quantityFulfilled || 0),
      quantityUnfulfilled: check.quantityUnfulfilled,
      inquiryCount: Number(merged.inquiryCount || 0),
      demandStatus: String(merged.demandStatus || 'pending').toLowerCase(),
    },
    { userId, sourceType: 'Manual', timezone: merged.timezone || DEFAULT_BUSINESS_TIMEZONE, isUpdate: true }
  );

  writeManualStore({
    ...store,
    demands: store.demands.map((d) => (d.id === id ? updated : d)),
  });
  return updated;
}

export async function deleteDemoDemand(id) {
  const store = readManualStore();
  if (!store.demands.some((d) => d.id === id)) {
    throw new Error('Predefined demo fixture records are read-only; only manual entries can be deleted.');
  }
  writeManualStore({
    ...store,
    demands: store.demands.filter((d) => d.id !== id),
  });

  recordManualMutationAudit({
    eventType: 'demand.deleted',
    recordId: id,
    entityType: 'demand',
    status: 'deleted',
    message: `Manual demand ${id} removed`,
  });

  return { deletedId: id };
}

// ---------- Customer CRM & Automation Center Operations (Demo Mode) ----------

export async function upsertDemoCustomer(input) {
  const name = String(input.name || '').trim();
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);

  if (!name) {
    throw new Error('Customer name is required.');
  }
  if (!email && !phone) {
    throw new Error('Provide a verified email address or phone number.');
  }

  const state = readAutomationStore();
  const existing = getMergedDemoCustomers(state);
  const { match } = findCustomerByVerifiedIdentifier(existing, {
    customerId: input.id,
    email,
    phone,
  });

  const nowIso = new Date().toISOString();
  const todayYmd = nowIso.slice(0, 10);

  if (match && !input.id) {
    throw new Error(
      `Customer with verified identifier (${email || phone}) already exists as ${match.id}.`
    );
  }

  const customerRecord = {
    id: match?.id || input.id || generateUniqueRecordId('CUST'),
    name,
    email,
    phone,
    registrationDate: match?.registrationDate || input.registrationDate || todayYmd,
    acquisitionSource: input.acquisitionSource || match?.acquisitionSource || 'Manual CRM Entry',
    consentGranted: input.consentGranted !== undefined ? Boolean(input.consentGranted) : true,
    consentRecordedAt: match?.consentRecordedAt || nowIso,
    lastActivityDate: match?.lastActivityDate || todayYmd,
    status: input.status || match?.status || 'active',
    sourceType: match?.sourceType || 'Manual',
    recordOrigin: match?.recordOrigin || 'manual',
    createdAt: match?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  state.customers = [
    customerRecord,
    ...state.customers.filter((c) => c.id !== customerRecord.id),
  ];
  state.lastSynchronizedAt = nowIso;
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: 'customer.upserted', recordId: customerRecord.id });
  return customerRecord;
}

export async function deleteOrAnonymizeDemoCustomer(customerId, { mode = 'anonymize' } = {}) {
  const state = readAutomationStore();
  const allCustomers = getMergedDemoCustomers(state);
  const target = allCustomers.find((c) => c.id === customerId);
  if (!target) {
    throw new Error('Customer record not found.');
  }

  const nowIso = new Date().toISOString();
  if (mode === 'delete') {
    state.customers = state.customers.filter((c) => c.id !== customerId);
    state.deletedCustomerIds = Array.from(new Set([...(state.deletedCustomerIds || []), customerId]));
  } else {
    // Privacy erasure preserving referential financial ledger integrity
    const anonymized = {
      ...target,
      name: `Anonymized Customer (${customerId})`,
      email: '',
      phone: '',
      consentGranted: false,
      status: 'anonymized',
      updatedAt: nowIso,
    };
    state.customers = [anonymized, ...state.customers.filter((c) => c.id !== customerId)];
    state.anonymizedCustomerIds = Array.from(
      new Set([...(state.anonymizedCustomerIds || []), customerId])
    );
  }

  state.lastSynchronizedAt = nowIso;
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: 'customer.privacy_updated', recordId: customerId, mode });
  return { customerId, mode };
}

export async function configureDemoIntegration(integrationId, config = {}) {
  const state = readAutomationStore();
  const target = state.integrations.find((i) => i.id === integrationId);
  if (!target) throw new Error('Integration not found.');

  const endpoint = String(config.endpointHint ?? target.endpointHint ?? '').trim();
  const syncFrequency = String(config.syncFrequency || target.syncFrequency || 'Every 15 min');
  if (!endpoint) {
    throw new Error('Provide a valid endpoint URL, workspace identifier, or webhook path.');
  }

  const nowIso = new Date().toISOString();
  state.integrations = state.integrations.map((i) =>
    i.id === integrationId
      ? {
          ...i,
          endpointHint: endpoint,
          syncFrequency,
          authLabel: String(config.authLabel || 'Workspace OAuth / HMAC Verified'),
          enabled: config.enableNow !== false,
          status: config.enableNow !== false ? 'connected' : 'configured',
          configuredAt: nowIso,
          lastError: null,
        }
      : i
  );
  state.lastSynchronizedAt = nowIso;
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: 'integration.configured', integrationId });
  return state.integrations.find((i) => i.id === integrationId);
}

export async function toggleDemoIntegration(integrationId, enabled) {
  const state = readAutomationStore();
  const target = state.integrations.find((i) => i.id === integrationId);
  if (!target) throw new Error('Integration not found.');

  if (enabled && target.status === 'disconnected' && !target.configuredAt) {
    throw new Error('Configure and verify this integration before enabling automatic sync.');
  }

  state.integrations = state.integrations.map((i) =>
    i.id === integrationId
      ? {
          ...i,
          enabled: Boolean(enabled),
          status: Boolean(enabled) ? 'connected' : 'disabled',
        }
      : i
  );
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: 'integration.toggled', integrationId, enabled: Boolean(enabled) });
  return state.integrations.find((i) => i.id === integrationId);
}

export async function triggerDemoIntegrationSync(integrationId) {
  return runIntegrationSync(integrationId, {
    baseCatalog: PRODUCT_CATALOG,
    existingBaseTransactions: DEMO_TRANSACTIONS,
  });
}

export async function toggleDemoAutomationRule(ruleId, enabled) {
  const state = readAutomationStore();
  state.rules = state.rules.map((r) =>
    r.id === ruleId
      ? {
          ...r,
          enabled: Boolean(enabled),
          executionStatus: Boolean(enabled) ? r.executionStatus : 'paused',
        }
      : r
  );
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: 'rule.toggled', ruleId, enabled: Boolean(enabled) });
  return state.rules.find((r) => r.id === ruleId);
}

export async function simulateDemoAutomationEvent(event) {
  return processAutomationEvent(event, {
    baseCatalog: PRODUCT_CATALOG,
    existingBaseTransactions: DEMO_TRANSACTIONS,
  });
}

export async function importDemoCsvBatch(csvText) {
  return importCsvBatch(csvText, {
    baseCatalog: PRODUCT_CATALOG,
    existingBaseTransactions: DEMO_TRANSACTIONS,
  });
}

export async function retryDemoFailedEvent(failedId) {
  return retryFailedAutomationEvent(failedId, {
    baseCatalog: PRODUCT_CATALOG,
    existingBaseTransactions: DEMO_TRANSACTIONS,
  });
}
