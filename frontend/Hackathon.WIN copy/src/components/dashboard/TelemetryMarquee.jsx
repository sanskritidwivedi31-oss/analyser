import React from 'react';
import Icon from '../ui/Icon';
import { useCurrency } from '../../context/CurrencyContext';
import { formatInr, formatNumber, formatPercent } from '../../utils/formatters';

export default function TelemetryMarquee({ data }) {
  const { rate, status } = useCurrency();
  if (!data) return null;

  const topGrower = data.growingProducts?.[0];
  const highestCancelled = [...(data.products || [])].sort(
    (a, b) => b.cancellationRate - a.cancellationRate
  )[0];
  const netSalesKpi = data.kpis?.find((k) => k.id === 'total_sales');
  const ordersKpi = data.kpis?.find((k) => k.id === 'total_orders');
  const isDemoMode = data.meta?.isDemoMode ?? true;

  const items = [
    {
      icon: 'fa-solid fa-wave-square',
      tone: 'text-[var(--accent-orange)]',
      label: 'Total Earnings (₹)',
      value: `${formatInr(netSalesKpi?.value)} (${formatPercent(netSalesKpi?.changePct ?? 0)})`,
    },
    {
      icon: 'fa-solid fa-sack-dollar',
      tone: 'text-[var(--accent-sage)]',
      label: 'Net Profit (₹)',
      value: `${formatInr(data.financialSummary?.netProfitInr)} (${data.financialSummary?.profitMarginPct ?? 0}%)`,
    },
    {
      icon: 'fa-solid fa-indian-rupee-sign',
      tone: 'text-[var(--accent-brown)]',
      label: 'FX Conversion',
      value: `1 USD = ₹${rate.toFixed(2)} (${status === 'live' ? 'Live' : status})`,
    },
    {
      icon: 'fa-solid fa-arrow-trend-up',
      tone: 'text-[var(--accent-sage)]',
      label: 'Breakout SKU',
      value: topGrower
        ? `${topGrower.name} ${formatPercent(topGrower.percentChange)}`
        : '—',
    },
    {
      icon: 'fa-solid fa-triangle-exclamation',
      tone: 'text-[var(--accent-orange)]',
      label: 'Cancel Drag',
      value: highestCancelled
        ? `${highestCancelled.name} ${highestCancelled.cancellationRate.toFixed(1)}%`
        : '—',
    },
    {
      icon: 'fa-solid fa-box-open',
      tone: 'text-[var(--accent-brown)]',
      label: 'Completed Orders',
      value: `${formatNumber(ordersKpi?.value)} orders`,
    },
    {
      icon: 'fa-solid fa-database',
      tone: 'text-[var(--text-secondary)]',
      label: 'Source',
      value: isDemoMode ? 'DEMO MODE (Ledger Computed)' : 'LIVE DATA (PostgreSQL)',
    },
  ];

  const renderTrack = (prefix) =>
    items.map((item, idx) => (
      <span
        key={`${prefix}-${idx}`}
        className="inline-flex items-center gap-2.5 px-5 text-[12px] text-[var(--text-secondary)]"
      >
        <Icon name={item.icon} className={`text-[11px] ${item.tone}`} />
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
          {item.label}
        </span>
        <span className="font-medium text-[var(--text-primary)] tabular-nums">
          {item.value}
        </span>
        <span
          aria-hidden="true"
          className="ml-3 h-1 w-1 rounded-full bg-[var(--accent-brown)]"
        />
      </span>
    ));

  return (
    <div
      aria-label="Catalog telemetry ticker"
      className="rp-marquee-wrapper rp-theme-surface relative overflow-hidden rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] py-2"
    >
      <div className="rp-marquee-track">
        <div className="flex items-center">{renderTrack('a')}</div>
        <div className="flex items-center" aria-hidden="true">
          {renderTrack('b')}
        </div>
      </div>
    </div>
  );
}
