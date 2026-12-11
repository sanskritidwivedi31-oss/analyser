import React, { useState, useRef, useEffect } from 'react';
import Icon from '../ui/Icon';

export default function FilterSelect({
  label,
  value,
  options,
  onChange,
  icon,
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeOption = options.find((opt) => opt.id === value) || options[0];

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`rp-interactive flex items-center gap-2 whitespace-nowrap rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle-hover)] focus:border-[var(--border-strong)] focus:outline-none ${
          compact ? 'h-8.5 px-2.5 text-[12.5px]' : 'h-9 px-3 text-[13px]'
        }`}
      >
        {icon && (
          <Icon name={icon} className="shrink-0 text-[12px] text-[var(--accent-orange)]" />
        )}
        <span>{activeOption?.label}</span>
        <Icon
          name="fa-solid fa-chevron-down"
          className={`shrink-0 text-[10px] text-[var(--text-secondary)] transition-transform duration-300 ${
            open ? 'rotate-180 text-[var(--accent-orange)]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-40 mt-1.5 min-w-[196px] rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-popover)]"
        >
          {options.map((opt) => {
            const isSelected = opt.id === value;
            return (
              <li key={opt.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-[4px] px-2.5 py-2 text-left text-[12.5px] transition-colors duration-200 ${
                    isSelected
                      ? 'bg-[var(--accent-orange-soft)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Icon
                      name="fa-solid fa-check"
                      className="shrink-0 text-[11px] text-[var(--accent-orange)]"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
