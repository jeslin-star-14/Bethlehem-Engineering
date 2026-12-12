import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, registerSecuritySignoutHandler } from '../api/client';
import type { AuthResponse, PortalKind, UserSummary } from '../types/auth';

interface AuthSession {
  token: string;
  portal: PortalKind;
  user: UserSummary;
  notice?: string | null;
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

  const wipeClientSession = useCallback((notice?: string) => {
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
      const activeToken = session?.token;
      wipeClientSession(userMessage);
      if (activeToken) {
        try {
          await authApi.logout(activeToken, reason);
        } catch {
          // Session already wiped locally
        }
      }
    },
    [session?.token, wipeClientSession]
  );

  useEffect(() => {
    registerSecuritySignoutHandler((detail) => {
      void logout(
        `API security invalidation: ${detail}`,
        'Your session was signed out for security. Please sign in again.'
      );
    });
    return () => registerSecuritySignoutHandler(null);
  }, [logout]);

  const validateStoredSession = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY);
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setSession(null);
      setLoading(false);
      return;
    }

    try {
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed?.token) {
        wipeClientSession();
        setLoading(false);
        return;
      }

      const me = await authApi.getMe(parsed.token);
      setSession({
        token: parsed.token,
        portal: (me.portal as PortalKind) || parsed.portal,
        user: me.user,
        notice: parsed.notice,
      });
    } catch {
      // Fail-closed: never display cached session data if DB verification fails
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

  const setAuthSession = (auth: AuthResponse) => {
    setSecurityNotice(null);
    clearSavedTabs();
    localStorage.removeItem(STORAGE_KEY);
    const next: AuthSession = {
      token: auth.access_token,
      portal: auth.portal,
      user: auth.user,
      notice: auth.notice,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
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
