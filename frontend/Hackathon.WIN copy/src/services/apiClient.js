import { getDataConfig } from '../config/dataConfig.js';

const DEFAULT_TIMEOUT_MS = 8000;

export class LiveBackendError extends Error {
  constructor(message, { status = null, code = 'BACKEND_UNAVAILABLE', details = null } = {}) {
    super(message);
    this.name = 'LiveBackendError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getApiConfig() {
  const cfg = getDataConfig();
  return {
    baseUrl: cfg.apiBaseUrl,
    hasConfiguredBackend: cfg.hasConfiguredBackend,
    dataMode: cfg.dataMode,
  };
}

export async function apiRequest(
  path,
  { method = 'GET', params = {}, body, signal, baseUrlOverride, fetchImpl } = {}
) {
  const baseUrl = (baseUrlOverride ?? getDataConfig().apiBaseUrl ?? '').trim();
  if (!baseUrl) {
    throw new LiveBackendError(
      'Live Mode is active, but VITE_API_BASE_URL is not configured.',
      { code: 'API_BASE_URL_MISSING' }
    );
  }

  let url;
  try {
    url = new URL(path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  } catch {
    throw new LiveBackendError(`Invalid backend API base URL: "${baseUrl}"`, {
      code: 'INVALID_API_URL',
    });
  }

  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      url.searchParams.set(key, String(val));
    }
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const doFetch = fetchImpl || fetch;
  const headers = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await doFetch(url.toString(), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal: controller.signal,
    });

    if (!response.ok) {
      let serverMessage = response.statusText || 'Request failed';
      try {
        const errBody = await response.json();
        if (errBody?.message || errBody?.error) {
          serverMessage = errBody.message || errBody.error;
        }
      } catch {
        // Ignore non-JSON error body
      }
      throw new LiveBackendError(`Backend API error (HTTP ${response.status}): ${serverMessage}`, {
        status: response.status,
        code: response.status === 401 || response.status === 403 ? 'UNAUTHORIZED' : 'HTTP_ERROR',
      });
    }

    if (response.status === 204) return null;
    return await response.json();
  } catch (err) {
    if (err instanceof LiveBackendError) {
      throw err;
    }
    if (err?.name === 'AbortError' && signal?.aborted) {
      throw err;
    }
    if (err?.name === 'AbortError') {
      throw new LiveBackendError('Backend API request timed out while communicating with the server.', {
        code: 'TIMEOUT',
      });
    }
    throw new LiveBackendError(
      err?.message || 'Unable to connect to the backend API server.',
      { code: 'NETWORK_ERROR' }
    );
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
