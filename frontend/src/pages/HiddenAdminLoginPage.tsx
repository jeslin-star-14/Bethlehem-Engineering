import React, { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { ApiError, authApi } from '../api/client';
import { InstitutionLogo, PortalBrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

interface HiddenAdminLoginPageProps {
  onNavigate: (path: string) => void;
}

export function HiddenAdminLoginPage({ onNavigate }: HiddenAdminLoginPageProps) {
  const { setAuthSession } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth = await authApi.hiddenAdminLogin(username, password);
      setAuthSession(auth);
      onNavigate('/portal');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-bg">
      <div className="admin-login-card">
        <div className="admin-login-top">
          <PortalBrandLogo size="sm" />
          <InstitutionLogo />
        </div>

        <div className="admin-badge-row">
          <ShieldCheck size={18} />
          <span>Restricted Internal Portal — Student Affairs</span>
        </div>

        <h1 className="admin-login-title">Student Affairs Administration</h1>
        <p className="admin-login-sub">
          Hidden administration gateway. Manage student profiles, parent DOB access, Google account
          bindings, faculty credentials, and punching machine readiness.
        </p>

        <form className="admin-form" onSubmit={handleSubmit}>
          <div className="field-group">
            <label htmlFor="admin-username">Administrator Username</label>
            <input
              id="admin-username"
              className="plain-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="student.affairs"
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="admin-password">Password</label>
            <div className="password-wrap">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                required
              />
              <button
                type="button"
                className="eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="btn-admin-dark" disabled={loading}>
            {loading ? 'Verifying...' : 'Sign In to Student Affairs'}
          </button>

          <p className="dev-demo-creds">
            Demo Admin: <code>student.affairs</code> / <code>Affairs@2026</code>
          </p>
        </form>
      </div>
    </div>
  );
}
