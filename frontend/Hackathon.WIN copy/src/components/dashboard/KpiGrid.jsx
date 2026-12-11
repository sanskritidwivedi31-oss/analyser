import React from 'react';
import { motion } from 'framer-motion';
import Icon from '../ui/Icon';
import { formatInr, formatNumber, formatPercent } from '../../utils/formatters';

export default function KpiGrid({ kpis, comparisonLabel }) {
  const formatMetric = (value, format) =>
    format === 'currency' ? formatInr(value) : formatNumber(value);

  const gridColsClass =
    kpis.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-4';

  return (
    <section aria-label="Key performance indicators">
      <div
        className={`rp-card grid grid-cols-1 divide-y divide-[var(--border-primary)] sm:divide-x sm:divide-y-0 ${gridColsClass}`}
      >
        {kpis.map((kpi, idx) => {
          const isPositive = kpi.changePct > 0;
          const isNegative = kpi.changePct < 0;

          const badgeClasses = isPositive
            ? 'border border-[var(--border-primary)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
            : isNegative
              ? 'border border-[var(--border-primary)] bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
              : 'border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]';

          const trendIcon = isPositive
            ? 'fa-solid fa-arrow-trend-up'
            : isNegative
              ? 'fa-solid fa-arrow-trend-down'
              : 'fa-solid fa-minus';

          return (
            <motion.article
              key={kpi.id}
              initial={{ opacity: 1, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04, ease: 'easeOut' }}
              className="rp-interactive flex flex-col justify-between p-5 hover:bg-[var(--bg-subtle-hover)]"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-[13px] font-medium text-[var(--text-secondary)]">
                  {kpi.label}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${badgeClasses}`}
                >
                  <Icon
                    name={trendIcon}
                    className={`text-[10px] ${
                      isPositive
                        ? 'text-[var(--accent-sage)]'
                        : isNegative
                          ? 'text-[var(--accent-orange)]'
                          : 'text-[var(--text-secondary)]'
                    }`}
                  />
                  {formatPercent(kpi.changePct)}
                </span>
              </div>

              <div className="mt-4">
                <p className="font-heading text-[28px] font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
                  {formatMetric(kpi.value, kpi.format)}
                </p>
              </div>

              <div className="mt-4 flex flex-col gap-1 border-t border-[var(--border-primary)] pt-3 text-[12px] text-[var(--text-secondary)]">
                <span className="font-medium text-[var(--text-secondary)] tabular-nums">
                  {comparisonLabel}: {formatMetric(kpi.previousValue, kpi.format)}
                </span>
                <span className="text-[11.5px] text-[var(--text-muted)]">{kpi.note}</span>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
