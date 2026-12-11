import { DATA_MODES, getDataConfig } from '../config/dataConfig.js';
import {
  fetchDemoDashboard,
  fetchDemoTransactionsPage,
  createDemoSale,
  updateDemoSale,
  deleteDemoSale,
  createDemoProduct,
  updateDemoProduct,
  createDemoExpense,
  updateDemoExpense,
  deleteDemoExpense,
  createDemoDemand,
  updateDemoDemand,
  deleteDemoDemand,
  upsertDemoCustomer,
  deleteOrAnonymizeDemoCustomer,
  configureDemoIntegration,
  toggleDemoIntegration,
  triggerDemoIntegrationSync,
  toggleDemoAutomationRule,
  simulateDemoAutomationEvent,
  importDemoCsvBatch,
  retryDemoFailedEvent,
} from '../providers/demoDataProvider.js';
import {
  fetchLiveDashboard,
  fetchLiveTransactionsPage,
  createLiveSale,
  updateLiveSale,
  deleteLiveSale,
  createLiveProduct,
  updateLiveProduct,
  createLiveExpense,
  updateLiveExpense,
  deleteLiveExpense,
  createLiveDemand,
  updateLiveDemand,
  deleteLiveDemand,
  upsertLiveCustomer,
  deleteOrAnonymizeLiveCustomer,
  configureLiveIntegration,
  toggleLiveIntegration,
  triggerLiveIntegrationSync,
  toggleLiveAutomationRule,
  simulateLiveAutomationEvent,
  importLiveCsvBatch,
  retryLiveFailedEvent,
} from '../providers/liveDataProvider.js';

/**
 * Centralized Data Provider Entry Point.
 *
 * All reads and manual/automated writes flow through this module.
 * Switching DATA_MODE ("demo" <-> "live") switches every read and write
 * seamlessly while preserving the exact same interface.
 */

function isLive(modeOverride) {
  const config = getDataConfig();
  return (modeOverride || config.dataMode) === DATA_MODES.LIVE;
}

export async function fetchAnalyticsDashboard(options = {}) {
  return isLive(options.modeOverride)
    ? fetchLiveDashboard(options)
    : fetchDemoDashboard(options);
}

export async function fetchTransactionPage(options = {}) {
  return isLive(options.modeOverride)
    ? fetchLiveTransactionsPage(options)
    : fetchDemoTransactionsPage(options);
}

export async function createSaleRecord(input, options = {}) {
  return isLive(options.modeOverride)
    ? createLiveSale(input, options)
    : createDemoSale(input, options);
}

export async function updateSaleRecord(id, input, options = {}) {
  return isLive(options.modeOverride)
    ? updateLiveSale(id, input, options)
    : updateDemoSale(id, input, options);
}

export async function deleteSaleRecord(id, options = {}) {
  return isLive(options.modeOverride)
    ? deleteLiveSale(id, options)
    : deleteDemoSale(id);
}

export async function createProductRecord(input, options = {}) {
  return isLive(options.modeOverride)
    ? createLiveProduct(input, options)
    : createDemoProduct(input, options);
}

export async function updateProductRecord(id, input, options = {}) {
  return isLive(options.modeOverride)
    ? updateLiveProduct(id, input, options)
    : updateDemoProduct(id, input, options);
}

export async function createExpenseRecord(input, options = {}) {
  return isLive(options.modeOverride)
    ? createLiveExpense(input, options)
    : createDemoExpense(input, options);
}

export async function updateExpenseRecord(id, input, options = {}) {
  return isLive(options.modeOverride)
    ? updateLiveExpense(id, input, options)
    : updateDemoExpense(id, input, options);
}

export async function deleteExpenseRecord(id, options = {}) {
  return isLive(options.modeOverride)
    ? deleteLiveExpense(id, options)
    : deleteDemoExpense(id);
}

export async function createDemandRecord(input, options = {}) {
  return isLive(options.modeOverride)
    ? createLiveDemand(input, options)
    : createDemoDemand(input, options);
}

export async function updateDemandRecord(id, input, options = {}) {
  return isLive(options.modeOverride)
    ? updateLiveDemand(id, input, options)
    : updateDemoDemand(id, input, options);
}

export async function deleteDemandRecord(id, options = {}) {
  return isLive(options.modeOverride)
    ? deleteLiveDemand(id, options)
    : deleteDemoDemand(id);
}

export async function upsertCustomerRecord(input, options = {}) {
  return isLive(options.modeOverride)
    ? upsertLiveCustomer(input, options)
    : upsertDemoCustomer(input);
}

export async function deleteOrAnonymizeCustomerRecord(id, options = {}) {
  return isLive(options.modeOverride)
    ? deleteOrAnonymizeLiveCustomer(id, options)
    : deleteOrAnonymizeDemoCustomer(id, options);
}

export async function configureIntegrationSource(id, config, options = {}) {
  return isLive(options.modeOverride)
    ? configureLiveIntegration(id, config, options)
    : configureDemoIntegration(id, config);
}

export async function toggleIntegrationSource(id, enabled, options = {}) {
  return isLive(options.modeOverride)
    ? toggleLiveIntegration(id, enabled, options)
    : toggleDemoIntegration(id, enabled);
}

export async function syncIntegrationSource(id, options = {}) {
  return isLive(options.modeOverride)
    ? triggerLiveIntegrationSync(id, options)
    : triggerDemoIntegrationSync(id);
}

export async function toggleAutomationRuleState(id, enabled, options = {}) {
  return isLive(options.modeOverride)
    ? toggleLiveAutomationRule(id, enabled, options)
    : toggleDemoAutomationRule(id, enabled);
}

export async function dispatchAutomationEvent(event, options = {}) {
  return isLive(options.modeOverride)
    ? simulateLiveAutomationEvent(event, options)
    : simulateDemoAutomationEvent(event);
}

export async function importCsvRecords(csvText, options = {}) {
  return isLive(options.modeOverride)
    ? importLiveCsvBatch(csvText, options)
    : importDemoCsvBatch(csvText);
}

export async function retryFailedSyncEvent(failedId, options = {}) {
  return isLive(options.modeOverride)
    ? retryLiveFailedEvent(failedId, options)
    : retryDemoFailedEvent(failedId);
}
