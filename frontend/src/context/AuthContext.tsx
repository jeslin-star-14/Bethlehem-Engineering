import React, { createContext, useContext, useEffect, useState } from 'react';
import { ApiError, authApi } from '../api/client';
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
  setAuthSession: (auth: AuthResponse) => void;
  logout: () => Promise<void>;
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

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    try {
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed?.token) {
        localStorage.removeItem(STORAGE_KEY);
        setLoading(false);
        return;
      }

      const validateSession = async () => {
        try {
          const me = await authApi.getMe(parsed.token);
          if (cancelled) return;
          setSession({
            token: parsed.token,
            portal: (me.portal as PortalKind) || parsed.portal,
            user: me.user,
            notice: parsed.notice,
          });
        } catch (err) {
          if (cancelled) return;
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            localStorage.removeItem(STORAGE_KEY);
            clearSavedTabs();
            setSession(null);
          } else {
            // Preserve valid cached session across brief backend reload / network hiccup
            setSession(parsed);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      };

      void validateSession();
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const setAuthSession = (auth: AuthResponse) => {
    clearSavedTabs();
    const next: AuthSession = {
      token: auth.access_token,
      portal: auth.portal,
      user: auth.user,
      notice: auth.notice,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  };

  const logout = async () => {
    if (session?.token) {
      try {
        await authApi.logout(session.token);
      } catch {
        // ignore network failures on sign out
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    clearSavedTabs();
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{ session, loading, setAuthSession, logout }}>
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
