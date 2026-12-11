/**
 * Official Google Identity Services (OAuth 2.0) client integration.
 *
 * Uses Google's official https://accounts.google.com/gsi/client SDK and the
 * OpenID Connect UserInfo endpoint. Never stores passwords or client secrets.
 */

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';

let gsiScriptPromise = null;

export function getGoogleClientId() {
  return import.meta.env?.VITE_GOOGLE_CLIENT_ID?.trim() || '';
}

export function isGoogleAuthConfigured() {
  return Boolean(getGoogleClientId());
}

export function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google sign-in requires a browser environment.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }

  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiScriptPromise = null;
          reject(new Error('Unable to load Google Identity Services script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;

    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
      } else {
        gsiScriptPromise = null;
        reject(new Error('Google Identity Services failed to initialize.'));
      }
    };

    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Unable to reach Google authentication servers. Check your connection.'));
    };

    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

async function fetchGoogleProfile(accessToken) {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Unable to retrieve Google profile (HTTP ${response.status}).`);
  }

  const profile = await response.json();
  return {
    id: profile.sub || null,
    name: profile.name || profile.given_name || 'Google User',
    email: profile.email || '',
    picture: profile.picture || null,
    emailVerified: Boolean(profile.email_verified),
  };
}

export async function signInWithGoogleOAuth() {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error(
      'Google OAuth is not configured yet. Set VITE_GOOGLE_CLIENT_ID in your .env file to enable Google sign-in, or click Continue as Guest to explore immediately.'
    );
  }

  const google = await loadGoogleIdentityScript();

  return new Promise((resolve, reject) => {
    let settled = false;

    const tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: async (tokenResponse) => {
        if (settled) return;

        if (tokenResponse?.error) {
          settled = true;
          const isCancelled = tokenResponse.error === 'access_denied';
          reject(
            new Error(
              isCancelled
                ? 'Google sign-in was cancelled before consent was granted.'
                : tokenResponse.error_description ||
                    `Google authentication error: ${tokenResponse.error}`
            )
          );
          return;
        }

        if (!tokenResponse?.access_token) {
          settled = true;
          reject(new Error('Google did not return an access token.'));
          return;
        }

        try {
          const user = await fetchGoogleProfile(tokenResponse.access_token);
          settled = true;
          resolve({
            user,
            accessToken: tokenResponse.access_token,
            expiresIn: Number(tokenResponse.expires_in) || 3600,
          });
        } catch (err) {
          settled = true;
          reject(err);
        }
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err?.type === 'popup_closed') {
          reject(new Error('Google sign-in window was closed before completing authentication.'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('Google sign-in popup was blocked by the browser. Please allow popups and retry.'));
        } else {
          reject(new Error('Google authentication could not be completed.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });
}

export function revokeGoogleToken(accessToken) {
  if (!accessToken || typeof window === 'undefined') return;
  try {
    if (window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    }
  } catch {
    // Best-effort token revocation
  }
}
