import { DEMO_TRANSACTIONS } from './demoLedger.js';
import { toUtcIsoString, DEFAULT_BUSINESS_TIMEZONE } from '../utils/dateTime.js';

/**
 * Deterministic Predefined Demo Customers matched to DEMO_TRANSACTIONS customerId values.
 * Strictly separated from authentication user accounts.
 */

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Meera', 'Kabir', 'Diya', 'Vikram', 'Neha',
  'Siddharth', 'Kavya', 'Arjun', 'Ishita', 'Aditya', 'Tanvi', 'Pranav', 'Nandini',
  'Karan', 'Shreya', 'Dev', 'Pooja',
];
const LAST_NAMES = [
  'Sharma', 'Nair', 'Mehta', 'Kapoor', 'Iyer', 'Verma', 'Kulkarni', 'Reddy',
  'Deshmukh', 'Joshi', 'Bhatia', 'Menon', 'Sen', 'Rao', 'Malhotra', 'Patel',
];
const ACQUISITION_SOURCES = [
  'Website Checkout',
  'Website Registration',
  'Flagship Store POS',
  'Marketplace Sync',
  'Google Forms Inquiry',
];

function buildDeterministicDemoCustomers() {
  const txByCustomer = new Map();
  for (const tx of DEMO_TRANSACTIONS) {
    if (!tx.customerId) continue;
    const list = txByCustomer.get(tx.customerId) || [];
    list.push(tx);
    txByCustomer.set(tx.customerId, list);
  }

  const customers = [];
  const sortedIds = Array.from(txByCustomer.keys()).sort();

  sortedIds.forEach((custId, idx) => {
    const txs = txByCustomer.get(custId) || [];
    const sortedDates = txs.map((t) => t.date).sort();
    const earliestDate = sortedDates[0] || '2025-06-15';
    const latestDate = sortedDates[sortedDates.length - 1] || earliestDate;

    const first = FIRST_NAMES[idx % FIRST_NAMES.length];
    const last = LAST_NAMES[(idx * 3 + 5) % LAST_NAMES.length];
    const numSuffix = custId.replace('CUST-', '');
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${numSuffix}@example.in`;
    const phone = `+91-98${String(10000000 + ((idx * 7919) % 89999999)).slice(0, 8)}`;
    const acquisitionSource = ACQUISITION_SOURCES[idx % ACQUISITION_SOURCES.length];

    customers.push({
      id: custId,
      name: `${first} ${last}`,
      email,
      phone,
      registrationDate: earliestDate,
      acquisitionSource,
      consentGranted: true,
      consentRecordedAt: toUtcIsoString(earliestDate, '10:00', DEFAULT_BUSINESS_TIMEZONE),
      lastActivityDate: latestDate,
      status: latestDate >= '2026-10-12' ? 'active' : 'inactive',
      sourceType: 'Demo Fixture',
      recordOrigin: 'demo',
      createdAt: toUtcIsoString(earliestDate, '10:00', DEFAULT_BUSINESS_TIMEZONE),
      updatedAt: toUtcIsoString(latestDate, '18:00', DEFAULT_BUSINESS_TIMEZONE),
    });
  });

  return customers;
}

export const DEMO_CUSTOMERS = buildDeterministicDemoCustomers();
