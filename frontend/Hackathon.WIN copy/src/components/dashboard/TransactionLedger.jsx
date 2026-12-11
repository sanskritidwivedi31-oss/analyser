import React, { useState, useEffect } from 'react';
import Icon from '../ui/Icon';
import FilterSelect from '../ui/FilterSelect';
import { fetchTransactionPage } from '../../services/dataProvider';
import { formatInr } from '../../utils/formatters';
import {
  formatDisplayDateDmy,
  formatDisplayTime12h,
  getShortTzLabel,
} from '../../utils/dateTime';

const STATUS_OPTIONS = [
  { id: 'all', label: 'All Statuses' },
  { id: 'completed', label: 'Completed' },
  { id: 'pending', label: 'Pending' },
  { id: 'failed', label: 'Failed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'partial_return', label: 'Partial Return' },
];

const STATUS_BADGE_MAP = {
  completed: 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]',
  partial_return: 'bg-[var(--accent-brown-soft)] text-[var(--text-primary)]',
  pending: 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]',
  failed: 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]',
  cancelled: 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]',
};

function formatOriginalAmount(tx) {
  const currency = tx.originalCurrency || tx.currency || 'INR';
  const amount = tx.originalAmount ?? tx.amount ?? 0;
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`;
  }
  return formatInr(amount);
}

export default function TransactionLedger({
  transactionsInWindow = [],
  dateRange,
  liveUsdToInrRate,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagedResult, setPagedResult] = useState({
    items: [],
    pagination: { page: 1, pageSize: 8, totalItems: 0, totalPages: 1 },
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPage(1);
  }, [dateRange, statusFilter, search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchTransactionPage({
      transactionsInWindow,
      dateRange,
      liveUsdToInrRate,
      statusFilter,
      search,
      page,
      pageSize: 8,
      signal: controller.signal,
    })
      .then((res) => {
        setPagedResult(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load transaction ledger.');
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [transactionsInWindow, dateRange, liveUsdToInrRate, statusFilter, search, page]);

  const { items, pagination } = pagedResult;

  return (
    <section aria-label="Transaction records ledger" className="rp-card p-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border-primary)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
            Transaction Records Ledger (INR)
          </h3>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Underlying validated records powering all revenue, profit, and SKU metrics ({pagination.totalItems} matching)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Icon
              name="fa-solid fa-magnifying-glass"
              className="pointer-events-none absolute left-3 top-2.5 text-[12px] text-[var(--text-secondary)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, product, note..."
              aria-label="Search transaction records"
              className="rp-interactive h-8.5 w-52 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] pl-8 pr-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <FilterSelect
            label="Filter by transaction status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={setStatusFilter}
            compact
          />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-[6px] border border-[var(--border-strong)] bg-[var(--accent-orange-soft)] px-4 py-3 text-[13px] text-[var(--text-primary)]"
        >
          {error}
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-3">ID &amp; Date</th>
                  <th className="px-3 py-2.5">Description</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Original</th>
                  <th className="py-2.5 pl-3 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-primary)]">
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--text-secondary)]">
                      Loading transaction records…
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--text-secondary)]">
                      No transactions match the selected filter.
                    </td>
                  </tr>
                ) : (
                  items.map((tx) => {
                    const badgeClass =
                      STATUS_BADGE_MAP[tx.status] || STATUS_BADGE_MAP.pending;
                    const isUsd = (tx.originalCurrency || tx.currency) === 'USD';
                    return (
                      <tr
                        key={tx.id}
                        className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                      >
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span className="block font-mono text-[12px] font-medium text-[var(--text-primary)]">
                            {tx.id}
                          </span>
                          <span className="text-[11.5px] text-[var(--text-muted)] tabular-nums">
                            {formatDisplayDateDmy(tx.date)} · {formatDisplayTime12h(tx.time || '12:00')} {getShortTzLabel(tx.timezone)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="block font-medium text-[var(--text-primary)]">
                            {tx.productName}
                          </span>
                          <span className="block max-w-[300px] truncate text-[11.5px] text-[var(--text-secondary)]">
                            {tx.description}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-[var(--text-secondary)] whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11px] font-semibold capitalize ${badgeClass}`}
                          >
                            {tx.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right text-[12px] text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          <span>{formatOriginalAmount(tx)}</span>
                          {isUsd && tx.appliedFxRate && (
                            <span className="block text-[10.5px] text-[var(--text-muted)]">
                              @ ₹{Number(tx.appliedFxRate).toFixed(2)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                          {formatInr(tx.amountInr)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-primary)] pt-4 text-[12.5px] text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
            <span className="tabular-nums">
              Page {pagination.page} of {pagination.totalPages} · {pagination.totalItems} records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rp-btn-ghost px-3 py-1.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="rp-btn-ghost px-3 py-1.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
