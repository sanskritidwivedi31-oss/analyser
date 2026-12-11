import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_FALLBACK_USD_INR,
  FX_REFRESH_INTERVAL_MS,
  fetchLatestUsdToInr,
  readCachedFxRate,
} from '../services/currencyService';
import {
  convertUsdToInr,
  formatInr,
  formatInrFromUsd,
  formatSignedInrFromUsd,
} from '../utils/formatters';

const CurrencyContext = createContext(null);

export function CurrencyProvider({ children }) {
  const initialCached = readCachedFxRate();

  const [fxState, setFxState] = useState({
    rate: initialCached?.rate || DEFAULT_FALLBACK_USD_INR,
    provider: initialCached?.provider || 'Pending Live FX',
    rateDate: initialCached?.rateDate || null,
    fetchedAt: initialCached?.fetchedAt || null,
    status: initialCached ? 'cached' : 'loading',
    error: null,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshRate = useCallback(async (signal) => {
    setIsRefreshing(true);
    try {
      const next = await fetchLatestUsdToInr({ signal });
      setFxState({
        rate: next.rate,
        provider: next.provider,
        rateDate: next.rateDate,
        fetchedAt: next.fetchedAt,
        status: next.status,
        error: next.error || null,
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setFxState((prev) => ({
          ...prev,
          status: prev.status === 'loading' ? 'fallback' : prev.status,
          error: err?.message || 'Unable to refresh FX rate',
        }));
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshRate(controller.signal);

    const intervalId = setInterval(() => {
      refreshRate();
    }, FX_REFRESH_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(intervalId);
    };
  }, [refreshRate]);

  const toInr = useCallback(
    (usdValue) => convertUsdToInr(usdValue, fxState.rate),
    [fxState.rate]
  );

  const formatUsdAsInr = useCallback(
    (usdValue, options) => formatInrFromUsd(usdValue, fxState.rate, options),
    [fxState.rate]
  );

  const formatSignedUsdAsInr = useCallback(
    (usdValue) => formatSignedInrFromUsd(usdValue, fxState.rate),
    [fxState.rate]
  );

  return (
    <CurrencyContext.Provider
      value={{
        ...fxState,
        isRefreshing,
        refreshRate: () => refreshRate(),
        toInr,
        formatInr,
        formatUsdAsInr,
        formatSignedUsdAsInr,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return ctx;
}
