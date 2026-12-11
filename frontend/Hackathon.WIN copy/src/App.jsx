import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import Sidebar, { NAV_ITEMS } from './components/layout/Sidebar';
import Header from './components/layout/Header';
import LoginPage from './components/auth/LoginPage';
import TelemetryMarquee from './components/dashboard/TelemetryMarquee';
import HeroBanner from './components/dashboard/HeroBanner';
import KpiGrid from './components/dashboard/KpiGrid';
import FinancialOverviewStrip from './components/dashboard/FinancialOverviewStrip';
import SalesAnalysis from './components/dashboard/SalesAnalysis';
import ProductPerformance from './components/dashboard/ProductPerformance';
import ProductDemandView from './components/dashboard/ProductDemandView';
import CancellationImpact from './components/dashboard/CancellationImpact';
import BusinessInsights from './components/dashboard/BusinessInsights';
import TransactionLedger from './components/dashboard/TransactionLedger';
import MethodologyFaq from './components/dashboard/MethodologyFaq';
import DataEntryHub from './components/dataEntry/DataEntryHub';
import Icon from './components/ui/Icon';
import { COMPARISON_OPTIONS, DATE_RANGE_OPTIONS, REFERENCE_DATE } from './data/constants';
import { getDataConfig } from './config/dataConfig';
import { fetchAnalyticsDashboard } from './services/dataProvider';
import { CurrencyProvider, useCurrency } from './context/CurrencyContext';
import { AuthProvider, useAuth } from './context/AuthContext';

const THEME_STORAGE_KEY = 'retailpulse-theme';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

function SectionActionCta({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rp-btn-ghost inline-flex items-center gap-2 px-3 py-1.5 text-[12px]"
    >
      <span>{label}</span>
      <Icon name="fa-solid fa-arrow-right" className="text-[10px] text-[var(--accent-orange)]" />
    </button>
  );
}

