import React from 'react';
import { motion } from 'framer-motion';
import Icon from '../ui/Icon';
import { formatInr, formatSignedInr, formatPercent } from '../../utils/formatters';

const TONE_MAP = {
  sage: 'border border-[var(--border-primary)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]',
  mustard:
    'border border-[var(--border-primary)] bg-[var(--accent-brown-soft)] text-[var(--text-primary)]',
  terracotta:
    'border border-[var(--border-primary)] bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]',
};

function formatInsightEvidence(item) {
  const m = item.metrics || {};
  switch (item.evidenceType) {
    case 'growth':
      return `${formatPercent(m.percentChange)} net revenue change (${formatInr(m.currentInr)} vs. ${formatInr(m.comparisonInr)})`;
    case 'cancellation':
      return `${m.productName}: ${m.cancellationRate}% cancellation rate (${formatInr(m.cancelledInr)} cancelled; Gross rank #${m.grossRank} → Net rank #${m.netRank})`;
    case 'profit':
      return `${formatInr(m.netProfitInr)} net profit (${formatPercent(m.profitMarginPct, { showSign: false })} margin) on ${formatInr(m.revenueInr)} revenue minus ${formatInr(m.expensesInr)} expenses`;
    case 'decline':
      return `${formatPercent(m.percentChange)} net revenue change (${formatSignedInr(m.deltaInr)}; ${formatInr(m.currentInr)} vs. ${formatInr(m.comparisonInr)})`;
    default:
      return item.evidence || '';
  }
}

export default function BusinessInsights({ insights, isDemoMode = true, compact = false }) {
  const displayedInsights = compact ? insights.slice(0, 2) : insights;

  return (
    <motion.section
      aria-label="Business insights"
      initial={{ opacity: 1, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="space-y-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
            Actionable Merchandising Signals
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Calculated directly from underlying transaction and expense records
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
          <Icon
            name="fa-solid fa-circle-info"
            className={`shrink-0 text-[12px] ${
              isDemoMode ? 'text-[var(--accent-orange-text)]' : 'text-[var(--accent-sage-text)]'
            }`}
          />
          <span>
            {isDemoMode
              ? 'DEMO MODE — Derived from sample transaction ledger'
              : 'LIVE DATA — Derived from database telemetry'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {displayedInsights.map((item) => {
          const badgeStyle = TONE_MAP[item.tone] || TONE_MAP.sage;
          const evidenceText = formatInsightEvidence(item);
          return (
            <article
              key={item.id}
              className="rp-card rp-card-interactive flex flex-col justify-between p-6"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${badgeStyle}`}
                  >
                    {item.category}
                  </span>
                  {item.affectedProducts?.length > 0 && (
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                      {item.affectedProducts.join(' · ')}
                    </span>
                  )}
                </div>

                <h3 className="mt-3 font-heading text-[16px] font-semibold leading-snug text-[var(--text-primary)]">
                  {item.title}
                </h3>

                <div className="mt-3 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-2 text-[12.5px] font-medium text-[var(--text-primary)] tabular-nums">
                  {evidenceText}
                </div>

                <p className="mt-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  {item.summary}
                </p>
              </div>

              <div className="mt-5 border-t border-[var(--border-primary)] pt-4">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Recommended Actions
                </span>
                <ul className="mt-2 space-y-2">
                  {item.actions.map((action, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-[12.5px] leading-snug text-[var(--text-primary)]"
                    >
                      <Icon
                        name="fa-solid fa-arrow-right"
                        className="mt-1 shrink-0 text-[10.5px] text-[var(--accent-orange)]"
                      />
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </motion.section>
  );
}
