import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, User } from 'lucide-react';
import { ApiError, authApi } from '../api/client';
import { PortalBrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

interface StudentLoginPageProps {
  onNavigate: (path: string) => void;
}

export function StudentLoginPage({ onNavigate }: StudentLoginPageProps) {
  const { setAuthSession } = useAuth();

  const [showDevSimple, setShowDevSimple] = useState(true);
  const [googleEmail, setGoogleEmail] = useState('aarav.thomas@bethlehem.edu');
  const [showGoogleModal, setShowGoogleModal] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showTestHint, setShowTestHint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleContinue = () => {
    setError(null);
    setShowGoogleModal(true);
  };

  const handleGoogleDevSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth = await authApi.studentGoogleDevLogin(googleEmail);
      setAuthSession(auth);
      onNavigate('/portal');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSimpleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth = await authApi.studentSimpleLogin(identifier, password);
      setAuthSession(auth);
      onNavigate('/portal');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="student-page-bg">
      <div className="student-card">
        <h1 className="student-card-title">Sign In to Student Portal</h1>

        <div className="student-logo-wrap">
          <PortalBrandLogo size="lg" />
        </div>

        <button
          type="button"
          className="google-btn"
          onClick={handleGoogleContinue}
          disabled={loading}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.7-5.4 3.7-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.3 12 2.3 6.7 2.3 2.4 6.6 2.4 11.8S6.7 21.3 12 21.3c6.9 0 9.6-4.8 9.6-7.3 0-.5 0-.9-.1-1.3H12Z"
            />
            <path
              fill="#34A853"
              d="M3.5 7.4l3.2 2.3C7.6 7.6 9.6 6.1 12 6.1c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.3 12 2.3c-3.7 0-6.9 2.1-8.5 5.1Z"
            />
            <path
              fill="#FBBC05"
              d="M12 21.3c2.5 0 4.7-.8 6.3-2.3l-3-2.4c-.8.6-1.9 1-3.3 1-3.8 0-5.1-2.4-5.4-3.7l-3.2 2.4c1.6 3 4.8 5 8.6 5Z"
            />
            <path
              fill="#4285F4"
              d="M21.6 12.7c0-.5-.1-.9-.1-1.3H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3.1l3 2.4c1.8-1.6 3.3-4.1 3.3-8.1Z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        {showGoogleModal && (
          <form className="dev-google-box" onSubmit={handleGoogleDevSubmit}>
            <div className="dev-badge">Local Google Sign-In</div>
            <p className="dev-hint">Enter a registered student college email:</p>
            <input
              type="email"
              className="plain-input"
              value={googleEmail}
              onChange={(e) => setGoogleEmail(e.target.value)}
              placeholder="student@bethlehem.edu"
              required
            />
            <div className="dev-actions-row">
              <button type="submit" className="btn-primary-sm" disabled={loading}>
                {loading ? 'Signing in...' : 'Continue'}
              </button>
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => setShowGoogleModal(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="dev-divider">
          <button
            type="button"
            className="dev-toggle-link"
            onClick={() => setShowDevSimple((v) => !v)}
          >
            {showDevSimple ? 'Hide simple login' : 'Use simple login (Development)'}
          </button>
        </div>

        {showDevSimple && (
          <form className="dev-simple-form" onSubmit={handleSimpleLogin}>
            <div className="field-group">
              <label htmlFor="student-ident">Reg No or Email</label>
              <div className="input-with-icon">
                <User size={17} className="input-icon-left" />
                <input
                  id="student-ident"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter Reg No or college email"
                  required
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="student-password">Password</label>
              <div className="input-with-icon">
                <Lock size={17} className="input-icon-left" />
                <input
                  id="student-password"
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

            <button type="submit" className="btn-blue-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>

            <div className="dev-hint-row center">
              <button
                type="button"
                className="dev-hint-toggle"
                onClick={() => setShowTestHint((v) => !v)}
              >
                {showTestHint ? 'Hide local test credentials' : 'Local test credentials'}
              </button>
              {showTestHint && (
                <p className="dev-demo-creds">
                  Student: <code>BET24CS001</code> / <code>student123</code>
                </p>
              )}
            </div>
          </form>
        )}

        {!showDevSimple && error && <div className="error-box">{error}</div>}
      </div>

      <button type="button" className="back-link-btn" onClick={() => onNavigate('/')}>
        <ArrowLeft size={15} />
        <span>Back to role selection</span>
      </button>
    </div>
  );
}
