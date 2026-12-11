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
import ChartTooltip from '../charts/ChartTooltip';
import FilterSelect from '../ui/FilterSelect';
import Icon from '../ui/Icon';
import {
  formatInr,
  formatSignedInr,
  formatPercent,
  formatNumber,
} from '../../utils/formatters';

function ProductMovementList({ title, subtitle, items, variant }) {
  const isGrowth = variant === 'growth';

  return (
    <article className="rp-card rp-card-interactive p-5">
      <div className="flex items-start justify-between border-b border-[var(--border-primary)] pb-3">
        <div>
          <h3 className="font-heading text-[15px] font-semibold text-[var(--text-primary)]">
            {title}
          </h3>
          <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{subtitle}</p>
        </div>
        <span
          className={`inline-flex items-center rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11px] font-semibold ${
            isGrowth
              ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
              : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
          }`}
        >
          {isGrowth ? 'Expanding' : 'Contracting'}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="py-6 text-[12.5px] text-[var(--text-secondary)]">
          No SKUs in this direction for the selected period.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border-primary)]">
          {items.slice(0, 4).map((product) => (
            <li
              key={product.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                  {product.name}
                </p>
                <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                  {product.sku} · {product.category}
                </p>
              </div>

              <div className="shrink-0 text-right tabular-nums">
                <p
                  className={`inline-flex items-center justify-end gap-1 text-[13px] font-semibold ${
                    isGrowth ? 'text-[var(--accent-sage-text)]' : 'text-[var(--accent-orange-text)]'
                  }`}
                >
                  <Icon
                    name={
                      isGrowth
                        ? 'fa-solid fa-arrow-trend-up'
                        : 'fa-solid fa-arrow-trend-down'
                    }
                    className="text-[10.5px]"
                  />
                  {formatPercent(product.percentChange)}
                </p>
                <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                  {formatSignedInr(product.absoluteChangeInr)} ({formatInr(product.netRevenueInr)})
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export default function ProductPerformance({
  products,
  growingProducts,
  decliningProducts,
  comparisonLabel,
  compact = false,
}) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('percentChange');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...products]
      .filter((p) => selectedCategory === 'All' || p.category === selectedCategory)
      .filter(
        (p) =>
          !query ||
          p.name.toLowerCase().includes(query) ||
          p.sku.toLowerCase().includes(query) ||
          p.category.toLowerCase().includes(query)
      )
      .sort((a, b) => {
        if (sortBy === 'netSales') return b.netRevenueInr - a.netRevenueInr;
        if (sortBy === 'absoluteChange') return b.absoluteChangeInr - a.absoluteChangeInr;
        return b.percentChange - a.percentChange;
      });
  }, [products, selectedCategory, searchQuery, sortBy]);

  const chartData = useMemo(() => {
    const base = compact
      ? [...products].sort((a, b) => b.netRevenueInr - a.netRevenueInr).slice(0, 6)
      : filteredProducts.slice(0, 8);
    return base.map((p) => ({
      name: p.name.length > 22 ? `${p.name.slice(0, 20)}…` : p.name,
      fullName: p.name,
      currentInr: p.netRevenueInr,
      comparisonInr: p.comparisonRevenueInr,
    }));
  }, [products, filteredProducts, compact]);

  const leadGrower = growingProducts?.[0];

  return (
    <motion.section
      aria-label="Product performance"
      initial={{ opacity: 1, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="space-y-4"
    >
      {/* Clean Editorial Spotlight Strip on Dedicated Product View */}
      {!compact && leadGrower && (
        <div className="border-b border-[var(--border-primary)] pb-6 pt-1">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center border-l-2 border-[var(--accent-sage)] pl-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-sage-text)]">
                Category Velocity Leader
              </span>
              <h2 className="mt-2 font-heading text-[22px] font-bold text-[var(--text-primary)]">
                {leadGrower.name} drives {formatPercent(leadGrower.percentChange)} expansion
              </h2>
              <p className="mt-1 max-w-2xl text-[13px] text-[var(--text-secondary)]">
                {leadGrower.category} ({leadGrower.sku}) generated{' '}
                {formatInr(leadGrower.netRevenueInr)} in net revenue across{' '}
                {formatNumber(leadGrower.unitsSold)} units with a{' '}
                {leadGrower.cancellationRate.toFixed(1)}% cancellation rate.
              </p>
            </div>
            <div className="rp-card rp-card-interactive shrink-0 px-5 py-3 text-right">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-secondary)]">
                Net Revenue Gain (₹)
              </span>
              <span className="mt-0.5 block font-heading text-[22px] font-bold text-[var(--accent-sage-text)] tabular-nums">
                {formatSignedInr(leadGrower.absoluteChangeInr)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Top Growing & Declining Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProductMovementList
          title="Top Growing Products"
          subtitle={`Breakout percentage expansion (${comparisonLabel})`}
          items={growingProducts}
          variant="growth"
        />
        <ProductMovementList
          title="Top Declining Products"
          subtitle={`Steepest contraction (${comparisonLabel})`}
          items={decliningProducts}
          variant="decline"
        />
      </div>

      {/* Product-wise Sales Comparison Chart & Table */}
      <div className="rp-card rp-card-interactive p-6">
        <div className="flex flex-col gap-4 border-b border-[var(--border-primary)] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
              SKU Momentum &amp; Revenue Comparison (INR)
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Net product revenue in ₹ computed from completed ledger orders ({comparisonLabel.toLowerCase()})
            </p>
          </div>

          {!compact && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Icon
                  name="fa-solid fa-magnifying-glass"
                  className="pointer-events-none absolute left-3 top-2.5 text-[12px] text-[var(--text-secondary)]"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter SKU or product..."
                  aria-label="Filter products by name or SKU"
                  className="rp-interactive h-8.5 w-48 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] pl-8 pr-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <FilterSelect
                label="Filter by category"
                value={selectedCategory}
                options={categories.map((cat) => ({ id: cat, label: cat }))}
                onChange={setSelectedCategory}
                compact
              />

              <FilterSelect
                label="Sort products"
                value={sortBy}
                options={[
                  { id: 'percentChange', label: 'Sort: % Change' },
                  { id: 'absoluteChange', label: 'Sort: ₹ Change' },
                  { id: 'netSales', label: 'Sort: Revenue (₹)' },
                ]}
                onChange={setSortBy}
                compact
              />
            </div>
          )}
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-5 text-[12px] text-[var(--text-secondary)]">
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

        {/* Chart */}
        {chartData.length > 0 ? (
          <div className="mt-4 h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 8, right: 16, left: 8, bottom: 4 }}
                barGap={4}
              >
                <CartesianGrid
                  stroke="var(--border-primary)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatInr(v, { compact: true })}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--border-primary)' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={156}
                  tick={{ fill: 'var(--text-primary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: 'var(--bg-subtle-hover)', opacity: 0.7 }}
                />
                <Bar
                  dataKey="currentInr"
                  name="Current Revenue (₹)"
                  fill="var(--accent-orange)"
                  radius={[0, 3, 3, 0]}
                  barSize={10}
                  animationDuration={450}
                />
                <Bar
                  dataKey="comparisonInr"
                  name={comparisonLabel}
                  fill="var(--accent-brown)"
                  radius={[0, 3, 3, 0]}
                  barSize={10}
                  animationDuration={450}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-10 text-center text-[13px] text-[var(--text-secondary)]">
            No products match the selected filter criteria.
          </p>
        )}

        {/* Full Comparison Table */}
        {!compact && (
          <div className="mt-6 overflow-x-auto border-t border-[var(--border-primary)] pt-4">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-4">Product</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5 text-right">Units</th>
                  <th className="px-3 py-2.5 text-right">Current Revenue (₹)</th>
                  <th className="px-3 py-2.5 text-right">{comparisonLabel} (₹)</th>
                  <th className="px-3 py-2.5 text-right">₹ Change</th>
                  <th className="py-2.5 pl-3 text-right">% Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-primary)]">
                {filteredProducts.map((p) => {
                  const isPos = p.absoluteChangeInr >= 0;
                  return (
                    <tr
                      key={p.id}
                      className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                    >
                      <td className="py-3 pr-4">
                        <span className="block font-medium text-[var(--text-primary)]">
                          {p.name}
                        </span>
                        <span className="text-[11.5px] text-[var(--text-muted)]">{p.sku}</span>
                      </td>
                      <td className="px-3 py-3 text-[var(--text-secondary)]">{p.category}</td>
                      <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {formatNumber(p.unitsSold)}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-[var(--text-primary)] tabular-nums">
                        {formatInr(p.netRevenueInr)}
                      </td>
                      <td className="px-3 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {formatInr(p.comparisonRevenueInr)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-medium tabular-nums ${
                          isPos ? 'text-[var(--accent-sage-text)]' : 'text-[var(--accent-orange-text)]'
                        }`}
                      >
                        {formatSignedInr(p.absoluteChangeInr)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <span
                          className={`inline-flex items-center rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${
                            isPos
                              ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                              : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
                          }`}
                        >
                          {formatPercent(p.percentChange)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.section>
  );
}
