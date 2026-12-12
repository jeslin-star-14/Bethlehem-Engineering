import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiError, authApi, registerSecuritySignoutHandler } from '../api/client';
import type { AuthResponse, PortalKind, UserSummary } from '../types/auth';

interface AuthSession {
  token: string;
  portal: PortalKind;
  user: UserSummary | null;
  notice?: string | null;
}

interface StoredMinimalSession {
  token: string;
  portal: PortalKind;
}

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  dbDisconnected: boolean;
  reconnecting: boolean;
  securityNotice: string | null;
  clearSecurityNotice: () => void;
  setAuthSession: (auth: AuthResponse) => void;
  reconnectDatabase: () => Promise<void>;
  logout: (reason?: string, userMessage?: string) => Promise<void>;
}

const STORAGE_KEY = 'bethlehem_eduserve_session_v1';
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
  const [dbDisconnected, setDbDisconnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  const wipeClientSession = useCallback((notice?: string) => {
    tokenRef.current = null;
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    clearSavedTabs();
    setDbDisconnected(false);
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

  const reconnectDatabase = useCallback(async () => {
    const activeToken = tokenRef.current;
    if (!activeToken) return;
    setReconnecting(true);
    try {
      const me = await authApi.getMe(activeToken);
      setSession((prev) => ({
        token: activeToken,
        portal: (me.portal as PortalKind) || prev?.portal || 'STUDENT_PORTAL',
        user: me.user,
        notice: prev?.notice,
      }));
      setDbDisconnected(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        wipeClientSession();
      }
    } finally {
      setReconnecting(false);
    }
  }, [wipeClientSession]);

  useEffect(() => {
    registerSecuritySignoutHandler((detail) => {
      void logout(`API security invalidation: ${detail}`);
    });
    return () => registerSecuritySignoutHandler(null);
  }, [logout]);

  // Keep user inside the portal across reloads, but disconnect live DB access (no data shown)
  // until the session is reconnected cleanly, switching the active pill to yellow "API".
  useEffect(() => {
    localStorage.removeItem(STORAGE_KEY);
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as StoredMinimalSession;
        if (parsed?.token && parsed?.portal) {
          tokenRef.current = parsed.token;
          setSession({
            token: parsed.token,
            portal: parsed.portal,
            user: null,
          });
          setDbDisconnected(true);
        } else {
          wipeClientSession();
        }
      } catch {
        wipeClientSession();
      }
    }
    setLoading(false);

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && tokenRef.current) {
        setDbDisconnected(true);
        setSession((prev) => (prev ? { ...prev, user: null } : null));
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [wipeClientSession]);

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
    setDbDisconnected(false);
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
        dbDisconnected,
        reconnecting,
        securityNotice,
        clearSecurityNotice: () => setSecurityNotice(null),
        setAuthSession,
        reconnectDatabase,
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
