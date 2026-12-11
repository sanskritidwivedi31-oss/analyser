/**
 * Sample / Prototype Data Fixtures for RetailPulse.
 *
 * IMPORTANT: All values below are clearly labelled mock/sample placeholders
 * created for frontend prototyping prior to Python/FastAPI backend integration.
 * Numbers are internally consistent across time-series, product breakdowns,
 * and cancellation treatments.
 */

export const DATE_RANGE_OPTIONS = [
  { id: '30d', label: 'Last 30 Days', subtitle: 'Nov 12 – Dec 11, 2026' },
  { id: '90d', label: 'Last 90 Days', subtitle: 'Sep 13 – Dec 11, 2026' },
  { id: 'qtd', label: 'Quarter to Date', subtitle: 'Oct 1 – Dec 11, 2026' },
  { id: 'ytd', label: 'Year to Date', subtitle: 'Jan 1 – Dec 11, 2026' },
];

export const COMPARISON_OPTIONS = [
  { id: 'prev_period', label: 'vs. Previous Period', shortLabel: 'Prev. Period' },
  { id: 'prior_year', label: 'vs. Prior Year', shortLabel: 'Prior Year' },
  { id: 'rolling_avg', label: 'vs. Rolling Baseline', shortLabel: 'Rolling Avg' },
];

export const CANCELLATION_TREATMENTS = [
  {
    id: 'gross',
    label: 'Gross (Include All)',
    shortLabel: 'Gross',
    description: 'Includes all placed orders prior to cancellation or return deductions.',
  },
  {
    id: 'net',
    label: 'Net (Exclude Cancelled)',
    shortLabel: 'Net',
    description: 'Removes fully cancelled orders from revenue and product rankings.',
  },
  {
    id: 'adjusted',
    label: 'Adjusted (Net of Returns)',
    shortLabel: 'Adjusted',
    description: 'Excludes cancelled orders and partial post-fulfillment adjustments.',
  },
];

