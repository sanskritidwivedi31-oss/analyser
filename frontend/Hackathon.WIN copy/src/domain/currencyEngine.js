/**
 * Pure Currency Conversion Engine (Business Logic Layer).
 *
 * Rules:
 *  - Original transaction amount and currency are always preserved untouched.
 *  - INR transactions are NEVER converted again (multiplier = 1).
 *  - Foreign currency transactions (e.g. USD) are converted using the
 *    transaction's recorded historical FX rate when available, or the current
 *    dynamic live exchange rate otherwise.
 */

export function resolveExchangeRateForRecord(record, liveUsdToInrRate = 84.5) {
  const currency = String(record?.currency || 'INR').toUpperCase();
  if (currency === 'INR') {
    return 1;
  }

  if (currency === 'USD') {
    const recorded = Number(record?.recordedFxRate);
    if (Number.isFinite(recorded) && recorded > 0) {
      return recorded;
    }
    const live = Number(liveUsdToInrRate);
    return Number.isFinite(live) && live > 0 ? live : 84.5;
  }

  return 1;
}

export function convertRecordAmountToInr(record, liveUsdToInrRate = 84.5) {
  const amount = Number(record?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  const rate = resolveExchangeRateForRecord(record, liveUsdToInrRate);
  return Math.round(amount * rate);
}

export function convertReturnAmountToInr(record, liveUsdToInrRate = 84.5) {
  const returnAmt = Number(record?.returnAmount || 0);
  if (!Number.isFinite(returnAmt) || returnAmt <= 0) {
    return 0;
  }
  const rate = resolveExchangeRateForRecord(record, liveUsdToInrRate);
  return Math.round(returnAmt * rate);
}

export function normalizeTransactionCurrency(record, liveUsdToInrRate = 84.5) {
  const originalCurrency = String(record?.currency || 'INR').toUpperCase();
  const appliedRate = resolveExchangeRateForRecord(record, liveUsdToInrRate);
  const amountInr = convertRecordAmountToInr(record, liveUsdToInrRate);
  const returnAmountInr = convertReturnAmountToInr(record, liveUsdToInrRate);

  return {
    ...record,
    originalAmount: Number(record?.amount),
    originalCurrency,
    appliedFxRate: appliedRate,
    amountInr,
    returnAmountInr,
  };
}
