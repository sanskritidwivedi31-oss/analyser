import React, { useState, useEffect } from 'react';
import Icon from '../ui/Icon';
import SaleEntryForm from './SaleEntryForm';
import ProductManager from './ProductManager';
import ExpenseEntryForm from './ExpenseEntryForm';
import DemandEntryForm from './DemandEntryForm';
import EntryManagerTable from './EntryManagerTable';
import {
  createSaleRecord,
  updateSaleRecord,
  deleteSaleRecord,
  createProductRecord,
  updateProductRecord,
  createExpenseRecord,
  updateExpenseRecord,
  deleteExpenseRecord,
  createDemandRecord,
  updateDemandRecord,
  deleteDemandRecord,
} from '../../services/dataProvider';
import { useAuth } from '../../context/AuthContext';

const SUB_TABS = [
  { id: 'sale', label: 'Add New Sale', icon: 'fa-solid fa-plus' },
  { id: 'product', label: 'Add Product', icon: 'fa-solid fa-box' },
  { id: 'expense', label: 'Add Expense', icon: 'fa-solid fa-receipt' },
  { id: 'demand', label: 'Record Product Demand', icon: 'fa-solid fa-clipboard-list' },
  { id: 'entries', label: 'View All Entries', icon: 'fa-solid fa-table-list' },
];

