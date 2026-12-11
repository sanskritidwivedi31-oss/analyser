import React, { useState, useEffect } from 'react';
import Icon from '../ui/Icon';
import { validateProductInput } from '../../domain/recordSchemas';
import { getCurrentLocalDateAndTime, formatDisplayDateDmy } from '../../utils/dateTime';
import { formatInr, formatNumber } from '../../utils/formatters';

function buildInitialProduct(editingProduct) {
  if (editingProduct) {
    return {
      name: editingProduct.name || '',
      sku: editingProduct.sku || '',
      category: editingProduct.category || '',
      description: editingProduct.description || '',
      unitPurchaseCost: String(editingProduct.unitPurchaseCost ?? 0),
      unitSellingPrice: String(editingProduct.unitSellingPrice ?? editingProduct.inrUnitPrice ?? 0),
      currentStock: String(editingProduct.currentStock ?? 0),
      minStockThreshold: String(editingProduct.minStockThreshold ?? 10),
      launchDate: editingProduct.launchDate || getCurrentLocalDateAndTime().dateYmd,
      status: editingProduct.status || 'active',
    };
  }
  return {
    name: '',
    sku: '',
    category: 'Home Textiles',
    description: '',
    unitPurchaseCost: '',
    unitSellingPrice: '',
    currentStock: '25',
    minStockThreshold: '10',
    launchDate: getCurrentLocalDateAndTime().dateYmd,
    status: 'active',
  };
}

