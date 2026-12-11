import { DEMO_CUSTOMERS } from '../data/demoCustomers.js';
import {
  findCustomerByVerifiedIdentifier,
  normalizeEmail,
  normalizePhone,
} from './customerEngine.js';
import {
  computeSaleTotal,
  validateSaleInput,
  validateDemandInput,
  stampRecordMetadata,
  generateUniqueRecordId,
} from './recordSchemas.js';
import { readManualStore, writeManualStore } from '../services/manualEntryStore.js';
import { readAutomationStore, writeAutomationStore } from '../services/automationStore.js';
import { publishRealtimeUpdate } from '../services/realtimeBus.js';
import { getCurrentLocalDateAndTime, DEFAULT_BUSINESS_TIMEZONE } from '../utils/dateTime.js';

/**
 * Reliable Idempotent Automation Engine.
 *
 * Processes incoming customer registrations, checkout/purchase events,
 * refunds, demand signals (wishlist, cart, inquiry, unfulfilled), and CSV imports.
 * Enforces unique event IDs, once-per-(rule, event) execution, explicit
 * failed-event queueing with retry, and real-time reactive graph updates.
 */

function mergeCatalogForEngine(manualProducts = [], baseCatalog = []) {
  const overrideMap = new Map(manualProducts.map((p) => [p.id, p]));
  const mergedBase = baseCatalog.map((p) =>
    overrideMap.has(p.id) ? { ...p, ...overrideMap.get(p.id) } : { ...p }
  );
  const baseIds = new Set(baseCatalog.map((p) => p.id));
  const extra = manualProducts.filter((p) => !baseIds.has(p.id));
  return [...extra, ...mergedBase];
}

function getMergedCustomersForEngine(automationState) {
  const deletedSet = new Set(automationState.deletedCustomerIds || []);
  const storedMap = new Map((automationState.customers || []).map((c) => [c.id, c]));
  const mergedBase = DEMO_CUSTOMERS.filter((c) => !deletedSet.has(c.id)).map((c) =>
    storedMap.has(c.id) ? { ...c, ...storedMap.get(c.id) } : { ...c }
  );
  const baseIds = new Set(DEMO_CUSTOMERS.map((c) => c.id));
  const userAdded = (automationState.customers || []).filter(
    (c) => !baseIds.has(c.id) && !deletedSet.has(c.id)
  );
  return [...userAdded, ...mergedBase];
}

function createLogEntry({
  eventId,
  eventType,
  integrationId,
  integrationName,
  ruleId = null,
  ruleName = null,
  status,
  message,
  errorDetail = null,
  recordId = null,
  entityType = null,
  timestamp = new Date().toISOString(),
}) {
  return {
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    eventId,
    eventType,
    integrationId,
    integrationName,
    ruleId,
    ruleName,
    status,
    message,
    errorDetail,
    recordId,
    entityType,
    timestamp,
  };
}

function triggerRuleOnce(state, ruleId, eventId, status, message, nowIso) {
  const dedupeKey = `rule:${ruleId}::evt:${eventId}`;
  if (state.processedEventKeys.includes(dedupeKey)) {
    return false;
  }
  const targetRule = state.rules.find((r) => r.id === ruleId);
  if (!targetRule || !targetRule.enabled) {
    return false;
  }

  state.processedEventKeys = [...state.processedEventKeys, dedupeKey];
  state.rules = state.rules.map((r) => {
    if (r.id !== ruleId) return r;
    return {
      ...r,
      executionStatus: status === 'failed' ? 'error' : 'success',
      lastExecutedAt: nowIso,
      successCount: status === 'failed' ? r.successCount : (r.successCount || 0) + 1,
      failureCount: status === 'failed' ? (r.failureCount || 0) + 1 : r.failureCount || 0,
      lastMessage: message,
    };
  });
  return true;
}

