import React, { useState, useRef, useEffect } from 'react';
import { DATE_RANGE_OPTIONS, COMPARISON_OPTIONS } from '../../data/constants';
import { getApiConfig } from '../../services/apiClient';
import { useCurrency } from '../../context/CurrencyContext';
import { useAuth } from '../../context/AuthContext';
import FilterSelect from '../ui/FilterSelect';
import Icon from '../ui/Icon';
import { formatDisplayDateDmy } from '../../utils/dateTime';

function getInitials(name) {
  if (!name) return 'RP';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Header({
  title,
  description,
  dateRange,
  onDateRangeChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  comparisonMode,
  onComparisonChange,
  onOpenMobileMenu,
  theme = 'dark',
  onToggleTheme,
  dataMeta,
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const settingsRef = useRef(null);
  const profileRef = useRef(null);
  const apiConfig = getApiConfig();
  const { rate, status, provider, rateDate, isRefreshing, refreshRate } = useCurrency();
  const { session, isGuest, isGoogleUser, logout } = useAuth();

  useEffect(() => {
    setAvatarFailed(false);
  }, [session?.user?.picture]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setSettingsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    if (settingsOpen || profileOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [settingsOpen, profileOpen]);

  const activeRangeObj = DATE_RANGE_OPTIONS.find((opt) => opt.id === dateRange);
  const rangeSubtitle =
    dateRange === 'custom' && customStart && customEnd
      ? `${formatDisplayDateDmy(customStart)} – ${formatDisplayDateDmy(customEnd)}`
      : activeRangeObj?.subtitle || '';
  const isLight = theme === 'light';
  const isDemoMode = dataMeta ? dataMeta.isDemoMode : apiConfig.dataMode !== 'live';
  const modeLabel = isDemoMode ? 'DEMO MODE' : 'LIVE DATA';

  const fxBadgeLabel =
    status === 'live'
      ? `Live · ${provider}`
      : status === 'cached'
        ? `Cached · ${provider}`
        : status === 'loading'
          ? 'Syncing FX…'
          : 'Fallback FX';

  const userName = session?.user?.name || (isGuest ? 'Guest Explorer' : 'Account');
  const userEmail = session?.user?.email;
  const userPicture = session?.user?.picture;
  const initials = getInitials(userName);

  return (
    <header className="rp-theme-surface sticky top-0 z-30 border-b border-[var(--border-primary)] bg-[var(--bg-header)]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between lg:px-8">
        {/* Title & Context */}
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rp-interactive mt-0.5 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-2.5 py-2 text-[var(--text-primary)] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Icon name="fa-solid fa-bars" className="text-[14px]" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-[22px] font-bold leading-tight text-[var(--text-primary)] sm:text-[24px]">
                {title}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[11px] font-semibold tracking-[0.03em] ${
                  isDemoMode
                    ? 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
                    : 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isDemoMode ? 'bg-[var(--accent-orange)]' : 'bg-[var(--accent-sage)]'
                  }`}
                />
                {modeLabel}
              </span>
              <span
                title={`USD records converted dynamically at 1 USD = ₹${rate.toFixed(2)} (${fxBadgeLabel}); INR records preserved 1:1`}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] tabular-nums"
              >
                INR · 1 USD = ₹{rate.toFixed(2)}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              {description}
              {rangeSubtitle ? ` · ${rangeSubtitle}` : ''}
            </p>
            {dateRange === 'custom' && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                <label className="inline-flex items-center gap-1.5">
                  <span>From</span>
                  <input
                    type="date"
                    aria-label="Custom start date"
                    value={customStart}
                    onChange={(e) => onCustomStartChange(e.target.value)}
                    className="rp-interactive h-7.5 rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-primary)]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>To</span>
                  <input
                    type="date"
                    aria-label="Custom end date"
                    value={customEnd}
                    onChange={(e) => onCustomEndChange(e.target.value)}
                    className="rp-interactive h-7.5 rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-primary)]"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Filters & Session Controls */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-2 xl:flex-nowrap">
          <FilterSelect
            label="Date range"
            value={dateRange}
            options={DATE_RANGE_OPTIONS}
            onChange={onDateRangeChange}
            icon="fa-regular fa-calendar"
          />

          <FilterSelect
            label="Period comparison"
            value={comparisonMode}
            options={COMPARISON_OPTIONS}
            onChange={onComparisonChange}
            icon="fa-solid fa-right-left"
          />

          <div className="hidden h-5 w-[1px] bg-[var(--border-primary)] sm:block" />

          {/* Accessible Theme Toggle Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={isLight}
            onClick={onToggleTheme}
            aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            className="rp-interactive flex h-9 items-center gap-2 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-2.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle-hover)]"
          >
            <Icon
              name={isLight ? 'fa-solid fa-sun' : 'fa-solid fa-moon'}
              className="text-[12.5px] text-[var(--accent-orange-text)]"
            />
            <span className="hidden sm:inline">{isLight ? 'Light' : 'Dark'}</span>
          </button>

          {/* Settings, Data Mode & FX Popover */}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              className="rp-interactive flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle-hover)] hover:text-[var(--text-primary)]"
              aria-label="Workspace settings, data mode, and API configuration"
              aria-expanded={settingsOpen}
            >
              <Icon name="fa-solid fa-sliders" className="text-[13px]" />
            </button>

            {settingsOpen && (
              <div
                role="dialog"
                aria-label="Data provider, currency rate, and workspace settings"
                className="absolute right-0 z-40 mt-2 w-84 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 shadow-[var(--shadow-popover)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-primary)] pb-2">
                  <span className="font-heading text-[13px] font-semibold text-[var(--text-primary)]">
                    Data Mode &amp; Currency
                  </span>
                  <span className="rounded-[4px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-orange-text)]">
                    {modeLabel}
                  </span>
                </div>

                <div className="mt-3 space-y-2 text-[12px] text-[var(--text-secondary)]">
                  <div className="flex items-center justify-between">
                    <span>Data Provider</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {isDemoMode ? 'Demo Data Provider' : 'Live API Provider'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Calculation Layer</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {dataMeta?.calculationOwner === 'backend-postgresql'
                        ? 'Backend (PostgreSQL)'
                        : 'Domain Analytics Engine'}
                    </span>
                  </div>
                  {dataMeta?.integrity && (
                    <div className="flex items-center justify-between">
                      <span>Ledger Integrity</span>
                      <span className="text-[var(--text-primary)] tabular-nums">
                        {dataMeta.integrity.validTransactions} valid ·{' '}
                        {dataMeta.integrity.duplicateTransactionsSkipped} dupes skipped
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-[var(--border-primary)] pt-2">
                    <span>USD → INR Rate ({fxBadgeLabel})</span>
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      ₹{rate.toFixed(2)}
                    </span>
                  </div>
                  {rateDate && (
                    <div className="flex items-center justify-between">
                      <span>Rate Reference Date</span>
                      <span className="text-[var(--text-primary)]">{rateDate}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0">Endpoint Base</span>
                    <span className="truncate font-mono text-[11px] text-[var(--text-primary)]">
                      {apiConfig.baseUrl || 'VITE_API_BASE_URL (unset)'}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--border-primary)] pt-3">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Switch via DATA_MODE=demo|live
                  </span>
                  <button
                    type="button"
                    onClick={() => refreshRate()}
                    disabled={isRefreshing}
                    className="rp-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] disabled:opacity-60"
                  >
                    <Icon
                      name={`fa-solid fa-rotate ${isRefreshing ? 'fa-spin' : ''}`}
                      className="text-[10.5px] text-[var(--accent-orange-text)]"
                    />
                    <span>{isRefreshing ? 'Refreshing…' : 'Refresh FX'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Authenticated / Guest Session Indicator & Popover */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-label={`Account session: ${isGoogleUser ? 'Google account' : 'Guest mode'}`}
              aria-expanded={profileOpen}
              className="rp-interactive flex h-9 items-center gap-2 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-2.5 hover:bg-[var(--bg-subtle-hover)]"
            >
              {isGoogleUser && userPicture && !avatarFailed ? (
                <img
                  src={userPicture}
                  alt={userName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-6 w-6 rounded-[4px] border border-[var(--border-primary)] object-cover"
                />
              ) : (
                <div className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[var(--border-primary)] bg-[var(--accent-brown-soft)] text-[11px] font-semibold text-[var(--text-primary)]">
                  {isGuest ? 'G' : initials}
                </div>
              )}

              <div className="hidden text-left sm:block">
                <span className="block max-w-[110px] truncate text-[12px] font-medium leading-none text-[var(--text-primary)]">
                  {userName}
                </span>
                <span className="mt-0.5 block text-[10.5px] leading-none text-[var(--text-secondary)]">
                  {isGoogleUser ? 'Google OAuth' : 'Guest Session'}
                </span>
              </div>

              <span
                className={`rounded-[4px] border border-[var(--border-primary)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] ${
                  isGoogleUser
                    ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                    : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
                }`}
              >
                {isGoogleUser ? 'Google' : 'Guest'}
              </span>
            </button>

            {profileOpen && (
              <div
                role="dialog"
                aria-label="Session details"
                className="absolute right-0 z-40 mt-2 w-72 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 shadow-[var(--shadow-popover)]"
              >
                <div className="border-b border-[var(--border-primary)] pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {userName}
                    </span>
                    <span
                      className={`rounded-[4px] border border-[var(--border-primary)] px-2 py-0.5 text-[10.5px] font-semibold ${
                        isGoogleUser
                          ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-text)]'
                          : 'bg-[var(--accent-orange-soft)] text-[var(--accent-orange-text)]'
                      }`}
                    >
                      {isGoogleUser ? 'Signed in with Google' : 'Guest Access'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[12px] text-[var(--text-secondary)]">
                    {userEmail || 'Exploring in Demo Mode'}
                  </p>
                </div>

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                    className="rp-btn-ghost flex w-full items-center justify-center gap-2 px-3 py-2 text-[12.5px]"
                  >
                    <Icon
                      name="fa-solid fa-right-from-bracket"
                      className="text-[11.5px] text-[var(--accent-orange-text)]"
                    />
                    <span>{isGuest ? 'Exit Guest & Sign In' : 'Sign Out'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Direct Sign Out / Switch Button */}
          <button
            type="button"
            onClick={logout}
            aria-label={isGuest ? 'Log out of guest session' : 'Log out'}
            title={isGuest ? 'Return to Sign-In' : 'Sign out'}
            className="rp-interactive flex h-9 items-center gap-1.5 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle-hover)] hover:text-[var(--text-primary)]"
          >
            <Icon
              name="fa-solid fa-right-from-bracket"
              className="text-[12px] text-[var(--accent-orange-text)]"
            />
            <span className="hidden md:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
