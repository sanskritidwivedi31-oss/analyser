import React from 'react';
import { formatInr, formatNumber, formatPercent } from '../../utils/formatters';

export default function FinancialOverviewStrip({
  financialSummary,
  categoryBreakdown = [],
  compact = false,
}) {
  if (!financialSummary) return null;

  const {
    totalExpensesInr,
    netProfitInr,
    profitMarginPct,
    avgTransactionValueInr,
    transactionCounts,
  } = financialSummary;

  const isProfitable = netProfitInr >= 0;

  return (
    <section aria-label="Financial and category summary" className="space-y-4">
      {/* Hairline-divided Financial & Transaction Status Strip */}
      <div className="rp-card grid grid-cols-1 divide-y divide-[var(--border-primary)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4 sm:p-5">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Total Expenses (₹)
          </span>
          <span className="mt-1.5 block font-heading text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatInr(totalExpensesInr)}
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--text-secondary)]">
            COGS, fulfillment, marketing &amp; ops
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Net Profit (₹)
            </span>
            <span
              className={`rounded-[4px] border border-[var(--border-primary)] px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                isProfitable
                  ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                  : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
              }`}
            >
              {formatPercent(profitMarginPct, { showSign: false })} margin
            </span>
          </div>
          <span
            className={`mt-1.5 block font-heading text-[22px] font-bold tabular-nums ${
              isProfitable ? 'text-[var(--accent-sage-text)]' : 'text-[var(--accent-orange-text)]'
            }`}
          >
            {formatInr(netProfitInr)}
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--text-secondary)]">
            Completed revenue minus expenses
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Avg. Transaction Value
          </span>
          <span className="mt-1.5 block font-heading text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
            {formatInr(avgTransactionValueInr)}
          </span>
          <span className="mt-1 block text-[11.5px] text-[var(--text-secondary)]">
            Across {formatNumber((transactionCounts?.completed || 0) + (transactionCounts?.partialReturn || 0))} fulfilled orders
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
            Transaction Statuses
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums">
            <span className="font-semibold text-[var(--accent-sage-text)]">
              {formatNumber(transactionCounts?.completed || 0)} Completed
            </span>
            <span className="text-[var(--text-secondary)]">
              {formatNumber(transactionCounts?.pending || 0)} Pending
            </span>
            <span className="text-[var(--accent-orange-text)]">
              {formatNumber(transactionCounts?.failed || 0)} Failed
            </span>
          </div>
          <span className="mt-1.5 block text-[11px] text-[var(--text-muted)]">
            Pending &amp; failed excluded from revenue
          </span>
        </div>
      </div>

      {/* Category-wise Revenue Breakdown */}
      {!compact && categoryBreakdown.length > 0 && (
        <div className="rp-card p-6">
          <div className="flex flex-col gap-1 border-b border-[var(--border-primary)] pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-heading text-[16px] font-semibold text-[var(--text-primary)]">
                Category-wise Revenue Breakdown (INR)
              </h3>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                Aggregated from completed transactions in the selected period
              </p>
            </div>
            <span className="text-[11.5px] text-[var(--text-muted)]">
              {categoryBreakdown.length} active categories
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {categoryBreakdown.map((cat) => {
              const isPos = cat.growthPct >= 0;
              return (
                <div key={cat.category} className="rp-surface-secondary p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] font-medium text-[var(--text-secondary)]">
                      {cat.category}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                      {cat.sharePct}%
                    </span>
                  </div>
                  <p className="mt-1.5 font-heading text-[17px] font-bold text-[var(--text-primary)] tabular-nums">
                    {formatInr(cat.revenueInr)}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-[var(--text-secondary)]">{cat.orders} orders</span>
                    <span
                      className={
                        isPos
                          ? 'font-semibold text-[var(--accent-sage-text)]'
                          : 'font-semibold text-[var(--accent-orange-text)]'
                      }
                    >
                      {formatPercent(cat.growthPct)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
