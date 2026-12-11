/**
 * Dynamic USD -> INR exchange rate service.
 *
 * Fetches live exchange rates from CORS-enabled public endpoints, caches the
 * latest rate in localStorage, refreshes periodically, and falls back
 * gracefully if external APIs are unreachable.
 */

const FX_STORAGE_KEY = 'retailpulse-fx-usd-inr';
export const FX_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_FALLBACK_USD_INR = 84.5;

const FX_PROVIDERS = [
  {
    name: 'Frankfurter',
    url: 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR',
    parse: (json) => ({
      rate: Number(json?.rates?.INR),
      date: json?.date || null,
    }),
  },
  {
    name: 'Open ER API',
    url: 'https://open.er-api.com/v6/latest/USD',
    parse: (json) => ({
      rate: Number(json?.rates?.INR),
      date: json?.time_last_update_utc || null,
    }),
  },
  {
    name: 'Currency API',
    url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json',
    parse: (json) => ({
      rate: Number(json?.usd?.inr),
      date: json?.date || null,
    }),
  },
];

export function readCachedFxRate() {
  try {
    const raw = localStorage.getItem(FX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.rate === 'number' && Number.isFinite(parsed.rate) && parsed.rate > 0) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCachedFxRate(payload) {
  try {
    localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage write errors
  }
}

async function fetchWithTimeout(url, timeoutMs = 4500, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function fetchLatestUsdToInr({ signal } = {}) {
  const errors = [];

  for (const provider of FX_PROVIDERS) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const json = await fetchWithTimeout(provider.url, 4500, signal);
      const { rate, date } = provider.parse(json);
      if (Number.isFinite(rate) && rate > 10 && rate < 500) {
        const result = {
          rate: Number(rate.toFixed(4)),
          provider: provider.name,
          rateDate: date,
          fetchedAt: new Date().toISOString(),
          status: 'live',
        };
        writeCachedFxRate(result);
        return result;
      }
      errors.push(`${provider.name}: invalid rate payload`);
    } catch (err) {
      if (err?.name === 'AbortError' && signal?.aborted) {
        throw err;
      }
      errors.push(`${provider.name}: ${err?.message || 'request failed'}`);
    }
  }

  const cached = readCachedFxRate();
  if (cached) {
    return {
      ...cached,
      status: 'cached',
      error: errors.join('; '),
    };
  }

  return {
    rate: DEFAULT_FALLBACK_USD_INR,
    provider: 'Offline Reference',
    rateDate: null,
    fetchedAt: new Date().toISOString(),
    status: 'fallback',
    error: errors.join('; '),
  };
}
