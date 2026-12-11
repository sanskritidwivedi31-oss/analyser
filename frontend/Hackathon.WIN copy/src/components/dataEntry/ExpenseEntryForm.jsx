import React, { useState, useEffect } from 'react';
import Icon from '../ui/Icon';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  generateUniqueRecordId,
  validateExpenseInput,
} from '../../domain/recordSchemas';
import { getCurrentLocalDateAndTime, DEFAULT_BUSINESS_TIMEZONE } from '../../utils/dateTime';

function buildInitialExpense(editingRecord) {
  if (editingRecord) {
    return {
      id: editingRecord.id,
      category: editingRecord.category || EXPENSE_CATEGORIES[0],
      description: editingRecord.description || '',
      amount: String(editingRecord.amount ?? ''),
      currency: editingRecord.currency || 'INR',
      paymentMethod: editingRecord.paymentMethod || PAYMENT_METHODS[2],
      date: editingRecord.date,
      time: editingRecord.time || '12:00',
      status: editingRecord.status || 'posted',
      notes: editingRecord.notes || '',
    };
  }
  const nowLocal = getCurrentLocalDateAndTime(DEFAULT_BUSINESS_TIMEZONE);
  return {
    id: generateUniqueRecordId('EXP'),
    category: EXPENSE_CATEGORIES[0],
    description: '',
    amount: '',
    currency: 'INR',
    paymentMethod: PAYMENT_METHODS[2],
    date: nowLocal.dateYmd,
    time: nowLocal.timeHm,
    status: 'posted',
    notes: '',
  };
}

export default function ExpenseEntryForm({
  existingExpenseIds = [],
  editingRecord = null,
  onCancelEdit,
  onSubmitExpense,
}) {
  const [form, setForm] = useState(() => buildInitialExpense(editingRecord));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(buildInitialExpense(editingRecord));
    setErrors({});
  }, [editingRecord]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const idSet = new Set(
      editingRecord
        ? existingExpenseIds.filter((id) => id !== editingRecord.id)
        : existingExpenseIds
    );
    const check = validateExpenseInput(form, idSet);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSubmitExpense(
        { ...form, timezone: DEFAULT_BUSINESS_TIMEZONE },
        Boolean(editingRecord)
      );
      if (!editingRecord) {
        setForm(buildInitialExpense(null));
      }
    } catch (err) {
      setErrors(err?.validationErrors || { form: err.message || 'Failed to save expense.' });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'rp-interactive w-full rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none';

  return (
    <form onSubmit={handleSubmit} noValidate className="rp-card p-6">
      <div className="flex flex-col gap-2 border-b border-[var(--border-primary)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
            {editingRecord ? `Edit Expense (${editingRecord.id})` : 'Add Business Expense'}
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Posted and pending expenses feed into Total Expenses and Net Profit calculations.
          </p>
        </div>

        {!editingRecord && (
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({ ...prev, id: generateUniqueRecordId('EXP') }))
            }
            className="rp-btn-ghost inline-flex items-center gap-1.5 self-start px-3 py-1.5 text-[12px]"
          >
            <Icon name="fa-solid fa-rotate" className="text-[11px]" />
            <span>Regenerate ID</span>
          </button>
        )}
      </div>

      {errors.form && (
        <div
          role="alert"
          className="mt-4 rounded-[6px] border border-[var(--border-strong)] bg-[var(--accent-orange-soft)] px-3.5 py-2.5 text-[13px] text-[var(--accent-orange-text)]"
        >
          {errors.form}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Expense ID *
          </label>
          <input
            type="text"
            value={form.id}
            readOnly={Boolean(editingRecord)}
            onChange={(e) => setForm((p) => ({ ...p, id: e.target.value }))}
            className={`${inputClass} font-mono ${editingRecord ? 'opacity-75' : ''}`}
          />
          {errors.id && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.id}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Expense Category *
          </label>
          <select
            aria-label="Expense category"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className={inputClass}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Description *
          </label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="e.g., Packaging carton restock batch"
            className={inputClass}
          />
          {errors.description && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.description}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Amount *
          </label>
          <input
            type="number"
            min="0.01"
            step="any"
            value={form.amount}
            onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
            placeholder="e.g., 18500"
            className={`${inputClass} tabular-nums`}
          />
          {errors.amount && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.amount}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Currency *
          </label>
          <select
            aria-label="Expense currency"
            value={form.currency}
            onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
            className={inputClass}
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Payment Method *
          </label>
          <select
            aria-label="Expense payment method"
            value={form.paymentMethod}
            onChange={(e) => setForm((p) => ({ ...p, paymentMethod: e.target.value }))}
            className={inputClass}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Date *
          </label>
          <input
            type="date"
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
            className={inputClass}
          />
          {errors.date && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.date}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Time (IST) *
          </label>
          <input
            type="time"
            value={form.time}
            onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
            className={inputClass}
          />
          {errors.time && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.time}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Expense Status *
          </label>
          <select
            aria-label="Expense status"
            value={form.status}
            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            className={inputClass}
          >
            <option value="posted">Posted (Included in Expenses)</option>
            <option value="pending">Pending (Included in Expenses)</option>
            <option value="void">Void (Excluded)</option>
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Notes (Optional)
          </label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Vendor invoice reference or cost center"
            className={inputClass}
          />
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-3 border-t border-[var(--border-primary)] pt-4">
        {editingRecord && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rp-btn-ghost px-4 py-2 text-[13px]"
          >
            Cancel Edit
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rp-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] disabled:opacity-60"
        >
          <Icon name="fa-solid fa-check" className="text-[11px]" />
          <span>
            {submitting
              ? 'Saving…'
              : editingRecord
                ? 'Update Expense'
                : 'Record Expense'}
          </span>
        </button>
      </div>
    </form>
  );
}
