import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Fingerprint,
  LogOut,
  Menu,
  PlusCircle,
  Shield,
  Users,
} from 'lucide-react';
import { adminApi, ApiError, authApi } from '../api/client';
import { InstitutionLogo, PortalBrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import type { AdminOverview, ParentPortalPreview } from '../types/auth';
import { StudentPortalView } from './StudentPortal';

interface PortalShellProps {
  onNavigate: (path: string) => void;
}

export function PortalLandingRouter({ onNavigate }: PortalShellProps) {
  const { session, logout } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  if (!session) {
    return null;
  }

  const handleLogout = async () => {
    await logout();
    onNavigate('/');
  };

  const renderBody = () => {
    switch (session.portal) {
      case 'PARENT_PORTAL':
        return <ParentPortalView token={session.token} />;
      case 'STUDENT_AFFAIRS_ADMIN':
        return <AdminPortalView token={session.token} />;
      case 'FACULTY_PORTAL':
        return <FacultyPortalView />;
      case 'STUDENT_PORTAL':
      default:
        return (
          <StudentPortalView
            token={session.token}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />
        );
    }
  };

  if (session.portal === 'STUDENT_PORTAL') {
    return (
      <div className="portal-shell">
        <header className="portal-topbar">
          <div className="portal-topbar-left">
            <button
              type="button"
              className="sp-logo-drawer-trigger"
              onClick={() => {
                if (window.matchMedia('(max-width: 960px)').matches) {
                  setMobileSidebarOpen((prev) => !prev);
                }
              }}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileSidebarOpen}
            >
              <Menu size={18} className="sp-mobile-menu-icon" />
              <PortalBrandLogo size="sm" />
            </button>
            <span className="portal-pill">STUDENT PORTAL</span>
          </div>
          <div className="portal-topbar-right">
            <InstitutionLogo />
            <div className="portal-user-chip">
              <span className="portal-user-name">{session.user.full_name}</span>
              <span className="portal-user-role">
                {session.user.student_profile?.reg_no || session.user.role}
              </span>
            </div>
            <button type="button" className="btn-logout" onClick={handleLogout}>
              <LogOut size={15} />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <StudentPortalView
          token={session.token}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="portal-shell">
      <header className="portal-topbar">
        <div className="portal-topbar-left">
          <PortalBrandLogo size="sm" />
          <span className="portal-pill">{session.portal.replace(/_/g, ' ')}</span>
        </div>
        <div className="portal-topbar-right">
          <InstitutionLogo />
          <div className="portal-user-chip">
            <span className="portal-user-name">{session.user.full_name}</span>
            <span className="portal-user-role">{session.user.role}</span>
          </div>
          <button type="button" className="btn-logout" onClick={handleLogout}>
            <LogOut size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="portal-content">
        {session.notice && <div className="portal-notice">{session.notice}</div>}
        {renderBody()}
      </main>
    </div>
  );
}

function FacultyPortalView() {
  const { session } = useAuth();
  const fp = session?.user.faculty_profile;

  return (
    <div className="portal-grid">
      <div className="portal-card">
        <h2>
          <Users size={20} /> Faculty / Staff Workspace
        </h2>
        <p className="muted-copy">
          Signed in with administration-issued credentials. Teaching assignment, student
          attendance, and marks entry modules will plug into this workspace.
        </p>
        {fp && (
          <div className="kv-grid">
            <div>
              <span>Staff Code</span>
              <strong>{fp.staff_code}</strong>
            </div>
            <div>
              <span>Department</span>
              <strong>{fp.department}</strong>
            </div>
            <div>
              <span>Designation</span>
              <strong>{fp.designation}</strong>
            </div>
            <div>
              <span>Mentor Tab</span>
              <strong>{fp.is_mentor ? 'Enabled (Mentor)' : 'Not Appointed'}</strong>
            </div>
          </div>
        )}
      </div>

      <div className="portal-card">
        <h2>
          <Fingerprint size={20} /> Biometric Punching Machine Access
        </h2>
        {fp && (
          <div className="biometric-box">
            <div className="bio-status-row">
              {fp.biometric_access_enabled ? (
                <span className="badge-success">
                  <CheckCircle2 size={14} /> Active ({fp.biometric_sync_status})
                </span>
              ) : (
                <span className="badge-warn">
                  <Clock size={14} /> {fp.biometric_sync_status} (To Be Configured Later)
                </span>
              )}
            </div>
            <p className="muted-copy">
              Punching Machine ID:{' '}
              <strong>{fp.punching_machine_id || 'Pending Hardware Assignment'}</strong>
            </p>
            <p className="muted-copy">
              Hardware biometric attendance logs will automatically sync into your Teacher
              Attendance tab once the institutional punching machine connector is configured.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function ParentPortalView({ token }: { token: string }) {
  const [preview, setPreview] = useState<ParentPortalPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    authApi
      .getParentPreview(token)
      .then(setPreview)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load preview'));
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!preview) return <div className="portal-card">Loading Parent Portal...</div>;

  return (
    <div className="portal-grid">
      <div className="portal-card span-full">
        <h2>Parent / Guardian Portal — {preview.student_name}</h2>
        <p className="muted-copy">{preview.notice}</p>
        <div className="kv-grid">
          <div>
            <span>Student Reg No</span>
            <strong>{preview.reg_no}</strong>
          </div>
          <div>
            <span>Department</span>
            <strong>{preview.department}</strong>
          </div>
          <div>
            <span>Semester / Section</span>
            <strong>
              Sem {preview.semester} · Sec {preview.section}
            </strong>
          </div>
          <div>
            <span>Guardian</span>
            <strong>{preview.guardian_name || 'Registered Guardian'}</strong>
          </div>
        </div>
      </div>

      <div className="portal-card">
        <h3>Student Attendance</h3>
        <div className="stat-big">{preview.attendance_preview.overall_percentage}%</div>
        <p className="muted-copy">
          {preview.attendance_preview.classes_attended} / {preview.attendance_preview.total_classes}{' '}
          classes attended
        </p>
        <p className="muted-small">{preview.attendance_preview.note}</p>
      </div>

      <div className="portal-card">
        <h3>
          <CreditCard size={18} /> Fees &amp; Payments
        </h3>
        <div className="stat-big">
          ₹{preview.fees_preview.pending_due_inr.toLocaleString('en-IN')} Due
        </div>
        <p className="muted-copy">
          Total: ₹{preview.fees_preview.semester_fee_inr.toLocaleString('en-IN')} · Paid: ₹
          {preview.fees_preview.paid_amount_inr.toLocaleString('en-IN')}
        </p>
        <p className="muted-small">
          Due Date: {preview.fees_preview.due_date} · {preview.fees_preview.payment_gateway_status}
        </p>
        <button type="button" className="btn-blue-full" disabled>
          Online Fee Payment (Coming in Phase 5)
        </button>
      </div>

      <div className="portal-card span-full">
        <h3>Examination Marks Preview</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Subject</th>
                <th>Internal Marks</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {preview.marks_preview.map((row) => (
                <tr key={row.subject_code}>
                  <td>{row.subject_code}</td>
                  <td>{row.subject_name}</td>
                  <td>{row.internal} / 50</td>
                  <td>
                    <span className="badge-success">{row.grade}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminPortalView({ token }: { token: string }) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Create student form
  const [regNo, setRegNo] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentDob, setStudentDob] = useState('');
  const [studentDept, setStudentDept] = useState('Computer Science & Engineering');
  const [guardianName, setGuardianName] = useState('');
  const [devPass, setDevPass] = useState('student123');

  // Create faculty form
  const [staffCode, setStaffCode] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [facultyEmail, setFacultyEmail] = useState('');
  const [facultyDept, setFacultyDept] = useState('Computer Science & Engineering');
  const [facultyPass, setFacultyPass] = useState('faculty123');
  const [punchId, setPunchId] = useState('');
  const [bioEnabled, setBioEnabled] = useState(false);

  const loadOverview = async () => {
    try {
      const data = await adminApi.getOverview(token);
      setOverview(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load Student Affairs overview.');
    }
  };

  useEffect(() => {
    loadOverview();
  }, [token]);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await adminApi.createStudent(token, {
        reg_no: regNo,
        full_name: studentName,
        email: studentEmail,
        google_email: studentEmail,
        date_of_birth: studentDob,
        department: studentDept,
        programme: 'B.E. / B.Tech',
        semester: 1,
        section: 'A',
        guardian_name: guardianName || undefined,
        parent_access_enabled: true,
        dev_password: devPass || undefined,
      });
      setMessage(`Provisioned student ${regNo.toUpperCase()} (Parent login DOB ready).`);
      setRegNo('');
      setStudentName('');
      setStudentEmail('');
      setStudentDob('');
      setGuardianName('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create student.');
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await adminApi.createFaculty(token, {
        staff_code: staffCode,
        username: staffCode,
        full_name: facultyName,
        email: facultyEmail,
        initial_password: facultyPass,
        department: facultyDept,
        designation: 'Assistant Professor',
        role: 'FACULTY',
        is_mentor: false,
        punching_machine_id: punchId || undefined,
        biometric_access_enabled: bioEnabled,
        biometric_sync_status: bioEnabled ? 'ACTIVE' : 'PENDING_SETUP',
      });
      setMessage(`Provisioned faculty ${staffCode.toUpperCase()}.`);
      setStaffCode('');
      setFacultyName('');
      setFacultyEmail('');
      setPunchId('');
      setBioEnabled(false);
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create faculty.');
    }
  };

  const handleToggleBio = async (staff: string, currentEnabled: boolean, currentId: string | null) => {
    setError(null);
    try {
      const nextEnabled = !currentEnabled;
      const nextId = currentId || `BM-${staff}`;
      await adminApi.updateFacultyBiometric(
        token,
        staff,
        nextId,
        nextEnabled,
        nextEnabled ? 'ACTIVE' : 'DISABLED'
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update biometric status.');
    }
  };

  const handleToggleParent = async (reg: string, currentEnabled: boolean) => {
    setError(null);
    try {
      await adminApi.toggleParentAccess(token, reg, !currentEnabled);
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update parent access.');
    }
  };

  return (
    <div className="portal-grid">
      <div className="portal-card span-full">
        <h2>
          <Shield size={20} /> Student Affairs — Complete Institutional Administration
        </h2>
        <p className="muted-copy">
          Hidden administration console backed by SQLite &amp; REST API. Provision students
          (Google email + Parent DOB login), faculty passwords, and punching machine access.
        </p>

        {error && <div className="form-error">{error}</div>}
        {message && <div className="info-banner">{message}</div>}

        {overview && (
          <div className="stats-strip">
            <div className="stat-box">
              <span>Total Users</span>
              <strong>{overview.total_users}</strong>
            </div>
            <div className="stat-box">
              <span>Students</span>
              <strong>{overview.total_students}</strong>
            </div>
            <div className="stat-box">
              <span>Parent Access Active</span>
              <strong>{overview.parent_access_enabled_count}</strong>
            </div>
            <div className="stat-box">
              <span>Faculty</span>
              <strong>{overview.total_faculty}</strong>
            </div>
            <div className="stat-box">
              <span>Punching Machine Active</span>
              <strong>{overview.biometric_enabled_faculty_count}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Provision Student Form */}
      <form className="portal-card" onSubmit={handleCreateStudent}>
        <h3>
          <PlusCircle size={18} /> Provision Student &amp; Parent DOB
        </h3>
        <div className="admin-mini-grid">
          <input
            className="plain-input"
            placeholder="Reg No (e.g. BET25CS010)"
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Full Name"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            required
          />
          <input
            className="plain-input"
            type="email"
            placeholder="Google / College Email"
            value={studentEmail}
            onChange={(e) => setStudentEmail(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="DOB YYYY-MM-DD (Parent Pass)"
            value={studentDob}
            onChange={(e) => setStudentDob(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Department"
            value={studentDept}
            onChange={(e) => setStudentDept(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Guardian Name"
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
          />
          <input
            className="plain-input"
            placeholder="Dev Simple Password"
            value={devPass}
            onChange={(e) => setDevPass(e.target.value)}
          />
        </div>
        <button type="submit" className="btn-admin-dark">
          Save Student &amp; Enable Parent Login
        </button>
      </form>

      {/* Provision Faculty Form */}
      <form className="portal-card" onSubmit={handleCreateFaculty}>
        <h3>
          <PlusCircle size={18} /> Provision Faculty &amp; Punching Access
        </h3>
        <div className="admin-mini-grid">
          <input
            className="plain-input"
            placeholder="Staff Code (e.g. FAC204)"
            value={staffCode}
            onChange={(e) => setStaffCode(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Full Name"
            value={facultyName}
            onChange={(e) => setFacultyName(e.target.value)}
            required
          />
          <input
            className="plain-input"
            type="email"
            placeholder="Staff Email"
            value={facultyEmail}
            onChange={(e) => setFacultyEmail(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Initial Issued Password"
            value={facultyPass}
            onChange={(e) => setFacultyPass(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Department"
            value={facultyDept}
            onChange={(e) => setFacultyDept(e.target.value)}
            required
          />
          <input
            className="plain-input"
            placeholder="Punching Machine ID (optional)"
            value={punchId}
            onChange={(e) => setPunchId(e.target.value)}
          />
        </div>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={bioEnabled}
            onChange={(e) => setBioEnabled(e.target.checked)}
          />
          <span>Biometric punching machine access enabled now</span>
        </label>
        <button type="submit" className="btn-admin-dark">
          Create Faculty Account
        </button>
      </form>

      {overview && (
        <>
          <div className="portal-card span-full">
            <h3>Students &amp; Parent Login Access</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reg No</th>
                    <th>Student</th>
                    <th>Google Email</th>
                    <th>Parent DOB</th>
                    <th>Parent Access</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.students.map((s) => {
                    const sp = s.student_profile;
                    if (!sp) return null;
                    return (
                      <tr key={s.id}>
                        <td>{sp.reg_no}</td>
                        <td>{s.full_name}</td>
                        <td>{s.google_email || s.email}</td>
                        <td>{sp.date_of_birth}</td>
                        <td>
                          <span className={sp.parent_access_enabled ? 'badge-success' : 'badge-warn'}>
                            {sp.parent_access_enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-ghost-sm"
                            onClick={() => handleToggleParent(sp.reg_no, sp.parent_access_enabled)}
                          >
                            {sp.parent_access_enabled ? 'Disable Parent' : 'Enable Parent'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="portal-card span-full">
            <h3>Faculty &amp; Biometric Punching Machine Registry</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Staff Code</th>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Department</th>
                    <th>Machine ID</th>
                    <th>Biometric Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.faculty.map((f) => {
                    const fp = f.faculty_profile;
                    if (!fp) return null;
                    return (
                      <tr key={f.id}>
                        <td>{fp.staff_code}</td>
                        <td>{f.full_name}</td>
                        <td>{f.role}</td>
                        <td>{fp.department}</td>
                        <td>{fp.punching_machine_id || 'Unassigned'}</td>
                        <td>
                          <span
                            className={
                              fp.biometric_access_enabled ? 'badge-success' : 'badge-warn'
                            }
                          >
                            {fp.biometric_sync_status}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-ghost-sm"
                            onClick={() =>
                              handleToggleBio(
                                fp.staff_code,
                                fp.biometric_access_enabled,
                                fp.punching_machine_id
                              )
                            }
                          >
                            {fp.biometric_access_enabled ? 'Disable Sync' : 'Activate Sync'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="portal-card span-full">
            <h3>Recent Security &amp; Administration Audit Logs</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Role</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recent_audit_logs.map((log) => (
                    <tr key={log.id}>
                      <td>{new Date(log.created_at).toLocaleString()}</td>
                      <td>{log.actor_role}</td>
                      <td>
                        <code>{log.action}</code>
                      </td>
                      <td>{log.target_id || '-'}</td>
                      <td>{log.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
