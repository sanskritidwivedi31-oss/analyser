/**
 * Centralized Data Mode & Backend Integration Configuration.
 *
 * Switching DATA_MODE from "demo" to "live" switches the entire application
 * from the Demo Data Provider to the Live API Provider without modifying any
 * UI component.
 *
 * Resolution priority (no rebuild required when runtime config is used):
 *   1. window.__RETAILPULSE_CONFIG__.DATA_MODE (runtime override)
 *   2. import.meta.env.DATA_MODE / import.meta.env.VITE_DATA_MODE
 *   3. Default: "demo"
 */

export const DATA_MODES = {
  DEMO: 'demo',
  LIVE: 'live',
};

export function getDataConfig() {
  const runtimeCfg =
    typeof window !== 'undefined' && window.__RETAILPULSE_CONFIG__
      ? window.__RETAILPULSE_CONFIG__
      : {};

  const rawMode =
    runtimeCfg.DATA_MODE ||
    import.meta.env?.DATA_MODE ||
    import.meta.env?.VITE_DATA_MODE ||
    DATA_MODES.DEMO;

  const normalizedMode =
    String(rawMode).trim().toLowerCase() === DATA_MODES.LIVE
      ? DATA_MODES.LIVE
      : DATA_MODES.DEMO;

  const apiBaseUrl = (
    runtimeCfg.API_BASE_URL ||
    import.meta.env?.VITE_API_BASE_URL ||
    ''
  ).trim();

  return {
    dataMode: normalizedMode,
    isDemoMode: normalizedMode === DATA_MODES.DEMO,
    isLiveMode: normalizedMode === DATA_MODES.LIVE,
    apiBaseUrl,
    hasConfiguredBackend: Boolean(apiBaseUrl),
  };
}
