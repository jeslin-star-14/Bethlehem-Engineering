import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi, registerSecuritySignoutHandler } from '../api/client';
import type { AuthResponse, PortalKind, UserSummary } from '../types/auth';

interface AuthSession {
  token: string;
  portal: PortalKind;
  user: UserSummary;
  notice?: string | null;
}

interface StoredMinimalSession {
  token: string;
  portal: PortalKind;
}

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  securityNotice: string | null;
  clearSecurityNotice: () => void;
  setAuthSession: (auth: AuthResponse) => void;
  logout: (reason?: string, userMessage?: string) => Promise<void>;
}

const STORAGE_KEY = 'bethlehem_eduserve_session_v1';
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const TAB_KEYS = [
  'bethlehem_student_tab',
  'bethlehem_student_att_subtab',
  'bethlehem_student_exam_subtab',
  'bethlehem_faculty_tab',
];

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function clearSavedTabs() {
  for (const key of TAB_KEYS) {
    sessionStorage.removeItem(key);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  const wipeClientSession = useCallback((notice?: string) => {
    tokenRef.current = null;
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    clearSavedTabs();
    setSession(null);
    if (notice) {
      setSecurityNotice(notice);
    }
  }, []);

  const logout = useCallback(
    async (reason?: string, userMessage?: string) => {
      const activeToken = tokenRef.current;
      wipeClientSession(userMessage);
      if (activeToken) {
        try {
          await authApi.logout(activeToken, reason);
        } catch {
          // Session already wiped locally
        }
      }
    },
    [wipeClientSession]
  );

  useEffect(() => {
    registerSecuritySignoutHandler((detail) => {
      void logout(`API security invalidation: ${detail}`);
    });
    return () => registerSecuritySignoutHandler(null);
  }, [logout]);

  // Verify stored token against live DB on load, reload, and bfcache restore (fail-closed)
  const validateStoredSession = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY);
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      wipeClientSession();
      setLoading(false);
      return;
    }

    try {
      const parsed = JSON.parse(raw) as StoredMinimalSession;
      if (!parsed?.token) {
        wipeClientSession();
        setLoading(false);
        return;
      }

      tokenRef.current = parsed.token;
      const me = await authApi.getMe(parsed.token);
      setSession({
        token: parsed.token,
        portal: (me.portal as PortalKind) || parsed.portal,
        user: me.user,
      });
    } catch {
      wipeClientSession();
    } finally {
      setLoading(false);
    }
  }, [wipeClientSession]);

  useEffect(() => {
    void validateStoredSession();

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setLoading(true);
        void validateStoredSession();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [validateStoredSession]);

  // Automatic 15-minute idle inactivity sign-out with DB session revocation
  useEffect(() => {
    if (!session?.token) return;
    let idleTimerId: number | undefined;

    const resetIdleTimer = () => {
      if (idleTimerId !== undefined) {
        window.clearTimeout(idleTimerId);
      }
      idleTimerId = window.setTimeout(() => {
        void logout('Automatic idle inactivity timeout (15 minutes).');
      }, IDLE_TIMEOUT_MS);
    };

    resetIdleTimer();
    const events: Array<keyof WindowEventMap> = [
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    for (const evt of events) {
      window.addEventListener(evt, resetIdleTimer, { passive: true });
    }
    return () => {
      if (idleTimerId !== undefined) {
        window.clearTimeout(idleTimerId);
      }
      for (const evt of events) {
        window.removeEventListener(evt, resetIdleTimer);
      }
    };
  }, [session?.token, logout]);

  const setAuthSession = (auth: AuthResponse) => {
    setSecurityNotice(null);
    clearSavedTabs();
    localStorage.removeItem(STORAGE_KEY);
    tokenRef.current = auth.access_token;
    const stored: StoredMinimalSession = {
      token: auth.access_token,
      portal: auth.portal,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    setSession({
      token: auth.access_token,
      portal: auth.portal,
      user: auth.user,
      notice: auth.notice,
    });
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        securityNotice,
        clearSecurityNotice: () => setSecurityNotice(null),
        setAuthSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
