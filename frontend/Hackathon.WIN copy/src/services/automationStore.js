import { INITIAL_INTEGRATIONS, INITIAL_AUTOMATION_RULES } from '../data/demoAutomation.js';

/**
 * Local persistent storage adapter for Customer CRM Overrides & Automation Center State.
 *
 * Uses window.localStorage in browsers and an in-memory fallback in non-DOM
 * environments (e.g. Node unit tests).
 */

const AUTOMATION_STORE_KEY = 'retailpulse-automation-v1';

function cloneDefaults() {
  return {
    customers: [],
    deletedCustomerIds: [],
    anonymizedCustomerIds: [],
    integrations: INITIAL_INTEGRATIONS.map((i) => ({ ...i })),
    rules: INITIAL_AUTOMATION_RULES.map((r) => ({ ...r })),
    executionLogs: [],
    syncHistory: [],
    failedQueue: [],
    processedEventKeys: [],
    lowStockAlerts: [],
    lastSynchronizedAt: null,
    updatedAt: null,
  };
}

let memoryFallbackAutomation = cloneDefaults();

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted environments
  }
  return null;
}

function hydrateState(parsed) {
  const defaults = cloneDefaults();
  if (!parsed || typeof parsed !== 'object') return defaults;

  const savedIntMap = new Map(
    (Array.isArray(parsed.integrations) ? parsed.integrations : []).map((i) => [i.id, i])
  );
  const savedRuleMap = new Map(
    (Array.isArray(parsed.rules) ? parsed.rules : []).map((r) => [r.id, r])
  );

  return {
    customers: Array.isArray(parsed.customers) ? parsed.customers : [],
    deletedCustomerIds: Array.isArray(parsed.deletedCustomerIds) ? parsed.deletedCustomerIds : [],
    anonymizedCustomerIds: Array.isArray(parsed.anonymizedCustomerIds)
      ? parsed.anonymizedCustomerIds
      : [],
    integrations: defaults.integrations.map((base) =>
      savedIntMap.has(base.id) ? { ...base, ...savedIntMap.get(base.id) } : base
    ),
    rules: defaults.rules.map((base) =>
      savedRuleMap.has(base.id) ? { ...base, ...savedRuleMap.get(base.id) } : base
    ),
    executionLogs: Array.isArray(parsed.executionLogs) ? parsed.executionLogs : [],
    syncHistory: Array.isArray(parsed.syncHistory) ? parsed.syncHistory : [],
    failedQueue: Array.isArray(parsed.failedQueue) ? parsed.failedQueue : [],
    processedEventKeys: Array.isArray(parsed.processedEventKeys)
      ? parsed.processedEventKeys
      : [],
    lowStockAlerts: Array.isArray(parsed.lowStockAlerts) ? parsed.lowStockAlerts : [],
    lastSynchronizedAt: parsed.lastSynchronizedAt || null,
    updatedAt: parsed.updatedAt || null,
  };
}

export function readAutomationStore() {
  const storage = getStorage();
  if (!storage) {
    return hydrateState(memoryFallbackAutomation);
  }

  try {
    const raw = storage.getItem(AUTOMATION_STORE_KEY);
    if (!raw) return cloneDefaults();
    return hydrateState(JSON.parse(raw));
  } catch {
    return cloneDefaults();
  }
}

export function writeAutomationStore(nextState) {
  const normalized = hydrateState({
    ...nextState,
    executionLogs: (nextState.executionLogs || []).slice(0, 250),
    syncHistory: (nextState.syncHistory || []).slice(0, 100),
    failedQueue: (nextState.failedQueue || []).slice(0, 100),
    processedEventKeys: (nextState.processedEventKeys || []).slice(-1000),
    lowStockAlerts: (nextState.lowStockAlerts || []).slice(0, 80),
    updatedAt: new Date().toISOString(),
  });

  memoryFallbackAutomation = normalized;

  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(AUTOMATION_STORE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota errors
    }
  }
  return normalized;
}

export function clearAutomationStore() {
  const empty = cloneDefaults();
  memoryFallbackAutomation = empty;
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(AUTOMATION_STORE_KEY);
    } catch {
      // Ignore
    }
  }
  return empty;
}
