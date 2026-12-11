import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import ChartTooltip from '../charts/ChartTooltip';
import Icon from '../ui/Icon';
import { GRANULARITY_OPTIONS } from '../../data/constants';
import { formatInr, formatSignedInr, formatPercent } from '../../utils/formatters';

export default function SalesAnalysis({
  salesSummary,
  comparisonLabel,
  granularity = 'weekly',
  onGranularityChange,
  compact = false,
}) {
  const [chartMode, setChartMode] = useState('trend');
  const {
    currentTotalInr,
    comparisonTotalInr,
    absoluteChangeInr,
    percentChange,
    series,
    seriesByGranularity,
  } = salesSummary;

  const activeSeries =
    seriesByGranularity?.[granularity] || series || [];

  const isPositive = percentChange >= 0;

  return (
    <motion.section
      aria-label="Sales analysis"
      initial={{ opacity: 1, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="rp-card rp-card-interactive p-6"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-primary)] pb-5 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
              Revenue (INR) &amp; Period Variance
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${
                isPositive
                  ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                  : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
              }`}
            >
              <Icon
                name={isPositive ? 'fa-solid fa-arrow-trend-up' : 'fa-solid fa-arrow-trend-down'}
                className={`text-[10px] ${
                  isPositive ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-orange)]'
                }`}
              />
              {formatPercent(percentChange)}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            {granularity.charAt(0).toUpperCase() + granularity.slice(1)} revenue computed from
            completed transactions ({comparisonLabel.toLowerCase()})
          </p>
        </div>

        {/* Summary Metrics, Granularity & Chart Mode Switch */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-5">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Total Earnings (₹)
              </span>
              <span className="font-heading text-[18px] font-bold text-[var(--text-primary)] tabular-nums">
                {formatInr(currentTotalInr)}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                {comparisonLabel}
              </span>
              <span className="font-heading text-[18px] font-semibold text-[var(--text-secondary)] tabular-nums">
                {formatInr(comparisonTotalInr)}
              </span>
            </div>
            <div className="hidden sm:block">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Net Variance (₹)
              </span>
              <span
                className={`font-heading text-[18px] font-bold tabular-nums ${
                  isPositive ? 'text-[var(--accent-sage-text)]' : 'text-[var(--accent-orange-text)]'
                }`}
              >
                {formatSignedInr(absoluteChangeInr)}
              </span>
            </div>
          </div>

          {onGranularityChange && (
            <div
              role="group"
              aria-label="Revenue time granularity"
              className="inline-flex rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-0.5"
            >
              {GRANULARITY_OPTIONS.map((opt) => {
                const active = granularity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onGranularityChange(opt.id)}
                    aria-pressed={active}
                    className={`rp-interactive rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium ${
                      active
                        ? 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--accent-orange-text)]'
                        : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div
            role="group"
            aria-label="Chart visualization mode"
            className="inline-flex rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setChartMode('trend')}
              aria-pressed={chartMode === 'trend'}
              className={`rp-interactive inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium ${
                chartMode === 'trend'
                  ? 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                  : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon name="fa-solid fa-chart-area" className="text-[11px] text-[var(--accent-orange)]" />
              Trend
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              aria-pressed={chartMode === 'bar'}
              className={`rp-interactive inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium ${
                chartMode === 'bar'
                  ? 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                  : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon name="fa-solid fa-chart-column" className="text-[11px] text-[var(--accent-orange)]" />
              Bars
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-orange)]"
            />
            Current Revenue (₹)
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-brown)]"
            />
            {comparisonLabel} (₹)
          </span>
        </div>
        <span className="text-[11.5px] text-[var(--text-muted)]">
          INR (₹) · Excludes pending, failed &amp; cancelled orders
        </span>
      </div>

      {/* Chart */}
      <div className="mt-4 h-[300px] w-full sm:h-[320px]">
        {activeSeries.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'trend' ? (
              <ComposedChart data={activeSeries} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid
                  stroke="var(--border-primary)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--border-primary)' }}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(v) => formatInr(v, { compact: true })}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="currentRevenueInr"
                  name="Current Revenue (₹)"
                  stroke="var(--accent-orange)"
                  strokeWidth={2.25}
                  fill="var(--accent-orange)"
                  fillOpacity={0.12}
                  activeDot={{
                    r: 5,
                    fill: 'var(--accent-orange)',
                    stroke: 'var(--bg-card)',
                    strokeWidth: 2,
                  }}
                  animationDuration={450}
                />
                <Line
                  type="monotone"
                  dataKey="comparisonRevenueInr"
                  name={comparisonLabel}
                  stroke="var(--accent-brown)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 3.5, fill: 'var(--accent-brown)' }}
                  activeDot={{
                    r: 5,
                    fill: 'var(--text-primary)',
                    stroke: 'var(--bg-card)',
                    strokeWidth: 2,
                  }}
                  animationDuration={450}
                />
              </ComposedChart>
            ) : (
              <BarChart data={activeSeries} margin={{ top: 12, right: 12, left: 4, bottom: 4 }} barGap={6}>
                <CartesianGrid
                  stroke="var(--border-primary)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--border-primary)' }}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(v) => formatInr(v, { compact: true })}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: 'var(--bg-subtle-hover)', opacity: 0.7 }}
                />
                <Bar
                  dataKey="currentRevenueInr"
                  name="Current Revenue (₹)"
                  fill="var(--accent-orange)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={36}
                  animationDuration={450}
                />
                <Bar
                  dataKey="comparisonRevenueInr"
                  name={comparisonLabel}
                  fill="var(--accent-brown)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={36}
                  animationDuration={450}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-[13px] text-[var(--text-secondary)]">
            No completed transactions found for this granularity window.
          </div>
        )}
      </div>

      {/* Period Breakdown Table in Dedicated View */}
      {!compact && activeSeries.length > 0 && (
        <div className="mt-6 border-t border-[var(--border-primary)] pt-5">
          <h3 className="font-heading text-[14px] font-semibold text-[var(--text-primary)]">
            {granularity.charAt(0).toUpperCase() + granularity.slice(1)} Interval Breakdown (INR)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-4">Interval</th>
                  <th className="px-4 py-2.5 text-right">Current Revenue (₹)</th>
                  <th className="px-4 py-2.5 text-right">{comparisonLabel} (₹)</th>
                  <th className="px-4 py-2.5 text-right">Variance (₹)</th>
                  <th className="py-2.5 pl-4 text-right">% Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-primary)]">
                {activeSeries.map((row) => {
                  const diffInr = row.currentRevenueInr - row.comparisonRevenueInr;
                  const rowPositive = row.deltaPct >= 0;
                  return (
                    <tr
                      key={row.bucketKey || row.period}
                      className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                    >
                      <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">
                        {row.period}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[var(--text-primary)] tabular-nums">
                        {formatInr(row.currentRevenueInr)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[var(--text-secondary)] tabular-nums">
                        {formatInr(row.comparisonRevenueInr)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-medium tabular-nums ${
                          rowPositive
                            ? 'text-[var(--accent-sage-text)]'
                            : 'text-[var(--accent-orange-text)]'
                        }`}
                      >
                        {formatSignedInr(diffInr)}
                      </td>
                      <td
                        className={`py-2.5 pl-4 text-right font-semibold tabular-nums ${
                          rowPositive
                            ? 'text-[var(--accent-sage-text)]'
                            : 'text-[var(--accent-orange-text)]'
                        }`}
                      >
                        {formatPercent(row.deltaPct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </motion.section>
  );
}
