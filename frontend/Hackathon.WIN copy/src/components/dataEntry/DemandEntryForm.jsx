import React, { useState, useEffect, useMemo } from 'react';
import Icon from '../ui/Icon';
import {
  DEMAND_SOURCES,
  generateUniqueRecordId,
  validateDemandInput,
} from '../../domain/recordSchemas';
import { getCurrentLocalDateAndTime, DEFAULT_BUSINESS_TIMEZONE } from '../../utils/dateTime';

function buildInitialDemand(catalogProducts, editingRecord) {
  if (editingRecord) {
    return {
      id: editingRecord.id,
      productId: editingRecord.productId || '',
      sku: editingRecord.sku || '',
      productName: editingRecord.productName || '',
      date: editingRecord.date,
      time: editingRecord.time || '12:00',
      quantityRequested: String(editingRecord.quantityRequested ?? 1),
      quantityFulfilled: String(editingRecord.quantityFulfilled ?? 0),
      demandSource: editingRecord.demandSource || DEMAND_SOURCES[0],
      inquiryCount: String(editingRecord.inquiryCount ?? 1),
      demandStatus: editingRecord.demandStatus || 'partial',
      notes: editingRecord.notes || '',
    };
  }

  const nowLocal = getCurrentLocalDateAndTime(DEFAULT_BUSINESS_TIMEZONE);
  const firstProd = catalogProducts[0] || {};
  return {
    id: generateUniqueRecordId('DEM'),
    productId: firstProd.id || '',
    sku: firstProd.sku || '',
    productName: firstProd.name || '',
    date: nowLocal.dateYmd,
    time: nowLocal.timeHm,
    quantityRequested: '10',
    quantityFulfilled: '8',
    demandSource: DEMAND_SOURCES[0],
    inquiryCount: '12',
    demandStatus: 'partial',
    notes: '',
  };
}

export default function DemandEntryForm({
  catalogProducts = [],
  existingDemandIds = [],
  editingRecord = null,
  onCancelEdit,
  onSubmitDemand,
}) {
  const [form, setForm] = useState(() => buildInitialDemand(catalogProducts, editingRecord));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(buildInitialDemand(catalogProducts, editingRecord));
    setErrors({});
  }, [editingRecord, catalogProducts]);

  const unfulfilledQty = useMemo(() => {
    const req = Number(form.quantityRequested) || 0;
    const ful = Number(form.quantityFulfilled) || 0;
    return Math.max(0, req - ful);
  }, [form.quantityRequested, form.quantityFulfilled]);

  const handleProductChange = (productId) => {
    const prod = catalogProducts.find((p) => p.id === productId);
    if (!prod) return;
    setForm((prev) => ({
      ...prev,
      productId: prod.id,
      sku: prod.sku,
      productName: prod.name,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const idSet = new Set(
      editingRecord
        ? existingDemandIds.filter((id) => id !== editingRecord.id)
        : existingDemandIds
    );
    const check = validateDemandInput(form, catalogProducts, idSet);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSubmitDemand(
        { ...form, timezone: DEFAULT_BUSINESS_TIMEZONE },
        Boolean(editingRecord)
      );
      if (!editingRecord) {
        setForm(buildInitialDemand(catalogProducts, null));
      }
    } catch (err) {
      setErrors(err?.validationErrors || { form: err.message || 'Unable to record demand.' });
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
            {editingRecord ? `Edit Demand Record (${editingRecord.id})` : 'Record Product Demand'}
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Track requested vs. fulfilled units separately from recognized completed sales.
          </p>
        </div>

        {!editingRecord && (
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({ ...prev, id: generateUniqueRecordId('DEM') }))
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
            Demand ID *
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
            Product *
          </label>
          <select
            aria-label="Demand product"
            value={form.productId}
            onChange={(e) => handleProductChange(e.target.value)}
            className={inputClass}
          >
            {catalogProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          {errors.productId && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.productId}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Demand Source *
          </label>
          <select
            aria-label="Demand source"
            value={form.demandSource}
            onChange={(e) => setForm((p) => ({ ...p, demandSource: e.target.value }))}
            className={inputClass}
          >
            {DEMAND_SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Quantity Requested *
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={form.quantityRequested}
            onChange={(e) => setForm((p) => ({ ...p, quantityRequested: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.quantityRequested && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.quantityRequested}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Quantity Fulfilled *
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.quantityFulfilled}
            onChange={(e) => setForm((p) => ({ ...p, quantityFulfilled: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.quantityFulfilled && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.quantityFulfilled}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Quantity Unfulfilled (Auto)
          </label>
          <div className="flex h-[38px] items-center justify-between rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-main)] px-3 font-heading text-[14px] font-bold text-[var(--text-primary)] tabular-nums">
            <span>{unfulfilledQty} units</span>
            <span className="text-[11px] font-normal text-[var(--text-secondary)]">
              Requested − Fulfilled
            </span>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Demand Date *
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
            Demand Time (IST) *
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
            Customer Inquiry Count
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.inquiryCount}
            onChange={(e) => setForm((p) => ({ ...p, inquiryCount: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.inquiryCount && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.inquiryCount}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Demand Status *
          </label>
          <select
            aria-label="Demand status"
            value={form.demandStatus}
            onChange={(e) => setForm((p) => ({ ...p, demandStatus: e.target.value }))}
            className={inputClass}
          >
            <option value="fulfilled">Fulfilled</option>
            <option value="partial">Partial</option>
            <option value="unfulfilled">Unfulfilled</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Optional Notes
          </label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Waitlist or customer inquiry notes"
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
                ? 'Update Demand'
                : 'Record Demand'}
          </span>
        </button>
      </div>
    </form>
  );
}
