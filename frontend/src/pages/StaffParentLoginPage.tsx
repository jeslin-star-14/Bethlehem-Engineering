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

  // Faculty fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showFacultyPass, setShowFacultyPass] = useState(false);

  // Parent fields
  const [regNo, setRegNo] = useState('');
  const [dob, setDob] = useState('');
  const [showDob, setShowDob] = useState(false);

  const [forgotNotice, setForgotNotice] = useState(false);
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

        <div className="login-mode-tabs" role="tablist" aria-label="Staff or Parent mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'faculty'}
            className={`mode-tab ${tab === 'faculty' ? 'active' : ''}`}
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
            className={`mode-tab ${tab === 'parent' ? 'active' : ''}`}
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
                <label htmlFor="faculty-username">User Name</label>
                <input
                  id="faculty-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="UserName"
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
                    placeholder="Password"
                    required
                  />
                  <button
                    type="button"
                    className="eye-btn"
                    onClick={() => setShowFacultyPass((v) => !v)}
                    aria-label="Toggle password visibility"
                  >
                    {showFacultyPass ? <EyeOff size={16} /> : <Eye size={16} />}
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
                  Faculty passwords are issued and reset by Administration (Student Affairs).
                  Contact <strong>ctcsupport@bethlehem.edu</strong> for a password reset.
                </div>
              )}
            </>
          ) : (
            <>
              <div className="staff-field">
                <label htmlFor="parent-regno">Student Reg No</label>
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
                <label htmlFor="parent-dob">Student Date of Birth (Password)</label>
                <div className="password-wrap">
                  <input
                    id="parent-dob"
                    type={showDob ? 'text' : 'password'}
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    placeholder="YYYY-MM-DD or DD-MM-YYYY"
                    required
                  />
                  <button
                    type="button"
                    className="eye-btn"
                    onClick={() => setShowDob((v) => !v)}
                    aria-label="Toggle date of birth visibility"
                  >
                    {showDob ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <p className="parent-help-text">
                Configured by Administration using the student&apos;s Registration Number and Date of
                Birth.
              </p>
            </>
          )}

          {error && <div className="form-error">{error}</div>}

          <div className="staff-actions-row">
            <button type="submit" className="btn-login-blue" disabled={loading}>
              {loading ? 'Logging in...' : 'Login'}
            </button>

            <button
              type="button"
              className="back-inline-btn"
              onClick={() => onNavigate('/')}
            >
              <ArrowLeft size={14} />
              <span>Change Role</span>
            </button>
          </div>

          <p className="dev-demo-creds left-align">
            {tab === 'faculty' ? (
              <>
                Demo Faculty: <code>FAC101</code> / <code>faculty123</code>
              </>
            ) : (
              <>
                Demo Parent: Reg No <code>BET24CS001</code> / DOB <code>2005-08-15</code>
              </>
            )}
          </p>
        </form>
      </div>
    </PortalSplitLayout>
  );
}
