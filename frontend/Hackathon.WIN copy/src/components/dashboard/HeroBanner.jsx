import React from 'react';
import Icon from '../ui/Icon';
import { formatInr } from '../../utils/formatters';

export default function HeroBanner({
  cancellationSummary,
  dateLabel,
  onNavigate,
}) {
  const spreadInr =
    (cancellationSummary?.grossTotalInr || 0) - (cancellationSummary?.netTotalInr || 0);

  return (
    <section
      aria-label="Executive retail pulse spotlight"
      className="border-b border-[var(--border-primary)] pb-8 pt-2"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 border-l-2 border-[var(--accent-orange)] pl-2.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-[var(--accent-orange-text)]">
            <span>Merchandising Command · {dateLabel}</span>
          </div>

          <h2 className="mt-3 font-heading text-[28px] font-bold leading-[1.14] tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            Command Revenue Clarity Beyond Gross Bookings
          </h2>

          <p className="mt-3 text-[14px] leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
            Isolate high-velocity SKUs, measure period momentum cleanly in INR (₹), and
            surface where cancellations distort product rankings before restock capital commits.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('cancellations')}
              className="rp-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-[13px]"
            >
              <span>Audit Ranking Shifts</span>
              <Icon name="fa-solid fa-arrow-right" className="text-[11px]" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="rp-btn-ghost inline-flex items-center gap-2 px-4 py-2.5 text-[13px]"
            >
              <Icon
                name="fa-solid fa-boxes-stacked"
                className="text-[12px] text-[var(--accent-brown)]"
              />
              <span>Inspect SKU Momentum</span>
            </button>
          </div>
        </div>

        {/* Clean architectural metric inset */}
        <div className="rp-card rp-card-interactive grid shrink-0 grid-cols-2 divide-x divide-[var(--border-primary)] sm:min-w-[312px]">
          <div className="p-4">
            <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Gross-to-Net Drag (₹)
            </span>
            <span className="mt-1 block font-heading text-[20px] font-semibold text-[var(--accent-orange-text)] tabular-nums">
              -{formatInr(spreadInr)}
            </span>
          </div>
          <div className="p-4">
            <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              SKU Rank Re-orders
            </span>
            <span className="mt-1 block font-heading text-[20px] font-semibold text-[var(--text-primary)] tabular-nums">
              {cancellationSummary?.rankingShiftsCount ?? 0} Shifts
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
