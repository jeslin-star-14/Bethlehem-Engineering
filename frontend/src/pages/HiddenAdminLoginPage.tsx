import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { ApiError, authApi } from '../api/client';
import { PortalBrandLogo } from '../components/BrandLogo';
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
    <div className="admin-centered-page">
      <div className="centered-box">
        <div className="surface-card">
          <div className="admin-card-head">
            <PortalBrandLogo size="sm" />
            <span className="admin-scope-label">Internal Access</span>
          </div>

          <h1 className="surface-title">Student Affairs Administration</h1>
          <p className="surface-subtitle">
            Authorized administrative access for student provisioning, parent DOB access, faculty
            accounts, and punching machine configuration.
          </p>

          <form className="clean-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="admin-username">Administrator Username</label>
              <input
                id="admin-username"
                className="text-input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="student.affairs"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="admin-password">Password</label>
              <div className="input-password-box">
                <input
                  id="admin-password"
                  className="text-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                />
                <button
                  type="button"
                  className="eye-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {error && <div className="error-box">{error}</div>}

            <button type="submit" className="btn-solid-primary" disabled={loading}>
              {loading ? 'Verifying...' : 'Sign in to Student Affairs'}
            </button>

            <p className="demo-caption">
              Development test account: <code>student.affairs</code> / <code>Affairs@2026</code>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
