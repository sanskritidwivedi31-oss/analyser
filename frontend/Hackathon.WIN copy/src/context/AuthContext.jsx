import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import {
  isGoogleAuthConfigured,
  revokeGoogleToken,
  signInWithGoogleOAuth,
} from '../services/googleAuthService';

const SESSION_STORAGE_KEY = 'retailpulse-auth-session';

function readStoredSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.mode !== 'guest' && parsed.mode !== 'google')) {
      return null;
    }
    if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session) {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readStoredSession);
  const [authError, setAuthError] = useState(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  // Keep OAuth access token strictly in memory for logout revocation, never persisted to disk
  const activeAccessTokenRef = useRef(null);

  const loginAsGuest = useCallback(() => {
    setAuthError(null);
    const guestSession = {
      mode: 'guest',
      user: {
        name: 'Guest Explorer',
        email: null,
        picture: null,
        role: 'Guest Session',
      },
      authenticatedAt: new Date().toISOString(),
      expiresAt: null,
    };
    activeAccessTokenRef.current = null;
    writeStoredSession(guestSession);
    setSession(guestSession);
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsGoogleLoading(true);
    try {
      const { user, accessToken, expiresIn } = await signInWithGoogleOAuth();
      activeAccessTokenRef.current = accessToken;
      const googleSession = {
        mode: 'google',
        user: {
          ...user,
          role: 'Google Account',
        },
        authenticatedAt: new Date().toISOString(),
        expiresAt: Date.now() + expiresIn * 1000,
      };
      writeStoredSession(googleSession);
      setSession(googleSession);
    } catch (err) {
      setAuthError(err?.message || 'Unable to complete Google sign-in.');
    } finally {
      setIsGoogleLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    if (activeAccessTokenRef.current) {
      revokeGoogleToken(activeAccessTokenRef.current);
      activeAccessTokenRef.current = null;
    }
    writeStoredSession(null);
    setAuthError(null);
    setSession(null);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session),
        isGuest: session?.mode === 'guest',
        isGoogleUser: session?.mode === 'google',
        googleConfigured: isGoogleAuthConfigured(),
        authError,
        isGoogleLoading,
        loginAsGuest,
        loginWithGoogle,
        logout,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
