import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/client';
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

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setLoading(false);
      return;
    }

    try {
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed?.token) {
        localStorage.removeItem(STORAGE_KEY);
        setLoading(false);
        return;
      }

      authApi
        .getMe(parsed.token)
        .then((me) => {
          setSession({
            token: parsed.token,
            portal: (me.portal as PortalKind) || parsed.portal,
            user: me.user,
            notice: parsed.notice,
          });
        })
        .catch(() => {
          localStorage.removeItem(STORAGE_KEY);
          setSession(null);
        })
        .finally(() => setLoading(false));
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      setLoading(false);
    }
  }, []);

  const setAuthSession = (auth: AuthResponse) => {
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
