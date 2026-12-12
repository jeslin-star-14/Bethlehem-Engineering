import { useCallback, useEffect, useState } from 'react';
import { BRAND_CONFIG } from './config/brand';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FeePaymentPage } from './pages/FeePaymentPage';
import { HiddenAdminLoginPage } from './pages/HiddenAdminLoginPage';
import { PortalLandingRouter } from './pages/PortalLandings';
import { RoleSelectPage } from './pages/RoleSelectPage';
import { StaffParentLoginPage } from './pages/StaffParentLoginPage';
import { StudentLoginPage } from './pages/StudentLoginPage';

const LOGIN_ROUTES = new Set([
  '/',
  '/student-login',
  '/staff-parent-login',
  '/student-affairs',
  '/student-affairs/login',
]);

function AppRoutes() {
  const { session, loading, logout } = useAuth();
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');

  const navigate = useCallback((nextPath: string, replace = false) => {
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState({}, '', nextPath);
      } else {
        window.history.pushState({}, '', nextPath);
      }
    }
    setPath(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname || '/';
      setPath(nextPath);

      // Strict Back-button security lock:
      // If an authenticated user presses Browser Back onto any login page,
      // immediately revoke the DB session & wipe client state so Forward cannot re-enter.
      if (session && LOGIN_ROUTES.has(nextPath)) {
        void logout(
          'Browser back navigation to login page ended active session.',
          'Signed out automatically when navigating back to the login screen.'
        );
        window.history.replaceState({}, '', '/');
        setPath('/');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [session, logout]);

  // Fail-closed: if not signed in, never remain on a protected /portal URL
  useEffect(() => {
    if (!loading && !session && (path === '/portal' || path.startsWith('/portal/'))) {
      window.history.replaceState({}, '', '/');
      setPath('/');
    }
  }, [loading, session, path]);

  // If signed in and user hits '/', replace cleanly into portal dashboard without leaving login history
  useEffect(() => {
    if (!loading && session && path === '/') {
      window.history.replaceState({}, '', '/portal');
      setPath('/portal');
    }
  }, [loading, session, path]);

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-screen-card">
          <img
            src="/college-logo.png"
            alt={BRAND_CONFIG.institutionName}
            style={{ width: 48, height: 48, objectFit: 'contain' }}
          />
          <div className="loading-spinner" />
          <p style={{ margin: 0, fontWeight: 600, color: '#1b365d' }}>
            Verifying {BRAND_CONFIG.portalName} session...
          </p>
        </div>
      </div>
    );
  }

  if (path === '/fee-payment' || path === '/pay-fees') {
    return <FeePaymentPage onNavigate={navigate} />;
  }

  if (path === '/portal' || path.startsWith('/portal/')) {
    if (session) {
      return <PortalLandingRouter currentPath={path} onNavigate={navigate} />;
    }
    return <RoleSelectPage onNavigate={navigate} />;
  }

  if (path === '/student-login') {
    return <StudentLoginPage onNavigate={navigate} />;
  }

  if (path === '/staff-parent-login') {
    return <StaffParentLoginPage onNavigate={navigate} />;
  }

  // Hidden Student Affairs Administration login route (not shown in public role selector)
  if (path === '/student-affairs' || path === '/student-affairs/login') {
    return <HiddenAdminLoginPage onNavigate={navigate} />;
  }

  return <RoleSelectPage onNavigate={navigate} />;
}

export function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
