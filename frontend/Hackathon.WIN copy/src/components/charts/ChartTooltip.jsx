import React from 'react';
import { formatInr, formatPercent } from '../../utils/formatters';

export default function ChartTooltip({ active, payload, label, valueType = 'currency' }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="min-w-[216px] rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-popover)]">
      {label && (
        <p className="mb-2 border-b border-[var(--border-primary)] pb-1.5 font-heading text-[12.5px] font-semibold text-[var(--text-primary)]">
          {label}
        </p>
      )}
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const formattedValue =
            valueType === 'percent'
              ? formatPercent(entry.value)
              : formatInr(entry.value);
          return (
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
                {formattedValue}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
