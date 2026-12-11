import { apiRequest, LiveBackendError } from '../services/apiClient.js';

/**
 * Live API Provider (Data Access Layer) for Node.js / Express / PostgreSQL / Supabase.
 *
 * Responsibility split:
 *   - Backend computes authoritative SQL/DB aggregations, date filtering,
 *     pagination, and currency settlements.
 *   - Frontend presents the normalized payload and forwards manual/automated
 *     writes to REST endpoints without falling back to demo data.
 */

function normalizeLivePayload(payload, { dateRange, comparisonMode, granularity }) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.kpis)) {
    throw new LiveBackendError(
      'Received an incomplete analytics response from the live backend.',
      { code: 'INVALID_SCHEMA' }
    );
  }

  return {
    meta: {
      dataMode: 'live',
      isDemoMode: false,
      isLiveMode: true,
      sourceLabel: 'LIVE DATA',
      calculationOwner: 'backend-postgresql',
      datasetLabel: payload.meta?.datasetLabel || 'Live PostgreSQL / Supabase Telemetry',
      dateRange,
      comparisonMode,
      granularity,
      windows: payload.meta?.windows || null,
      integrity: payload.meta?.integrity || null,
    },
    financialSummary: payload.financialSummary,
    kpis: payload.kpis,
    salesSummary: payload.salesSummary,
    categoryBreakdown: payload.categoryBreakdown || [],
    products: payload.products || [],
    growingProducts: payload.growingProducts || [],
    decliningProducts: payload.decliningProducts || [],
    cancellationSummary: payload.cancellationSummary,
    insights: payload.insights || [],
    catalogProducts: payload.catalogProducts || [],
    demandAnalytics: payload.demandAnalytics || null,
    customerAnalytics: payload.customerAnalytics || null,
    automationSnapshot: payload.automationSnapshot || null,
    transactionsInWindow: payload.transactions || [],
    allNormalizedTransactions: payload.transactions || [],
    allNormalizedExpenses: payload.expenses || [],
    allDemands: payload.demands || [],
  };
}

export async function fetchLiveDashboard({
  dateRange = '30d',
  comparisonMode = 'prev_period',
  granularity = 'weekly',
  customStart = null,
  customEnd = null,
  userId = null,
  signal,
  baseUrlOverride,
  fetchImpl,
} = {}) {
  const payload = await apiRequest('/api/v1/analytics/dashboard', {
    params: {
      date_range: dateRange,
      comparison_mode: comparisonMode,
      granularity,
      custom_start: dateRange === 'custom' ? customStart : undefined,
      custom_end: dateRange === 'custom' ? customEnd : undefined,
      display_currency: 'INR',
      user_id: userId || undefined,
    },
    signal,
    baseUrlOverride,
    fetchImpl,
  });

  return normalizeLivePayload(payload, { dateRange, comparisonMode, granularity });
}

export async function fetchLiveTransactionsPage({
  dateRange = '30d',
  statusFilter = 'all',
  search = '',
  page = 1,
  pageSize = 8,
  signal,
  baseUrlOverride,
  fetchImpl,
} = {}) {
  const payload = await apiRequest('/api/v1/transactions', {
    params: {
      date_range: dateRange,
      status: statusFilter === 'all' ? undefined : statusFilter,
      search: search.trim() || undefined,
      page,
      page_size: pageSize,
      display_currency: 'INR',
    },
    signal,
    baseUrlOverride,
    fetchImpl,
  });

  if (!payload || !Array.isArray(payload.items) || !payload.pagination) {
    throw new LiveBackendError(
      'Received invalid paginated transactions schema from the live backend.',
      { code: 'INVALID_SCHEMA' }
    );
  }

  return payload;
}

export const createLiveSale = (body, opts = {}) =>
  apiRequest('/api/v1/sales', { method: 'POST', body, ...opts });
export const updateLiveSale = (id, body, opts = {}) =>
  apiRequest(`/api/v1/sales/${encodeURIComponent(id)}`, { method: 'PATCH', body, ...opts });
export const deleteLiveSale = (id, opts = {}) =>
  apiRequest(`/api/v1/sales/${encodeURIComponent(id)}`, { method: 'DELETE', ...opts });

export const createLiveProduct = (body, opts = {}) =>
  apiRequest('/api/v1/products', { method: 'POST', body, ...opts });
export const updateLiveProduct = (id, body, opts = {}) =>
  apiRequest(`/api/v1/products/${encodeURIComponent(id)}`, { method: 'PATCH', body, ...opts });

export const createLiveExpense = (body, opts = {}) =>
  apiRequest('/api/v1/expenses', { method: 'POST', body, ...opts });
export const updateLiveExpense = (id, body, opts = {}) =>
  apiRequest(`/api/v1/expenses/${encodeURIComponent(id)}`, { method: 'PATCH', body, ...opts });
export const deleteLiveExpense = (id, opts = {}) =>
  apiRequest(`/api/v1/expenses/${encodeURIComponent(id)}`, { method: 'DELETE', ...opts });

export const createLiveDemand = (body, opts = {}) =>
  apiRequest('/api/v1/demands', { method: 'POST', body, ...opts });
export const updateLiveDemand = (id, body, opts = {}) =>
  apiRequest(`/api/v1/demands/${encodeURIComponent(id)}`, { method: 'PATCH', body, ...opts });
export const deleteLiveDemand = (id, opts = {}) =>
  apiRequest(`/api/v1/demands/${encodeURIComponent(id)}`, { method: 'DELETE', ...opts });

export const upsertLiveCustomer = (body, opts = {}) =>
  apiRequest('/api/v1/customers', { method: 'POST', body, ...opts });
export const deleteOrAnonymizeLiveCustomer = (id, { mode = 'anonymize', ...opts } = {}) =>
  apiRequest(`/api/v1/customers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    params: { mode },
    ...opts,
  });

export const configureLiveIntegration = (id, body, opts = {}) =>
  apiRequest(`/api/v1/integrations/${encodeURIComponent(id)}/configure`, {
    method: 'POST',
    body,
    ...opts,
  });
export const toggleLiveIntegration = (id, enabled, opts = {}) =>
  apiRequest(`/api/v1/integrations/${encodeURIComponent(id)}/toggle`, {
    method: 'PATCH',
    body: { enabled },
    ...opts,
  });
export const triggerLiveIntegrationSync = (id, opts = {}) =>
  apiRequest(`/api/v1/integrations/${encodeURIComponent(id)}/sync`, {
    method: 'POST',
    ...opts,
  });
export const toggleLiveAutomationRule = (id, enabled, opts = {}) =>
  apiRequest(`/api/v1/automation/rules/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { enabled },
    ...opts,
  });
export const simulateLiveAutomationEvent = (event, opts = {}) =>
  apiRequest('/api/v1/automation/events', { method: 'POST', body: event, ...opts });
export const importLiveCsvBatch = (csvText, opts = {}) =>
  apiRequest('/api/v1/automation/import-csv', {
    method: 'POST',
    body: { csvText },
    ...opts,
  });
export const retryLiveFailedEvent = (failedId, opts = {}) =>
  apiRequest(`/api/v1/automation/failed/${encodeURIComponent(failedId)}/retry`, {
    method: 'POST',
    ...opts,
  });
