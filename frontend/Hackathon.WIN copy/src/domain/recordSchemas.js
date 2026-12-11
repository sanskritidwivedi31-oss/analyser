import { isValidYmdDate, isValidTimeHm, toUtcIsoString, DEFAULT_BUSINESS_TIMEZONE } from '../utils/dateTime.js';

export const RECORD_SOURCE_TYPES = ['Manual', 'Import', 'API', 'Automation'];

export const PAYMENT_METHODS = [
  'UPI',
  'Credit / Debit Card',
  'Bank Transfer (NEFT/IMPS)',
  'Cash',
  'Digital Wallet',
  'International Card',
];

export const EXPENSE_CATEGORIES = [
  'Inventory COGS',
  'Fulfillment & Shipping',
  'Performance Marketing',
  'Payment Gateway Fees',
  'Warehouse & Ops',
  'Software & SaaS',
  'Utilities & Rent',
];

export const DEMAND_SOURCES = ['Website', 'Store', 'Marketplace', 'Phone', 'Other'];

export function generateUniqueRecordId(prefix = 'TXN') {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const tail = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}-${String(now.getMilliseconds()).padStart(3, '0')}`;
  return `${prefix}-MAN-${ym}-${tail}`;
}

export function computeSaleTotal({ quantity, unitPrice, discount = 0, tax = 0 }) {
  const q = Number(quantity) || 0;
  const p = Number(unitPrice) || 0;
  const d = Number(discount) || 0;
  const t = Number(tax) || 0;
  return Number((q * p - d + t).toFixed(2));
}

export function validateSaleInput(input, validProducts = [], existingIds = new Set()) {
  const errors = {};
  const id = String(input.id || '').trim();
  const productId = String(input.productId || '').trim();
  const sku = String(input.sku || '').trim();
  const productName = String(input.productName || '').trim();
  const category = String(input.category || '').trim();
  const quantity = Number(input.quantity);
  const unitPrice = Number(input.unitPrice);
  const discount = Number(input.discount || 0);
  const tax = Number(input.tax || 0);
  const currency = String(input.currency || 'INR').toUpperCase();
  const status = String(input.status || '').toLowerCase();
  const date = String(input.date || '').trim();
  const time = String(input.time || '').trim();

  if (!id) errors.id = 'Transaction ID is required.';
  else if (existingIds.has(id)) errors.id = `Duplicate Transaction ID "${id}" already exists.`;

  const matchedProduct = validProducts.find(
    (p) => p.id === productId || (sku && p.sku === sku)
  );
  if (!matchedProduct) {
    errors.productId = 'Select a valid product record from the catalog.';
  } else if (matchedProduct.status === 'inactive' || matchedProduct.status === 'archived') {
    errors.productId = 'Selected product is inactive/archived. Activate it or pick an active product.';
  }

  if (!productName) errors.productName = 'Product name is required.';
  if (!category) errors.category = 'Product category is required.';
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
    errors.quantity = 'Quantity must be a positive whole number.';
  }
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
    errors.unitPrice = 'Unit selling price must be greater than zero.';
  }
  if (!Number.isFinite(discount) || discount < 0) {
    errors.discount = 'Discount cannot be negative.';
  } else if (Number.isFinite(quantity) && Number.isFinite(unitPrice) && discount > quantity * unitPrice) {
    errors.discount = 'Discount cannot exceed gross subtotal.';
  }
  if (!Number.isFinite(tax) || tax < 0) {
    errors.tax = 'Tax cannot be negative.';
  }

  const totalAmount = computeSaleTotal({ quantity, unitPrice, discount, tax });
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    errors.totalAmount = 'Total sales amount must be greater than zero.';
  }

  if (!isValidYmdDate(date)) errors.date = 'Enter a valid transaction date.';
  if (!isValidTimeHm(time)) errors.time = 'Enter a valid 24-hour time (HH:MM).';
  if (!['INR', 'USD'].includes(currency)) errors.currency = 'Currency must be INR or USD.';
  if (!['completed', 'pending', 'failed', 'refunded', 'cancelled'].includes(status)) {
    errors.status = 'Select a valid transaction status.';
  }
  if (!String(input.paymentMethod || '').trim()) {
    errors.paymentMethod = 'Select a payment method.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    totalAmount,
    matchedProduct,
  };
}

export function validateProductInput(input, existingProducts = [], editingId = null) {
  const errors = {};
  const sku = String(input.sku || '').trim().toUpperCase();
  const name = String(input.name || '').trim();
  const category = String(input.category || '').trim();
  const unitPurchaseCost = Number(input.unitPurchaseCost);
  const unitSellingPrice = Number(input.unitSellingPrice);
  const currentStock = Number(input.currentStock);
  const minStockThreshold = Number(input.minStockThreshold);
  const launchDate = String(input.launchDate || '').trim();
  const status = String(input.status || 'active').toLowerCase();

  if (!name) errors.name = 'Product name is required.';
  if (!sku) errors.sku = 'Unique SKU / Product ID is required.';
  else {
    const duplicateSku = existingProducts.find(
      (p) => p.sku.toUpperCase() === sku && p.id !== editingId
    );
    if (duplicateSku) {
      errors.sku = `SKU "${sku}" is already assigned to ${duplicateSku.name}.`;
    }
  }
  if (!category) errors.category = 'Product category is required.';
  if (!Number.isFinite(unitPurchaseCost) || unitPurchaseCost < 0) {
    errors.unitPurchaseCost = 'Unit purchase cost must be 0 or greater.';
  }
  if (!Number.isFinite(unitSellingPrice) || unitSellingPrice <= 0) {
    errors.unitSellingPrice = 'Unit selling price must be greater than zero.';
  }
  if (!Number.isFinite(currentStock) || currentStock < 0 || !Number.isInteger(currentStock)) {
    errors.currentStock = 'Stock quantity must be a non-negative integer.';
  }
  if (!Number.isFinite(minStockThreshold) || minStockThreshold < 0 || !Number.isInteger(minStockThreshold)) {
    errors.minStockThreshold = 'Minimum stock threshold must be a non-negative integer.';
  }
  if (!isValidYmdDate(launchDate)) {
    errors.launchDate = 'Valid product launch date is required.';
  }
  if (!['active', 'inactive', 'archived'].includes(status)) {
    errors.status = 'Status must be Active or Inactive.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateExpenseInput(input, existingIds = new Set()) {
  const errors = {};
  const id = String(input.id || '').trim();
  const category = String(input.category || '').trim();
  const description = String(input.description || '').trim();
  const amount = Number(input.amount);
  const currency = String(input.currency || 'INR').toUpperCase();
  const date = String(input.date || '').trim();
  const time = String(input.time || '').trim();
  const status = String(input.status || 'posted').toLowerCase();

  if (!id) errors.id = 'Expense ID is required.';
  else if (existingIds.has(id)) errors.id = `Duplicate Expense ID "${id}" already exists.`;
  if (!category) errors.category = 'Expense category is required.';
  if (!description) errors.description = 'Expense description is required.';
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Expense amount must be greater than zero.';
  }
  if (!['INR', 'USD'].includes(currency)) errors.currency = 'Currency must be INR or USD.';
  if (!String(input.paymentMethod || '').trim()) {
    errors.paymentMethod = 'Select a payment method.';
  }
  if (!isValidYmdDate(date)) errors.date = 'Enter a valid expense date.';
  if (!isValidTimeHm(time)) errors.time = 'Enter a valid time (HH:MM).';
  if (!['posted', 'pending', 'void'].includes(status)) {
    errors.status = 'Select a valid expense status.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateDemandInput(input, validProducts = [], existingIds = new Set()) {
  const errors = {};
  const id = String(input.id || '').trim();
  const productId = String(input.productId || '').trim();
  const sku = String(input.sku || '').trim();
  const date = String(input.date || '').trim();
  const time = String(input.time || '').trim();
  const quantityRequested = Number(input.quantityRequested);
  const quantityFulfilled = Number(input.quantityFulfilled || 0);
  const inquiryCount = Number(input.inquiryCount || 0);
  const demandSource = String(input.demandSource || '').trim();
  const demandStatus = String(input.demandStatus || '').toLowerCase();

  if (!id) errors.id = 'Demand record ID is required.';
  else if (existingIds.has(id)) errors.id = `Duplicate Demand ID "${id}" already exists.`;

  const matchedProduct = validProducts.find(
    (p) => p.id === productId || (sku && p.sku === sku)
  );
  if (!matchedProduct) {
    errors.productId = 'Select a valid product record.';
  }

  if (!isValidYmdDate(date)) errors.date = 'Enter a valid demand date.';
  if (!isValidTimeHm(time)) errors.time = 'Enter a valid time (HH:MM).';
  if (!Number.isFinite(quantityRequested) || quantityRequested <= 0 || !Number.isInteger(quantityRequested)) {
    errors.quantityRequested = 'Quantity requested must be a positive whole number.';
  }
  if (!Number.isFinite(quantityFulfilled) || quantityFulfilled < 0 || !Number.isInteger(quantityFulfilled)) {
    errors.quantityFulfilled = 'Quantity fulfilled must be 0 or a positive integer.';
  } else if (Number.isFinite(quantityRequested) && quantityFulfilled > quantityRequested) {
    errors.quantityFulfilled = 'Quantity fulfilled cannot exceed quantity requested.';
  }
  if (!Number.isFinite(inquiryCount) || inquiryCount < 0 || !Number.isInteger(inquiryCount)) {
    errors.inquiryCount = 'Inquiry count must be a non-negative integer.';
  }
  if (!DEMAND_SOURCES.includes(demandSource)) {
    errors.demandSource = 'Select a valid demand source.';
  }
  if (!['fulfilled', 'partial', 'unfulfilled', 'pending'].includes(demandStatus)) {
    errors.demandStatus = 'Select a valid demand status.';
  }

  const quantityUnfulfilled = Math.max(
    0,
    (Number.isFinite(quantityRequested) ? quantityRequested : 0) -
      (Number.isFinite(quantityFulfilled) ? quantityFulfilled : 0)
  );

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    quantityUnfulfilled,
    matchedProduct,
  };
}

export function stampRecordMetadata(record, { userId = 'guest-workspace', sourceType = 'Manual', timezone = DEFAULT_BUSINESS_TIMEZONE, isUpdate = false } = {}) {
  const nowIso = new Date().toISOString();
  const date = record.date;
  const time = record.time || '12:00';
  return {
    ...record,
    timezone,
    timestampUtc: record.timestampUtc || toUtcIsoString(date, time, timezone) || nowIso,
    userId: record.userId || userId,
    sourceType: record.sourceType || sourceType,
    recordOrigin: record.recordOrigin || 'manual',
    createdAt: isUpdate && record.createdAt ? record.createdAt : nowIso,
    updatedAt: nowIso,
  };
}
