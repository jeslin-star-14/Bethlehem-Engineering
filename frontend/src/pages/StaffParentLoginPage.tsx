import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { ApiError, authApi } from '../api/client';
import { PortalSplitLayout } from '../components/PortalSplitLayout';
import { useAuth } from '../context/AuthContext';

interface StaffParentLoginPageProps {
  onNavigate: (path: string) => void;
}

type LoginTab = 'faculty' | 'parent';

export function StaffParentLoginPage({ onNavigate }: StaffParentLoginPageProps) {
  const { setAuthSession } = useAuth();
  const [tab, setTab] = useState<LoginTab>('faculty');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showFacultyPass, setShowFacultyPass] = useState(false);

  const [regNo, setRegNo] = useState('');
  const [dob, setDob] = useState('');
  const [showDob, setShowDob] = useState(false);

  const [forgotNotice, setForgotNotice] = useState(false);
  const [showTestHint, setShowTestHint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotNotice(false);
    setLoading(true);

    try {
      if (tab === 'faculty') {
        const auth = await authApi.facultyLogin(username, password);
        setAuthSession(auth);
        onNavigate('/portal');
      } else {
        const auth = await authApi.parentLogin(regNo, dob);
        setAuthSession(auth);
        onNavigate('/portal');
      }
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

        <div className="underline-tabs" role="tablist" aria-label="Staff or Parent mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'faculty'}
            className={`underline-tab ${tab === 'faculty' ? 'active' : ''}`}
            onClick={() => {
              setTab('faculty');
              setError(null);
              setForgotNotice(false);
            }}
          >
            Faculty / Staff
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'parent'}
            className={`underline-tab ${tab === 'parent' ? 'active' : ''}`}
            onClick={() => {
              setTab('parent');
              setError(null);
              setForgotNotice(false);
            }}
          >
            Parents / Guardian
          </button>
        </div>

        <form className="staff-form" onSubmit={handleSubmit}>
          {tab === 'faculty' ? (
            <>
              <div className="staff-field">
                <label htmlFor="faculty-username">Staff ID / Username</label>
                <input
                  id="faculty-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your Staff ID"
                  required
                />
              </div>

              <div className="staff-field">
                <label htmlFor="faculty-password">Password</label>
                <div className="password-wrap">
                  <input
                    id="faculty-password"
                    type={showFacultyPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="eye-btn"
                    onClick={() => setShowFacultyPass((v) => !v)}
                    aria-label="Toggle password visibility"
                  >
                    {showFacultyPass ? <EyeOff size={17} /> : <Eye size={17} />}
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
                  Staff passwords are managed by the Administration Office. Email{' '}
                  <strong>ctcsupport@bethlehem.edu</strong> to request a reset.
                </div>
              )}
            </>
          ) : (
            <>
              <div className="staff-field">
                <label htmlFor="parent-regno">Student Registration Number</label>
                <input
                  id="parent-regno"
                  type="text"
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                  placeholder="e.g. BET24CS001"
                  required
                />
              </div>

              <div className="staff-field">
                <label htmlFor="parent-dob">Student Date of Birth</label>
                <div className="password-wrap">
                  <input
                    id="parent-dob"
                    type={showDob ? 'text' : 'password'}
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    placeholder="DD-MM-YYYY or YYYY-MM-DD"
                    required
                  />
                  <button
                    type="button"
                    className="eye-btn"
                    onClick={() => setShowDob((v) => !v)}
                    aria-label="Toggle date of birth visibility"
                  >
                    {showDob ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <p className="parent-help-text">
                Use your ward&apos;s Registration Number and Date of Birth registered with the
                college.
              </p>
            </>
          )}

          {error && <div className="form-error">{error}</div>}

          <div className="staff-actions-row">
            <button type="submit" className="btn-login-primary" disabled={loading}>
              {loading ? 'Signing in...' : 'Login'}
            </button>

            <button type="button" className="back-inline-btn" onClick={() => onNavigate('/')}>
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          </div>

          <div className="dev-hint-row">
            <button
              type="button"
              className="dev-hint-toggle"
              onClick={() => setShowTestHint((v) => !v)}
            >
              {showTestHint ? 'Hide local test credentials' : 'Local test credentials'}
            </button>
            {showTestHint && (
              <p className="dev-demo-creds left-align">
                {tab === 'faculty' ? (
                  <>
                    Faculty: <code>FAC101</code> / <code>faculty123</code>
                  </>
                ) : (
                  <>
                    Parent: Reg No <code>BET24CS001</code> / DOB <code>2005-08-15</code>
                  </>
                )}
              </p>
            )}
          </div>
        </form>
      </div>
    </PortalSplitLayout>
  );
}
