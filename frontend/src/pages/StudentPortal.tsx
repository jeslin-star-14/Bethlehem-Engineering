import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CalendarPlus,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  UserRound,
} from 'lucide-react';
import { ApiError, studentApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type {
  LeaveApplicationItem,
  StudentAttendanceData,
  StudentDashboardData,
  StudentExamResultsData,
  StudentFeedbackItem,
  StudentOtherServicesData,
  StudentPersonalInfoData,
} from '../types/auth';

type StudentSectionKey =
  | 'dashboard'
  | 'personal'
  | 'attendance'
  | 'results'
  | 'leave'
  | 'other'
  | 'feedback';

interface SidebarItem {
  key: StudentSectionKey;
  label: string;
  icon: React.ReactNode;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { key: 'personal', label: 'Personal Information', icon: <UserRound size={17} /> },
  { key: 'attendance', label: 'Class Attendance', icon: <CalendarCheck size={17} /> },
  { key: 'results', label: 'Exam Result', icon: <Award size={17} /> },
  { key: 'leave', label: 'Apply Leave', icon: <CalendarPlus size={17} /> },
  { key: 'other', label: 'Other', icon: <FolderKanban size={17} /> },
  { key: 'feedback', label: 'Feedback', icon: <MessageSquare size={17} /> },
];

export function StudentPortalView({ token }: { token: string }) {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<StudentSectionKey>('dashboard');
  const sp = session?.user.student_profile;

  return (
    <div className="sp-layout">
      <aside className="sp-sidebar" aria-label="Student Portal Navigation">
        <div className="sp-student-meta">
          <div className="sp-student-name">{session?.user.full_name}</div>
          <div className="sp-student-sub">
            {sp ? `${sp.reg_no} · Sem ${sp.semester} (${sp.section})` : session?.user.username}
          </div>
          {sp && <div className="sp-student-dept">{sp.department}</div>}
        </div>

        <nav className="sp-nav">
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sp-nav-btn ${activeTab === item.key ? 'active' : ''}`}
              onClick={() => setActiveTab(item.key)}
            >
              <span className="sp-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="sp-workspace">
        {session?.notice && <div className="portal-notice">{session.notice}</div>}

        {activeTab === 'dashboard' && (
          <DashboardSection
            token={token}
            onOpenAttendance={() => setActiveTab('attendance')}
          />
        )}
        {activeTab === 'personal' && <PersonalInfoSection token={token} />}
        {activeTab === 'attendance' && <ClassAttendanceSection token={token} />}
        {activeTab === 'results' && <ExamResultSection token={token} />}
        {activeTab === 'leave' && <ApplyLeaveSection token={token} />}
        {activeTab === 'other' && <OtherServicesSection token={token} />}
        {activeTab === 'feedback' && <FeedbackSection token={token} />}
      </section>
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  const upper = value.toUpperCase();
  if (upper === 'PRESENT' || upper === 'PASS' || upper === 'APPROVED' || upper === 'ELIGIBLE' || upper === 'REVIEWED') {
    return <span className="badge-success">{value}</span>;
  }
  if (upper === 'ABSENT' || upper === 'FAIL' || upper === 'REJECTED' || upper === 'LOW ATTENDANCE') {
    return <span className="badge-danger">{value}</span>;
  }
  return <span className="badge-warn">{value}</span>;
}

function DashboardSection({
  token,
  onOpenAttendance,
}: {
  token: string;
  onOpenAttendance: () => void;
}) {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studentApi
      .getDashboard(token)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load dashboard.'));
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <div className="sp-panel">Loading attendance dashboard...</div>;

  const isEligible = data.overall_percentage >= data.minimum_required_percentage;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Attendance Dashboard</h1>
          <p className="sp-page-subtitle">
            {data.programme} · Semester {data.semester} (Section {data.section})
          </p>
        </div>
        <button type="button" className="btn-ghost-sm" onClick={onOpenAttendance}>
          <ClipboardCheck size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          View Full Class Log
        </button>
      </div>

      <div className="sp-stats-grid">
        <div className="sp-stat-card">
          <span className="sp-stat-label">Overall Attendance</span>
          <strong className="sp-stat-value">{data.overall_percentage}%</strong>
          <span className="sp-stat-note">
            {data.attended_classes} / {data.total_classes} classes attended
          </span>
        </div>

        <div className="sp-stat-card">
          <span className="sp-stat-label">Exam Eligibility</span>
          <strong className="sp-stat-value-sm">
            <StatusBadge value={isEligible ? 'Eligible' : 'Low Attendance'} />
          </strong>
          <span className="sp-stat-note">
            Minimum {data.minimum_required_percentage}% required
          </span>
        </div>

        <div className="sp-stat-card">
          <span className="sp-stat-label">Absent / On-Duty (OD)</span>
          <strong className="sp-stat-value-sm">
            {data.absent_classes} Absent · {data.od_classes} OD
          </strong>
          <span className="sp-stat-note">OD periods count toward attendance</span>
        </div>

        <div className="sp-stat-card">
          <span className="sp-stat-label">CGPA &amp; Pending Leaves</span>
          <strong className="sp-stat-value-sm">
            {data.latest_cgpa.toFixed(2)} CGPA
          </strong>
          <span className="sp-stat-note">
            {data.pending_leaves_count} pending leave request(s)
          </span>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Subject-wise Attendance Summary</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Subject</th>
                <th>Attended</th>
                <th>Percentage</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.subject_summary.map((subj) => (
                <tr key={subj.subject_code}>
                  <td>
                    <code>{subj.subject_code}</code>
                  </td>
                  <td>{subj.subject_name}</td>
                  <td>
                    {subj.attended_classes} / {subj.total_classes}
                  </td>
                  <td>
                    <div className="sp-pct-cell">
                      <div className="sp-bar-track">
                        <div
                          className={`sp-bar-fill ${
                            subj.percentage >= data.minimum_required_percentage ? 'ok' : 'low'
                          }`}
                          style={{ width: `${Math.min(100, subj.percentage)}%` }}
                        />
                      </div>
                      <span>{subj.percentage}%</span>
                    </div>
                  </td>
                  <td>
                    <StatusBadge value={subj.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Recent Attendance Updates</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Period</th>
                <th>Subject</th>
                <th>Marked By</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_classes.map((row) => (
                <tr key={row.id}>
                  <td>{row.attendance_date}</td>
                  <td>{row.period}</td>
                  <td>
                    {row.subject_code} — {row.subject_name}
                  </td>
                  <td>{row.marked_by}</td>
                  <td>
                    <StatusBadge value={row.status} />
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

function PersonalInfoSection({ token }: { token: string }) {
  const [info, setInfo] = useState<StudentPersonalInfoData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studentApi
      .getPersonalInfo(token)
      .then(setInfo)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load personal information.')
      );
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!info) return <div className="sp-panel">Loading personal information...</div>;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Personal Information</h1>
          <p className="sp-page-subtitle">
            Academic profile, parent/guardian record, house address, and residence details.
          </p>
        </div>
        <span className={info.is_hosteler ? 'sp-residence-pill hosteler' : 'sp-residence-pill day'}>
          {info.is_hosteler ? 'Hosteler' : 'Day Scholar'}
        </span>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Student &amp; Academic Details</h2>
        <div className="kv-grid">
          <div>
            <span>Full Name</span>
            <strong>{info.full_name}</strong>
          </div>
          <div>
            <span>Registration Number</span>
            <strong>{info.reg_no}</strong>
          </div>
          <div>
            <span>Date of Birth</span>
            <strong>{info.date_of_birth}</strong>
          </div>
          <div>
            <span>Department</span>
            <strong>{info.department}</strong>
          </div>
          <div>
            <span>Programme / Semester</span>
            <strong>
              {info.programme} · Sem {info.semester} (Sec {info.section})
            </strong>
          </div>
          <div>
            <span>College / Google Email</span>
            <strong>{info.google_email || info.email || 'Not linked'}</strong>
          </div>
          <div>
            <span>Student Mobile</span>
            <strong>{info.student_phone || 'Not updated'}</strong>
          </div>
          <div>
            <span>Student Status</span>
            <strong>{info.student_status}</strong>
          </div>
        </div>
      </div>

      <div className="sp-two-col">
        <div className="sp-panel">
          <h2 className="sp-panel-title">Parent / Guardian &amp; House Address</h2>
          <div className="sp-detail-list">
            <div className="sp-detail-row">
              <span>Parent / Guardian Name</span>
              <strong>{info.guardian_name || 'Not recorded'}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Parent Phone</span>
              <strong>{info.guardian_phone || 'Not recorded'}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Parent Email</span>
              <strong>{info.guardian_email || 'Not recorded'}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Permanent House Address</span>
              <strong>{info.house_address || 'Address not yet updated by Student Affairs'}</strong>
            </div>
          </div>
        </div>

        <div className="sp-panel">
          <h2 className="sp-panel-title">Residence &amp; Hostel Details</h2>
          <div className="sp-detail-list">
            <div className="sp-detail-row">
              <span>Residence Category</span>
              <strong>
                <span className={info.is_hosteler ? 'badge-success' : 'badge-warn'}>
                  {info.is_hosteler ? 'Hosteler' : 'Day Scholar'}
                </span>
              </strong>
            </div>
            {info.is_hosteler ? (
              <>
                <div className="sp-detail-row">
                  <span>Hostel Name / Block</span>
                  <strong>{info.hostel_name || 'Assigned College Hostel'}</strong>
                </div>
                <div className="sp-detail-row">
                  <span>Room Number</span>
                  <strong>{info.hostel_room_no || 'Pending Room Allotment'}</strong>
                </div>
                <div className="sp-detail-row">
                  <span>Hostel Warden Contact</span>
                  <strong>{info.warden_contact || 'Student Affairs Hostel Desk'}</strong>
                </div>
              </>
            ) : (
              <div className="sp-detail-row">
                <span>Commute Status</span>
                <strong>Commuting from permanent house address</strong>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ClassAttendanceSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentAttendanceData | null>(null);
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [error, setError] = useState<string | null>(null);

  const loadAttendance = useCallback(() => {
    studentApi
      .getAttendance(token, subjectFilter, statusFilter)
      .then((res) => {
        setError(null);
        setData(res);
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load class attendance.')
      );
  }, [token, subjectFilter, statusFilter]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <div className="sp-panel">Loading class attendance records...</div>;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Class Attendance</h1>
          <p className="sp-page-subtitle">
            Period-by-period attendance register ({data.attended_classes} attended out of{' '}
            {data.total_classes} hours · {data.overall_percentage}%).
          </p>
        </div>
      </div>

      <div className="sp-panel">
        <div className="sp-filter-bar">
          <div className="sp-filter-group">
            <label htmlFor="att-subject-select">Subject</label>
            <select
              id="att-subject-select"
              className="plain-input sp-select"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="ALL">All Subjects</option>
              {data.subjects.map((s) => (
                <option key={s.subject_code} value={s.subject_code}>
                  {s.subject_code} — {s.subject_name}
                </option>
              ))}
            </select>
          </div>

          <div className="sp-filter-group">
            <label htmlFor="att-status-select">Status</label>
            <select
              id="att-status-select"
              className="plain-input sp-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="PRESENT">Present</option>
              <option value="ABSENT">Absent</option>
              <option value="OD">On Duty (OD)</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Period</th>
                <th>Code</th>
                <th>Subject</th>
                <th>Faculty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sp-empty-cell">
                    No attendance entries match the selected filters.
                  </td>
                </tr>
              ) : (
                data.records.map((row) => (
                  <tr key={row.id}>
                    <td>{row.attendance_date}</td>
                    <td>{row.period}</td>
                    <td>
                      <code>{row.subject_code}</code>
                    </td>
                    <td>{row.subject_name}</td>
                    <td>{row.marked_by}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ExamResultSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentExamResultsData | null>(null);
  const [selectedSemester, setSelectedSemester] = useState<string>('ALL');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const semParam = selectedSemester === 'ALL' ? undefined : Number(selectedSemester);
    studentApi
      .getExamResults(token, semParam)
      .then((res) => {
        setError(null);
        setData(res);
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load exam results.')
      );
  }, [token, selectedSemester]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <div className="sp-panel">Loading examination results...</div>;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Exam Result</h1>
          <p className="sp-page-subtitle">
            Internal assessment and university semester examination statement of marks.
          </p>
        </div>

        <div className="sp-filter-inline">
          <label htmlFor="result-sem-select">Semester</label>
          <select
            id="result-sem-select"
            className="plain-input sp-select-compact"
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
          >
            <option value="ALL">All Semesters</option>
            {data.available_semesters.map((sem) => (
              <option key={sem} value={String(sem)}>
                Semester {sem}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="sp-stats-grid">
        <div className="sp-stat-card">
          <span className="sp-stat-label">CGPA</span>
          <strong className="sp-stat-value">{data.cgpa.toFixed(2)}</strong>
          <span className="sp-stat-note">Cumulative Grade Point Average</span>
        </div>
        <div className="sp-stat-card">
          <span className="sp-stat-label">Selected SGPA</span>
          <strong className="sp-stat-value">{data.sgpa.toFixed(2)}</strong>
          <span className="sp-stat-note">
            {data.selected_semester ? `Semester ${data.selected_semester}` : 'Across displayed exams'}
          </span>
        </div>
        <div className="sp-stat-card">
          <span className="sp-stat-label">Credits Earned</span>
          <strong className="sp-stat-value-sm">{data.total_credits} Credits</strong>
          <span className="sp-stat-note">{data.results.length} subject entries</span>
        </div>
        <div className="sp-stat-card">
          <span className="sp-stat-label">Pass / Arrear</span>
          <strong className="sp-stat-value-sm">
            {data.passed_count} Passed · {data.failed_count} Arrear
          </strong>
          <span className="sp-stat-note">Verified by Exam Cell</span>
        </div>
      </div>

      <div className="sp-panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Sem</th>
                <th>Exam Type</th>
                <th>Code</th>
                <th>Subject</th>
                <th>Credits</th>
                <th>Internal</th>
                <th>External</th>
                <th>Total</th>
                <th>Grade</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((r) => (
                <tr key={r.id}>
                  <td>Sem {r.semester}</td>
                  <td>{r.exam_type}</td>
                  <td>
                    <code>{r.subject_code}</code>
                  </td>
                  <td>{r.subject_name}</td>
                  <td>{r.credits}</td>
                  <td>{r.internal_marks} / 50</td>
                  <td>{r.external_marks} / 50</td>
                  <td>
                    <strong>
                      {r.total_marks} / {r.max_marks}
                    </strong>
                  </td>
                  <td>{r.grade}</td>
                  <td>
                    <StatusBadge value={r.result_status} />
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

function ApplyLeaveSection({ token }: { token: string }) {
  const [leaves, setLeaves] = useState<LeaveApplicationItem[]>([]);
  const [leaveType, setLeaveType] = useState('Medical Leave');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadLeaves = useCallback(() => {
    setLoading(true);
    studentApi
      .listLeaves(token)
      .then((rows) => {
        setLeaves(rows);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'Unable to load leave history.');
        setLoading(false);
      });
  }, [token]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      await studentApi.applyLeave(token, {
        leave_type: leaveType,
        from_date: fromDate,
        to_date: toDate,
        reason,
      });
      setMessage('Leave application submitted to your Class Mentor.');
      setFromDate('');
      setToDate('');
      setReason('');
      loadLeaves();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Apply Leave</h1>
          <p className="sp-page-subtitle">
            Submit leave, On-Duty (OD), or hostel outpass requests to your class mentor.
          </p>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}
      {message && <div className="info-banner">{message}</div>}

      <div className="sp-panel">
        <h2 className="sp-panel-title">New Leave Request</h2>
        <form className="sp-form-grid" onSubmit={handleSubmit}>
          <div className="field-group">
            <label htmlFor="leave-type">Leave Type</label>
            <select
              id="leave-type"
              className="plain-input"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
            >
              <option value="Medical Leave">Medical Leave</option>
              <option value="Personal / Home Leave">Personal / Home Leave</option>
              <option value="On Duty (OD)">On Duty (OD)</option>
              <option value="Hostel Outpass">Hostel Outpass</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="leave-from">From Date</label>
            <input
              id="leave-from"
              type="date"
              className="plain-input"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="leave-to">To Date</label>
            <input
              id="leave-to"
              type="date"
              className="plain-input"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              required
            />
          </div>

          <div className="field-group span-full">
            <label htmlFor="leave-reason">Reason</label>
            <textarea
              id="leave-reason"
              className="sp-textarea"
              rows={3}
              placeholder="Explain the reason for leave or event details for OD..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={5}
            />
          </div>

          <div className="span-full">
            <button type="submit" className="btn-admin-dark" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Leave Application'}
            </button>
          </div>
        </form>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Leave Application History</h2>
        {loading ? (
          <p className="muted-copy">Loading leave applications...</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Mentor Remark</th>
                </tr>
              </thead>
              <tbody>
                {leaves.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="sp-empty-cell">
                      No leave applications submitted yet.
                    </td>
                  </tr>
                ) : (
                  leaves.map((item) => (
                    <tr key={item.id}>
                      <td>{item.leave_type}</td>
                      <td>{item.from_date}</td>
                      <td>{item.to_date}</td>
                      <td>{item.reason}</td>
                      <td>
                        <StatusBadge value={item.status} />
                      </td>
                      <td>{item.reviewed_remark || 'Awaiting review'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function OtherServicesSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentOtherServicesData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studentApi
      .getOtherServices(token)
      .then(setData)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load other services.')
      );
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <div className="sp-panel">Loading student services...</div>;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Other Services &amp; Notices</h1>
          <p className="sp-page-subtitle">
            Hall ticket status, semester fee ledger, class mentor contact, and campus notices.
          </p>
        </div>
      </div>

      <div className="sp-two-col">
        <div className="sp-panel">
          <h2 className="sp-panel-title">University Hall Ticket Status</h2>
          <div className="sp-detail-list">
            <div className="sp-detail-row">
              <span>Exam Session</span>
              <strong>{data.hall_ticket.exam_session}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Current Attendance</span>
              <strong>{data.hall_ticket.attendance_percentage}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Eligibility</span>
              <strong>
                <StatusBadge value={data.hall_ticket.eligible ? 'Eligible' : 'Low Attendance'} />
              </strong>
            </div>
            <div className="sp-detail-row">
              <span>Status Note</span>
              <strong>{data.hall_ticket.status_label}</strong>
            </div>
          </div>
        </div>

        <div className="sp-panel">
          <h2 className="sp-panel-title">Semester Fee Summary</h2>
          <div className="sp-detail-list">
            <div className="sp-detail-row">
              <span>Semester {data.fee_summary.semester} Fee</span>
              <strong>₹{data.fee_summary.tuition_and_exam_fee_inr.toLocaleString('en-IN')}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Amount Paid</span>
              <strong>₹{data.fee_summary.paid_inr.toLocaleString('en-IN')}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Balance Due</span>
              <strong>₹{data.fee_summary.balance_due_inr.toLocaleString('en-IN')}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Hostel Fee Ledger</span>
              <strong>{data.fee_summary.hostel_fee_status}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Assigned Class Mentor</h2>
        <div className="kv-grid">
          <div>
            <span>Mentor Name</span>
            <strong>{data.academic_mentor.mentor_name}</strong>
          </div>
          <div>
            <span>Designation</span>
            <strong>{data.academic_mentor.designation}</strong>
          </div>
          <div>
            <span>Email</span>
            <strong>{data.academic_mentor.email}</strong>
          </div>
          <div>
            <span>Consultation Hours</span>
            <strong>{data.academic_mentor.office_hours}</strong>
          </div>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Academic Circulars &amp; Notices</h2>
        <div className="sp-notices-list">
          {data.notices.map((notice) => (
            <div key={notice.title} className="sp-notice-row">
              <div className="sp-notice-head">
                <strong>{notice.title}</strong>
                <span>{notice.date}</span>
              </div>
              <p className="muted-copy">{notice.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FeedbackSection({ token }: { token: string }) {
  const [items, setItems] = useState<StudentFeedbackItem[]>([]);
  const [category, setCategory] = useState('Academics');
  const [subject, setSubject] = useState('');
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadFeedback = useCallback(() => {
    setLoading(true);
    studentApi
      .listFeedback(token)
      .then((rows) => {
        setItems(rows);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'Unable to load feedback submissions.');
        setLoading(false);
      });
  }, [token]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await studentApi.submitFeedback(token, {
        category,
        subject,
        message: messageText,
      });
      setSuccess('Your feedback has been recorded for department review.');
      setSubject('');
      setMessageText('');
      loadFeedback();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Feedback</h1>
          <p className="sp-page-subtitle">
            Share suggestions or concerns with academic departments, hostel desk, or Student Affairs.
          </p>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}
      {success && <div className="info-banner">{success}</div>}

      <div className="sp-panel">
        <h2 className="sp-panel-title">Submit Feedback</h2>
        <form className="sp-form-grid" onSubmit={handleSubmit}>
          <div className="field-group">
            <label htmlFor="fb-category">Category</label>
            <select
              id="fb-category"
              className="plain-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="Academics">Academics</option>
              <option value="Faculty & Teaching">Faculty &amp; Teaching</option>
              <option value="Hostel & Mess">Hostel &amp; Mess</option>
              <option value="Campus Facilities">Campus Facilities</option>
              <option value="IT & Portal">IT &amp; Portal</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="fb-subject">Subject</label>
            <input
              id="fb-subject"
              className="plain-input"
              placeholder="Brief title for your feedback"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <div className="field-group span-full">
            <label htmlFor="fb-message">Feedback Details</label>
            <textarea
              id="fb-message"
              className="sp-textarea"
              rows={4}
              placeholder="Write your feedback clearly..."
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              required
              minLength={8}
            />
          </div>

          <div className="span-full">
            <button type="submit" className="btn-admin-dark" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Submitted Feedback History</h2>
        {loading ? (
          <p className="muted-copy">Loading feedback history...</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Subject</th>
                  <th>Message</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="sp-empty-cell">
                      No feedback submitted yet.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td>{new Date(item.created_at).toLocaleDateString()}</td>
                      <td>{item.category}</td>
                      <td>
                        <strong>{item.subject}</strong>
                      </td>
                      <td>{item.message}</td>
                      <td>
                        <StatusBadge value={item.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