export default function DataEntryHub({
  initialSubTab = 'sale',
  catalogProducts = [],
  allTransactions = [],
  allExpenses = [],
  allDemands = [],
  manualCounts = { sales: 0, products: 0, expenses: 0, demands: 0 },
  onDataMutated,
}) {
  const { session, isGuest } = useAuth();
  const userId = session?.user?.id || (isGuest ? 'guest-workspace' : 'authenticated-user');

  const [subTab, setSubTab] = useState(initialSubTab);
  const [editingSale, setEditingSale] = useState(null);
  const [editingExpense, setEditingExpense] = useState(null);
  const [editingDemand, setEditingDemand] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const showSuccess = (message) => {
    setFeedback({ type: 'success', message });
  };

  const showError = (message) => {
    setFeedback({ type: 'error', message });
  };

  const handleSaleSubmit = async (formPayload, isEdit) => {
    if (isEdit && editingSale) {
      await updateSaleRecord(editingSale.id, formPayload, { userId });
      setEditingSale(null);
      showSuccess(`Updated sale record ${formPayload.id}. Dashboard totals recalculated.`);
    } else {
      await createSaleRecord(formPayload, { userId });
      showSuccess(`Recorded sale ${formPayload.id}. Dashboard KPIs and charts updated.`);
    }
    onDataMutated();
  };

  const handleProductSave = async (formPayload, editingId) => {
    if (editingId) {
      await updateProductRecord(editingId, formPayload, { userId });
      showSuccess(`Updated product "${formPayload.name}" (${formPayload.sku}).`);
    } else {
      await createProductRecord(formPayload, { userId });
      showSuccess(`Added product "${formPayload.name}" (${formPayload.sku}) to catalog.`);
    }
    onDataMutated();
  };

  const handleToggleProductStatus = async (productId, nextStatus) => {
    try {
      await updateProductRecord(productId, { status: nextStatus }, { userId });
      showSuccess(`Product status updated to ${nextStatus}.`);
      onDataMutated();
    } catch (err) {
      showError(err.message || 'Unable to update product status.');
    }
  };

  const handleExpenseSubmit = async (formPayload, isEdit) => {
    if (isEdit && editingExpense) {
      await updateExpenseRecord(editingExpense.id, formPayload, { userId });
      setEditingExpense(null);
      showSuccess(`Updated expense ${formPayload.id}. Net profit recalculated.`);
    } else {
      await createExpenseRecord(formPayload, { userId });
      showSuccess(`Recorded expense ${formPayload.id}. Net profit updated.`);
    }
    onDataMutated();
  };

  const handleDemandSubmit = async (formPayload, isEdit) => {
    if (isEdit && editingDemand) {
      await updateDemandRecord(editingDemand.id, formPayload, { userId });
      setEditingDemand(null);
      showSuccess(`Updated demand record ${formPayload.id}. Demand analytics refreshed.`);
    } else {
      await createDemandRecord(formPayload, { userId });
      showSuccess(`Recorded product demand ${formPayload.id}. Demand analytics updated.`);
    }
    onDataMutated();
  };

  const handleEditFromTable = (type, item) => {
    if (type === 'sales') {
      setEditingSale(item);
      setSubTab('sale');
    } else if (type === 'expenses') {
      setEditingExpense(item);
      setSubTab('expense');
    } else if (type === 'demands') {
      setEditingDemand(item);
      setSubTab('demand');
    }
  };

  const handleDeleteFromTable = async (type, id) => {
    try {
      if (type === 'sales') await deleteSaleRecord(id);
      else if (type === 'expenses') await deleteExpenseRecord(id);
      else if (type === 'demands') await deleteDemandRecord(id);
      showSuccess(`Deleted manual entry ${id}. All dashboard totals recalculated.`);
      onDataMutated();
    } catch (err) {
      showError(err.message || 'Unable to delete record.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Segmented Entry Navigation & Manual Persistence Summary */}
      <div className="rp-card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Data entry views"
          className="flex flex-wrap items-center gap-1.5"
        >
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`rp-interactive inline-flex items-center gap-2 rounded-[6px] border px-3 py-2 text-[12.5px] font-medium ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
                    : 'border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon name={tab.icon} className="text-[11px]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="text-[12px] text-[var(--text-secondary)] tabular-nums">
          Manual persisted:{' '}
          <strong className="text-[var(--text-primary)]">
            {manualCounts.sales} sales · {manualCounts.products} products · {manualCounts.expenses} expenses · {manualCounts.demands} demand
          </strong>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-[6px] border px-4 py-3 text-[13px] ${
            feedback.type === 'success'
              ? 'border-[var(--border-strong)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
              : 'border-[var(--border-strong)] bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Icon
              name={
                feedback.type === 'success'
                  ? 'fa-solid fa-circle-check'
                  : 'fa-solid fa-circle-exclamation'
              }
              className="text-[13px]"
            />
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Icon name="fa-solid fa-xmark" className="text-[12px]" />
          </button>
        </div>
      )}

      {subTab === 'sale' && (
        <SaleEntryForm
          catalogProducts={catalogProducts}
          existingSaleIds={allTransactions.map((t) => t.id)}
          editingRecord={editingSale}
          onCancelEdit={() => setEditingSale(null)}
          onSubmitSale={handleSaleSubmit}
        />
      )}

      {subTab === 'product' && (
        <ProductManager
          catalogProducts={catalogProducts}
          onSaveProduct={handleProductSave}
          onToggleStatus={handleToggleProductStatus}
        />
      )}

      {subTab === 'expense' && (
        <ExpenseEntryForm
          existingExpenseIds={allExpenses.map((e) => e.id)}
          editingRecord={editingExpense}
          onCancelEdit={() => setEditingExpense(null)}
          onSubmitExpense={handleExpenseSubmit}
        />
      )}

      {subTab === 'demand' && (
        <DemandEntryForm
          catalogProducts={catalogProducts}
          existingDemandIds={allDemands.map((d) => d.id)}
          editingRecord={editingDemand}
          onCancelEdit={() => setEditingDemand(null)}
          onSubmitDemand={handleDemandSubmit}
        />
      )}

      {subTab === 'entries' && (
        <EntryManagerTable
          sales={allTransactions}
          expenses={allExpenses}
          demands={allDemands}
          onEditRecord={handleEditFromTable}
          onDeleteRecord={handleDeleteFromTable}
        />
      )}
    </div>
  );
}