function ensureCustomerRecord({
  state,
  payload,
  integrationName,
  sourceType,
  nowDate,
  nowIso,
}) {
  const existingCustomers = getMergedCustomersForEngine(state);
  const email = normalizeEmail(payload.customerEmail || payload.email);
  const phone = normalizePhone(payload.customerPhone || payload.phone);
  const customerId = String(payload.customerId || '').trim();

  if (!email && !phone && !customerId) {
    return { customer: null, isNew: false, matchedBy: null };
  }

  const found = findCustomerByVerifiedIdentifier(existingCustomers, {
    customerId,
    email,
    phone,
  });

  if (found.match) {
    const updatedCustomer = {
      ...found.match,
      lastActivityDate: payload.date || nowDate,
      consentGranted:
        payload.consentGranted !== undefined
          ? Boolean(payload.consentGranted)
          : found.match.consentGranted,
      status: 'active',
      updatedAt: nowIso,
    };
    const withoutOld = state.customers.filter((c) => c.id !== updatedCustomer.id);
    state.customers = [updatedCustomer, ...withoutOld];
    return { customer: updatedCustomer, isNew: false, matchedBy: found.matchedBy };
  }

  const newCustomer = {
    id: customerId || generateUniqueRecordId('CUST'),
    name: String(payload.customerName || payload.name || 'Verified Customer').trim(),
    email,
    phone,
    registrationDate: payload.date || nowDate,
    acquisitionSource: integrationName || payload.acquisitionSource || 'Automation',
    consentGranted: payload.consentGranted !== false,
    consentRecordedAt: nowIso,
    lastActivityDate: payload.date || nowDate,
    status: 'active',
    sourceType: sourceType || 'Automation',
    recordOrigin: 'automated',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  state.customers = [newCustomer, ...state.customers];
  return { customer: newCustomer, isNew: true, matchedBy: null };
}

/**
 * Process an automated event idempotently across CRM, Ledger, Inventory & Demand.
 */
export function processAutomationEvent(
  event,
  { baseCatalog = [], existingBaseTransactions = [] } = {}
) {
  const nowIso = new Date().toISOString();
  const { date: defaultDate, time: defaultTime } = getCurrentLocalDateAndTime(
    DEFAULT_BUSINESS_TIMEZONE
  );

  const eventId = String(event?.eventId || generateUniqueRecordId('EVT')).trim();
  const eventType = String(event?.eventType || '').trim();
  const integrationId = String(event?.integrationId || 'int-webhooks').trim();
  const integrationName = String(event?.integrationName || 'Automation Pipeline').trim();
  const payload = event?.payload || {};

  let manual = readManualStore();
  let state = readAutomationStore();

  // 1. Strict Event-Level Idempotency Check
  const eventKey = `evt:${eventId}`;
  const externalTxKey = payload.id ? `tx:${String(payload.id).trim()}` : null;
  if (
    state.processedEventKeys.includes(eventKey) ||
    (externalTxKey && state.processedEventKeys.includes(externalTxKey))
  ) {
    const dupLog = createLogEntry({
      eventId,
      eventType,
      integrationId,
      integrationName,
      status: 'skipped_duplicate',
      message: `Duplicate event "${eventId}" ignored via idempotency guard.`,
      timestamp: nowIso,
    });
    state.executionLogs = [dupLog, ...state.executionLogs];
    writeAutomationStore(state);
    return { ok: true, duplicate: true, status: 'skipped_duplicate', eventId };
  }

  // Helper to record failed event into retry queue without dropping data
  const failAndQueue = (reasonMessage, errorDetail) => {
    const failLog = createLogEntry({
      eventId,
      eventType,
      integrationId,
      integrationName,
      status: 'failed',
      message: reasonMessage,
      errorDetail,
      timestamp: nowIso,
    });
    const existingFailedIdx = state.failedQueue.findIndex((f) => f.eventId === eventId);
    const failedEntry = {
      id: existingFailedIdx >= 0 ? state.failedQueue[existingFailedIdx].id : `FAIL-${eventId}`,
      eventId,
      eventType,
      integrationId,
      integrationName,
      event: { ...event, eventId, simulateFailure: false },
      errorMessage: errorDetail || reasonMessage,
      failedAt: nowIso,
      retries:
        existingFailedIdx >= 0 ? (state.failedQueue[existingFailedIdx].retries || 0) + 1 : 0,
    };

    if (existingFailedIdx >= 0) {
      state.failedQueue[existingFailedIdx] = failedEntry;
    } else {
      state.failedQueue = [failedEntry, ...state.failedQueue];
    }

    state.integrations = state.integrations.map((intg) =>
      intg.id === integrationId
        ? { ...intg, lastError: reasonMessage, status: intg.enabled ? 'error' : intg.status }
        : intg
    );
    state.executionLogs = [failLog, ...state.executionLogs];
    writeAutomationStore(state);
    publishRealtimeUpdate({ type: 'automation.failed', eventId, integrationId });
    return { ok: false, status: 'failed', eventId, error: reasonMessage, failedEntry };
  };

  if (event?.simulateFailure) {
    return failAndQueue(
      `Temporary delivery error from ${integrationName}. Queued for automatic retry.`,
      'Simulated HTTP 503 upstream timeout; payload preserved safely in retry queue.'
    );
  }

  const catalogProducts = mergeCatalogForEngine(manual.products, baseCatalog);

  // 2. Customer Registration / Inquiry Event
  if (eventType === 'customer.registered') {
    const email = normalizeEmail(payload.email || payload.customerEmail);
    const phone = normalizePhone(payload.phone || payload.customerPhone);
    if (!payload.name && !payload.customerName) {
      return failAndQueue('Customer registration missing customer name.', 'Validation error: name required');
    }
    if (!email && !phone) {
      return failAndQueue(
        'Customer registration missing verified identifier (email or phone).',
        'Validation error: verified identifier required'
      );
    }

    const { customer, isNew } = ensureCustomerRecord({
      state,
      payload,
      integrationName,
      sourceType: event.sourceType || 'Automation',
      nowDate: payload.date || defaultDate,
      nowIso,
    });

    const ruleRan = triggerRuleOnce(
      state,
      'rule-customer-register',
      eventId,
      'success',
      `${isNew ? 'Created' : 'Verified existing'} customer ${customer.id}`,
      nowIso
    );

    state.processedEventKeys = [...state.processedEventKeys, eventKey];
    state.lastSynchronizedAt = nowIso;
    state.integrations = state.integrations.map((intg) =>
      intg.id === integrationId
        ? {
            ...intg,
            lastSyncAt: nowIso,
            recordsImported: (intg.recordsImported || 0) + 1,
            lastError: null,
            status: intg.enabled ? 'connected' : intg.status,
          }
        : intg
    );

    state.executionLogs = [
      createLogEntry({
        eventId,
        eventType,
        integrationId,
        integrationName,
        ruleId: ruleRan ? 'rule-customer-register' : null,
        ruleName: ruleRan ? 'Auto-Create Customer Profile' : null,
        status: 'success',
        message: `${isNew ? 'Registered new customer' : 'Matched returning customer'} (${customer.id}).`,
        recordId: customer.id,
        entityType: 'customer',
        timestamp: nowIso,
      }),
      ...state.executionLogs,
    ];

    writeAutomationStore(state);
    publishRealtimeUpdate({ type: 'customer.updated', recordId: customer.id, eventId });
    return { ok: true, status: 'success', eventId, customer, isNew };
  }

  // 3. Sales / Checkout / Refund Events
  if (eventType.startsWith('sale.')) {
    const hasExplicitProductRef = Boolean(payload.productId || payload.sku || payload.productName);
    const matchedProduct = hasExplicitProductRef
      ? catalogProducts.find(
          (p) =>
            p.id === payload.productId ||
            (payload.sku && p.sku.toLowerCase() === String(payload.sku).toLowerCase()) ||
            (payload.productName &&
              p.name.toLowerCase() === String(payload.productName).toLowerCase())
        )
      : catalogProducts[0];

    const txDate = String(payload.date || defaultDate).trim();
    const txTime = String(payload.time || defaultTime).trim();
    const txId = String(payload.id || generateUniqueRecordId('TXN-AUTO')).trim();
    const status = String(
      payload.status || eventType.replace('sale.', '') || 'completed'
    ).toLowerCase();
    const quantity = Number(payload.quantity ?? 1);
    const unitPrice = Number(
      payload.unitPrice ?? matchedProduct?.inrUnitPrice ?? matchedProduct?.unitSellingPrice ?? 0
    );
    const discount = Number(payload.discount ?? 0);
    const tax = Number(payload.tax ?? 0);
    const currency = String(payload.currency || 'INR').toUpperCase();
    const paymentMethod = String(payload.paymentMethod || 'UPI').trim();
    const totalAmount = computeSaleTotal({ quantity, unitPrice, discount, tax });

    const existingIds = new Set([
      ...existingBaseTransactions.map((t) => t.id),
      ...manual.sales.map((s) => s.id),
    ]);

    const { isValid, errors } = validateSaleInput(
      {
        id: txId,
        productId: matchedProduct?.id || '',
        sku: matchedProduct?.sku || payload.sku || '',
        productName: matchedProduct?.name || payload.productName || '',
        category: matchedProduct?.category || payload.category || '',
        quantity,
        unitPrice,
        discount,
        tax,
        currency,
        paymentMethod,
        status: status === 'refunded' ? 'refunded' : status,
        date: txDate,
        time: txTime,
      },
      catalogProducts,
      existingIds
    );

    if (!isValid) {
      return failAndQueue(
        `Sale payload rejected for "${txId}": ${Object.values(errors).join(' ')}`,
        JSON.stringify(errors)
      );
    }

    // Identify or create customer via verified identifier (email/phone/customerId)
    const { customer, isNew: isNewCustomer } = ensureCustomerRecord({
      state,
      payload: { ...payload, date: txDate },
      integrationName,
      sourceType: event.sourceType || 'Automation',
      nowDate: txDate,
      nowIso,
    });

    if (customer && isNewCustomer) {
      triggerRuleOnce(
        state,
        'rule-customer-register',
        eventId,
        'success',
        `Created customer ${customer.id} from checkout`,
        nowIso
      );
    }

    const stampedTx = stampRecordMetadata(
      {
        id: txId,
        date: txDate,
        time: txTime,
        productId: matchedProduct.id,
        sku: matchedProduct.sku,
        productName: matchedProduct.name,
        category: matchedProduct.category,
        units: quantity,
        quantity,
        unitPrice,
        discount,
        tax,
        amount: totalAmount,
        returnAmount: status === 'refunded' ? totalAmount : 0,
        currency,
        recordedFxRate: currency === 'USD' ? Number(payload.recordedFxRate || 84.5) : 1,
        status: status === 'refunded' ? 'refunded' : status,
        paymentMethod,
        region: payload.region || 'Mumbai',
        customerId: customer?.id || payload.customerRef || 'WALK-IN',
        customerRef: customer?.id || payload.customerRef || '',
        customerEmail: customer?.email || payload.customerEmail || '',
        integrationId,
        externalEventId: eventId,
        recordOrigin: 'automated',
        notes: payload.notes || `Ingested via ${integrationName}`,
      },
      {
        sourceType: event.sourceType || 'Automation',
        timezone: payload.timezone || DEFAULT_BUSINESS_TIMEZONE,
      }
    );

    manual = {
      ...manual,
      sales: [stampedTx, ...manual.sales],
    };

    const logs = [];
    if (
      triggerRuleOnce(
        state,
        'rule-sale-record',
        eventId,
        'success',
        `Recorded ${stampedTx.status} sale ${stampedTx.id}`,
        nowIso
      )
    ) {
      logs.push(
        createLogEntry({
          eventId,
          eventType,
          integrationId,
          integrationName,
          ruleId: 'rule-sale-record',
          ruleName: 'Record Incoming Sale & Revenue',
          status: 'success',
          message: `Recorded ${stampedTx.status} transaction ${stampedTx.id} (${stampedTx.productName} × ${quantity}).`,
          recordId: stampedTx.id,
          entityType: 'transaction',
          timestamp: nowIso,
        })
      );
    }

    if (stampedTx.status === 'completed') {
      if (customer && !isNewCustomer) {
        triggerRuleOnce(
          state,
          'rule-returning-customer',
          eventId,
          'success',
          `Updated returning customer ${customer.id}`,
          nowIso
        );
      }

      const invRule = state.rules.find((r) => r.id === 'rule-inventory-deduct');
      if (invRule?.enabled && matchedProduct) {
        const nextStock = Math.max(0, Number(matchedProduct.currentStock || 0) - quantity);
        const updatedProduct = {
          ...matchedProduct,
          currentStock: nextStock,
          updatedAt: nowIso,
        };
        const restProducts = manual.products.filter((p) => p.id !== updatedProduct.id);
        manual = { ...manual, products: [updatedProduct, ...restProducts] };
        triggerRuleOnce(
          state,
          'rule-inventory-deduct',
          eventId,
          'success',
          `Stock ${matchedProduct.sku}: ${matchedProduct.currentStock} -> ${nextStock}`,
          nowIso
        );

        const minThreshold = Number(updatedProduct.minStockThreshold ?? 10);
        if (nextStock <= minThreshold) {
          const alertObj = {
            id: `ALERT-${updatedProduct.id}-${Date.now()}`,
            productId: updatedProduct.id,
            sku: updatedProduct.sku,
            productName: updatedProduct.name,
            currentStock: nextStock,
            minStockThreshold: minThreshold,
            triggeredAt: nowIso,
            resolved: false,
          };
          state.lowStockAlerts = [
            alertObj,
            ...state.lowStockAlerts.filter((a) => a.productId !== updatedProduct.id),
          ];
          triggerRuleOnce(
            state,
            'rule-low-stock-alert',
            eventId,
            'success',
            `Low-stock alert: ${updatedProduct.sku} (${nextStock} left <= ${minThreshold})`,
            nowIso
          );
          logs.push(
            createLogEntry({
              eventId,
              eventType: 'inventory.low_stock',
              integrationId,
              integrationName,
              ruleId: 'rule-low-stock-alert',
              ruleName: 'Low-Stock Threshold Alert',
              status: 'warning',
              message: `Low stock alert raised for ${updatedProduct.name} (${nextStock} units left; threshold ${minThreshold}).`,
              recordId: updatedProduct.id,
              entityType: 'product',
              timestamp: nowIso,
            })
          );
        }
      }
    } else if (stampedTx.status === 'refunded' || stampedTx.status === 'cancelled') {
      triggerRuleOnce(
        state,
        'rule-refund-adjust',
        eventId,
        'success',
        `Excluded ${stampedTx.status} tx ${stampedTx.id} from recognized revenue`,
        nowIso
      );
    }

    triggerRuleOnce(
      state,
      'rule-realtime-refresh',
      eventId,
      'success',
      `Broadcasted update for ${stampedTx.id}`,
      nowIso
    );

    writeManualStore(manual);

    state.processedEventKeys = [
      ...state.processedEventKeys,
      eventKey,
      ...(externalTxKey ? [externalTxKey] : []),
    ];
    state.lastSynchronizedAt = nowIso;
    state.integrations = state.integrations.map((intg) =>
      intg.id === integrationId
        ? {
            ...intg,
            lastSyncAt: nowIso,
            recordsImported: (intg.recordsImported || 0) + 1,
            lastError: null,
            status: intg.enabled ? 'connected' : intg.status,
          }
        : intg
    );
    state.executionLogs = [...logs, ...state.executionLogs];
    writeAutomationStore(state);
    publishRealtimeUpdate({ type: 'sale.ingested', recordId: stampedTx.id, eventId });
    return { ok: true, status: 'success', eventId, transaction: stampedTx, customer };
  }

  // 4. Product Demand / Intent Event (Wishlist, Cart Add, Inquiry, Unfulfilled)
  if (eventType.startsWith('demand.')) {
    const hasExplicitProductRef = Boolean(payload.productId || payload.sku || payload.productName);
    const matchedProduct = hasExplicitProductRef
      ? catalogProducts.find(
          (p) =>
            p.id === payload.productId ||
            (payload.sku && p.sku.toLowerCase() === String(payload.sku).toLowerCase()) ||
            (payload.productName &&
              p.name.toLowerCase() === String(payload.productName).toLowerCase())
        )
      : catalogProducts[0];

    const demandId = String(payload.id || generateUniqueRecordId('DMD-AUTO')).trim();
    const demandDate = String(payload.date || defaultDate).trim();
    const demandTime = String(payload.time || defaultTime).trim();
    const intentSubtype = eventType.replace('demand.', '');
    const qtyRequested = Number(payload.quantityRequested ?? 1);
    const qtyFulfilled = Number(payload.quantityFulfilled ?? 0);
    const demandSource = String(payload.demandSource || payload.source || 'Website').trim();
    const demandStatus = String(
      payload.demandStatus ||
        (intentSubtype === 'unfulfilled'
          ? 'unfulfilled'
          : qtyFulfilled >= qtyRequested
            ? 'fulfilled'
            : qtyFulfilled > 0
              ? 'partial'
              : 'pending')
    ).toLowerCase();

    const existingDemandIds = new Set(manual.demands.map((d) => d.id));
    const { isValid, errors } = validateDemandInput(
      {
        id: demandId,
        productId: matchedProduct?.id || '',
        sku: matchedProduct?.sku || payload.sku || '',
        date: demandDate,
        time: demandTime,
        quantityRequested: qtyRequested,
        quantityFulfilled: qtyFulfilled,
        inquiryCount: Number(payload.inquiryCount ?? 1),
        demandSource,
        demandStatus,
      },
      catalogProducts,
      existingDemandIds
    );

    if (!isValid) {
      return failAndQueue(
        `Demand payload rejected: ${Object.values(errors).join(' ')}`,
        JSON.stringify(errors)
      );
    }

    const intentType =
      payload.intentType ||
      (intentSubtype === 'wishlist' || intentSubtype === 'cart_add'
        ? intentSubtype
        : intentSubtype === 'unfulfilled'
          ? 'unfulfilled'
          : 'inquiry');

    const demandRecord = stampRecordMetadata(
      {
        id: demandId,
        productId: matchedProduct.id,
        sku: matchedProduct.sku,
        productName: matchedProduct.name,
        category: matchedProduct.category,
        date: demandDate,
        time: demandTime,
        quantityRequested: qtyRequested,
        quantityFulfilled: qtyFulfilled,
        quantityUnfulfilled: Math.max(0, qtyRequested - qtyFulfilled),
        demandSource,
        demandType: intentType,
        intentType,
        inquiryCount: Number(payload.inquiryCount ?? 1),
        demandStatus,
        recordOrigin: 'automated',
        notes: payload.notes || `Captured via ${integrationName}`,
      },
      {
        sourceType: event.sourceType || 'Automation',
        timezone: payload.timezone || DEFAULT_BUSINESS_TIMEZONE,
      }
    );

    manual = {
      ...manual,
      demands: [demandRecord, ...manual.demands],
    };
    writeManualStore(manual);

    triggerRuleOnce(
      state,
      'rule-demand-capture',
      eventId,
      'success',
      `Captured ${demandRecord.intentType} demand (${qtyRequested} units) for ${matchedProduct.sku}`,
      nowIso
    );
    triggerRuleOnce(
      state,
      'rule-realtime-refresh',
      eventId,
      'success',
      `Refreshed demand metrics for ${matchedProduct.sku}`,
      nowIso
    );

    state.processedEventKeys = [...state.processedEventKeys, eventKey];
    state.lastSynchronizedAt = nowIso;
    state.integrations = state.integrations.map((intg) =>
      intg.id === integrationId
        ? {
            ...intg,
            lastSyncAt: nowIso,
            recordsImported: (intg.recordsImported || 0) + 1,
            lastError: null,
            status: intg.enabled ? 'connected' : intg.status,
          }
        : intg
    );
    state.executionLogs = [
      createLogEntry({
        eventId,
        eventType,
        integrationId,
        integrationName,
        ruleId: 'rule-demand-capture',
        ruleName: 'Capture Demand & Purchase Intent',
        status: 'success',
        message: `Tracked ${demandRecord.intentType} (${qtyRequested} units) for ${matchedProduct.name} separately from completed sales.`,
        recordId: demandRecord.id,
        entityType: 'demand',
        timestamp: nowIso,
      }),
      ...state.executionLogs,
    ];
    writeAutomationStore(state);
    publishRealtimeUpdate({ type: 'demand.ingested', recordId: demandRecord.id, eventId });
    return { ok: true, status: 'success', eventId, demand: demandRecord };
  }

  return failAndQueue(`Unsupported automation event type "${eventType}".`, 'Unknown eventType');
}

/**
 * Retries a previously failed event from the retry queue cleanly.
 */
export function retryFailedAutomationEvent(failedId, context = {}) {
  const state = readAutomationStore();
  const target = state.failedQueue.find((f) => f.id === failedId);
  if (!target) {
    return { ok: false, error: 'Failed event not found in queue.' };
  }

  // Remove old failure entry first so a clean retry succeeds or re-queues with incremented count
  const cleanedState = {
    ...state,
    failedQueue: state.failedQueue.filter((f) => f.id !== failedId),
  };
  writeAutomationStore(cleanedState);

  const result = processAutomationEvent(
    {
      ...target.event,
      simulateFailure: false,
    },
    context
  );

  return result;
}

/**
 * Parses CSV text cleanly (handles quoted commas) and imports Sales or Customers.
 */
export function parseCsvLines(csvText) {
  const rows = [];
  const rawLines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length < 2) {
    return { headers: [], rows: [], error: 'CSV must include a header row and at least one data row.' };
  }

  const splitRow = (line) => {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitRow(rawLines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  for (let i = 1; i < rawLines.length; i++) {
    const cols = splitRow(rawLines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    rows.push(obj);
  }

  return { headers, rows, error: null };
}

export function importCsvBatch(csvText, context = {}) {
  const { headers, rows, error } = parseCsvLines(csvText);
  if (error) {
    return { ok: false, error, imported: 0, failed: 0, duplicates: 0 };
  }

  const isCustomerCsv =
    headers.includes('email') &&
    !headers.includes('quantity') &&
    !headers.includes('unit_price');

  let imported = 0;
  let failed = 0;
  let duplicates = 0;

  rows.forEach((row, index) => {
    const rowEventId =
      row.external_id || row.id || `CSV-${Date.now()}-${index + 1}`;
    const event = isCustomerCsv
      ? {
          eventId: `EVT-${rowEventId}`,
          eventType: 'customer.registered',
          integrationId: 'int-csv-import',
          integrationName: 'CSV & Excel Imports',
          sourceType: 'Import',
          payload: {
            name: row.name || row.customer_name,
            email: row.email,
            phone: row.phone,
            date: row.date,
            consentGranted: row.consent !== 'false',
            acquisitionSource: row.source || 'CSV Import',
          },
        }
      : {
          eventId: `EVT-${rowEventId}`,
          eventType: `sale.${(row.status || 'completed').toLowerCase()}`,
          integrationId: 'int-csv-import',
          integrationName: 'CSV & Excel Imports',
          sourceType: 'Import',
          payload: {
            id: row.id || row.transaction_id || `TXN-CSV-${Date.now()}-${index + 1}`,
            sku: row.sku,
            productId: row.product_id,
            productName: row.product_name,
            quantity: Number(row.quantity || row.units || 1),
            unitPrice: row.unit_price ? Number(row.unit_price) : undefined,
            currency: row.currency || 'INR',
            status: (row.status || 'completed').toLowerCase(),
            date: row.date,
            time: row.time,
            customerEmail: row.customer_email || row.email,
            customerName: row.customer_name || row.name,
            paymentMethod: row.payment_method || 'UPI',
          },
        };

    const res = processAutomationEvent(event, context);
    if (res.duplicate) duplicates++;
    else if (res.ok) imported++;
    else failed++;
  });

  const state = readAutomationStore();
  const nowIso = new Date().toISOString();
  state.syncHistory = [
    {
      id: `SYNC-CSV-${Date.now()}`,
      integrationId: 'int-csv-import',
      integrationName: 'CSV & Excel Imports',
      status: failed > 0 ? 'partial' : 'success',
      importedCount: imported,
      duplicateCount: duplicates,
      failedCount: failed,
      syncedAt: nowIso,
    },
    ...state.syncHistory,
  ];
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: 'csv.imported', imported, failed, duplicates });

  return { ok: true, imported, failed, duplicates, totalRows: rows.length };
}

/**
 * Triggers a manual sync for a configured & enabled integration.
 */
export function runIntegrationSync(integrationId, context = {}) {
  const state = readAutomationStore();
  const integration = state.integrations.find((i) => i.id === integrationId);
  if (!integration) {
    return { ok: false, error: 'Integration not found.' };
  }
  if (!integration.enabled || integration.status === 'disconnected') {
    return {
      ok: false,
      error: `${integration.name} is not configured and enabled yet. Connect it before syncing.`,
    };
  }

  const nowIso = new Date().toISOString();
  const { date, time } = getCurrentLocalDateAndTime(DEFAULT_BUSINESS_TIMEZONE);
  const seqToken = `${Date.now().toString(36).toUpperCase()}`;

  // Generate 1 deterministic sync record appropriate to the integration category
  let eventToIngest;
  if (integration.id === 'int-website-forms' || integration.id === 'int-crm') {
    eventToIngest = {
      eventId: `SYNC-${integration.id}-${seqToken}`,
      eventType: 'customer.registered',
      integrationId: integration.id,
      integrationName: integration.name,
      sourceType: 'Automation',
      payload: {
        name: `Riya Kapoor`,
        email: `riya.kapoor.${seqToken.toLowerCase()}@example.in`,
        phone: '+91-9820112233',
        date,
        consentGranted: true,
        acquisitionSource: integration.name,
      },
    };
  } else if (integration.id === 'int-google-forms') {
    eventToIngest = {
      eventId: `SYNC-${integration.id}-${seqToken}`,
      eventType: 'demand.inquiry',
      integrationId: integration.id,
      integrationName: integration.name,
      sourceType: 'Automation',
      payload: {
        productId: 'sku-102',
        quantityRequested: 6,
        quantityFulfilled: 2,
        inquiryCount: 3,
        source: 'Website',
        date,
        time,
        notes: `Synced from ${integration.name}`,
      },
    };
  } else {
    eventToIngest = {
      eventId: `SYNC-${integration.id}-${seqToken}`,
      eventType: 'sale.completed',
      integrationId: integration.id,
      integrationName: integration.name,
      sourceType: integration.id === 'int-csv-import' ? 'Import' : 'API',
      payload: {
        id: `TXN-${integration.id.slice(4, 7).toUpperCase()}-${seqToken}`,
        productId: integration.id === 'int-pos' ? 'sku-101' : 'sku-107',
        quantity: 2,
        status: 'completed',
        currency: 'INR',
        date,
        time,
        customerEmail: `meera.kapoor0004@example.in`,
        customerName: 'Meera Kapoor',
        paymentMethod: integration.id === 'int-pos' ? 'UPI' : 'Credit / Debit Card',
      },
    };
  }

  const res = processAutomationEvent(eventToIngest, context);
  const nextState = readAutomationStore();
  nextState.syncHistory = [
    {
      id: `SYNC-${Date.now()}`,
      integrationId: integration.id,
      integrationName: integration.name,
      status: res.ok ? 'success' : 'failed',
      importedCount: res.ok && !res.duplicate ? 1 : 0,
      duplicateCount: res.duplicate ? 1 : 0,
      failedCount: res.ok ? 0 : 1,
      syncedAt: nowIso,
    },
    ...nextState.syncHistory,
  ];
  writeAutomationStore(nextState);

  return { ...res, syncedAt: nowIso };
}

/**
 * Records automation rule execution & audit log whenever manual data entry mutates the ledger.
 */
export function recordManualMutationAudit({ eventType, recordId, entityType, status, message }) {
  const nowIso = new Date().toISOString();
  const state = readAutomationStore();
  const eventId = `MAN-${recordId}-${Date.now()}`;

  if (entityType === 'transaction') {
    triggerRuleOnce(state, 'rule-sale-record', eventId, 'success', message, nowIso);
    if (status === 'refunded' || status === 'cancelled') {
      triggerRuleOnce(state, 'rule-refund-adjust', eventId, 'success', message, nowIso);
    }
  } else if (entityType === 'demand') {
    triggerRuleOnce(state, 'rule-demand-capture', eventId, 'success', message, nowIso);
  }
  triggerRuleOnce(state, 'rule-realtime-refresh', eventId, 'success', message, nowIso);

  state.lastSynchronizedAt = nowIso;
  state.executionLogs = [
    createLogEntry({
      eventId,
      eventType,
      integrationId: 'manual-entry',
      integrationName: 'Manual Entry Ledger',
      ruleId: entityType === 'demand' ? 'rule-demand-capture' : 'rule-sale-record',
      ruleName: entityType === 'demand' ? 'Capture Demand & Purchase Intent' : 'Record Incoming Sale & Revenue',
      status: 'success',
      message,
      recordId,
      entityType,
      timestamp: nowIso,
    }),
    ...state.executionLogs,
  ];
  writeAutomationStore(state);
  publishRealtimeUpdate({ type: eventType, recordId, entityType });
}
