import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import Icon from '../ui/Icon';
import { formatNumber, formatPercent } from '../../utils/formatters';

function DemandTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="min-w-[216px] rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-popover)]">
      {label && (
        <p className="mb-2 border-b border-[var(--border-primary)] pb-1.5 font-heading text-[12.5px] font-semibold text-[var(--text-primary)]">
          {label}
        </p>
      )}
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div
            key={entry.dataKey || entry.name}
            className="flex items-center justify-between gap-4 text-[12px]"
          >
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: entry.color || 'var(--text-primary)' }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
              {formatNumber(entry.value)} units
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ProductDemandView({
  demandAnalytics,
  comparisonLabel,
  onRecordDemand,
}) {
  const [granularity, setGranularity] = useState('weekly');
  if (!demandAnalytics) return null;

  const {
    summary,
    mostDemandedProducts,
    leastDemandedProducts,
    productDemandSummary,
    demandBySource,
    seriesByGranularity,
  } = demandAnalytics;

  const activeSeries = seriesByGranularity?.[granularity] || [];
  const isGrowthPositive = summary.demandGrowthPct >= 0;

  return (
    <motion.section
      aria-label="Product demand analytics"
      initial={{ opacity: 1, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="space-y-6"
    >
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-primary)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-[20px] font-semibold text-[var(--text-primary)]">
            Product Demand vs. Actual Fulfilled Sales
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Requested customer demand is tracked independently from completed sales transactions.
          </p>
        </div>

        {onRecordDemand && (
          <button
            type="button"
            onClick={onRecordDemand}
            className="rp-btn-primary inline-flex items-center gap-2 self-start px-4 py-2 text-[12.5px]"
          >
            <Icon name="fa-solid fa-plus" className="text-[11px]" />
            <span>Record Product Demand</span>
          </button>
        )}
      </div>

      {/* 4-Column Demand KPI Strip */}
      <div className="rp-card grid grid-cols-1 divide-y divide-[var(--border-primary)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
              Total Product Demand
            </span>
            <span
              className={`rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                isGrowthPositive
                  ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                  : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
              }`}
            >
              {formatPercent(summary.demandGrowthPct)}
            </span>
          </div>
          <p className="mt-3 font-heading text-[26px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatNumber(summary.totalProductDemand)} units
          </p>
          <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
            {comparisonLabel}: {formatNumber(summary.comparisonDemandTotal)} · {formatNumber(summary.totalInquiries)} inquiries
          </p>
        </div>

        <div className="p-5">
          <span className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
            Actual Units Sold (Completed)
          </span>
          <p className="mt-3 font-heading text-[26px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatNumber(summary.totalUnitsSold)} units
          </p>
          <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
            Strictly from completed sales transactions
          </p>
        </div>

        <div className="p-5">
          <span className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
            Unfulfilled Demand
          </span>
          <p className="mt-3 font-heading text-[26px] font-bold text-[var(--accent-orange-text)] tabular-nums">
            {formatNumber(summary.totalUnfulfilledDemand)} units
          </p>
          <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
            Requested units awaiting stock / fulfillment
          </p>
        </div>

        <div className="p-5">
          <span className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
            Demand Fulfillment %
          </span>
          <p className="mt-3 font-heading text-[26px] font-bold text-[var(--accent-sage-text)] tabular-nums">
            {summary.fulfillmentRatePct.toFixed(1)}%
          </p>
          <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
            {formatNumber(summary.totalFulfilledDemand)} of {formatNumber(summary.totalProductDemand)} requested fulfilled
          </p>
        </div>
      </div>

      {/* Demand Trend Chart */}
      <div className="rp-card p-6">
        <div className="flex flex-col gap-3 border-b border-[var(--border-primary)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
              Demand Trends Over Time vs. Actual Units Sold
            </h3>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
              Compare requested demand, fulfilled demand, and completed sales units across time
            </p>
          </div>

          <div
            role="group"
            aria-label="Demand time granularity"
            className="inline-flex rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-0.5"
          >
            {['daily', 'weekly', 'monthly'].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                aria-pressed={granularity === g}
                className={`rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium capitalize transition-colors ${
                  granularity === g
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--accent-orange-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-5 text-[12px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-orange)]" />
            Requested Demand (Units)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-brown)]" />
            Fulfilled Demand (Units)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-sage)]" />
            Actual Completed Sales (Units)
          </span>
        </div>

        <div className="mt-4 h-[300px] w-full">
          {activeSeries.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={activeSeries} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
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
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip content={<DemandTooltip />} />
                <Bar
                  dataKey="requestedUnits"
                  name="Requested Demand"
                  fill="var(--accent-orange)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={28}
                  animationDuration={400}
                />
                <Bar
                  dataKey="fulfilledUnits"
                  name="Fulfilled Demand"
                  fill="var(--accent-brown)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={28}
                  animationDuration={400}
                />
                <Line
                  type="monotone"
                  dataKey="actualUnitsSold"
                  name="Actual Units Sold"
                  stroke="var(--accent-sage)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: 'var(--accent-sage)' }}
                  animationDuration={400}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-[13px] text-[var(--text-secondary)]">
              No demand records found in the selected date window.
            </div>
          )}
        </div>
      </div>

      {/* Most & Least Demanded Products + Source Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <article className="rp-card p-5">
          <h3 className="border-b border-[var(--border-primary)] pb-3 font-heading text-[15px] font-semibold text-[var(--text-primary)]">
            Most Demanded Products
          </h3>
          <ul className="mt-3 divide-y divide-[var(--border-primary)]">
            {mostDemandedProducts.map((p) => (
              <li key={p.sku} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {p.productName}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)]">
                    {p.sku} · {p.fulfillmentPct}% fulfilled
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-[var(--accent-orange-text)] tabular-nums text-[13px]">
                  {formatNumber(p.requestedUnits)} req
                </span>
              </li>
            ))}
          </ul>
        </article>

        <article className="rp-card p-5">
          <h3 className="border-b border-[var(--border-primary)] pb-3 font-heading text-[15px] font-semibold text-[var(--text-primary)]">
            Least Demanded Products
          </h3>
          <ul className="mt-3 divide-y divide-[var(--border-primary)]">
            {leastDemandedProducts.map((p) => (
              <li key={p.sku} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {p.productName}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)]">
                    {p.sku} · {p.actualUnitsSold} sold
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-[var(--text-secondary)] tabular-nums text-[13px]">
                  {formatNumber(p.requestedUnits)} req
                </span>
              </li>
            ))}
          </ul>
        </article>

        <article className="rp-card p-5">
          <h3 className="border-b border-[var(--border-primary)] pb-3 font-heading text-[15px] font-semibold text-[var(--text-primary)]">
            Demand by Source Channel
          </h3>
          <ul className="mt-3 divide-y divide-[var(--border-primary)]">
            {demandBySource.map((src) => (
              <li key={src.source} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    {src.source}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)]">
                    {formatNumber(src.inquiries)} inquiries · {formatNumber(src.unfulfilledUnits)} unfulfilled
                  </p>
                </div>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums text-[13px]">
                  {formatNumber(src.requestedUnits)} req
                </span>
              </li>
            ))}
          </ul>
        </article>
      </div>

      {/* Product-wise Demand Breakdown Table */}
      <div className="rp-card p-6">
        <h3 className="border-b border-[var(--border-primary)] pb-3 font-heading text-[16px] font-semibold text-[var(--text-primary)]">
          SKU Demand vs. Completed Sales Reconciliation
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                <th className="py-2.5 pr-3">Product</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">Requested</th>
                <th className="px-3 py-2.5 text-right">Fulfilled</th>
                <th className="px-3 py-2.5 text-right">Unfulfilled</th>
                <th className="px-3 py-2.5 text-right">Fulfillment %</th>
                <th className="py-2.5 pl-3 text-right">Actual Units Sold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-primary)]">
              {productDemandSummary.map((row) => (
                <tr
                  key={row.sku}
                  className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                >
                  <td className="py-3 pr-3">
                    <span className="block font-medium text-[var(--text-primary)]">
                      {row.productName}
                    </span>
                    <span className="font-mono text-[11.5px] text-[var(--text-muted)]">
                      {row.sku}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-[var(--text-secondary)]">{row.category}</td>
                  <td className="px-3 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatNumber(row.requestedUnits)}
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--accent-sage-text)] tabular-nums">
                    {formatNumber(row.fulfilledUnits)}
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--accent-orange-text)] tabular-nums">
                    {formatNumber(row.unfulfilledUnits)}
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-[var(--text-primary)] tabular-nums">
                    {row.fulfillmentPct.toFixed(1)}%
                  </td>
                  <td className="py-3 pl-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatNumber(row.actualUnitsSold)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.section>
  );
}
