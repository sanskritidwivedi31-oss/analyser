import React, { useState, useMemo } from 'react';
import Icon from '../ui/Icon';
import {
  formatDisplayDateDmy,
  formatDisplayTime12h,
  getShortTzLabel,
} from '../../utils/dateTime';
import { formatInr, formatNumber } from '../../utils/formatters';

function exportToCsv(filename, rows) {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function EntryManagerTable({
  sales = [],
  expenses = [],
  demands = [],
  onEditRecord,
  onDeleteRecord,
}) {
  const [entryType, setEntryType] = useState('sales');
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);

  const [viewingItem, setViewingItem] = useState(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);

  const activeSource =
    entryType === 'sales' ? sales : entryType === 'expenses' ? expenses : demands;

  const availableCategories = useMemo(() => {
    return [
      'all',
      ...Array.from(new Set(activeSource.map((r) => r.category).filter(Boolean))),
    ];
  }, [activeSource]);

  const availableStatuses = useMemo(() => {
    return [
      'all',
      ...Array.from(
        new Set(
          activeSource
            .map((r) => (entryType === 'demands' ? r.demandStatus : r.status))
            .filter(Boolean)
        )
      ),
    ];
  }, [activeSource, entryType]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...activeSource]
      .filter((r) => {
        const origin = r.recordOrigin || 'demo';
        if (originFilter !== 'all' && origin !== originFilter) return false;
        const st = entryType === 'demands' ? r.demandStatus : r.status;
        if (statusFilter !== 'all' && st !== statusFilter) return false;
        if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
        if (fromDate && r.date < fromDate) return false;
        if (toDate && r.date > toDate) return false;
        if (q) {
          const hay = `${r.id} ${r.productName || ''} ${r.sku || ''} ${r.description || ''} ${r.category || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
        if (sortBy === 'amount_desc') {
          return (b.amountInr ?? b.amount ?? b.quantityRequested ?? 0) -
            (a.amountInr ?? a.amount ?? a.quantityRequested ?? 0);
        }
        if (sortBy === 'amount_asc') {
          return (a.amountInr ?? a.amount ?? a.quantityRequested ?? 0) -
            (b.amountInr ?? b.amount ?? b.quantityRequested ?? 0);
        }
        if (sortBy === 'qty_desc') {
          return (b.units ?? b.quantityRequested ?? 0) - (a.units ?? a.quantityRequested ?? 0);
        }
        return b.date === a.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date);
      });
  }, [
    activeSource,
    entryType,
    originFilter,
    statusFilter,
    categoryFilter,
    fromDate,
    toDate,
    search,
    sortBy,
  ]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleTypeSwitch = (nextType) => {
    setEntryType(nextType);
    setStatusFilter('all');
    setCategoryFilter('all');
    setPage(1);
  };

  const handleExportCsv = () => {
    const rows = filtered.map((r) => ({
      id: r.id,
      type: entryType,
      origin: r.recordOrigin || 'demo',
      sourceType: r.sourceType || 'Manual',
      date_dmy: formatDisplayDateDmy(r.date),
      time: formatDisplayTime12h(r.time || '12:00'),
      timezone: r.timezone || 'Asia/Kolkata',
      timestampUtc: r.timestampUtc || '',
      productOrCategory: r.productName || r.category,
      category: r.category || '',
      quantity: r.units ?? r.quantityRequested ?? '',
      originalAmount: r.originalAmount ?? r.amount ?? '',
      originalCurrency: r.originalCurrency || r.currency || '',
      amountInr: r.amountInr ?? '',
      status: entryType === 'demands' ? r.demandStatus : r.status,
      description: r.description || r.notes || '',
    }));
    exportToCsv(`retailpulse-${entryType}-entries.csv`, rows);
  };

  const inputClass =
    'rp-interactive h-9 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2.5 text-[12.5px] text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none';

  return (
    <section aria-label="All recorded entries" className="rp-card p-6">
      {/* Header & Type Switcher */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-primary)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
            Entry Management &amp; Audit Table
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Search, filter, sort, inspect, export, edit, or delete manual records ({filtered.length} matching)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Entry record type"
            className="inline-flex rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-0.5"
          >
            {[
              { id: 'sales', label: `Sales (${sales.length})` },
              { id: 'expenses', label: `Expenses (${expenses.length})` },
              { id: 'demands', label: `Demand (${demands.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTypeSwitch(t.id)}
                className={`rounded-[4px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  entryType === t.id
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--accent-orange-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="rp-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:opacity-50"
          >
            <Icon name="fa-solid fa-file-csv" className="text-[12px] text-[var(--accent-sage)]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Icon
            name="fa-solid fa-magnifying-glass"
            className="pointer-events-none absolute left-3 top-2.5 text-[12px] text-[var(--text-secondary)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, product name, description..."
            aria-label="Search entries"
            className={`${inputClass} w-full pl-8`}
          />
        </div>

        <select
          aria-label="Filter by origin"
          value={originFilter}
          onChange={(e) => {
            setOriginFilter(e.target.value);
            setPage(1);
          }}
          className={inputClass}
        >
          <option value="all">Origin: All</option>
          <option value="manual">Origin: Manual Entries</option>
          <option value="demo">Origin: Demo Fixtures</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className={inputClass}
        >
          {availableStatuses.map((st) => (
            <option key={st} value={st}>
              {st === 'all' ? 'Status: All' : `Status: ${st.replace('_', ' ')}`}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className={inputClass}
        >
          {availableCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'all' ? 'Category: All' : cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort entries"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className={inputClass}
        >
          <option value="date_desc">Sort: Newest Date</option>
          <option value="date_asc">Sort: Oldest Date</option>
          <option value="amount_desc">Sort: Highest Amount/Demand</option>
          <option value="amount_asc">Sort: Lowest Amount/Demand</option>
          <option value="qty_desc">Sort: Highest Quantity</option>
        </select>
      </div>

      {/* Custom Date Range Filter */}
      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-secondary)]">
        <label className="inline-flex items-center gap-2">
          <span>From:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className={inputClass}
          />
        </label>
        <label className="inline-flex items-center gap-2">
          <span>To:</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className={inputClass}
          />
        </label>
        {(fromDate || toDate || originFilter !== 'all' || statusFilter !== 'all' || categoryFilter !== 'all' || search) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setOriginFilter('all');
              setStatusFilter('all');
              setCategoryFilter('all');
              setFromDate('');
              setToDate('');
              setPage(1);
            }}
            className="text-[12px] font-medium text-[var(--accent-orange-text)] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
              <th className="py-2.5 pr-3">ID &amp; Origin</th>
              <th className="px-3 py-2.5">Date &amp; Time</th>
              <th className="px-3 py-2.5">Item / Description</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5 text-right">
                {entryType === 'demands' ? 'Req / Fulfilled' : 'Amount (INR)'}
              </th>
              <th className="px-3 py-2.5">Status</th>
              <th className="py-2.5 pl-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-primary)]">
            {pageItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[var(--text-secondary)]">
                  No records match the current filters.
                </td>
              </tr>
            ) : (
              pageItems.map((item) => {
                const isManual = item.recordOrigin === 'manual';
                const statusVal = entryType === 'demands' ? item.demandStatus : item.status;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                  >
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="block font-mono text-[12px] font-medium text-[var(--text-primary)]">
                        {item.id}
                      </span>
                      <span
                        className={`mt-0.5 inline-block rounded-[4px] border border-[var(--border-primary)] px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          isManual
                            ? 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
                            : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {isManual ? 'Manual' : 'Demo'}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                      <span className="block text-[12.5px] text-[var(--text-primary)]">
                        {formatDisplayDateDmy(item.date)}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatDisplayTime12h(item.time || '12:00')} {getShortTzLabel(item.timezone)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="block font-medium text-[var(--text-primary)]">
                        {item.productName || item.description}
                      </span>
                      <span className="block max-w-[260px] truncate text-[11.5px] text-[var(--text-secondary)]">
                        {entryType === 'sales'
                          ? `${item.units} units · ${item.paymentMethod || 'Online'}`
                          : entryType === 'expenses'
                            ? `${item.paymentMethod || 'Bank'} · ${item.notes || item.description}`
                            : `${item.demandSource} · ${item.inquiryCount || 0} inquiries`}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[var(--text-secondary)] whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                      {entryType === 'demands' ? (
                        <span>
                          {formatNumber(item.quantityRequested)} / {formatNumber(item.quantityFulfilled)}
                        </span>
                      ) : (
                        formatInr(item.amountInr ?? item.amount)
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="inline-flex rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--text-primary)]">
                        {String(statusVal || '').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingItem(item)}
                          className="rp-btn-ghost px-2 py-1 text-[11.5px]"
                        >
                          View
                        </button>
                        {isManual && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditRecord(entryType, item)}
                              className="rp-btn-ghost px-2 py-1 text-[11.5px]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItem(item)}
                              className="rp-btn-ghost px-2 py-1 text-[11.5px] text-[var(--accent-orange-text)]"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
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
          Page {safePage} of {totalPages} · {filtered.length} entries
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rp-btn-ghost px-3 py-1.5 text-[12px] disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rp-btn-ghost px-3 py-1.5 text-[12px] disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* View Detail Dialog */}
      {viewingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Entry record details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="rp-card w-full max-w-lg p-6 shadow-[var(--shadow-popover)]">
            <div className="flex items-start justify-between border-b border-[var(--border-primary)] pb-3">
              <div>
                <span className="font-mono text-[11.5px] text-[var(--accent-orange-text)]">
                  {viewingItem.id}
                </span>
                <h4 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
                  {viewingItem.productName || viewingItem.description}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                aria-label="Close entry details"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Icon name="fa-solid fa-xmark" className="text-[14px]" />
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-[12.5px]">
              <div>
                <dt className="text-[var(--text-muted)]">Origin / Source</dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {viewingItem.recordOrigin === 'manual' ? 'Manual Entry' : 'Demo Fixture'} ({viewingItem.sourceType || 'Manual'})
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Local Date &amp; Time</dt>
                <dd className="font-medium text-[var(--text-primary)] tabular-nums">
                  {formatDisplayDateDmy(viewingItem.date)} · {formatDisplayTime12h(viewingItem.time || '12:00')} {getShortTzLabel(viewingItem.timezone)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">UTC Timestamp</dt>
                <dd className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {viewingItem.timestampUtc || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">User / Workspace ID</dt>
                <dd className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {viewingItem.userId || 'guest-workspace'}
                </dd>
              </div>
              {entryType !== 'demands' && (
                <>
                  <div>
                    <dt className="text-[var(--text-muted)]">Original Amount</dt>
                    <dd className="font-medium text-[var(--text-primary)] tabular-nums">
                      {viewingItem.originalAmount ?? viewingItem.amount}{' '}
                      {viewingItem.originalCurrency || viewingItem.currency || 'INR'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Converted Amount (INR)</dt>
                    <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatInr(viewingItem.amountInr ?? viewingItem.amount)}
                    </dd>
                  </div>
                </>
              )}
            </dl>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                className="rp-btn-primary px-4 py-2 text-[12.5px]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete entry"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="rp-card w-full max-w-md p-6 shadow-[var(--shadow-popover)]">
            <h4 className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
              Confirm Delete Record
            </h4>
            <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
              Are you sure you want to permanently remove{' '}
              <strong className="font-mono text-[var(--text-primary)]">
                {confirmDeleteItem.id}
              </strong>
              ? Dashboard KPIs, charts, and totals will recalculate immediately.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="rp-btn-ghost px-4 py-2 text-[12.5px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDeleteItem;
                  setConfirmDeleteItem(null);
                  await onDeleteRecord(entryType, target.id);
                }}
                className="rp-btn-primary px-4 py-2 text-[12.5px]"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
