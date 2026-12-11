import { REFERENCE_DATE } from '../data/constants.js';
import { resolveDateWindows } from './analyticsEngine.js';

/**
 * Customer Management & Analytics Engine (Business Logic Layer).
 *
 * - Matches customers strictly by verified identifiers (id, email, or phone).
 * - NEVER merges two customers solely because their names are similar.
 * - Computes purchase histories, LTV, AOV, preferred SKUs/categories,
 *   New vs. Returning, High-Value, Inactive, and Customer Growth Over Time
 *   directly from validated transactions.
 */

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function normalizePhone(phone) {
  if (typeof phone !== 'string') return '';
  return phone.replace(/[\s()-]/g, '').trim();
}

export function findCustomerByVerifiedIdentifier(customers = [], candidate = {}) {
  const candId = typeof candidate.customerId === 'string' ? candidate.customerId.trim() : '';
  const candEmail = normalizeEmail(candidate.email);
  const candPhone = normalizePhone(candidate.phone);

  if (candId) {
    const byId = customers.find((c) => c.id === candId);
    if (byId) return { match: byId, matchedBy: 'id' };
  }
  if (candEmail) {
    const byEmail = customers.find((c) => normalizeEmail(c.email) === candEmail);
    if (byEmail) return { match: byEmail, matchedBy: 'email' };
  }
  if (candPhone && candPhone.length >= 7) {
    const byPhone = customers.find((c) => normalizePhone(c.phone) === candPhone);
    if (byPhone) return { match: byPhone, matchedBy: 'phone' };
  }
  return { match: null, matchedBy: null };
}

export function detectDuplicateCustomers(customers = []) {
  const emailCounts = new Map();
  const phoneCounts = new Map();
  const duplicates = [];

  for (const c of customers) {
    const em = normalizeEmail(c.email);
    if (em) {
      emailCounts.set(em, (emailCounts.get(em) || 0) + 1);
      if (emailCounts.get(em) > 1) {
        duplicates.push({ customerId: c.id, field: 'email', value: em });
      }
    }
    const ph = normalizePhone(c.phone);
    if (ph && ph.length >= 7) {
      phoneCounts.set(ph, (phoneCounts.get(ph) || 0) + 1);
      if (phoneCounts.get(ph) > 1) {
        duplicates.push({ customerId: c.id, field: 'phone', value: ph });
      }
    }
  }
  return duplicates;
}

