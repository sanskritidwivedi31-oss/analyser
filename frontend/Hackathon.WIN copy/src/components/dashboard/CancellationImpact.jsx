import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { CANCELLATION_TREATMENTS } from '../../data/constants';
import ChartTooltip from '../charts/ChartTooltip';
import Icon from '../ui/Icon';
import { formatInr, formatNumber } from '../../utils/formatters';

function RankShiftBadge({ shift }) {
  if (shift > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-primary)] bg-[var(--accent-sage-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--accent-sage-text)] tabular-nums">
        <Icon name="fa-solid fa-arrow-up" className="text-[9.5px]" />+{shift}
      </span>
    );
  }
  if (shift < 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-primary)] bg-[var(--accent-orange-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--accent-orange-text)] tabular-nums">
        <Icon name="fa-solid fa-arrow-down" className="text-[9.5px]" />
        {shift}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text-secondary)]">
      <Icon name="fa-solid fa-minus" className="text-[9.5px]" />0
    </span>
  );
}

export default function CancellationImpact({
  summary,
  products,
  compact = false,
}) {
  const [treatment, setTreatment] = useState('net');

  const activeTreatmentMeta = CANCELLATION_TREATMENTS.find((t) => t.id === treatment);

  const rankedProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => {
        if (treatment === 'gross') return a.grossRank - b.grossRank;
        if (treatment === 'adjusted') return a.adjustedRank - b.adjustedRank;
        return a.netRank - b.netRank;
      })
      .map((p) => {
        const selectedRank =
          treatment === 'gross'
            ? p.grossRank
            : treatment === 'adjusted'
              ? p.adjustedRank
              : p.netRank;
        const selectedRevenueInr =
          treatment === 'gross'
            ? p.grossRevenueInr
            : treatment === 'adjusted'
              ? p.adjustedRevenueInr
              : p.netRevenueInr;
        const shiftFromGross = p.grossRank - selectedRank;
        return {
          ...p,
          selectedRank,
          selectedRevenueInr,
          shiftFromGross,
        };
      });
  }, [products, treatment]);

  const chartData = useMemo(() => {
    return rankedProducts.slice(0, compact ? 5 : 7).map((p) => ({
      name: p.name.length > 14 ? `${p.name.slice(0, 12)}…` : p.name,
      grossInr: p.grossRevenueInr,
      netInr: p.netRevenueInr,
      adjustedInr: p.adjustedRevenueInr,
    }));
  }, [rankedProducts, compact]);

  return (
    <motion.section
      aria-label="Cancellation impact analysis"
      initial={{ opacity: 1, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="rp-card rp-card-interactive p-6"
    >
      {/* Header & Treatment Toggle */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-primary)] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
            True Demand Beyond Cancellations
          </h2>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Switch accounting treatments to see how cancellations reshape INR revenue and SKU rank
          </p>
        </div>

        <div
          role="group"
          aria-label="Cancellation accounting treatment"
          className="inline-flex flex-wrap rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-0.5"
        >
          {CANCELLATION_TREATMENTS.map((opt) => {
            const active = treatment === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTreatment(opt.id)}
                aria-pressed={active}
                className={`rp-interactive rounded-[4px] px-3 py-1.5 text-[12px] font-medium ${
                  active
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--accent-orange-text)]'
                    : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Hairline-Divided Summary Strip */}
      <div className="mt-4 grid grid-cols-1 divide-y divide-[var(--border-primary)] rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Gross Revenue (₹)
          </span>
          <span className="mt-1 block font-heading text-[20px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatInr(summary.grossTotalInr)}
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--text-secondary)] tabular-nums">
            {formatNumber(summary.totalGrossOrders)} placed orders
          </span>
        </div>

        <div className="p-4">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Net Revenue (₹)
          </span>
          <span className="mt-1 block font-heading text-[20px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatInr(summary.netTotalInr)}
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--accent-orange-text)] tabular-nums">
            -{formatInr(summary.cancelledTotalInr)} cancelled ({summary.cancellationRatePct}%)
          </span>
        </div>

        <div className="p-4">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Adjusted (Net of Returns)
          </span>
          <span className="mt-1 block font-heading text-[20px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatInr(summary.adjustedTotalInr)}
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--text-secondary)]">
            Excludes partial post-delivery refunds
          </span>
        </div>

        <div className="p-4">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Ranking Re-orders
          </span>
          <span className="mt-1 block font-heading text-[20px] font-bold text-[var(--accent-sage-text)] tabular-nums">
            {summary.rankingShiftsCount} / {products.length} SKUs
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--text-secondary)]">
            Shift rank from Gross to Net
          </span>
        </div>
      </div>

      <p className="mt-4 border-l-2 border-[var(--accent-orange)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-[12.5px] text-[var(--text-secondary)]">
        <strong className="font-semibold text-[var(--text-primary)]">
          {activeTreatmentMeta?.label}:
        </strong>{' '}
        {activeTreatmentMeta?.description}
      </p>

      {/* Treatment Comparison Chart + Ranking Shifts Table */}
      <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Chart */}
        <div className="xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-[14px] font-semibold text-[var(--text-primary)]">
              Revenue (INR) by Treatment
            </h3>
            <div className="flex items-center gap-3 text-[11.5px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--text-secondary)]" />
                Gross
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-orange)]" />
                Net
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-brown)]" />
                Adjusted
              </span>
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 12, left: 20, bottom: 28 }}
                barGap={3}
              >
                <CartesianGrid
                  stroke="var(--border-primary)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border-primary)' }}
                  tickLine={false}
                  interval={0}
                  padding={{ left: 14, right: 8 }}
                  angle={-18}
                  textAnchor="end"
                  height={56}
                />
                <YAxis
                  tickFormatter={(v) => formatInr(v, { compact: true })}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: 'var(--bg-subtle-hover)', opacity: 0.7 }}
                />
                <Bar
                  dataKey="grossInr"
                  name="Gross (₹)"
                  fill="var(--text-secondary)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                  animationDuration={450}
                />
                <Bar
                  dataKey="netInr"
                  name="Net (₹)"
                  fill="var(--accent-orange)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                  animationDuration={450}
                />
                <Bar
                  dataKey="adjustedInr"
                  name="Adjusted (₹)"
                  fill="var(--accent-brown)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                  animationDuration={450}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Ranking Shifts Table */}
        <div className="xl:col-span-7">
          <h3 className="mb-3 font-heading text-[14px] font-semibold text-[var(--text-primary)]">
            Product Ranking Changes ({activeTreatmentMeta?.shortLabel} vs. Gross Baseline)
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-3">Rank</th>
                  <th className="px-3 py-2.5">Gross</th>
                  <th className="px-3 py-2.5">Shift</th>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5 text-right">Cancel Rate</th>
                  <th className="py-2.5 pl-3 text-right">
                    {activeTreatmentMeta?.shortLabel} Revenue (₹)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-primary)]">
                {(compact ? rankedProducts.slice(0, 6) : rankedProducts).map((p) => (
                  <tr
                    key={p.id}
                    className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                  >
                    <td className="py-2.5 pr-3 font-heading font-bold text-[var(--text-primary)] tabular-nums">
                      #{p.selectedRank}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-secondary)] tabular-nums">
                      #{p.grossRank}
                    </td>
                    <td className="px-3 py-2.5">
                      <RankShiftBadge shift={p.shiftFromGross} />
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="block font-medium text-[var(--text-primary)]">
                        {p.name}
                      </span>
                      <span className="text-[11.5px] text-[var(--text-muted)]">
                        {p.cancelledOrders} cancelled · {formatInr(p.cancelledRevenueInr)} lost
                      </span>
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-medium tabular-nums ${
                        p.cancellationRate >= 10
                          ? 'text-[var(--accent-orange-text)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.cancellationRate.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatInr(p.selectedRevenueInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