export default function ProductManager({
  catalogProducts = [],
  onSaveProduct,
  onToggleStatus,
}) {
  const [editingProduct, setEditingProduct] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);
  const [form, setForm] = useState(() => buildInitialProduct(null));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(buildInitialProduct(editingProduct));
    setErrors({});
  }, [editingProduct]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const check = validateProductInput(form, catalogProducts, editingProduct?.id || null);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSaveProduct(form, editingProduct?.id || null);
      setEditingProduct(null);
      setForm(buildInitialProduct(null));
    } catch (err) {
      setErrors(err?.validationErrors || { form: err.message || 'Unable to save product.' });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'rp-interactive w-full rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none';

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} noValidate className="rp-card p-6">
        <div className="flex flex-col gap-2 border-b border-[var(--border-primary)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
              {editingProduct ? `Edit Product (${editingProduct.sku})` : 'Add Product to Catalog'}
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Active products are available for sales linking and product demand tracking.
            </p>
          </div>
          {editingProduct && (
            <button
              type="button"
              onClick={() => setEditingProduct(null)}
              className="rp-btn-ghost self-start px-3 py-1.5 text-[12px]"
            >
              Cancel Edit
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
              Product Name *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Handloom Cotton Runner"
              className={inputClass}
            />
            {errors.name && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.name}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Unique Product ID / SKU *
            </label>
            <input
              type="text"
              value={form.sku}
              onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value.toUpperCase() }))}
              placeholder="e.g., RP-LIN-22"
              className={`${inputClass} font-mono`}
            />
            {errors.sku && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">{errors.sku}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Product Category *
            </label>
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              placeholder="e.g., Home Textiles"
              className={inputClass}
            />
            {errors.category && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
                {errors.category}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Unit Purchase Cost (INR) *
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={form.unitPurchaseCost}
              onChange={(e) => setForm((p) => ({ ...p, unitPurchaseCost: e.target.value }))}
              placeholder="e.g., 2800"
              className={`${inputClass} tabular-nums`}
            />
            {errors.unitPurchaseCost && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
                {errors.unitPurchaseCost}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Unit Selling Price (INR) *
            </label>
            <input
              type="number"
              min="1"
              step="any"
              value={form.unitSellingPrice}
              onChange={(e) => setForm((p) => ({ ...p, unitSellingPrice: e.target.value }))}
              placeholder="e.g., 5400"
              className={`${inputClass} tabular-nums`}
            />
            {errors.unitSellingPrice && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
                {errors.unitSellingPrice}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Current Stock Quantity *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.currentStock}
              onChange={(e) => setForm((p) => ({ ...p, currentStock: e.target.value }))}
              className={`${inputClass} tabular-nums`}
            />
            {errors.currentStock && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
                {errors.currentStock}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Minimum Stock Threshold *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.minStockThreshold}
              onChange={(e) => setForm((p) => ({ ...p, minStockThreshold: e.target.value }))}
              className={`${inputClass} tabular-nums`}
            />
            {errors.minStockThreshold && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
                {errors.minStockThreshold}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Product Launch Date *
            </label>
            <input
              type="date"
              value={form.launchDate}
              onChange={(e) => setForm((p) => ({ ...p, launchDate: e.target.value }))}
              className={inputClass}
            />
            {errors.launchDate && (
              <p className="mt-1 text-[11.5px] text-[var(--accent-orange-text)]">
                {errors.launchDate}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Product Status *
            </label>
            <select
              aria-label="Product status"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive / Archived</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Product Description
            </label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Concise merchandising specification or material notes"
              className={inputClass}
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3 border-t border-[var(--border-primary)] pt-4">
          <button
            type="submit"
            disabled={submitting}
            className="rp-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] disabled:opacity-60"
          >
            <Icon name="fa-solid fa-check" className="text-[11px]" />
            <span>
              {submitting ? 'Saving…' : editingProduct ? 'Update Product' : 'Add Product'}
            </span>
          </button>
        </div>
      </form>

      {/* Product Catalog & Inventory Table */}
      <section aria-label="Product catalog management" className="rp-card p-6">
        <div className="border-b border-[var(--border-primary)] pb-3">
          <h3 className="font-heading text-[16px] font-semibold text-[var(--text-primary)]">
            Product Catalog &amp; Stock Thresholds ({catalogProducts.length})
          </h3>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
            Edit, archive, or inspect product records linked across sales and demand analytics
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-primary)] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                <th className="py-2.5 pr-3">Product &amp; SKU</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5">Origin</th>
                <th className="px-3 py-2.5 text-right">Cost / Sell (₹)</th>
                <th className="px-3 py-2.5 text-right">Stock</th>
                <th className="px-3 py-2.5">Launch</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-primary)]">
              {catalogProducts.map((p) => {
                const isLow = Number(p.currentStock) <= Number(p.minStockThreshold);
                const isActive = p.status === 'active';
                return (
                  <tr
                    key={p.id}
                    className="transition-colors duration-200 hover:bg-[var(--bg-subtle-hover)]"
                  >
                    <td className="py-3 pr-3">
                      <span className="block font-medium text-[var(--text-primary)]">{p.name}</span>
                      <span className="font-mono text-[11.5px] text-[var(--text-muted)]">
                        {p.sku}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[var(--text-secondary)]">{p.category}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                        {p.recordOrigin === 'manual' ? 'Manual' : 'Demo'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      <span className="block font-medium text-[var(--text-primary)]">
                        {formatInr(p.unitSellingPrice ?? p.inrUnitPrice)}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        Cost {formatInr(p.unitPurchaseCost || 0)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      <span
                        className={`font-semibold ${
                          isLow ? 'text-[var(--accent-orange-text)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatNumber(p.currentStock)}
                      </span>
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        Min {formatNumber(p.minStockThreshold)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12px] text-[var(--text-secondary)] tabular-nums">
                      {formatDisplayDateDmy(p.launchDate)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          isActive
                            ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                            : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingProduct(p)}
                          className="rp-btn-ghost px-2 py-1 text-[11.5px]"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingProduct(p)}
                          className="rp-btn-ghost px-2 py-1 text-[11.5px]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onToggleStatus(p.id, isActive ? 'inactive' : 'active')
                          }
                          className="rp-btn-ghost px-2 py-1 text-[11.5px]"
                        >
                          {isActive ? 'Archive' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {viewingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="rp-card w-full max-w-lg p-6 shadow-[var(--shadow-popover)]">
            <div className="flex items-start justify-between border-b border-[var(--border-primary)] pb-3">
              <div>
                <span className="font-mono text-[11px] text-[var(--accent-orange-text)]">
                  {viewingProduct.sku}
                </span>
                <h4 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
                  {viewingProduct.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                aria-label="Close product details"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Icon name="fa-solid fa-xmark" className="text-[14px]" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-[13px] text-[var(--text-secondary)]">
              <p>{viewingProduct.description || 'No description provided.'}</p>
              <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-primary)] pt-3">
                <div>
                  <span className="block text-[11px] text-[var(--text-muted)]">Category</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {viewingProduct.category}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--text-muted)]">Launch Date</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {formatDisplayDateDmy(viewingProduct.launchDate)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--text-muted)]">Purchase Cost</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {formatInr(viewingProduct.unitPurchaseCost || 0)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--text-muted)]">Selling Price</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {formatInr(viewingProduct.unitSellingPrice ?? viewingProduct.inrUnitPrice)}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                className="rp-btn-primary px-4 py-2 text-[12.5px]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