function RetailPulseWorkspace({ theme, onToggleTheme }) {
  const { isAuthenticated, isGuest, session } = useAuth();
  const { rate } = useCurrency();
  const dataConfig = getDataConfig();

  const [activeTab, setActiveTab] = useState('overview');
  const [dataEntrySubTab, setDataEntrySubTab] = useState('sale');
  const [dateRange, setDateRange] = useState('30d');
  const [customStart, setCustomStart] = useState('2026-11-12');
  const [customEnd, setCustomEnd] = useState(REFERENCE_DATE);
  const [comparisonMode, setComparisonMode] = useState('prev_period');
  const [granularity, setGranularity] = useState('weekly');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refreshAnalytics = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const openDataEntry = useCallback((subTabId = 'sale') => {
    setDataEntrySubTab(subTabId);
    setActiveTab('data-entry');
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setActiveTab('overview');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchAnalyticsDashboard({
      dateRange,
      comparisonMode,
      granularity,
      customStart,
      customEnd,
      liveUsdToInrRate: rate,
      userId: session?.user?.id || null,
      signal: controller.signal,
    })
      .then((bundle) => {
        setData(bundle);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setData(null);
          setError(err.message || 'Unable to load analytics data.');
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    isAuthenticated,
    dateRange,
    customStart,
    customEnd,
    comparisonMode,
    granularity,
    rate,
    session?.user?.id,
    reloadNonce,
  ]);

  if (!isAuthenticated) {
    return <LoginPage theme={theme} onToggleTheme={onToggleTheme} />;
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
  const comparisonObj =
    COMPARISON_OPTIONS.find((opt) => opt.id === comparisonMode) || COMPARISON_OPTIONS[0];
  const dateObj =
    DATE_RANGE_OPTIONS.find((opt) => opt.id === dateRange) || DATE_RANGE_OPTIONS[0];
  const comparisonLabel = comparisonObj.shortLabel;
  const isDemoMode = data?.meta ? data.meta.isDemoMode : dataConfig.isDemoMode;

  return (
    <div className="flex min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        isDemoMode={isDemoMode}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title={activeNav.label}
          description={activeNav.description}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
          comparisonMode={comparisonMode}
          onComparisonChange={setComparisonMode}
          onOpenMobileMenu={() => setMobileOpen(true)}
          theme={theme}
          onToggleTheme={onToggleTheme}
          dataMeta={data?.meta}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error ? (
            <div
              role="alert"
              className="rp-card border-[var(--border-strong)] p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--border-primary)] bg-[var(--accent-orange-soft)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--accent-orange-text)]">
                    {dataConfig.isLiveMode ? 'LIVE DATA ERROR' : 'DATA ERROR'}
                  </span>
                  <h2 className="mt-2 font-heading text-[18px] font-semibold text-[var(--text-primary)]">
                    Unable to Load Live Analytics Data
                  </h2>
                  <p className="mt-1 text-[13.5px] text-[var(--text-secondary)]">{error}</p>
                </div>
                <button
                  type="button"
                  onClick={refreshAnalytics}
                  className="rp-btn-primary shrink-0 px-4 py-2 text-[13px]"
                >
                  Retry Connection
                </button>
              </div>
            </div>
          ) : !data && loading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading analytics">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="rp-card h-36 animate-pulse bg-[var(--bg-secondary)]"
                  />
                ))}
              </div>
              <div className="rp-card h-96 animate-pulse bg-[var(--bg-secondary)]" />
            </div>
          ) : (
            data && (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeTab}-${dateRange}-${comparisonMode}`}
                  initial={{ opacity: 1, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0.9, y: -4 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="space-y-6"
                >
                  {activeTab === 'overview' && (
                    <>
                      <TelemetryMarquee data={data} />

                      <HeroBanner
                        cancellationSummary={data.cancellationSummary}
                        dateLabel={dateObj.label}
                        onNavigate={setActiveTab}
                      />

                      <KpiGrid kpis={data.kpis} comparisonLabel={comparisonLabel} />

                      <FinancialOverviewStrip
                        financialSummary={data.financialSummary}
                        categoryBreakdown={data.categoryBreakdown}
                      />

                      <SalesAnalysis
                        salesSummary={data.salesSummary}
                        comparisonLabel={comparisonLabel}
                        granularity={granularity}
                        onGranularityChange={setGranularity}
                        compact
                      />

                      <div className="space-y-3">
                        <div className="flex items-center justify-end gap-3">
                          <SectionActionCta
                            label="Record New Entry"
                            onClick={() => openDataEntry('sale')}
                          />
                          <SectionActionCta
                            label="Inspect Full SKU Matrix"
                            onClick={() => setActiveTab('products')}
                          />
                        </div>
                        <ProductPerformance
                          products={data.products}
                          growingProducts={data.growingProducts}
                          decliningProducts={data.decliningProducts}
                          comparisonLabel={comparisonLabel}
                          compact
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-end">
                          <SectionActionCta
                            label="Audit All Ranking Shifts"
                            onClick={() => setActiveTab('cancellations')}
                          />
                        </div>
                        <CancellationImpact
                          summary={data.cancellationSummary}
                          products={data.products}
                          compact
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-end">
                          <SectionActionCta
                            label="Explore All Signals"
                            onClick={() => setActiveTab('insights')}
                          />
                        </div>
                        <BusinessInsights
                          insights={data.insights}
                          isDemoMode={data.meta?.isDemoMode}
                          compact
                        />
                      </div>

                      <MethodologyFaq />
                    </>
                  )}

                  {activeTab === 'sales' && (
                    <>
                      <KpiGrid
                        kpis={data.kpis.slice(0, 2)}
                        comparisonLabel={comparisonLabel}
                      />
                      <FinancialOverviewStrip
                        financialSummary={data.financialSummary}
                        categoryBreakdown={data.categoryBreakdown}
                      />
                      <SalesAnalysis
                        salesSummary={data.salesSummary}
                        comparisonLabel={comparisonLabel}
                        granularity={granularity}
                        onGranularityChange={setGranularity}
                      />
                      <TransactionLedger
                        transactionsInWindow={data.transactionsInWindow}
                        dateRange={dateRange}
                        liveUsdToInrRate={rate}
                      />
                    </>
                  )}

                  {activeTab === 'products' && (
                    <ProductPerformance
                      products={data.products}
                      growingProducts={data.growingProducts}
                      decliningProducts={data.decliningProducts}
                      comparisonLabel={comparisonLabel}
                    />
                  )}

                  {activeTab === 'demand' && (
                    <ProductDemandView
                      demandAnalytics={data.demandAnalytics}
                      comparisonLabel={comparisonLabel}
                      onRecordDemand={() => openDataEntry('demand')}
                    />
                  )}

                  {activeTab === 'cancellations' && (
                    <>
                      <CancellationImpact
                        summary={data.cancellationSummary}
                        products={data.products}
                      />
                      <MethodologyFaq />
                    </>
                  )}

                  {activeTab === 'insights' && (
                    <>
                      <BusinessInsights
                        insights={data.insights}
                        isDemoMode={data.meta?.isDemoMode}
                      />
                      <MethodologyFaq />
                    </>
                  )}

                  {activeTab === 'data-entry' && (
                    <DataEntryHub
                      initialSubTab={dataEntrySubTab}
                      catalogProducts={data.catalogProducts}
                      allTransactions={data.allNormalizedTransactions}
                      allExpenses={data.allNormalizedExpenses}
                      allDemands={data.allDemands}
                      manualCounts={data.meta?.manualCounts}
                      onDataMutated={refreshAnalytics}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )
          )}
        </main>

        <footer className="rp-theme-surface border-t border-[var(--border-primary)] bg-[var(--bg-main)]">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-4 text-[12px] text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <span>
              RetailPulse Analytics ·{' '}
              {isDemoMode ? 'DEMO MODE (ledger + manual entries)' : 'LIVE DATA'} ·{' '}
              {isGuest
                ? 'Guest session'
                : `Google (${session?.user?.email || session?.user?.name})`}
            </span>
            <span className="text-[var(--text-secondary)]">
              Timezone: <code className="font-mono">Asia/Kolkata</code> ·{' '}
              <code className="font-mono">DATA_MODE={isDemoMode ? 'demo' : 'live'}</code>
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <AuthProvider>
      <CurrencyProvider>
        <MotionConfig reducedMotion="user">
          <RetailPulseWorkspace theme={theme} onToggleTheme={handleToggleTheme} />
        </MotionConfig>
      </CurrencyProvider>
    </AuthProvider>
  );
}
