import React from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import Icon from '../ui/Icon';

function BrandMark() {
  return (
    <svg
      width="32"
      height="32"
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

function GoogleLogoMark() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage({ theme = 'dark', onToggleTheme }) {
  const {
    loginAsGuest,
    loginWithGoogle,
    isGoogleLoading,
    googleConfigured,
    authError,
    clearAuthError,
  } = useAuth();

  const isLight = theme === 'light';

  return (
    <div className="rp-theme-surface flex min-h-screen flex-col bg-[var(--bg-main)] text-[var(--text-primary)]">
      {/* Minimal Top Bar */}
      <header className="rp-theme-surface border-b border-[var(--border-primary)] bg-[var(--bg-header)]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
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

          <button
            type="button"
            role="switch"
            aria-checked={isLight}
            onClick={onToggleTheme}
            aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            className="rp-interactive flex h-9 items-center gap-2 rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-card)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle-hover)]"
          >
            <Icon
              name={isLight ? 'fa-solid fa-sun' : 'fa-solid fa-moon'}
              className="text-[12.5px] text-[var(--accent-orange-text)]"
            />
            <span>{isLight ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      {/* Focused Editorial Sign-In Area */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <motion.section
          aria-label="Sign in to RetailPulse"
          initial={{ opacity: 1, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="w-full max-w-[440px]"
        >
          <div className="mb-8">
            <div className="inline-flex items-center border-l-2 border-[var(--accent-orange)] pl-2.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-[var(--accent-orange-text)]">
              <span>Workspace Access</span>
            </div>

            <h1 className="mt-3 font-heading text-[30px] font-bold leading-[1.15] tracking-tight text-[var(--text-primary)] sm:text-[34px]">
              Welcome to RetailPulse
            </h1>

            <p className="mt-3 text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
              Explore live INR revenue trends, SKU performance, and cancellation impact—immediately
              as a guest or via your Google account.
            </p>
          </div>

          <div className="rp-card p-6 sm:p-8">
            <div className="space-y-5">
              {/* Primary Instant Guest Access */}
              <div>
                <button
                  type="button"
                  onClick={loginAsGuest}
                  className="rp-btn-primary flex w-full items-center justify-center gap-2.5 px-4 py-3 text-[14px]"
                >
                  <span>Continue as Guest</span>
                  <Icon name="fa-solid fa-arrow-right" className="text-[12px]" />
                </button>
                <p className="mt-2 text-center text-[12px] text-[var(--text-secondary)]">
                  Instant dashboard access using sample data — no account or password needed.
                </p>
              </div>

              {/* Divider */}
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[var(--border-primary)]" />
                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  or
                </span>
                <div className="flex-grow border-t border-[var(--border-primary)]" />
              </div>

              {/* Official Google OAuth Flow */}
              <div>
                <button
                  type="button"
                  onClick={loginWithGoogle}
                  disabled={isGoogleLoading}
                  className="rp-btn-ghost flex w-full items-center justify-center gap-2.5 px-4 py-3 text-[14px] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isGoogleLoading ? (
                    <>
                      <Icon
                        name="fa-solid fa-spinner fa-spin"
                        className="text-[13px] text-[var(--accent-orange-text)]"
                      />
                      <span>Connecting to Google…</span>
                    </>
                  ) : (
                    <>
                      <GoogleLogoMark />
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>
                <p className="mt-2 text-center text-[12px] text-[var(--text-secondary)]">
                  {googleConfigured
                    ? 'Sign in securely using Google OAuth 2.0 (name, email, and avatar).'
                    : 'Uses Google OAuth 2.0 when VITE_GOOGLE_CLIENT_ID is configured.'}
                </p>
              </div>

              {/* Graceful Cancellation / Error Feedback */}
              {authError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-strong)] bg-[var(--accent-orange-soft)] px-3.5 py-3 text-[12.5px] leading-snug text-[var(--text-primary)]"
                >
                  <div className="flex items-start gap-2.5">
                    <Icon
                      name="fa-solid fa-circle-info"
                      className="mt-0.5 shrink-0 text-[12px] text-[var(--accent-orange-text)]"
                    />
                    <span>{authError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    aria-label="Dismiss authentication message"
                    className="shrink-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Icon name="fa-solid fa-xmark" className="text-[12px]" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <p className="mt-5 text-center text-[12px] leading-relaxed text-[var(--text-muted)]">
            Google sign-in uses official OAuth 2.0 consent. Passwords and credentials are never
            stored locally.
          </p>
        </motion.section>
      </main>

      {/* Subtle Footer */}
      <footer className="rp-theme-surface border-t border-[var(--border-primary)] bg-[var(--bg-main)]">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-1 px-4 py-4 text-[12px] text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>RetailPulse Analytics · INR (₹) Currency Support</span>
          <span className="text-[var(--text-muted)]">Guest &amp; Google OAuth 2.0 Access</span>
        </div>
      </footer>
    </div>
  );
}
