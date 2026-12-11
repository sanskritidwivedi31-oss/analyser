import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Icon from '../ui/Icon';

export const NAV_ITEMS = [
  {
    id: 'overview',
    label: 'Overview',
    icon: 'fa-solid fa-gauge-high',
    description: 'Revenue velocity, net profit, SKU momentum, and cancellation truth',
  },
  {
    id: 'sales',
    label: 'Sales Analysis',
    icon: 'fa-solid fa-chart-line',
    description: 'Daily, weekly, monthly & yearly revenue, categories, and ledger records',
  },
  {
    id: 'products',
    label: 'Product Performance',
    icon: 'fa-solid fa-boxes-stacked',
    description: 'Breakout growth SKUs and contracting lines calculated from transactions',
  },
  {
    id: 'demand',
    label: 'Product Demand',
    icon: 'fa-solid fa-clipboard-check',
    description: 'Requested demand, fulfillment rates, and unfulfilled stock demand',
  },
  {
    id: 'cancellations',
    label: 'Cancellation Impact',
    icon: 'fa-solid fa-ban',
    description: 'Gross, Net, and Adjusted demand and ranking shifts',
  },
  {
    id: 'insights',
    label: 'Business Insights',
    icon: 'fa-solid fa-lightbulb',
    description: 'Evidence-backed signals and next merchandising moves',
  },
  {
    id: 'data-entry',
    label: 'Data Entry',
    icon: 'fa-solid fa-pen-to-square',
    description: 'Record sales, manage products, track expenses & product demand',
  },
];

function BrandMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="0.5"
        y="0.5"
        width="27"
        height="27"
        rx="5"
        fill="var(--bg-card)"
        stroke="var(--border-strong)"
      />
      <rect x="6" y="15" width="3.5" height="7" rx="1" fill="var(--accent-brown)" />
      <rect x="12.25" y="10" width="3.5" height="12" rx="1" fill="var(--text-primary)" />
      <rect x="18.5" y="6" width="3.5" height="16" rx="1" fill="var(--accent-orange)" />
    </svg>
  );
}

function SidebarContent({ activeTab, onSelectTab, onClose, isDemoMode }) {
  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center justify-between px-2 pb-6 pt-2">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <span className="font-heading block text-[17px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                RetailPulse
              </span>
              <span className="block text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                Retail Intelligence
              </span>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rp-interactive rounded-[6px] border border-transparent p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden"
              aria-label="Close navigation menu"
            >
              <Icon name="fa-solid fa-xmark" className="text-[14px]" />
            </button>
          )}
        </div>

        <div className="mb-2 px-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Workspace
          </span>
        </div>

        <nav aria-label="Dashboard sections" className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  if (onClose) onClose();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`rp-nav-item relative flex w-full items-center gap-3 rounded-[6px] px-3 py-2.5 text-left text-[13.5px] font-medium ${
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    className="absolute inset-0 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-card)]"
                  />
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="relative z-10 h-4 w-[3px] rounded-full bg-[var(--accent-orange)]"
                  />
                )}
                <Icon
                  name={item.icon}
                  className={`relative z-10 w-4 shrink-0 text-center text-[13px] ${
                    isActive ? 'text-[var(--accent-orange)]' : 'text-[var(--text-secondary)]'
                  }`}
                />
                <span className="relative z-10 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[var(--border-primary)] px-2 pt-4">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--text-primary)]">
          <Icon
            name="fa-solid fa-database"
            className={`text-[11px] ${
              isDemoMode ? 'text-[var(--accent-orange-text)]' : 'text-[var(--accent-sage-text)]'
            }`}
          />
          <span>{isDemoMode ? 'DEMO MODE' : 'LIVE DATA'}</span>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
          {isDemoMode
            ? 'All KPIs and charts are calculated from deterministic demo ledger records.'
            : 'Live metrics streamed from PostgreSQL / Express backend.'}
        </p>
      </div>
    </div>
  );
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  isDemoMode = true,
}) {
  return (
    <>
      <aside className="rp-theme-surface hidden w-64 shrink-0 border-r border-[var(--border-primary)] bg-[var(--bg-secondary)] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <SidebarContent
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            isDemoMode={isDemoMode}
          />
        </div>
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/65"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -264 }}
              animate={{ x: 0 }}
              exit={{ x: -264 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-full w-64 border-r border-[var(--border-strong)] bg-[var(--bg-secondary)]"
            >
              <SidebarContent
                activeTab={activeTab}
                onSelectTab={onSelectTab}
                onClose={onCloseMobile}
                isDemoMode={isDemoMode}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
