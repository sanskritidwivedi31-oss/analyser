import React, { useState, useEffect, useMemo } from 'react';
import Icon from '../ui/Icon';
import {
  PAYMENT_METHODS,
  computeSaleTotal,
  generateUniqueRecordId,
  validateSaleInput,
} from '../../domain/recordSchemas';
import { getCurrentLocalDateAndTime, DEFAULT_BUSINESS_TIMEZONE } from '../../utils/dateTime';
import { formatInr } from '../../utils/formatters';

function buildInitialSale(catalogProducts, editingRecord) {
  if (editingRecord) {
    return {
      id: editingRecord.id,
      productId: editingRecord.productId || '',
      sku: editingRecord.sku || '',
      productName: editingRecord.productName || '',
      category: editingRecord.category || '',
      quantity: String(editingRecord.quantity ?? editingRecord.units ?? 1),
      unitPrice: String(
        editingRecord.unitPrice ??
          Math.round((editingRecord.originalAmount ?? editingRecord.amount ?? 0) / Math.max(1, editingRecord.units || 1))
      ),
      discount: String(editingRecord.discount ?? 0),
      tax: String(editingRecord.tax ?? 0),
      currency: editingRecord.originalCurrency || editingRecord.currency || 'INR',
      date: editingRecord.date,
      time: editingRecord.time || '12:00',
      paymentMethod: editingRecord.paymentMethod || PAYMENT_METHODS[0],
      status: editingRecord.status || 'completed',
      customerRef: editingRecord.customerRef || editingRecord.customerId || '',
      notes: editingRecord.notes || '',
    };
  }

  const nowLocal = getCurrentLocalDateAndTime(DEFAULT_BUSINESS_TIMEZONE);
  const activeProducts = catalogProducts.filter((p) => p.status === 'active');
  const defaultProd = activeProducts[0] || catalogProducts[0] || {};

  return {
    id: generateUniqueRecordId('TXN'),
    productId: defaultProd.id || '',
    sku: defaultProd.sku || '',
    productName: defaultProd.name || '',
    category: defaultProd.category || '',
    quantity: '1',
    unitPrice: String(defaultProd.unitSellingPrice ?? defaultProd.inrUnitPrice ?? 0),
    discount: '0',
    tax: '0',
    currency: 'INR',
    date: nowLocal.dateYmd,
    time: nowLocal.timeHm,
    paymentMethod: PAYMENT_METHODS[0],
    status: 'completed',
    customerRef: '',
    notes: '',
  };
}