function getBucketKey(dateStr, granularity) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (granularity === 'monthly') return `${y}-${String(m).padStart(2, '0')}`;
  if (granularity === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dt.getUTCDay() || 7;
    const monday = new Date(dt);
    monday.setUTCDate(dt.getUTCDate() - dayOfWeek + 1);
    return `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
  }
  return dateStr;
}

function formatBucketLabel(key, granularity) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (granularity === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    return `${months[m - 1]} ${String(y).slice(2)}`;
  }
  if (granularity === 'weekly') {
    const [, m, d] = key.split('-').map(Number);
    return `Wk ${months[m - 1]} ${d}`;
  }
  const [, m, d] = key.split('-').map(Number);
  return `${months[m - 1]} ${d}`;
}

export function computeCustomerAnalytics({
  rawCustomers = [],
  allNormalizedTransactions = [],
  dateRange = '30d',
  comparisonMode = 'prev_period',
  customStart = null,
  customEnd = null,
  referenceDate = REFERENCE_DATE,
}) {
  const windows = resolveDateWindows(
    dateRange,
    comparisonMode,
    referenceDate,
    customStart,
    customEnd
  );

  // Deduplicate customer registry strictly by ID
  const customerMap = new Map();
  for (const c of rawCustomers) {
    if (!c?.id || customerMap.has(c.id)) continue;
    customerMap.set(c.id, c);
  }
  const uniqueCustomers = Array.from(customerMap.values());
  const duplicateFlags = detectDuplicateCustomers(uniqueCustomers);

  const completedAll = allNormalizedTransactions.filter(
    (t) => t.status === 'completed' || t.status === 'partial_return'
  );

  // Group completed purchase history per customer
  const historyByCustomer = new Map();
  for (const tx of completedAll) {
    if (!tx.customerId) continue;
    const list = historyByCustomer.get(tx.customerId) || [];
    list.push(tx);
    historyByCustomer.set(tx.customerId, list);
  }

  // Enrich each customer
  const enriched = uniqueCustomers.map((cust) => {
    const txs = (historyByCustomer.get(cust.id) || []).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const totalPurchases = txs.length;
    const totalSpendingInr = txs.reduce((s, t) => s + (t.amountInr || 0), 0);
    const avgOrderValueInr =
      totalPurchases > 0 ? Math.round(totalSpendingInr / totalPurchases) : 0;

    const dates = txs.map((t) => t.date).sort();
    const firstPurchaseDate = dates[0] || null;
    const mostRecentPurchaseDate = dates[dates.length - 1] || null;
    const lastActivityDate =
      cust.lastActivityDate && (!mostRecentPurchaseDate || cust.lastActivityDate > mostRecentPurchaseDate)
        ? cust.lastActivityDate
        : mostRecentPurchaseDate || cust.registrationDate;

    // Preferred categories & products
    const catCount = new Map();
    const prodCount = new Map();
    for (const t of txs) {
      catCount.set(t.category, (catCount.get(t.category) || 0) + (t.units || 1));
      prodCount.set(t.productName, (prodCount.get(t.productName) || 0) + (t.units || 1));
    }
    const preferredCategories = Array.from(catCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name);
    const preferredProducts = Array.from(prodCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name);

    // Determine segment
    const hadPurchaseBeforeWindow =
      firstPurchaseDate && firstPurchaseDate < windows.currentStart;
    const purchasedInWindow = txs.some(
      (t) => t.date >= windows.currentStart && t.date <= windows.currentEnd
    );
    const registeredInWindow =
      cust.registrationDate >= windows.currentStart &&
      cust.registrationDate <= windows.currentEnd;

    const isReturning = totalPurchases >= 2 || (hadPurchaseBeforeWindow && purchasedInWindow);
    const isHighValue = totalSpendingInr >= 150000 || totalPurchases >= 4;
    const isInactive = lastActivityDate < '2026-10-12' || cust.status === 'inactive';

    let segment = 'New';
    if (isInactive) segment = 'Inactive';
    else if (isHighValue) segment = 'High-Value';
    else if (isReturning) segment = 'Returning';

    return {
      ...cust,
      firstPurchaseDate,
      mostRecentPurchaseDate,
      lastActivityDate,
      totalPurchases,
      totalSpendingInr,
      avgOrderValueInr,
      preferredCategories,
      preferredProducts,
      isReturning,
      isHighValue,
      isInactive,
      purchasedInWindow,
      registeredInWindow,
      segment,
      purchaseHistory: txs,
    };
  });

  // Active buyers in the current window
  const buyersInWindow = enriched.filter((c) => c.purchasedInWindow || c.registeredInWindow);
  const newCustomersInWindow = buyersInWindow.filter((c) => !c.isReturning && !c.isInactive).length;
  const returningCustomersInWindow = buyersInWindow.filter((c) => c.isReturning).length;
  const highValueCustomersCount = enriched.filter((c) => c.isHighValue).length;
  const inactiveCustomersCount = enriched.filter((c) => c.isInactive).length;

  // Comparison window customer acquisition
  const compAcquisitions = enriched.filter(
    (c) => c.registrationDate >= windows.compStart && c.registrationDate <= windows.compEnd
  ).length;
  const currentAcquisitions = enriched.filter((c) => c.registeredInWindow).length;
  const acquisitionGrowthPct =
    compAcquisitions > 0
      ? Number((((currentAcquisitions - compAcquisitions) / compAcquisitions) * 100).toFixed(1))
      : currentAcquisitions > 0
        ? 100
        : 0;

  // Build Customer Growth & New vs Returning Time Series
  const buildSeries = (granularity) => {
    const bucketMap = new Map();
    const sortedCusts = [...enriched].sort((a, b) =>
      a.registrationDate.localeCompare(b.registrationDate)
    );

    // Seed cumulative baseline prior to window
    let cumulative = sortedCusts.filter(
      (c) => c.registrationDate < windows.currentStart
    ).length;

    const inWindowTx = completedAll.filter(
      (t) =>
        t.customerId &&
        t.date >= windows.currentStart &&
        t.date <= windows.currentEnd
    );

    // Collect bucket keys from both registrations and active purchases in window
    const keysSet = new Set();
    for (const c of sortedCusts) {
      if (c.registrationDate >= windows.currentStart && c.registrationDate <= windows.currentEnd) {
        keysSet.add(getBucketKey(c.registrationDate, granularity));
      }
    }
    for (const tx of inWindowTx) {
      keysSet.add(getBucketKey(tx.date, granularity));
    }

    const sortedKeys = Array.from(keysSet).sort();
    return sortedKeys.map((key) => {
      const newRegs = sortedCusts.filter(
        (c) =>
          c.registrationDate >= windows.currentStart &&
          c.registrationDate <= windows.currentEnd &&
          getBucketKey(c.registrationDate, granularity) === key
      ).length;
      cumulative += newRegs;

      const bucketCustomerIds = new Set(
        inWindowTx
          .filter((t) => getBucketKey(t.date, granularity) === key)
          .map((t) => t.customerId)
      );

      let newBuyers = 0;
      let returningBuyers = 0;
      bucketCustomerIds.forEach((cid) => {
        const cust = enriched.find((c) => c.id === cid);
        if (!cust) return;
        if (cust.firstPurchaseDate && getBucketKey(cust.firstPurchaseDate, granularity) === key && cust.registrationDate >= windows.currentStart) {
          newBuyers += 1;
        } else {
          returningBuyers += 1;
        }
      });

      return {
        bucketKey: key,
        period: formatBucketLabel(key, granularity),
        newCustomers: Math.max(newRegs, newBuyers),
        returningCustomers: returningBuyers,
        cumulativeCustomers: cumulative,
      };
    });
  };

  return {
    summary: {
      totalCustomers: enriched.length,
      activeInWindow: buyersInWindow.length,
      newCustomersCount: newCustomersInWindow,
      returningCustomersCount: returningCustomersInWindow,
      highValueCustomersCount,
      inactiveCustomersCount,
      newRegistrationsCount: currentAcquisitions,
      acquisitionGrowthPct,
      duplicateFlagsCount: duplicateFlags.length,
    },
    customers: enriched.sort((a, b) => b.totalSpendingInr - a.totalSpendingInr),
    duplicateFlags,
    seriesByGranularity: {
      daily: buildSeries('daily'),
      weekly: buildSeries('weekly'),
      monthly: buildSeries('monthly'),
    },
  };
}
