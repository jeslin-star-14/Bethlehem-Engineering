import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { ApiError, authApi } from '../api/client';
import { PortalSplitLayout } from '../components/PortalSplitLayout';
import { useAuth } from '../context/AuthContext';

interface StaffParentLoginPageProps {
  onNavigate: (path: string) => void;
}

export function StaffParentLoginPage({ onNavigate }: StaffParentLoginPageProps) {
  const { setAuthSession } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [forgotNotice, setForgotNotice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotNotice(false);
    setLoading(true);

    try {
      const auth = await authApi.staffParentLogin(username, password);
      setAuthSession(auth);
      onNavigate('/portal');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalSplitLayout onNavigate={onNavigate}>
      <div className="staff-login-box">
        <h1 className="staff-login-title">Staff &amp; Parents Login</h1>

        <form className="staff-form" onSubmit={handleSubmit}>
          <div className="staff-field">
            <label htmlFor="staff-parent-username">User Name</label>
            <input
              id="staff-parent-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="UserName"
              required
            />
          </div>

          <div className="staff-field">
            <label htmlFor="staff-parent-password">Password</label>
            <div className="password-wrap">
              <input
                id="staff-parent-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                required
              />
              <button
                type="button"
                className="eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div className="forgot-row">
            <button
              type="button"
              className="forgot-link"
              onClick={() => setForgotNotice((v) => !v)}
            >
              Forgot password?
            </button>
          </div>

          {forgotNotice && (
            <div className="info-banner">
              Contact Administration at <strong>ctcsupport@bethlehem.edu</strong> (Staff) or{' '}
              <strong>parents.support@bethlehem.edu</strong> (Parents) for login assistance.
            </div>
          )}

          {error && <div className="form-error">{error}</div>}

          <div className="staff-actions-row">
            <button type="submit" className="btn-login-primary" disabled={loading}>
              {loading ? 'Logging in...' : 'Login'}
            </button>

            <button type="button" className="back-inline-btn" onClick={() => onNavigate('/')}>
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          </div>
        </form>
      </div>
    </PortalSplitLayout>
  );
}
