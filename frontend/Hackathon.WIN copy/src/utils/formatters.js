export function convertUsdToInr(usdValue, rate) {
  if (usdValue === null || usdValue === undefined || Number.isNaN(usdValue)) return 0;
  const safeRate = typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : 1;
  return Math.round(usdValue * safeRate);
}

export function formatInr(inrValue, { compact = false } = {}) {
  if (inrValue === null || inrValue === undefined || Number.isNaN(inrValue)) return '—';

  if (compact) {
    const abs = Math.abs(inrValue);
    const sign = inrValue < 0 ? '-' : '';
    if (abs >= 1e7) {
      const cr = (abs / 1e7).toFixed(1).replace(/\.0$/, '');
      return `${sign}₹${cr}Cr`;
    }
    if (abs >= 1e5) {
      const lakhs = (abs / 1e5).toFixed(1).replace(/\.0$/, '');
      return `${sign}₹${lakhs}L`;
    }
    if (abs >= 1e3) {
      const k = (abs / 1e3).toFixed(0);
      return `${sign}₹${k}K`;
    }
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(inrValue));
}

export function formatInrFromUsd(usdValue, rate, options = {}) {
  if (usdValue === null || usdValue === undefined || Number.isNaN(usdValue)) return '—';
  return formatInr(convertUsdToInr(usdValue, rate), options);
}

export function formatSignedInr(inrValue) {
  if (inrValue === null || inrValue === undefined || Number.isNaN(inrValue)) return '—';
  const rounded = Math.round(inrValue);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return `${sign}${formatInr(Math.abs(rounded))}`;
}

export function formatSignedInrFromUsd(usdValue, rate) {
  if (usdValue === null || usdValue === undefined || Number.isNaN(usdValue)) return '—';
  return formatSignedInr(convertUsdToInr(usdValue, rate));
}

export function formatNumber(value, { compact = false } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (compact) {
    return new Intl.NumberFormat('en-IN', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value);
  }
  return new Intl.NumberFormat('en-IN').format(value);
}

export function formatPercent(value, { showSign = true, decimals = 1 } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = showSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}
