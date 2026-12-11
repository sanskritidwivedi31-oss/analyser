import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Icon from '../ui/Icon';

const FAQ_ITEMS = [
  {
    id: 'treatments',
    question: 'How do Gross, Net, and Adjusted cancellation treatments differ?',
    answer:
      'Gross includes every placed order before cancellations. Net removes fully cancelled orders to reflect realized demand. Adjusted further deducts partial post-fulfillment returns so merchandising teams can evaluate net retained margin.',
  },
  {
    id: 'rankings',
    question: 'Why do SKU rankings shift between Gross and Net reporting?',
    answer:
      'High-return or stockout-prone SKUs often inflate Gross bookings. Once cancelled orders are stripped out, steadier SKUs with lower cancellation rates rise in rank—preventing over-allocation to fragile demand.',
  },
  {
    id: 'attribution',
    question: 'How is Identified Customer attribution calculated?',
    answer:
      'Identified Customers counts deduplicated buyer profiles matched across net fulfilled orders in the selected date window, giving a clean proxy for CRM retention coverage.',
  },
  {
    id: 'backend',
    question: 'How does RetailPulse switch between Demo Mode and Live Backend?',
    answer:
      'All analytics flow through a centralized Data Access Layer controlled by DATA_MODE=demo|live. Demo Mode calculates metrics directly from deterministic ledger records, while Live Mode queries the Node.js / Express / PostgreSQL / Supabase endpoints (/api/v1/analytics/dashboard and /api/v1/transactions) without mixing demo data.',
  },
];

export default function MethodologyFaq() {
  const [openId, setOpenId] = useState('treatments');

  return (
    <section aria-label="Analytics methodology and FAQ" className="rp-card p-6">
      <div className="flex flex-col gap-1 border-b border-[var(--border-primary)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
            Methodology &amp; Data FAQ
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Definitions behind revenue treatments, ranking shifts, and FastAPI integration
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--accent-orange-text)]">
          <Icon name="fa-solid fa-shield-halved" className="text-[11px]" />
          <span>Transparent Accounting Rules</span>
        </span>
      </div>

      <div className="mt-4 divide-y divide-[var(--border-primary)]">
        {FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div key={item.id} className="py-1">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="rp-interactive flex w-full items-center justify-between gap-4 rounded-[6px] px-2.5 py-3 text-left hover:bg-[var(--bg-subtle-hover)]"
              >
                <span className="font-heading text-[14px] font-medium text-[var(--text-primary)]">
                  {item.question}
                </span>
                <Icon
                  name="fa-solid fa-chevron-down"
                  className={`shrink-0 text-[11px] text-[var(--text-secondary)] transition-transform duration-300 ${
                    isOpen ? 'rotate-180 text-[var(--accent-orange)]' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <p className="px-2.5 pb-3 pt-0.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                      {item.answer}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