const PRODUCT_CATALOG = [
  {
    id: 'sku-101',
    sku: 'RP-LIN-01',
    name: 'Stonewashed Linen Throw',
    category: 'Home Textiles',
    unitPrice: 128,
    base30d: {
      grossSales: 48640,
      cancelledSales: 2432,
      partialReturns: 1150,
      orders: 380,
      cancelledOrders: 19,
      units: 412,
      identifiedCustomers: 318,
      prevPeriodSales: 39200,
      priorYearSales: 36800,
      rollingAvgSales: 41000,
    },
  },
  {
    id: 'sku-102',
    sku: 'RP-CER-04',
    name: 'Matte Ceramic Pour-Over Set',
    category: 'Kitchen & Tabletop',
    unitPrice: 86,
    base30d: {
      grossSales: 43860,
      cancelledSales: 1754,
      partialReturns: 860,
      orders: 510,
      cancelledOrders: 20,
      units: 545,
      identifiedCustomers: 436,
      prevPeriodSales: 35600,
      priorYearSales: 33100,
      rollingAvgSales: 37400,
    },
  },
  {
    id: 'sku-103',
    sku: 'RP-APP-12',
    name: 'Merino Ribbed Crewneck',
    category: 'Apparel',
    unitPrice: 164,
    base30d: {
      grossSales: 52480,
      cancelledSales: 9971,
      partialReturns: 3280,
      orders: 320,
      cancelledOrders: 61,
      units: 334,
      identifiedCustomers: 268,
      prevPeriodSales: 44100,
      priorYearSales: 41500,
      rollingAvgSales: 43200,
    },
  },
  {
    id: 'sku-104',
    sku: 'RP-LTH-08',
    name: 'Vegetable-Tanned Weekender',
    category: 'Carry & Travel',
    unitPrice: 295,
    base30d: {
      grossSales: 41300,
      cancelledSales: 7434,
      partialReturns: 2065,
      orders: 140,
      cancelledOrders: 25,
      units: 146,
      identifiedCustomers: 124,
      prevPeriodSales: 38900,
      priorYearSales: 37200,
      rollingAvgSales: 39500,
    },
  },
  {
    id: 'sku-105',
    sku: 'RP-GLS-03',
    name: 'Fluted Borosilicate Carafe',
    category: 'Kitchen & Tabletop',
    unitPrice: 64,
    base30d: {
      grossSales: 31360,
      cancelledSales: 1254,
      partialReturns: 640,
      orders: 490,
      cancelledOrders: 20,
      units: 520,
      identifiedCustomers: 395,
      prevPeriodSales: 27400,
      priorYearSales: 25900,
      rollingAvgSales: 28100,
    },
  },
  {
    id: 'sku-106',
    sku: 'RP-APP-19',
    name: 'Brushed Twill Overshirt',
    category: 'Apparel',
    unitPrice: 142,
    base30d: {
      grossSales: 29820,
      cancelledSales: 2087,
      partialReturns: 1136,
      orders: 210,
      cancelledOrders: 15,
      units: 224,
      identifiedCustomers: 182,
      prevPeriodSales: 34800,
      priorYearSales: 33400,
      rollingAvgSales: 32900,
    },
  },
  {
    id: 'sku-107',
    sku: 'RP-HOM-06',
    name: 'Brass Taper Candle Holders (Pair)',
    category: 'Home Accents',
    unitPrice: 78,
    base30d: {
      grossSales: 26520,
      cancelledSales: 796,
      partialReturns: 312,
      orders: 340,
      cancelledOrders: 10,
      units: 368,
      identifiedCustomers: 289,
      prevPeriodSales: 21200,
      priorYearSales: 19800,
      rollingAvgSales: 22400,
    },
  },
  {
    id: 'sku-108',
    sku: 'RP-LTH-15',
    name: 'Structured Canvas Field Tote',
    category: 'Carry & Travel',
    unitPrice: 118,
    base30d: {
      grossSales: 23600,
      cancelledSales: 1416,
      partialReturns: 590,
      orders: 200,
      cancelledOrders: 12,
      units: 215,
      identifiedCustomers: 171,
      prevPeriodSales: 28900,
      priorYearSales: 27600,
      rollingAvgSales: 27100,
    },
  },
  {
    id: 'sku-109',
    sku: 'RP-HOM-11',
    name: 'Cedar & Vetiver Reed Diffuser',
    category: 'Home Accents',
    unitPrice: 54,
    base30d: {
      grossSales: 20520,
      cancelledSales: 616,
      partialReturns: 216,
      orders: 380,
      cancelledOrders: 11,
      units: 405,
      identifiedCustomers: 312,
      prevPeriodSales: 24400,
      priorYearSales: 23800,
      rollingAvgSales: 23600,
    },
  },
  {
    id: 'sku-110',
    sku: 'RP-LIN-07',
    name: 'Waffle Weave Bath Sheet',
    category: 'Home Textiles',
    unitPrice: 72,
    base30d: {
      grossSales: 19440,
      cancelledSales: 1166,
      partialReturns: 432,
      orders: 270,
      cancelledOrders: 16,
      units: 294,
      identifiedCustomers: 231,
      prevPeriodSales: 22600,
      priorYearSales: 21900,
      rollingAvgSales: 21800,
    },
  },
];

