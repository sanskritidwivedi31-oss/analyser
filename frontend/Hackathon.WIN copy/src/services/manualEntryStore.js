/**
 * Local persistent storage adapter for Manual Entries in Demo Mode.
 *
 * Uses window.localStorage in browsers and an in-memory fallback in non-DOM
 * environments (e.g. Node unit tests or restricted storage modes).
 * Keeps user-entered sales, products, expenses, and demand records completely
 * separate from predefined demo fixtures.
 */

const MANUAL_STORE_KEY = 'retailpulse-manual-entries-v1';

const EMPTY_STORE = {
  sales: [],
  products: [],
  expenses: [],
  demands: [],
  updatedAt: null,
};

let memoryFallbackStore = { ...EMPTY_STORE };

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

export function readManualStore() {
  const storage = getStorage();
  if (!storage) {
    return {
      sales: [...memoryFallbackStore.sales],
      products: [...memoryFallbackStore.products],
      expenses: [...memoryFallbackStore.expenses],
      demands: [...memoryFallbackStore.demands],
      updatedAt: memoryFallbackStore.updatedAt,
    };
  }

  try {
    const raw = storage.getItem(MANUAL_STORE_KEY);
    if (!raw) return { ...EMPTY_STORE };
    const parsed = JSON.parse(raw);
    return {
      sales: Array.isArray(parsed?.sales) ? parsed.sales : [],
      products: Array.isArray(parsed?.products) ? parsed.products : [],
      expenses: Array.isArray(parsed?.expenses) ? parsed.expenses : [],
      demands: Array.isArray(parsed?.demands) ? parsed.demands : [],
      updatedAt: parsed?.updatedAt || null,
    };
  } catch {
    return { ...EMPTY_STORE };
  }
}

export function writeManualStore(nextStore) {
  const payload = {
    sales: Array.isArray(nextStore.sales) ? nextStore.sales : [],
    products: Array.isArray(nextStore.products) ? nextStore.products : [],
    expenses: Array.isArray(nextStore.expenses) ? nextStore.expenses : [],
    demands: Array.isArray(nextStore.demands) ? nextStore.demands : [],
    updatedAt: new Date().toISOString(),
  };

  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(MANUAL_STORE_KEY, JSON.stringify(payload));
    } catch {
      memoryFallbackStore = payload;
    }
  } else {
    memoryFallbackStore = payload;
  }
  return payload;
}

export function clearManualStore() {
  return writeManualStore(EMPTY_STORE);
}