export default function SaleEntryForm({
  catalogProducts = [],
  existingSaleIds = [],
  editingRecord = null,
  onCancelEdit,
  onSubmitSale,
}) {
  const [form, setForm] = useState(() => buildInitialSale(catalogProducts, editingRecord));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(buildInitialSale(catalogProducts, editingRecord));
    setErrors({});
  }, [editingRecord, catalogProducts]);

  const activeProducts = useMemo(
    () => catalogProducts.filter((p) => p.status === 'active' || p.id === form.productId),
    [catalogProducts, form.productId]
  );

  const liveTotal = useMemo(
    () =>
      computeSaleTotal({
        quantity: form.quantity,
        unitPrice: form.unitPrice,
        discount: form.discount,
        tax: form.tax,
      }),
    [form.quantity, form.unitPrice, form.discount, form.tax]
  );

  const handleProductChange = (productId) => {
    const prod = catalogProducts.find((p) => p.id === productId);
    if (!prod) return;
    const price =
      form.currency === 'USD'
        ? prod.usdUnitPrice ?? Math.round((prod.unitSellingPrice || prod.inrUnitPrice || 0) / 85)
        : prod.unitSellingPrice ?? prod.inrUnitPrice ?? 0;

    setForm((prev) => ({
      ...prev,
      productId: prod.id,
      sku: prod.sku,
      productName: prod.name,
      category: prod.category,
      unitPrice: String(price),
    }));
    setErrors((prev) => ({ ...prev, productId: undefined }));
  };

  const handleCurrencyChange = (nextCurrency) => {
    const prod = catalogProducts.find((p) => p.id === form.productId);
    const nextPrice = prod
      ? nextCurrency === 'USD'
        ? prod.usdUnitPrice ?? Math.round((prod.unitSellingPrice || prod.inrUnitPrice || 0) / 85)
        : prod.unitSellingPrice ?? prod.inrUnitPrice ?? 0
      : form.unitPrice;
    setForm((prev) => ({
      ...prev,
      currency: nextCurrency,
      unitPrice: String(nextPrice),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const idSet = new Set(
      editingRecord
        ? existingSaleIds.filter((id) => id !== editingRecord.id)
        : existingSaleIds
    );
    const validation = validateSaleInput(form, catalogProducts, idSet);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSubmitSale(
        {
          ...form,
          timezone: DEFAULT_BUSINESS_TIMEZONE,
        },
        Boolean(editingRecord)
      );
      if (!editingRecord) {
        setForm(buildInitialSale(catalogProducts, null));
      }
    } catch (err) {
      setErrors(err?.validationErrors || { form: err.message || 'Failed to save sale.' });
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
            {editingRecord ? `Edit Sale Record (${editingRecord.id})` : 'Add New Sale'}
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Only completed, non-refunded sales contribute to recognized revenue ({DEFAULT_BUSINESS_TIMEZONE}).
          </p>
        </div>

        {!editingRecord && (
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({ ...prev, id: generateUniqueRecordId('TXN') }))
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
        {/* Transaction ID */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Transaction ID *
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

        {/* Linked Product */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Product (Linked to Catalog) *
          </label>
          <select
            aria-label="Product"
            value={form.productId}
            onChange={(e) => handleProductChange(e.target.value)}
            className={inputClass}
          >
            {activeProducts.map((p) => (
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

        {/* SKU & Category readout */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            SKU &amp; Category
          </label>
          <div className="flex h-[38px] items-center justify-between rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-main)] px-3 text-[12.5px] text-[var(--text-secondary)]">
            <span className="font-mono text-[var(--text-primary)]">{form.sku}</span>
            <span className="truncate pl-2">{form.category}</span>
          </div>
        </div>

        {/* Currency */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Transaction Currency *
          </label>
          <select
            aria-label="Transaction currency"
            value={form.currency}
            onChange={(e) => handleCurrencyChange(e.target.value)}
            className={inputClass}
          >
            <option value="INR">INR (₹) — Domestic</option>
            <option value="USD">USD ($) — Foreign Currency</option>
          </select>
        </div>

        {/* Quantity Sold */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Quantity Sold *
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={form.quantity}
            onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.quantity && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.quantity}
            </p>
          )}
        </div>

        {/* Unit Selling Price */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Unit Selling Price ({form.currency}) *
          </label>
          <input
            type="number"
            min="0.01"
            step="any"
            value={form.unitPrice}
            onChange={(e) => setForm((p) => ({ ...p, unitPrice: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.unitPrice && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.unitPrice}
            </p>
          )}
        </div>

        {/* Discount */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Discount ({form.currency})
          </label>
          <input
            type="number"
            min="0"
            step="any"
            value={form.discount}
            onChange={(e) => setForm((p) => ({ ...p, discount: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.discount && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.discount}
            </p>
          )}
        </div>

        {/* Tax */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Tax ({form.currency})
          </label>
          <input
            type="number"
            min="0"
            step="any"
            value={form.tax}
            onChange={(e) => setForm((p) => ({ ...p, tax: e.target.value }))}
            className={`${inputClass} tabular-nums`}
          />
          {errors.tax && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.tax}</p>
          )}
        </div>

        {/* Calculated Total */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Total Sales Amount (Auto)
          </label>
          <div className="flex h-[38px] items-center justify-between rounded-[6px] border border-[var(--border-strong)] bg-[var(--accent-brown-soft)] px-3 font-heading text-[15px] font-bold text-[var(--text-primary)] tabular-nums">
            <span>
              {form.currency === 'USD'
                ? `$${liveTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`
                : formatInr(liveTotal)}
            </span>
            <span className="text-[11px] font-normal text-[var(--text-secondary)]">
              (Qty × Price) − Disc + Tax
            </span>
          </div>
          {errors.totalAmount && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
              {errors.totalAmount}
            </p>
          )}
        </div>

        {/* Date Picker */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Transaction Date *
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

        {/* Time Picker */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Transaction Time (IST) *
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

        {/* Payment Method */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Payment Method *
          </label>
          <select
            aria-label="Payment method"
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

        {/* Transaction Status */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Transaction Status *
          </label>
          <select
            aria-label="Transaction status"
            value={form.status}
            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            className={inputClass}
          >
            <option value="completed">Completed (Recognized Revenue)</option>
            <option value="pending">Pending (Excluded from Revenue)</option>
            <option value="failed">Failed (Excluded from Revenue)</option>
            <option value="refunded">Refunded (Excluded from Revenue)</option>
          </select>
          {errors.status && (
            <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.status}</p>
          )}
        </div>

        {/* Customer Reference */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Customer Reference (Optional)
          </label>
          <input
            type="text"
            value={form.customerRef}
            onChange={(e) => setForm((p) => ({ ...p, customerRef: e.target.value }))}
            placeholder="e.g., CUST-210 or phone/email tag"
            className={inputClass}
          />
        </div>

        {/* Additional Notes */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
            Additional Notes (Optional)
          </label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Order source or fulfillment note"
            className={inputClass}
          />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-primary)] pt-4">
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
              ? 'Saving Sale…'
              : editingRecord
                ? 'Update Sale Record'
                : 'Record Sale'}
          </span>
        </button>
      </div>
    </form>
  );
}