const RANGE_SCALES = {
  '30d': { factor: 1.0, buckets: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5 (Partial)'], weights: [0.18, 0.21, 0.23, 0.25, 0.13] },
  '90d': { factor: 2.86, buckets: ['Sep W3–4', 'Oct W1–2', 'Oct W3–4', 'Nov W1–2', 'Nov W3–4', 'Dec W1–2'], weights: [0.14, 0.16, 0.17, 0.18, 0.19, 0.16] },
  qtd: { factor: 2.24, buckets: ['Oct W1–2', 'Oct W3–4', 'Nov W1–2', 'Nov W3–4', 'Dec W1–2'], weights: [0.17, 0.19, 0.21, 0.24, 0.19] },
  ytd: { factor: 9.85, buckets: ['Jan–Feb', 'Mar–Apr', 'May–Jun', 'Jul–Aug', 'Sep–Oct', 'Nov–Dec'], weights: [0.13, 0.15, 0.16, 0.15, 0.19, 0.22] },
};

const COMPARISON_MULTIPLIERS = {
  prev_period: { key: 'prevPeriodSales', orderFactor: 0.92, customerFactor: 0.91 },
  prior_year: { key: 'priorYearSales', orderFactor: 0.88, customerFactor: 0.86 },
  rolling_avg: { key: 'rollingAvgSales', orderFactor: 0.94, customerFactor: 0.93 },
};

function roundInt(num) {
  return Math.round(num);
}

function buildScaledProducts(dateRange, comparisonMode) {
  const scale = RANGE_SCALES[dateRange] || RANGE_SCALES['30d'];
  const compCfg = COMPARISON_MULTIPLIERS[comparisonMode] || COMPARISON_MULTIPLIERS.prev_period;

  const raw = PRODUCT_CATALOG.map((item, idx) => {
    const b = item.base30d;
    // Slight realistic range-specific variance per SKU so rankings/deltas stay dynamic across ranges
    const rangeVariance = dateRange === '30d' ? 1 : 0.96 + ((idx % 4) * 0.025);
    const f = scale.factor * rangeVariance;

    const grossSales = roundInt(b.grossSales * f);
    const cancelledSales = roundInt(b.cancelledSales * f);
    const partialReturns = roundInt(b.partialReturns * f);
    const netSales = grossSales - cancelledSales;
    const adjustedSales = Math.max(0, netSales - partialReturns);

    const comparisonSales = roundInt(b[compCfg.key] * f);
    const orders = roundInt(b.orders * f);
    const cancelledOrders = roundInt(b.cancelledOrders * f);
    const netOrders = Math.max(0, orders - cancelledOrders);
    const unitsSold = roundInt(b.units * f);
    const identifiedCustomers = roundInt(b.identifiedCustomers * f);

    // Performance comparison uses Net Sales as standard operational baseline
    const absoluteChange = netSales - comparisonSales;
    const percentChange = comparisonSales > 0 ? (absoluteChange / comparisonSales) * 100 : 0;
    const cancellationRate = grossSales > 0 ? (cancelledSales / grossSales) * 100 : 0;

    return {
      id: item.id,
      sku: item.sku,
      name: item.name,
      category: item.category,
      unitPrice: item.unitPrice,
      grossSales,
      cancelledSales,
      partialReturns,
      netSales,
      adjustedSales,
      comparisonSales,
      absoluteChange,
      percentChange: Number(percentChange.toFixed(1)),
      orders,
      cancelledOrders,
      netOrders,
      unitsSold,
      identifiedCustomers,
      cancellationRate: Number(cancellationRate.toFixed(1)),
    };
  });

  // Compute deterministic rankings across all three cancellation treatments
  const grossRanked = [...raw].sort((a, b) => b.grossSales - a.grossSales);
  const netRanked = [...raw].sort((a, b) => b.netSales - a.netSales);
  const adjustedRanked = [...raw].sort((a, b) => b.adjustedSales - a.adjustedSales);

  const grossRankMap = Object.fromEntries(grossRanked.map((p, i) => [p.id, i + 1]));
  const netRankMap = Object.fromEntries(netRanked.map((p, i) => [p.id, i + 1]));
  const adjustedRankMap = Object.fromEntries(adjustedRanked.map((p, i) => [p.id, i + 1]));

  return raw.map((p) => {
    const grossRank = grossRankMap[p.id];
    const netRank = netRankMap[p.id];
    const adjustedRank = adjustedRankMap[p.id];
    return {
      ...p,
      grossRank,
      netRank,
      adjustedRank,
      // Positive shift means product climbs in rank when cancellations are excluded
      netRankShift: grossRank - netRank,
      adjustedRankShift: grossRank - adjustedRank,
    };
  });
}

function distributeToSeries(totalCurrent, totalComparison, dateRange) {
  const scale = RANGE_SCALES[dateRange] || RANGE_SCALES['30d'];
  const { buckets, weights } = scale;

  let runningCurrent = 0;
  let runningComp = 0;

  return buckets.map((period, index) => {
    const isLast = index === buckets.length - 1;
    const compWeight = weights[index] * (index % 2 === 0 ? 1.04 : 0.96);

    const currentSales = isLast
      ? totalCurrent - runningCurrent
      : roundInt(totalCurrent * weights[index]);
    const comparisonSales = isLast
      ? totalComparison - runningComp
      : roundInt(totalComparison * (compWeight / weights.reduce((a, b) => a + b, 0)));

    runningCurrent += currentSales;
    runningComp += comparisonSales;

    const deltaPct =
      comparisonSales > 0
        ? Number((((currentSales - comparisonSales) / comparisonSales) * 100).toFixed(1))
        : 0;

    return {
      period,
      currentSales,
      comparisonSales,
      deltaPct,
    };
  });
}

export function buildSampleDataset({ dateRange = '30d', comparisonMode = 'prev_period' } = {}) {
  const products = buildScaledProducts(dateRange, comparisonMode);
  const compCfg = COMPARISON_MULTIPLIERS[comparisonMode] || COMPARISON_MULTIPLIERS.prev_period;

  const totalNetSales = products.reduce((sum, p) => sum + p.netSales, 0);
  const totalGrossSales = products.reduce((sum, p) => sum + p.grossSales, 0);
  const totalAdjustedSales = products.reduce((sum, p) => sum + p.adjustedSales, 0);
  const totalCancelledSales = products.reduce((sum, p) => sum + p.cancelledSales, 0);
  const totalComparisonSales = products.reduce((sum, p) => sum + p.comparisonSales, 0);

  const totalOrders = products.reduce((sum, p) => sum + p.netOrders, 0);
  const totalGrossOrders = products.reduce((sum, p) => sum + p.orders, 0);
  const totalCancelledOrders = products.reduce((sum, p) => sum + p.cancelledOrders, 0);
  const totalUnitsSold = products.reduce((sum, p) => sum + p.unitsSold, 0);
  // Deduplicated customer estimate (~82% of identified order-level customer records)
  const identifiedCustomers = roundInt(
    products.reduce((sum, p) => sum + p.identifiedCustomers, 0) * 0.82
  );

  const prevOrders = roundInt(totalOrders * compCfg.orderFactor);
  const prevUnits = roundInt(totalUnitsSold * (compCfg.orderFactor + 0.01));
  const prevCustomers = roundInt(identifiedCustomers * compCfg.customerFactor);

  const pct = (cur, prev) => (prev > 0 ? Number((((cur - prev) / prev) * 100).toFixed(1)) : 0);

  const kpis = [
    {
      id: 'total_sales',
      label: 'Total Revenue (INR)',
      value: totalNetSales,
      previousValue: totalComparisonSales,
      changePct: pct(totalNetSales, totalComparisonSales),
      format: 'currency',
      note: 'Net of cancelled orders (₹)',
    },
    {
      id: 'total_orders',
      label: 'Total Orders',
      value: totalOrders,
      previousValue: prevOrders,
      changePct: pct(totalOrders, prevOrders),
      format: 'number',
      note: `${totalCancelledOrders} cancelled orders excluded`,
    },
    {
      id: 'products_sold',
      label: 'Products Sold',
      value: totalUnitsSold,
      previousValue: prevUnits,
      changePct: pct(totalUnitsSold, prevUnits),
      format: 'number',
      note: 'Total units across 10 active SKUs',
    },
    {
      id: 'identified_customers',
      label: 'Identified Customers',
      value: identifiedCustomers,
      previousValue: prevCustomers,
      changePct: pct(identifiedCustomers, prevCustomers),
      format: 'number',
      note: `${Math.round((identifiedCustomers / Math.max(1, totalOrders)) * 100)}% customer match rate`,
    },
  ];

  const salesSeries = distributeToSeries(totalNetSales, totalComparisonSales, dateRange);

  const growingProducts = [...products]
    .filter((p) => p.absoluteChange > 0)
    .sort((a, b) => b.percentChange - a.percentChange);

  const decliningProducts = [...products]
    .filter((p) => p.absoluteChange < 0)
    .sort((a, b) => a.percentChange - b.percentChange);

  const topGrower = growingProducts[0];
  const topDecliner = decliningProducts[0];
  const highestCancelled = [...products].sort((a, b) => b.cancellationRate - a.cancellationRate)[0];
  const biggestRankDrop = [...products].sort((a, b) => a.netRankShift - b.netRankShift)[0];
  const biggestRankGain = [...products].sort((a, b) => b.netRankShift - a.netRankShift)[0];

  const rankDropCount = Math.abs(biggestRankDrop?.netRankShift || 0);
  const rankShiftLabel = `${rankDropCount} ${rankDropCount === 1 ? 'rank position' : 'rank positions'}`;

  const insights = [
    {
      id: 'ins-growth',
      category: 'Growth Driver',
      tone: 'sage',
      title: `${topGrower.name} leads period expansion`,
      evidenceType: 'growth',
      metrics: {
        percentChange: topGrower.percentChange,
        currentUsd: topGrower.netSales,
        comparisonUsd: topGrower.comparisonSales,
      },
      affectedProducts: Array.from(new Set([topGrower.name, growingProducts[1]?.name].filter(Boolean))),
      summary: `Strong unit velocity (${topGrower.unitsSold.toLocaleString('en-IN')} units) in ${topGrower.category} contributed the highest relative expansion while maintaining a low ${topGrower.cancellationRate}% cancellation rate.`,
      actions: [
        `Prioritize inventory replenishment buffer on ${topGrower.sku} ahead of next cycle.`,
        `Bundle ${topGrower.name} with complementary Tabletop or Home Accents items to lift basket size.`,
      ],
    },
    {
      id: 'ins-cancellation',
      category: 'Cancellation Risk',
      tone: 'mustard',
      title: `High cancellation rate distorts ${highestCancelled.category} rankings`,
      evidenceType: 'cancellation',
      metrics: {
        productName: highestCancelled.name,
        cancellationRate: highestCancelled.cancellationRate,
        cancelledUsd: highestCancelled.cancelledSales,
        grossRank: highestCancelled.grossRank,
        netRank: highestCancelled.netRank,
      },
      affectedProducts: Array.from(new Set([highestCancelled.name, biggestRankDrop?.name, biggestRankGain?.name].filter(Boolean))),
      summary: `Under Gross reporting, ${highestCancelled.name} appears among the top revenue leaders, but excluding ${highestCancelled.cancelledOrders} cancelled orders drops it ${rankShiftLabel} while ${biggestRankGain?.name} rises to #${biggestRankGain?.netRank}.`,
      actions: [
        `Audit sizing, lead-time expectations, and pre-dispatch stock holds for ${highestCancelled.sku}.`,
        'Standardize internal merchandising KPIs on Net or Adjusted revenue rather than Gross bookings.',
      ],
    },
    {
      id: 'ins-decline',
      category: 'Assortment Watch',
      tone: 'terracotta',
      title: `${topDecliner.name} shows sustained contraction`,
      evidenceType: 'decline',
      metrics: {
        percentChange: topDecliner.percentChange,
        deltaUsd: topDecliner.netSales - topDecliner.comparisonSales,
        currentUsd: topDecliner.netSales,
        comparisonUsd: topDecliner.comparisonSales,
        category: topDecliner.category,
        productName: topDecliner.name,
      },
      summary: `${topDecliner.name} (${topDecliner.category}) trailed the broader catalog pace across the selected comparison window.`,
      affectedProducts: [topDecliner.name, decliningProducts[1]?.name].filter(Boolean),
      actions: [
        `Review price elasticity and PDP conversion funnel for ${topDecliner.sku} before committing to restock.`,
        'Test targeted CRM re-engagement to identified repeat buyers in this category.',
      ],
    },
    {
      id: 'ins-retention',
      category: 'Customer Attribution',
      tone: 'sage',
      title: 'Identified customer share supports cohort tracking',
      evidenceType: 'retention',
      metrics: {
        identifiedCustomers,
        attributionPct: Math.round((identifiedCustomers / Math.max(1, totalOrders)) * 100),
        totalOrders,
      },
      affectedProducts: ['Matte Ceramic Pour-Over Set', 'Stonewashed Linen Throw'],
      summary: 'Kitchen & Tabletop and Home Textiles show the strongest customer identification coverage, creating a reliable base for repeat-purchase attribution once connected to the FastAPI cohort endpoint.',
      actions: [
        'Keep guest-to-account post-purchase linking active on Kitchen & Tabletop checkouts.',
        'Monitor repeat-order cadence on high-volume entry SKUs such as RP-CER-04.',
      ],
    },
  ];

  return {
    meta: {
      isSampleData: true,
      baseCurrency: 'USD',
      datasetLabel: 'Sample Prototype Dataset (Mock Data — FastAPI Integration Pending)',
      dateRange,
      comparisonMode,
      generatedAt: 'Sample Fixture',
    },
    kpis,
    salesSummary: {
      currentTotal: totalNetSales,
      comparisonTotal: totalComparisonSales,
      absoluteChange: totalNetSales - totalComparisonSales,
      percentChange: pct(totalNetSales, totalComparisonSales),
      series: salesSeries,
    },
    products,
    growingProducts,
    decliningProducts,
    cancellationSummary: {
      grossTotal: totalGrossSales,
      netTotal: totalNetSales,
      adjustedTotal: totalAdjustedSales,
      cancelledTotal: totalCancelledSales,
      cancellationRatePct: Number(((totalCancelledSales / Math.max(1, totalGrossSales)) * 100).toFixed(1)),
      totalGrossOrders,
      totalCancelledOrders,
      rankingShiftsCount: products.filter((p) => p.netRankShift !== 0).length,
    },
    insights,
  };
}
