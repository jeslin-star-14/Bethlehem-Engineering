import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BellRing,
  Building2,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { ApiError, studentApi } from '../api/client';
import { PortalBrandLogo } from '../components/BrandLogo';
import { PortalLoadingCard } from '../components/LoadingState';
import { BRAND_CONFIG } from '../config/brand';
import { useAuth } from '../context/AuthContext';
import type {
  FeeVerifyPayableResponse,
  HallTicketDetails,
  LeaveApplicationItem,
  RazorpayCreateOrderResponse,
  RazorpayVerifyPaymentResponse,
  StudentAttendanceData,
  StudentDashboardData,
  StudentExamResultsData,
  StudentFeedbackItem,
  StudentFeesData,
  StudentOtherServicesData,
  StudentPersonalInfoData,
  UpcomingEventItem,
} from '../types/auth';

type StudentSectionKey =
  | 'dashboard'
  | 'personal'
  | 'attendance'
  | 'results'
  | 'fees'
  | 'hostel'
  | 'leave'
  | 'other'
  | 'feedback';

interface SidebarItem {
  key: StudentSectionKey;
  label: string;
  icon: React.ReactNode;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { key: 'personal', label: 'Personal Information', icon: <UserRound size={16} /> },
  { key: 'attendance', label: 'Class Attendance', icon: <CalendarCheck size={16} /> },
  { key: 'results', label: 'Exam Result', icon: <Award size={16} /> },
  { key: 'fees', label: 'Fees', icon: <CreditCard size={16} /> },
  { key: 'hostel', label: 'Hostel', icon: <Building2 size={16} /> },
  { key: 'leave', label: 'Apply Leave', icon: <CalendarPlus size={16} /> },
  { key: 'other', label: 'Other', icon: <FolderKanban size={16} /> },
  { key: 'feedback', label: 'Feedback', icon: <MessageSquare size={16} /> },
];

export function StudentPortalView({
  token,
  mobileOpen = false,
  onCloseMobile,
}: {
  token: string;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<StudentSectionKey>(() => {
    const saved = sessionStorage.getItem('bethlehem_student_tab');
    return SIDEBAR_ITEMS.some((i) => i.key === saved)
      ? (saved as StudentSectionKey)
      : 'dashboard';
  });
  const sp = session?.user.student_profile;

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelectTab = (key: StudentSectionKey) => {
    sessionStorage.setItem('bethlehem_student_tab', key);
    setActiveTab(key);
    onCloseMobile?.();
  };

  return (
    <div className="sp-layout">
      {mobileOpen && (
        <div
          className="sp-drawer-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sp-sidebar ${mobileOpen ? 'open' : ''}`}
        aria-label="Student Portal Navigation"
      >
        <div className="sp-drawer-head">
          <PortalBrandLogo size="sm" />
          <button
            type="button"
            className="sp-drawer-close"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sp-student-meta">
          <div className="sp-student-name">{session?.user.full_name}</div>
          <div className="sp-student-sub">
            {sp ? `${sp.reg_no} · Sem ${sp.semester}` : session?.user.username}
          </div>
          {sp && <div className="sp-student-dept">{sp.department}</div>}
        </div>

        <nav className="sp-nav">
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sp-nav-btn ${activeTab === item.key ? 'active' : ''}`}
              onClick={() => handleSelectTab(item.key)}
            >
              <span className="sp-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="sp-workspace">
        {session?.notice && <div className="portal-notice">{session.notice}</div>}

        {activeTab === 'dashboard' && <DashboardSection token={token} />}
        {activeTab === 'personal' && <PersonalInfoSection token={token} />}
        {activeTab === 'attendance' && <ClassAttendanceSection token={token} />}
        {activeTab === 'results' && <ExamResultSection token={token} />}
        {activeTab === 'fees' && <FeesSection token={token} />}
        {activeTab === 'hostel' && <HostelSection token={token} />}
        {activeTab === 'leave' && <ApplyLeaveSection token={token} />}
        {activeTab === 'other' && <OtherServicesSection token={token} />}
        {activeTab === 'feedback' && <FeedbackSection token={token} />}
      </section>
    </div>
  );
}

function StudentPhotoSquare({
  photoUrl,
  studentName,
}: {
  photoUrl: string | null | undefined;
  studentName: string;
}) {
  return (
    <div className="sp-photo-square" aria-label="Student Photograph">
      {photoUrl ? (
        <img src={photoUrl} alt={studentName} className="sp-photo-img" />
      ) : (
        <div className="sp-photo-placeholder">
          <UserRound size={34} strokeWidth={1.5} />
          <span>Student Photo</span>
        </div>
      )}
    </div>
  );
}

function StatusText({ value }: { value: string }) {
  const upper = value.toUpperCase();
  if (
    upper === 'PRESENT' ||
    upper === 'PASS' ||
    upper === 'APPROVED' ||
    upper === 'ELIGIBLE' ||
    upper === 'REVIEWED' ||
    upper === 'PUBLISHED' ||
    upper === 'HOSTELER'
  ) {
    return <span className="sp-status ok">{value}</span>;
  }
  if (
    upper === 'ABSENT' ||
    upper === 'FAIL' ||
    upper === 'REJECTED' ||
    upper === 'LOW ATTENDANCE'
  ) {
    return <span className="sp-status bad">{value}</span>;
  }
  return <span className="sp-status warn">{value}</span>;
}

function _formatDaysLabel(days: number): string {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

function getAttendanceRisk(percentage: number): {
  tone: 'safe' | 'warning' | 'danger';
  label: string;
} {
  if (percentage >= 80) {
    return { tone: 'safe', label: 'Eligible' };
  }
  if (percentage >= 75) {
    return { tone: 'warning', label: 'At Risk' };
  }
  return { tone: 'danger', label: 'Low Attendance' };
}

function DashboardSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [events, setEvents] = useState<UpcomingEventItem[]>([]);
  const [popupEvents, setPopupEvents] = useState<UpcomingEventItem[] | null>(null);
  const [bellPendingId, setBellPendingId] = useState<number | null>(null);
  const [bellError, setBellError] = useState<string | null>(null);
  const checkedOnAppOpenRef = useRef(false);

  useEffect(() => {
    let active = true;
    const loadDashboard = () => {
      studentApi
        .getDashboard(token)
        .then((res) => {
          if (!active) return;
          setError(null);
          setData(res);
          const list = res.upcoming_events || [];
          setEvents(list);
          if (!checkedOnAppOpenRef.current) {
            checkedOnAppOpenRef.current = true;
            const belledNear = list.filter((item) => item.alert_enabled && item.is_near);
            if (belledNear.length > 0) {
              setPopupEvents(belledNear);
            }
          }
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof ApiError ? err.message : 'Unable to load dashboard.');
        });
    };
    loadDashboard();
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadDashboard();
    };
    window.addEventListener('focus', loadDashboard);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', loadDashboard);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token]);

  useEffect(() => {
    if (!popupEvents) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPopupEvents(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popupEvents]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <PortalLoadingCard label="Loading student summary..." />;

  const handleToggleBell = async (eventId: number) => {
    setBellError(null);
    setBellPendingId(eventId);
    try {
      const res = await studentApi.toggleEventBell(token, eventId);
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === res.event_id ? { ...ev, alert_enabled: res.alert_enabled } : ev
        )
      );
    } catch (err) {
      setBellError(err instanceof ApiError ? err.message : 'Unable to update event alert.');
    } finally {
      setBellPendingId(null);
    }
  };

  return (
    <div className="sp-section-stack">
      {popupEvents && popupEvents.length > 0 && (
        <div
          className="sp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sp-event-popup-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPopupEvents(null);
          }}
        >
          <div className="sp-modal-box">
            <div className="sp-modal-header">
              <div className="sp-modal-title-wrap">
                <BellRing size={17} />
                <h2 id="sp-event-popup-title">Event Reminder</h2>
              </div>
              <button
                type="button"
                className="sp-drawer-close"
                onClick={() => setPopupEvents(null)}
                aria-label="Close event alert"
              >
                <X size={16} />
              </button>
            </div>

            <div className="sp-modal-body">
              <p className="sp-modal-lead">
                {popupEvents.length === 1
                  ? 'An event you marked with a bell alert is scheduled soon:'
                  : `${popupEvents.length} events you marked with a bell alert are scheduled soon:`}
              </p>

              <div className="sp-modal-event-list">
                {popupEvents.map((ev) => (
                  <div key={ev.id} className="sp-modal-event-item">
                    <div className="sp-modal-event-top">
                      <strong>{ev.title}</strong>
                      <span className="sp-near-tag">{_formatDaysLabel(ev.days_remaining)}</span>
                    </div>
                    <div className="sp-modal-event-meta">
                      {ev.event_date} · {ev.event_time} · {ev.venue}
                    </div>
                    {ev.description && <p className="sp-modal-event-desc">{ev.description}</p>}
                  </div>
                ))}
              </div>
            </div>

            <div className="sp-modal-footer">
              <button
                type="button"
                className="btn-admin-dark sp-btn"
                onClick={() => setPopupEvents(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="sp-section-header">
        <h1 className="sp-page-title">Student Dashboard</h1>
      </div>

      <div className="sp-dashboard-card">
        <div className="sp-dashboard-profile">
          <StudentPhotoSquare photoUrl={data.photo_url} studentName={data.student_name} />
          <div className="sp-dashboard-identity">
            <h2 className="sp-dashboard-name">{data.student_name}</h2>
            <div className="sp-dashboard-meta-row">
              <span>{data.reg_no}</span>
              <span>·</span>
              <span>{data.programme}</span>
            </div>
            <div className="sp-dashboard-meta-sub">
              {data.department} · Semester {data.semester}
            </div>
          </div>
        </div>

        <div className="sp-dashboard-metrics">
          {(() => {
            const attRisk = getAttendanceRisk(data.overall_percentage);
            return (
              <div className="sp-metric-cell">
                <span className="sp-metric-label">Attendance</span>
                <div className="sp-metric-main">
                  <strong className={`sp-metric-value sp-att-${attRisk.tone}`}>
                    {data.overall_percentage}%
                  </strong>
                </div>
              </div>
            );
          })()}

          <div className="sp-metric-cell">
            <span className="sp-metric-label">Credits Earned</span>
            <div className="sp-metric-main">
              <strong className="sp-metric-value">{data.credits_earned}</strong>
            </div>
          </div>

          <div className="sp-metric-cell">
            <span className="sp-metric-label">Total Arrears</span>
            <div className="sp-metric-main">
              <strong className="sp-metric-value sp-arrear-value">{data.total_arrears}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="sp-panel">
        <div className="sp-panel-head-row">
          <div>
            <h2 className="sp-panel-title">Upcoming Events</h2>
            <p className="sp-page-subtitle">
              Press the bell button on an event to receive a reminder alert when opening the portal near the event date.
            </p>
          </div>
        </div>

        {bellError && <div className="form-error">{bellError}</div>}

        <div className="table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>When</th>
                <th>Event</th>
                <th>Venue</th>
                <th>Category</th>
                <th>Alert</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sp-empty-cell">
                    No upcoming events scheduled.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="sp-num sp-time-col">{ev.event_date}</td>
                    <td>
                      <span className={ev.is_near ? 'sp-near-tag' : 'sp-later-tag'}>
                        {_formatDaysLabel(ev.days_remaining)}
                      </span>
                    </td>
                    <td>
                      <div className="sp-event-cell-title">{ev.title}</div>
                      <div className="sp-event-cell-sub">
                        {ev.event_time}
                        {ev.description ? ` · ${ev.description}` : ''}
                      </div>
                    </td>
                    <td>{ev.venue}</td>
                    <td>{ev.category}</td>
                    <td>
                      <button
                        type="button"
                        className={`sp-bell-btn ${ev.alert_enabled ? 'active' : ''}`}
                        onClick={() => handleToggleBell(ev.id)}
                        disabled={bellPendingId === ev.id}
                        aria-pressed={ev.alert_enabled}
                        title={
                          ev.alert_enabled
                            ? 'Bell alert enabled (click to turn off)'
                            : 'Click to get alert when opening the portal near this event'
                        }
                      >
                        {ev.alert_enabled ? <BellRing size={14} /> : <Bell size={14} />}
                        <span>{ev.alert_enabled ? 'Alert On' : 'Alert'}</span>
                      </button>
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

type PersonalSubTab = 'student' | 'parents' | 'admission';

function InlineDetailList({
  rows,
}: {
  rows: Array<{ label: string; value: string }>;
}) {
  return (
    <div className="sp-inline-kv-list">
      {rows.map((row) => (
        <div key={row.label} className="sp-inline-kv-row">
          <span className="sp-inline-kv-label">{row.label}</span>
          <span className="sp-inline-kv-colon">:</span>
          <strong className="sp-inline-kv-value">{row.value}</strong>
        </div>
      ))}
    </div>
  );
}

function PersonalInfoSection({ token }: { token: string }) {
  const [info, setInfo] = useState<StudentPersonalInfoData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<PersonalSubTab>('student');

  useEffect(() => {
    studentApi
      .getPersonalInfo(token)
      .then(setInfo)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load personal information.')
      );
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!info) return <PortalLoadingCard label="Loading personal information..." />;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Personal Information</h1>
          <p className="sp-page-subtitle">
            Student profile and parents / guardian details.
          </p>
        </div>
      </div>

      <nav className="sp-subnav" aria-label="Personal Information Sections">
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'student' ? 'active' : ''}`}
          onClick={() => setSubTab('student')}
        >
          Student Details
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'parents' ? 'active' : ''}`}
          onClick={() => setSubTab('parents')}
        >
          Parents Details
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'admission' ? 'active' : ''}`}
          onClick={() => setSubTab('admission')}
        >
          Admission Details
        </button>
      </nav>

      {subTab === 'student' && (
        <div className="sp-panel">
          <h2 className="sp-panel-title">Student Details</h2>
          <InlineDetailList
            rows={[
              { label: 'Name', value: info.full_name },
              { label: 'Register Number', value: info.reg_no },
              { label: 'Date of Birth', value: info.date_of_birth },
              { label: 'Gender', value: info.gender || 'Not recorded' },
              { label: 'Blood Group', value: info.blood_group || 'Not recorded' },
              { label: 'Aadhar Number', value: info.aadhar_number || 'Not recorded' },
              { label: 'Nationality', value: info.nationality || 'Not recorded' },
              { label: 'Nativity', value: info.nativity || 'Not recorded' },
              { label: 'Religion', value: info.religion || 'Not recorded' },
              { label: 'Denomination', value: info.denomination || 'Not recorded' },
              { label: 'Community', value: info.community || 'Not recorded' },
              { label: 'Caste', value: info.caste || 'Not recorded' },
              { label: 'Mother Tongue', value: info.mother_tongue || 'Not recorded' },
              { label: 'Department', value: info.department },
              { label: 'Programme', value: `${info.programme} · Sem ${info.semester}` },
              { label: 'House Address', value: info.house_address || 'Not updated' },
              { label: 'Personal Email', value: info.personal_email || 'Not recorded' },
              { label: 'College Email', value: info.google_email || info.email || 'Not linked' },
              { label: 'Mobile Number', value: info.student_phone || 'Not updated' },
            ]}
          />
        </div>
      )}

      {subTab === 'parents' && (
        info.has_guardian_only ? (
          <div className="sp-panel">
            <h2 className="sp-panel-title">Guardian Details</h2>
            <InlineDetailList
              rows={[
                { label: 'Name', value: info.guardian_name || 'Not recorded' },
                { label: 'Mobile Number', value: info.guardian_phone || 'Not recorded' },
                { label: 'Email', value: info.guardian_email || 'Not recorded' },
                {
                  label: 'Qualification',
                  value: info.guardian_qualification || 'Not recorded',
                },
                { label: 'Occupation', value: info.guardian_occupation || 'Not recorded' },
                {
                  label: 'Office Address',
                  value: info.guardian_office_address || 'Not recorded',
                },
                {
                  label: 'Annual Income',
                  value: info.guardian_annual_income || 'Not recorded',
                },
              ]}
            />
          </div>
        ) : (
          <div className="sp-two-col">
            <div className="sp-panel">
              <h2 className="sp-panel-title">Father Details</h2>
              <InlineDetailList
                rows={[
                  { label: 'Name', value: info.father_name || 'Not recorded' },
                  { label: 'Mobile Number', value: info.father_phone || 'Not recorded' },
                  { label: 'Email', value: info.father_email || 'Not recorded' },
                  {
                    label: 'Qualification',
                    value: info.father_qualification || 'Not recorded',
                  },
                  { label: 'Occupation', value: info.father_occupation || 'Not recorded' },
                  {
                    label: 'Office Address',
                    value: info.father_office_address || 'Not recorded',
                  },
                  {
                    label: 'Annual Income',
                    value: info.father_annual_income || 'Not recorded',
                  },
                ]}
              />
            </div>

            <div className="sp-panel">
              <h2 className="sp-panel-title">Mother Details</h2>
              <InlineDetailList
                rows={[
                  { label: 'Name', value: info.mother_name || 'Not recorded' },
                  { label: 'Mobile Number', value: info.mother_phone || 'Not recorded' },
                  { label: 'Email', value: info.mother_email || 'Not recorded' },
                  {
                    label: 'Qualification',
                    value: info.mother_qualification || 'Not recorded',
                  },
                  { label: 'Occupation', value: info.mother_occupation || 'Not recorded' },
                  {
                    label: 'Office Address',
                    value: info.mother_office_address || 'Not recorded',
                  },
                  {
                    label: 'Annual Income',
                    value: info.mother_annual_income || 'Not recorded',
                  },
                ]}
              />
            </div>
          </div>
        )
      )}

      {subTab === 'admission' && (
        <div className="sp-panel">
          <h2 className="sp-panel-title">Admission Details</h2>
          <div className="sp-two-col">
            <InlineDetailList
              rows={[
                { label: 'Admission Batch', value: info.admission_batch || 'Not recorded' },
                { label: 'Admitted Semester', value: info.admitted_semester || 'Semester 1' },
                { label: 'Admission Type', value: info.admission_type || 'Regular' },
                {
                  label: 'Entrance Total Marks',
                  value: String(info.entrance_total_marks ?? 0),
                },
                { label: 'Entrance Rank', value: String(info.entrance_rank ?? 0) },
                { label: 'Date of Admission', value: info.date_of_admission || 'Not recorded' },
              ]}
            />
            <InlineDetailList
              rows={[
                { label: 'Programme', value: info.programme },
                { label: 'Current Semester', value: `Semester ${info.semester}` },
                { label: 'Admission Quota', value: info.admission_quota || 'Not recorded' },
                {
                  label: 'Entrance Exam Type',
                  value: info.entrance_exam_type || 'Not recorded',
                },
                {
                  label: 'Entrance Marks Scored',
                  value: String(info.entrance_marks_scored ?? 0),
                },
                { label: 'Joined Date', value: info.joined_date || 'Not recorded' },
              ]}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function HostelSection({ token }: { token: string }) {
  const [info, setInfo] = useState<StudentPersonalInfoData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studentApi
      .getPersonalInfo(token)
      .then(setInfo)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load hostel details.')
      );
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!info) return <PortalLoadingCard label="Loading hostel details..." />;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Hostel</h1>
          <p className="sp-page-subtitle">
            Student residency status, hostel allocation, and roommate details.
          </p>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Hostel Details</h2>
        {info.is_hosteler ? (
          <InlineDetailList
            rows={[
              { label: 'Hosteller / Day Scholar', value: 'Hosteler' },
              {
                label: 'Residency Name',
                value: info.hostel_name || 'Assigned College Hostel',
              },
              {
                label: 'Room Number',
                value: info.hostel_room_no || 'Pending Room Allotment',
              },
              {
                label: 'Warden Contact',
                value: info.warden_contact || 'Student Affairs Hostel Desk',
              },
            ]}
          />
        ) : (
          <InlineDetailList
            rows={[{ label: 'Hosteller / Day Scholar', value: 'Day Scholar' }]}
          />
        )}
      </div>

      {info.is_hosteler && (
        <div className="sp-panel">
          <h2 className="sp-panel-title">Roommates</h2>
          <div className="table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Roommate Name</th>
                  <th>Register Number</th>
                </tr>
              </thead>
              <tbody>
                {info.roommates.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="sp-empty-cell">
                      No roommate records listed for Room {info.hostel_room_no || '-'}.
                    </td>
                  </tr>
                ) : (
                  info.roommates.map((rm) => (
                    <tr key={rm.reg_no}>
                      <td>{rm.name}</td>
                      <td className="sp-mono">{rm.reg_no}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

type AttendanceSubTab = 'timetable' | 'calendar' | 'hourwise' | 'coursewise';

function _periodHourNumber(period: string): number | null {
  if (/assembly/i.test(period)) return 1;
  const match = period.match(/(\d+)/);
  if (!match) return null;
  const num = Number(match[1]);
  return num >= 1 && num <= 10 ? num : null;
}

function _attendanceMarkAndTone(status: string): {
  mark: 'P' | 'O' | 'M' | 'U';
  tone: 'ok' | 'warn' | 'info' | 'bad';
} {
  const upper = status.trim().toUpperCase();
  if (upper === 'PRESENT' || upper === 'P') {
    return { mark: 'P', tone: 'ok' };
  }
  if (upper === 'OD' || upper === 'O' || upper === 'ON DUTY') {
    return { mark: 'O', tone: 'warn' };
  }
  if (upper === 'MEDICAL' || upper === 'ML' || upper === 'M' || upper === 'MEDICAL LEAVE') {
    return { mark: 'M', tone: 'info' };
  }
  return { mark: 'U', tone: 'bad' };
}

function _formatDateDDMMYYYY(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function _startOfWeekSunday(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function _formatHourLabel(hr24: number): string {
  if (hr24 === 12) return '12pm';
  if (hr24 > 12) return `${hr24 - 12}pm`;
  return `${hr24}am`;
}

function _slotCalendarHour(slot: {
  start_hour?: number;
  hour_number?: number;
  period: string;
}): number | null {
  if (typeof slot.start_hour === 'number') return slot.start_hour;
  const hrNum = slot.hour_number || _periodHourNumber(slot.period);
  return hrNum ? hrNum + 7 : null;
}

const CALENDAR_SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function _formatCalendarDayHeader(d: Date): string {
  const shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const day = String(d.getDate()).padStart(2, '0');
  const mon = CALENDAR_SHORT_MONTHS[d.getMonth()];
  return `${shortDays[d.getDay()]} ${day} ${mon}`;
}

function ClassAttendanceSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentAttendanceData | null>(null);
  const [subTab, setSubTab] = useState<AttendanceSubTab>(() => {
    const saved = sessionStorage.getItem('bethlehem_student_att_subtab');
    return saved === 'timetable' || saved === 'calendar' || saved === 'hourwise' || saved === 'coursewise'
      ? saved
      : 'timetable';
  });
  const [selectedTerm, setSelectedTerm] = useState<string>('');
  const [requestedTerm, setRequestedTerm] = useState<string | undefined>(undefined);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [now, setNow] = useState<Date>(() => new Date());
  const [error, setError] = useState<string | null>(null);

  const handleSelectSubTab = (next: AttendanceSubTab) => {
    sessionStorage.setItem('bethlehem_student_att_subtab', next);
    setSubTab(next);
  };

  useEffect(() => {
    const syncClock = () => setNow(new Date());
    const timerId = window.setInterval(syncClock, 1000);
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearInterval(timerId);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, []);

  useEffect(() => {
    let active = true;
    studentApi
      .getAttendance(token, undefined, undefined, requestedTerm)
      .then((res) => {
        if (!active) return;
        setError(null);
        setData(res);
        setSelectedTerm(res.selected_term || res.academic_terms?.[0] || '2026-27 Even Semester');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load class attendance.');
      });
    return () => {
      active = false;
    };
  }, [token, subTab, requestedTerm]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <PortalLoadingCard label="Loading class attendance records..." />;

  const terms = data.academic_terms?.length
    ? data.academic_terms
    : ['2026-27 Even Semester', '2025-26 Odd Semester'];

  // Weekly Timetable Matrix (MON..FRI x HOUR 1..HOUR 9)
  const timetableDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const timetableHours = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  // Calendar Week Grid (Sun..Sat x 8am..5pm) driven by live real-time date & clock
  const weekStart = _startOfWeekSunday(now);
  weekStart.setDate(weekStart.getDate() + weekOffset * 7);
  const currentHour24 = now.getHours();
  const weekDays = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + idx);
    const shortNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayKey = shortNames[d.getDay()];
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    return {
      dayKey,
      header: _formatCalendarDayHeader(d),
      isToday,
      dateObj: d,
    };
  });
  const startDay = weekDays[0].dateObj;
  const endDay = weekDays[6].dateObj;
  const weekRangeLabel = `${String(startDay.getDate()).padStart(2, '0')} ${CALENDAR_SHORT_MONTHS[startDay.getMonth()]
    } – ${String(endDay.getDate()).padStart(2, '0')} ${CALENDAR_SHORT_MONTHS[endDay.getMonth()]
    } ${endDay.getFullYear()}`;
  const liveClockLabel = `${_formatCalendarDayHeader(now)} ${now.getFullYear()} · ${now.toLocaleTimeString(
    [],
    {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }
  )}`;
  const calendarHours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

  // Hour-wise Class Attendance Matrix (DATE x ASSEMBLY, HOUR 2..HOUR 10)
  const dateHoursMap = new Map<string, Record<number, typeof data.records[number]>>();
  for (const row of data.records) {
    const hr = _periodHourNumber(row.period);
    if (!hr) continue;
    if (!dateHoursMap.has(row.attendance_date)) {
      dateHoursMap.set(row.attendance_date, {});
    }
    dateHoursMap.get(row.attendance_date)![hr] = row;
  }
  const hourWiseDates = Array.from(dateHoursMap.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  const attendanceCols = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  const presentHours = data.present_classes ?? data.attended_classes;
  const actualPct = data.actual_percentage ?? data.overall_percentage;
  const odCorrectedPct = data.od_corrected_percentage ?? data.overall_percentage;
  const actualRisk = getAttendanceRisk(actualPct);
  const odRisk = getAttendanceRisk(odCorrectedPct);

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Class Attendance</h1>
        </div>
      </div>

      <nav className="sp-subnav" aria-label="Attendance Sections">
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'timetable' ? 'active' : ''}`}
          onClick={() => handleSelectSubTab('timetable')}
        >
          Time Table
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'calendar' ? 'active' : ''}`}
          onClick={() => handleSelectSubTab('calendar')}
        >
          Class Timetable Calendar
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'hourwise' ? 'active' : ''}`}
          onClick={() => handleSelectSubTab('hourwise')}
        >
          Class Attendance
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'coursewise' ? 'active' : ''}`}
          onClick={() => handleSelectSubTab('coursewise')}
        >
          Course-wise Attendance
        </button>
      </nav>

      {subTab === 'timetable' && (
        <div className="sp-panel">
          <h2 className="sp-panel-title">Weekly Time Table</h2>
          <div className="table-wrap">
            <table className="sp-table sp-tt-grid-table">
              <thead>
                <tr>
                  <th>DAY</th>
                  {timetableHours.map((hr) => (
                    <th key={hr}>HOUR {hr}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timetableDays.map((day) => {
                  const slots = data.timetable?.[day] || [];
                  const slotByHour = new Map<number, (typeof slots)[number]>();
                  slots.forEach((s, idx) => {
                    const hr = s.hour_number || _periodHourNumber(s.period) || idx + 1;
                    slotByHour.set(hr, s);
                  });
                  return (
                    <tr key={day}>
                      <td className="sp-tt-day-cell">{day.toUpperCase()}</td>
                      {timetableHours.map((hr) => {
                        const slot = slotByHour.get(hr);
                        if (!slot) {
                          return <td key={hr} className="sp-tt-empty-cell" />;
                        }
                        if (slot.subject_code === 'ASM') {
                          return (
                            <td key={hr} className="sp-tt-cell">
                              <span className="sp-tt-asm">Assembly</span>
                            </td>
                          );
                        }
                        return (
                          <td key={hr} className="sp-tt-cell">
                            <div className="sp-tt-code">{slot.subject_code}</div>
                            <div className="sp-tt-name">{slot.subject_name}</div>
                            <div className="sp-tt-room">{slot.room}</div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'calendar' && (
        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <div>
              <h2 className="sp-panel-title">Class Timetable Calendar</h2>
              <p className="sp-page-subtitle">
                {weekRangeLabel} · {liveClockLabel}
              </p>
            </div>
            <div className="sp-day-tabs" role="group" aria-label="Calendar Week Controls">
              <button
                type="button"
                className="sp-day-btn"
                onClick={() => setWeekOffset((w) => w - 1)}
              >
                Prev
              </button>
              <button
                type="button"
                className={`sp-day-btn ${weekOffset === 0 ? 'active' : ''}`}
                onClick={() => setWeekOffset(0)}
              >
                Today
              </button>
              <button
                type="button"
                className="sp-day-btn"
                onClick={() => setWeekOffset((w) => w + 1)}
              >
                Next
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="sp-cal-table">
              <thead>
                <tr>
                  <th className="sp-cal-time-head" />
                  {weekDays.map((col) => (
                    <th
                      key={col.header}
                      className={col.isToday ? 'sp-cal-today-head' : undefined}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calendarHours.map((hr24) => {
                  const isCurrentHour = weekOffset === 0 && hr24 === currentHour24;
                  return (
                    <tr key={hr24}>
                      <td
                        className={`sp-cal-time-col ${isCurrentHour ? 'sp-cal-time-now' : ''}`}
                      >
                        {_formatHourLabel(hr24)}
                      </td>
                      {weekDays.map((col) => {
                        const daySlots = data.timetable?.[col.dayKey] || [];
                        const matches = daySlots.filter((s) => _slotCalendarHour(s) === hr24);
                        const isNowCell = col.isToday && hr24 === currentHour24;
                        return (
                          <td
                            key={`${hr24}-${col.dayKey}`}
                            className={
                              isNowCell
                                ? 'sp-cal-now-cell'
                                : col.isToday
                                  ? 'sp-cal-today-cell'
                                  : undefined
                            }
                          >
                            {matches.map((match) => (
                              <div
                                key={`${match.period}-${match.subject_code}`}
                                className="sp-cal-event"
                              >
                                <div className="sp-cal-event-time">{match.time_slot}</div>
                                <div className="sp-cal-event-name">
                                  {match.subject_code === 'ASM'
                                    ? 'Assembly'
                                    : `${match.subject_code} ${match.subject_name}`}
                                </div>
                                {match.room && match.room !== '-' && (
                                  <div className="sp-cal-event-room">{match.room}</div>
                                )}
                              </div>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'hourwise' && (
        <div className="sp-section-stack">
          <div className="sp-panel">
            <div className="sp-panel-head-row">
              <h2 className="sp-panel-title">Class Attendance</h2>
              <div className="sp-filter-inline">
                <label htmlFor="att-term-hourwise">Academic Term</label>
                <select
                  id="att-term-hourwise"
                  className="plain-input sp-select-compact"
                  value={selectedTerm}
                  onChange={(e) => {
                    setSelectedTerm(e.target.value);
                    setRequestedTerm(e.target.value);
                  }}
                >
                  {terms.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="sp-att-summary-strip">
              <div className="sp-att-stat-box">
                <span>Total Hours</span>
                <strong>{data.total_classes.toFixed(2)} hrs</strong>
              </div>
              <div className="sp-att-stat-box">
                <span>Present Hours</span>
                <strong>{presentHours.toFixed(2)} hrs</strong>
              </div>
              <div className="sp-att-stat-box">
                <span>Actual</span>
                <strong className={`sp-att-${actualRisk.tone}`}>
                  {actualPct.toFixed(2)} %
                </strong>
              </div>
              <div className="sp-att-stat-box">
                <span>OD Corrected</span>
                <strong className={`sp-att-${odRisk.tone}`}>
                  {odCorrectedPct.toFixed(2)} %
                </strong>
              </div>
              <div className="sp-att-stat-box">
                <span>Unattended/Absent Hours</span>
                <strong>{data.absent_classes.toFixed(2)} hrs</strong>
              </div>
            </div>

            <div className="table-wrap">
              <table className="sp-table sp-att-matrix-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    {attendanceCols.map((hr) => (
                      <th key={hr}>{hr === 1 ? 'ASSEMBLY' : `HOUR ${hr}`}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hourWiseDates.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="sp-empty-cell">
                        No hour-wise attendance records available.
                      </td>
                    </tr>
                  ) : (
                    hourWiseDates.map(([attDate, hourMap]) => (
                      <tr key={attDate}>
                        <td className="sp-num sp-time-col">{_formatDateDDMMYYYY(attDate)}</td>
                        {attendanceCols.map((hr) => {
                          const cell = hourMap[hr];
                          if (!cell) {
                            return (
                              <td key={hr} className="sp-hour-empty">
                                -
                              </td>
                            );
                          }
                          const { mark, tone } = _attendanceMarkAndTone(cell.status);
                          return (
                            <td
                              key={hr}
                              title={`${cell.subject_code} — ${cell.subject_name} (${cell.marked_by})`}
                              className={`sp-num sp-status ${tone}`}
                            >
                              {mark}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="sp-att-legend" aria-label="Attendance Marking Key">
              <span className="sp-att-legend-item">
                <span className="sp-status ok">P</span> Present
              </span>
              <span className="sp-att-legend-item">
                <span className="sp-status warn">O</span> On Duty (OD)
              </span>
              <span className="sp-att-legend-item">
                <span className="sp-status info">M</span> Medical
              </span>
              <span className="sp-att-legend-item">
                <span className="sp-status bad">U</span> Unattended / Absent
              </span>
            </div>
          </div>
        </div>
      )}

      {subTab === 'coursewise' && (
        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <h2 className="sp-panel-title">Course-wise Attendance</h2>
            <div className="sp-filter-inline">
              <label htmlFor="att-term-coursewise">Academic Term</label>
              <select
                id="att-term-coursewise"
                className="plain-input sp-select-compact"
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value)}
              >
                {terms.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table className="sp-table sp-course-table">
              <thead>
                <tr>
                  <th>SUBJECT CODE</th>
                  <th>SUBJECT NAME</th>
                  <th>TOTAL HOURS</th>
                  <th>PRESENT HOURS</th>
                  <th>ABSENT HOURS</th>
                  <th>PRESENT %</th>
                  <th>OD HOURS</th>
                  <th>OD CORRECTED %</th>
                </tr>
              </thead>
              <tbody>
                {data.subject_summary.map((subj) => {
                  const presentHrs = subj.present_classes ?? subj.attended_classes;
                  const presentPct = subj.present_percentage ?? subj.percentage;
                  const risk = getAttendanceRisk(subj.percentage);
                  return (
                    <tr key={subj.subject_code}>
                      <td className="sp-mono">{subj.subject_code}</td>
                      <td>{subj.subject_name}</td>
                      <td className="sp-num">{subj.total_classes.toFixed(2)}</td>
                      <td className="sp-num">{presentHrs.toFixed(2)}</td>
                      <td className="sp-num">{subj.absent_classes.toFixed(2)}</td>
                      <td className="sp-num">{presentPct.toFixed(2)}</td>
                      <td className="sp-num">{subj.od_classes.toFixed(2)}</td>
                      <td className={`sp-num sp-att-${risk.tone}`}>
                        <strong>{subj.percentage.toFixed(2)}</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

type ExamSubTab =
  | 'internal_seating'
  | 'internal_marks'
  | 'exam_result'
  | 'hall_ticket'
  | 'practical_mark'
  | 'cgpa_sgpa';

function _formatSemesterOption(sem: number): string {
  return `${sem % 2 === 0 ? 'Even Sem' : 'Odd Sem'} (Sem ${sem})`;
}

function _escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _formatExamSession(sessionTime: string): string {
  const upper = (sessionTime || '').trim().toUpperCase();
  if (upper === 'AN' || upper.includes('PM')) {
    return 'AN';
  }
  return 'FN';
}

function _buildHallTicketHtml(ht: HallTicketDetails, origin: string): string {
  const logoSrc = `${origin}/college-logo.png`;
  const photoBlock = ht.photo_url
    ? `<img src="${_escapeHtml(ht.photo_url)}" alt="${_escapeHtml(ht.student_name)}" class="photo-img" />`
    : `<div class="photo-placeholder">Candidate Photo<br/><span>(Affix Stamp Size)</span></div>`;

  const rowsHtml = ht.exams
    .map(
      (ex) => `
      <tr>
        <td>${_escapeHtml(ex.exam_date)}<div class="sub">${_escapeHtml(_formatExamSession(ex.session_time))}</div></td>
        <td class="mono">${_escapeHtml(ex.subject_code)}</td>
        <td>${_escapeHtml(ex.subject_name)}</td>
        <td>${_escapeHtml(ex.venue)}</td>
        <td class="mono seat-col"><strong>${_escapeHtml(ex.seat_no)}</strong></td>
        <td class="sign-box"></td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Hall Ticket - ${_escapeHtml(ht.reg_no)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 12mm 0; background: #e5e7eb; }
  .sheet { width: 210mm; min-height: 297mm; max-width: 100%; margin: 0 auto; background: #ffffff; border: 1.5px solid #1b365d; padding: 14mm 15mm; box-sizing: border-box; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12); }
  .banner { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #1b365d; padding-bottom: 12px; margin-bottom: 16px; }
  .banner img { width: 64px; height: 64px; object-fit: contain; }
  .banner-text h1 { margin: 0; font-size: 19px; color: #1b365d; letter-spacing: 0.03em; text-transform: uppercase; }
  .banner-text p { margin: 3px 0 0; font-size: 13px; font-weight: 600; color: #374151; }
  .profile-row { display: flex; justify-content: space-between; gap: 18px; margin-bottom: 16px; align-items: flex-start; }
  .kv-table { flex: 1; border-collapse: collapse; font-size: 13px; }
  .kv-table td { padding: 4px 8px 4px 0; vertical-align: top; }
  .kv-k { color: #4b5563; width: 135px; font-weight: 500; }
  .kv-v { font-weight: 600; color: #111827; }
  .photo-frame { width: 110px; height: 130px; border: 1px solid #9ca3af; display: flex; align-items: center; justify-content: center; text-align: center; background: #f9fafb; flex-shrink: 0; overflow: hidden; }
  .photo-img { width: 100%; height: 100%; object-fit: cover; }
  .photo-placeholder { font-size: 11px; color: #6b7280; padding: 6px; line-height: 1.35; }
  table.exam-table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
  table.exam-table th, table.exam-table td { border: 1px solid #cbd5e1; padding: 8px 9px; text-align: left; }
  table.exam-table th { background: #f1f5f9; color: #1b365d; font-size: 11.5px; text-transform: uppercase; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .seat-col { white-space: nowrap; text-align: center !important; min-width: 72px; }
  .sub { font-size: 11px; color: #4b5563; font-weight: 600; margin-top: 2px; }
  .sign-box { width: 120px; height: 28px; }
  .sigs { display: flex; justify-content: space-between; margin-top: auto; padding-top: 40px; font-size: 12.5px; font-weight: 600; color: #1f2937; }
  .sig-col { text-align: center; min-width: 190px; border-top: 1px solid #6b7280; padding-top: 6px; }
  @media print { body { margin: 0; padding: 0; background: #ffffff; } .sheet { width: 100%; min-height: 273mm; box-shadow: none; border: 1.5px solid #1b365d; page-break-after: avoid; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="banner">
      <img src="${_escapeHtml(logoSrc)}" alt="College Crest" />
      <div class="banner-text">
        <h1>${_escapeHtml(BRAND_CONFIG.institutionName)} College of ${_escapeHtml(BRAND_CONFIG.institutionSubtitle)}</h1>
        <p>UNIVERSITY EXAMINATION HALL TICKET · ${_escapeHtml(ht.exam_session)}</p>
      </div>
    </div>
    <div class="profile-row">
      <table class="kv-table">
        <tr><td class="kv-k">Student Name</td><td>:</td><td class="kv-v">${_escapeHtml(ht.student_name)}</td></tr>
        <tr><td class="kv-k">Register Number</td><td>:</td><td class="kv-v mono">${_escapeHtml(ht.reg_no)}</td></tr>
        <tr><td class="kv-k">Programme</td><td>:</td><td class="kv-v">${_escapeHtml(ht.programme)}</td></tr>
        <tr><td class="kv-k">Department</td><td>:</td><td class="kv-v">${_escapeHtml(ht.department)}</td></tr>
        <tr><td class="kv-k">Semester</td><td>:</td><td class="kv-v">Semester ${ht.semester}</td></tr>
        <tr><td class="kv-k">Attendance</td><td>:</td><td class="kv-v">${_escapeHtml(ht.attendance_percentage)}</td></tr>
      </table>
      <div class="photo-frame">${photoBlock}</div>
    </div>
    <table class="exam-table">
      <thead>
        <tr>
          <th>Date of Exam</th>
          <th>Course Code</th>
          <th>Subject</th>
          <th>Venue</th>
          <th class="seat-col">Seat</th>
          <th>Invigilator Sign</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="sigs">
      <div class="sig-col">Signature of the Candidate</div>
      <div class="sig-col">Controller of Examinations</div>
    </div>
  </div>
</body>
</html>`;
}

function ExamResultSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentExamResultsData | null>(null);
  const [subTab, setSubTab] = useState<ExamSubTab>(() => {
    const saved = sessionStorage.getItem('bethlehem_student_exam_subtab');
    return saved === 'internal_seating' ||
      saved === 'internal_marks' ||
      saved === 'exam_result' ||
      saved === 'hall_ticket' ||
      saved === 'practical_mark' ||
      saved === 'cgpa_sgpa'
      ? saved
      : 'exam_result';
  });
  const [selectedSemester, setSelectedSemester] = useState<string>('ALL');
  const [internalSemester, setInternalSemester] = useState<number | undefined>(undefined);
  const [practicalSemester, setPracticalSemester] = useState<number | undefined>(undefined);
  const [showHallTicketPreview, setShowHallTicketPreview] = useState(false);
  const [expandedLabKey, setExpandedLabKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownloadHallTicket = (ht: HallTicketDetails) => {
    const html = _buildHallTicketHtml(ht, window.location.origin);
    const printWin = window.open('', '_blank', 'width=940,height=780');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus();
      window.setTimeout(() => {
        printWin.print();
      }, 250);
      return;
    }
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `HallTicket_${ht.reg_no}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSelectExamSubTab = (next: ExamSubTab) => {
    sessionStorage.setItem('bethlehem_student_exam_subtab', next);
    setSubTab(next);
  };

  useEffect(() => {
    let active = true;
    const semParam = selectedSemester === 'ALL' ? undefined : Number(selectedSemester);
    const loadResults = () => {
      studentApi
        .getExamResults(token, semParam, internalSemester, practicalSemester)
        .then((res) => {
          if (!active) return;
          setError(null);
          setData(res);
          if (internalSemester === undefined && res.current_semester) {
            setInternalSemester(res.current_semester);
          }
          if (practicalSemester === undefined && res.current_semester) {
            setPracticalSemester(res.current_semester);
          }
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof ApiError ? err.message : 'Unable to load exam results.');
        });
    };

    loadResults();
    const timerId = window.setInterval(loadResults, 20000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadResults();
    };
    window.addEventListener('focus', loadResults);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timerId);
      window.removeEventListener('focus', loadResults);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, subTab, selectedSemester, internalSemester, practicalSemester]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <PortalLoadingCard label="Loading examination results..." />;

  const seatingRows = data.internal_seating || [];
  const internalMarks = data.internal_marks || [];
  const internalSemOptions = data.internal_semesters?.length
    ? data.internal_semesters
    : data.available_semesters;
  const activeInternalSem = internalSemester ?? data.current_semester ?? internalSemOptions[0] ?? 4;
  const practicalSemOptions = data.practical_semesters?.length
    ? data.practical_semesters
    : data.available_semesters;
  const activePracticalSem = practicalSemester ?? data.current_semester ?? practicalSemOptions[0] ?? 4;
  const hallTicket = data.hall_ticket;
  const practicalMarks = data.practical_marks || [];

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Exam Result</h1>
        </div>

        {subTab === 'exam_result' && (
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
                  {_formatSemesterOption(sem)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <nav className="sp-subnav" aria-label="Examination Sections">
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'internal_seating' ? 'active' : ''}`}
          onClick={() => handleSelectExamSubTab('internal_seating')}
        >
          Internal Seating
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'internal_marks' ? 'active' : ''}`}
          onClick={() => handleSelectExamSubTab('internal_marks')}
        >
          Internal Marks
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'exam_result' ? 'active' : ''}`}
          onClick={() => handleSelectExamSubTab('exam_result')}
        >
          Exam Result
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'hall_ticket' ? 'active' : ''}`}
          onClick={() => handleSelectExamSubTab('hall_ticket')}
        >
          Hall Ticket
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'practical_mark' ? 'active' : ''}`}
          onClick={() => handleSelectExamSubTab('practical_mark')}
        >
          Practical Mark
        </button>
        <button
          type="button"
          className={`sp-subnav-btn ${subTab === 'cgpa_sgpa' ? 'active' : ''}`}
          onClick={() => handleSelectExamSubTab('cgpa_sgpa')}
        >
          CGPA &amp; SGPA
        </button>
      </nav>

      {subTab === 'internal_seating' && (
        <div className="sp-panel">
          <h2 className="sp-panel-title">Internal Assessment Seating Arrangement</h2>
          <div className="table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Exam Date</th>
                  <th>Session</th>
                  <th>Subject Code</th>
                  <th>Subject Name</th>
                  <th>Exam Hall</th>
                  <th>Seat No</th>
                </tr>
              </thead>
              <tbody>
                {seatingRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="sp-empty-cell">
                      Internal exam seating has not been published yet.
                    </td>
                  </tr>
                ) : (
                  seatingRows.map((row) => (
                    <tr key={`${row.exam_date}-${row.subject_code}`}>
                      <td className="sp-num">{row.exam_date}</td>
                      <td className="sp-num">{row.session_time}</td>
                      <td className="sp-mono">{row.subject_code}</td>
                      <td>{row.subject_name}</td>
                      <td>{row.hall}</td>
                      <td className="sp-mono">
                        <strong>{row.seat_no}</strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'internal_marks' && (
        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <div>
              <h2 className="sp-panel-title">Internal Assessment Marks</h2>
              <p className="sp-page-subtitle">
                {activeInternalSem === (data.current_semester ?? 4)
                  ? `Current Semester (Semester ${activeInternalSem}) — updated by faculty`
                  : `Semester ${activeInternalSem} (Archived Read-Only)`}
              </p>
            </div>
            <div className="sp-filter-inline">
              <label htmlFor="internal-sem-select">Semester</label>
              <select
                id="internal-sem-select"
                className="plain-input sp-select-compact"
                value={activeInternalSem}
                onChange={(e) => setInternalSemester(Number(e.target.value))}
              >
                {internalSemOptions.map((sem) => (
                  <option key={sem} value={sem}>
                    {_formatSemesterOption(sem)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Subject</th>
                  <th>Internal</th>
                  <th>Marks</th>
                </tr>
              </thead>
              <tbody>
                {internalMarks.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="sp-empty-cell">
                      No internal marks updated yet for Semester {activeInternalSem}.
                    </td>
                  </tr>
                ) : (
                  internalMarks.map((row) => (
                    <tr key={`int-${row.semester}-${row.assessment_name}-${row.subject_code}`}>
                      <td className="sp-mono">{row.subject_code}</td>
                      <td>{row.subject_name}</td>
                      <td>{row.assessment_name}</td>
                      <td className="sp-num">
                        <strong>
                          {row.marks_obtained} / {row.max_marks}
                        </strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'exam_result' && (
        <div className="sp-panel">
          <div className="table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Sem</th>
                  <th>Exam Type</th>
                  <th>Code</th>
                  <th>Subject</th>
                  <th>Credits</th>
                  <th>Grade</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((r) => {
                  const isArrear = r.result_status.toUpperCase() !== 'PASS';
                  return (
                    <tr key={r.id} className={isArrear ? 'sp-arrear-row' : undefined}>
                      <td>Sem {r.semester}</td>
                      <td>{r.exam_type}</td>
                      <td className="sp-mono">{r.subject_code}</td>
                      <td>{r.subject_name}</td>
                      <td className="sp-num">{r.credits}</td>
                      <td className="sp-num">
                        <span
                          className={`sp-grade-circle ${isArrear ? 'fail' : 'pass'}`}
                          title={r.result_status}
                        >
                          {r.grade}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'hall_ticket' && (
        <div className="sp-section-stack">
          <div className="sp-panel">
            <h2 className="sp-panel-title">University Examination Hall Ticket</h2>
            {!hallTicket ? (
              <p className="muted-copy">Hall ticket details are not available yet.</p>
            ) : (
              <div className="sp-inline-kv-list">
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Student Name</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">{hallTicket.student_name}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Register Number</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v sp-mono">{hallTicket.reg_no}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Programme</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">{hallTicket.programme}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Department</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">{hallTicket.department}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Semester</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">Semester {hallTicket.semester}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Exam Session</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">{hallTicket.exam_session}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Attendance</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">{hallTicket.attendance_percentage}</span>
                </div>
                <div className="sp-inline-kv-row">
                  <span className="sp-inline-k">Eligibility</span>
                  <span className="sp-inline-sep">:</span>
                  <span className="sp-inline-v">
                    <StatusText value={hallTicket.eligible ? 'Eligible' : 'Low Attendance'} /> —{' '}
                    {hallTicket.status_label}
                  </span>
                </div>
              </div>
            )}
          </div>

          {hallTicket && hallTicket.exams.length > 0 && (
            <div className="sp-panel">
              <div className="sp-panel-head-row">
                <h2 className="sp-panel-title">Registered Theory Examinations</h2>
                <div className="sp-ht-actions">
                  <button
                    type="button"
                    className="sp-day-btn sp-ht-action-btn"
                    onClick={() => setShowHallTicketPreview(true)}
                  >
                    <Eye size={14} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    className="btn-admin-dark sp-btn sp-ht-action-btn"
                    onClick={() => handleDownloadHallTicket(hallTicket)}
                  >
                    <Download size={14} />
                    <span>Download Hall Ticket</span>
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Exam Date</th>
                      <th>Session</th>
                      <th>Course Code</th>
                      <th>Subject</th>
                      <th>Venue</th>
                      <th className="sp-ht-seat-col">Seat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hallTicket.exams.map((ex) => (
                      <tr key={`ht-${ex.exam_date}-${ex.subject_code}`}>
                        <td className="sp-num">{ex.exam_date}</td>
                        <td className="sp-num">{_formatExamSession(ex.session_time)}</td>
                        <td className="sp-mono">{ex.subject_code}</td>
                        <td>{ex.subject_name}</td>
                        <td>{ex.venue}</td>
                        <td className="sp-mono sp-ht-seat-col">
                          <strong>{ex.seat_no}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {showHallTicketPreview && hallTicket && (
            <div
              className="sp-modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="sp-ht-preview-title"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowHallTicketPreview(false);
              }}
            >
              <div className="sp-modal-box sp-ht-modal-box">
                <div className="sp-modal-header">
                  <div className="sp-modal-title-wrap">
                    <h2 id="sp-ht-preview-title">Hall Ticket Preview</h2>
                  </div>
                  <button
                    type="button"
                    className="sp-drawer-close"
                    onClick={() => setShowHallTicketPreview(false)}
                    aria-label="Close hall ticket preview"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="sp-modal-body">
                  <div className="sp-ht-sheet">
                    <div className="sp-ht-banner">
                      <img src="/college-logo.png" alt="College Crest" className="sp-ht-logo" />
                      <div>
                        <div className="sp-ht-clg-name">
                          {BRAND_CONFIG.institutionName} College of {BRAND_CONFIG.institutionSubtitle}
                        </div>
                        <div className="sp-ht-session">
                          University Examination Hall Ticket · {hallTicket.exam_session}
                        </div>
                      </div>
                    </div>

                    <div className="sp-ht-profile-row">
                      <div className="sp-inline-kv-list sp-ht-kv">
                        <div className="sp-inline-kv-row">
                          <span className="sp-inline-k">Student Name</span>
                          <span className="sp-inline-sep">:</span>
                          <span className="sp-inline-v">{hallTicket.student_name}</span>
                        </div>
                        <div className="sp-inline-kv-row">
                          <span className="sp-inline-k">Register Number</span>
                          <span className="sp-inline-sep">:</span>
                          <span className="sp-inline-v sp-mono">{hallTicket.reg_no}</span>
                        </div>
                        <div className="sp-inline-kv-row">
                          <span className="sp-inline-k">Programme</span>
                          <span className="sp-inline-sep">:</span>
                          <span className="sp-inline-v">{hallTicket.programme}</span>
                        </div>
                        <div className="sp-inline-kv-row">
                          <span className="sp-inline-k">Department</span>
                          <span className="sp-inline-sep">:</span>
                          <span className="sp-inline-v">{hallTicket.department}</span>
                        </div>
                        <div className="sp-inline-kv-row">
                          <span className="sp-inline-k">Semester</span>
                          <span className="sp-inline-sep">:</span>
                          <span className="sp-inline-v">Semester {hallTicket.semester}</span>
                        </div>
                      </div>

                      <StudentPhotoSquare
                        photoUrl={hallTicket.photo_url}
                        studentName={hallTicket.student_name}
                      />
                    </div>

                    <div className="table-wrap">
                      <table className="sp-table sp-ht-preview-table">
                        <thead>
                          <tr>
                            <th>Date of Exam</th>
                            <th>Course Code</th>
                            <th>Subject</th>
                            <th>Venue</th>
                            <th className="sp-ht-seat-col">Seat</th>
                            <th>Invigilator Sign</th>
                          </tr>
                        </thead>
                        <tbody>
                          {hallTicket.exams.map((ex) => (
                            <tr key={`prev-${ex.exam_date}-${ex.subject_code}`}>
                              <td className="sp-num">
                                <div>{ex.exam_date}</div>
                                <div className="sp-ht-session-sub">
                                  {_formatExamSession(ex.session_time)}
                                </div>
                              </td>
                              <td className="sp-mono">{ex.subject_code}</td>
                              <td>{ex.subject_name}</td>
                              <td>{ex.venue}</td>
                              <td className="sp-mono sp-ht-seat-col">
                                <strong>{ex.seat_no}</strong>
                              </td>
                              <td className="sp-ht-sign-cell" />
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="sp-ht-signatures">
                      <div className="sp-ht-sig-col">Signature of the Candidate</div>
                      <div className="sp-ht-sig-col">Controller of Examinations</div>
                    </div>
                  </div>
                </div>

                <div className="sp-modal-footer">
                  <button
                    type="button"
                    className="sp-day-btn"
                    onClick={() => setShowHallTicketPreview(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn-admin-dark sp-btn sp-ht-action-btn"
                    onClick={() => handleDownloadHallTicket(hallTicket)}
                  >
                    <Download size={14} />
                    <span>Download / Print Hall Ticket</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'practical_mark' && (
        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <div>
              <h2 className="sp-panel-title">Practical / Laboratory Marks</h2>
              <p className="sp-page-subtitle">
                {_formatSemesterOption(activePracticalSem)}
              </p>
            </div>
            <div className="sp-filter-inline">
              <label htmlFor="practical-sem-select">Semester</label>
              <select
                id="practical-sem-select"
                className="plain-input sp-select-compact"
                value={activePracticalSem}
                onChange={(e) => {
                  setPracticalSemester(Number(e.target.value));
                  setExpandedLabKey(null);
                }}
              >
                {practicalSemOptions.map((sem) => (
                  <option key={sem} value={sem}>
                    {_formatSemesterOption(sem)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Lab Code</th>
                  <th>Practical / Lab Course</th>
                  <th>Record &amp; Viva / 50</th>
                  <th>Lab Exam / 50</th>
                  <th>Practicum (10–15)</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {practicalMarks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="sp-empty-cell">
                      No practical exam marks published for {_formatSemesterOption(activePracticalSem)}.
                    </td>
                  </tr>
                ) : (
                  practicalMarks.map((p) => {
                    const rowKey = `${p.semester}:${p.subject_code}`;
                    const isExpanded = expandedLabKey === rowKey;
                    const pracList = p.practicums || [];
                    const pracLimit = p.practicum_limit ?? pracList.length;
                    const pracScored = p.practicum_scored ?? 0;
                    const pracMax = p.practicum_max ?? pracLimit * 10;
                    return (
                      <React.Fragment key={`prac-${rowKey}`}>
                        <tr>
                          <td className="sp-mono">{p.subject_code}</td>
                          <td>{p.subject_name}</td>
                          <td className="sp-num">{p.record_viva_marks}</td>
                          <td className="sp-num">{p.lab_exam_marks}</td>
                          <td className="sp-num">
                            <div className="sp-ht-actions">
                              <span>
                                <strong>{pracScored}</strong> / {pracMax} ({pracLimit})
                              </span>
                              <button
                                type="button"
                                className="sp-day-btn"
                                onClick={() =>
                                  setExpandedLabKey((prev) => (prev === rowKey ? null : rowKey))
                                }
                              >
                                {isExpanded ? 'Hide Practicums' : 'View Practicums'}
                              </button>
                            </div>
                          </td>
                          <td className="sp-num">
                            <strong>
                              {p.total_marks} / {p.max_marks}
                            </strong>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={6} style={{ background: '#f8fafc', padding: '12px 16px' }}>
                              <div style={{ marginBottom: 8, fontWeight: 600, fontSize: 12.5 }}>
                                {p.subject_code} — Individual Practicum Marks ({pracLimit} Practicums)
                              </div>
                              <div className="table-wrap">
                                <table className="sp-table">
                                  <thead>
                                    <tr>
                                      <th>Practicum #</th>
                                      <th>Experiment / Practicum Title</th>
                                      <th>Marks</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {pracList.map((pr) => (
                                      <tr key={`${rowKey}-p-${pr.practicum_number}`}>
                                        <td className="sp-mono">#{pr.practicum_number}</td>
                                        <td>{pr.practicum_title}</td>
                                        <td className="sp-num">
                                          <strong>
                                            {pr.marks_obtained} / {pr.max_marks}
                                          </strong>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'cgpa_sgpa' && (() => {
        const gpaHistory = data.semester_gpa_history || [];
        const latestSgpa = data.latest_sgpa ?? data.sgpa;
        const latestSemLabel = data.latest_sgpa_semester
          ? _formatSemesterOption(data.latest_sgpa_semester)
          : 'Latest Semester';
        const totalCreditsAll = data.total_credits_all ?? data.total_credits;
        const totalArrearsAll = data.total_arrears_all ?? data.failed_count;
        return (
          <div className="sp-section-stack">
            <div className="sp-panel">
              <div className="sp-panel-head-row">
                <div>
                  <h2 className="sp-panel-title">Academic Performance Summary</h2>
                  <p className="sp-page-subtitle">
                    Actual CGPA, latest published SGPA, and automatic semester progression from
                    Semester 1 onward.
                  </p>
                </div>
              </div>

              <div className="sp-att-summary-strip">
                <div className="sp-att-stat-box">
                  <span>Actual CGPA</span>
                  <strong>{data.cgpa.toFixed(2)}</strong>
                </div>
                <div className="sp-att-stat-box">
                  <span>Last SGPA ({latestSemLabel})</span>
                  <strong>{latestSgpa.toFixed(2)}</strong>
                </div>
                <div className="sp-att-stat-box">
                  <span>Total Credits Earned</span>
                  <strong>{totalCreditsAll}</strong>
                </div>
                <div className="sp-att-stat-box">
                  <span>Active Arrears</span>
                  <strong className="sp-arrear-value">{totalArrearsAll}</strong>
                </div>
              </div>

              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Semester</th>
                      <th>Credits Earned</th>
                      <th>Passed Subjects</th>
                      <th>Arrears</th>
                      <th>SGPA</th>
                      <th>Cumulative CGPA</th>
                      <th>Result Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gpaHistory.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="sp-empty-cell">
                          No semester GPA records published yet.
                        </td>
                      </tr>
                    ) : (
                      gpaHistory.map((row) => (
                        <tr
                          key={`gpa-sem-${row.semester}`}
                          className={row.arrears_count > 0 ? 'sp-arrear-row' : undefined}
                        >
                          <td>
                            <strong>{row.term_label}</strong>
                          </td>
                          <td className="sp-num">{row.published ? row.credits : '-'}</td>
                          <td className="sp-num">{row.published ? row.passed_count : '-'}</td>
                          <td className="sp-num">
                            {row.published ? (
                              <span className={row.arrears_count > 0 ? 'sp-arrear-text' : undefined}>
                                {row.arrears_count}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="sp-num">
                            <strong>{row.published ? row.sgpa.toFixed(2) : '-'}</strong>
                          </td>
                          <td className="sp-num">
                            <strong>{row.published ? row.cumulative_cgpa.toFixed(2) : '-'}</strong>
                          </td>
                          <td>
                            <StatusText value={row.published ? 'Published' : 'Awaiting Result'} />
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
      })()}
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
              className="plain-input sp-input"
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
              className="plain-input sp-input"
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
              className="plain-input sp-input"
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
            <button type="submit" className="btn-admin-dark sp-btn" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Leave Application'}
            </button>
          </div>
        </form>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Leave Application History</h2>
        {loading ? (
          <PortalLoadingCard label="Loading leave applications..." compact />
        ) : (
          <div className="table-wrap">
            <table className="sp-table">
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
                      <td className="sp-num">{item.from_date}</td>
                      <td className="sp-num">{item.to_date}</td>
                      <td>{item.reason}</td>
                      <td>
                        <StatusText value={item.status} />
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

function _twoDigitsToWords(n: number): string {
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  if (n < 20) return ones[n] || '';
  return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
}

function _numberToIndianWords(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;
  if (crore) parts.push(`${_numberToIndianWords(crore).replace(/^Rupees | Only$/g, '')} Crore`);
  if (lakh) parts.push(`${_twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${_twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${_twoDigitsToWords(hundred)} Hundred`);
  if (rest) parts.push(`${parts.length ? 'and ' : ''}${_twoDigitsToWords(rest)}`);
  return `Rupees ${parts.join(' ')} Only`;
}

function _buildFeeReceiptHtml(
  tx: StudentFeesData['fee_transactions'][number],
  student: { name: string; regNo: string; department: string },
  origin: string
): string {
  const logoSrc = `${origin}/college-logo.png`;
  const amountFormatted = `${tx.amount_inr.toLocaleString('en-IN')}.00`;
  const amountWords = _numberToIndianWords(tx.amount_inr);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Fee Receipt - ${_escapeHtml(tx.receipt_no)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 12mm 0; background: #e5e7eb; }
  .sheet { width: 210mm; min-height: 297mm; max-width: 100%; margin: 0 auto; background: #ffffff; border: 1px solid #94a3b8; padding: 14mm 16mm; box-sizing: border-box; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1); page-break-inside: avoid; }
  .header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1b365d; padding-bottom: 12px; }
  .header img { width: 58px; height: 58px; object-fit: contain; flex-shrink: 0; }
  .header-text { flex: 1; text-align: center; padding-right: 58px; }
  .header-text h1 { margin: 0; font-size: 18px; font-weight: 700; color: #1b365d; text-transform: uppercase; letter-spacing: 0.03em; }
  .header-text p { margin: 3px 0 0; font-size: 11.5px; color: #475569; font-weight: 500; }
  .title-band { text-align: center; font-size: 13px; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: #1b365d; background: #f8fafc; border-bottom: 1px solid #cbd5e1; padding: 7px 10px; margin-bottom: 18px; }
  table.grid-info { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 20px; }
  table.grid-info td { border: 1px solid #cbd5e1; padding: 8px 10px; vertical-align: middle; }
  .lbl { width: 17%; background: #f8fafc; color: #475563; font-weight: 600; font-size: 12px; }
  .val { width: 33%; color: #0f172a; font-weight: 600; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .paid-txt { color: #15803d; font-weight: 700; text-transform: uppercase; font-size: 12px; }
  table.ledger { width: 100%; border-collapse: collapse; font-size: 13px; }
  table.ledger th, table.ledger td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
  table.ledger th { background: #f1f5f9; color: #1e293b; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; border-top: 1.5px solid #1b365d; border-bottom: 1.5px solid #1b365d; }
  table.ledger th.sno, table.ledger td.sno { width: 54px; text-align: center; }
  table.ledger th.num, table.ledger td.num { width: 165px; text-align: right; font-variant-numeric: tabular-nums; }
  .item-row td { height: 42px; vertical-align: middle; }
  .words-row td { background: #ffffff; font-size: 12.5px; color: #334155; }
  .net-row td { background: #f8fafc; font-weight: 700; color: #1b365d; font-size: 13.5px; }
  .footer-note { margin-top: auto; border-top: 1px dashed #cbd5e1; padding-top: 10px; display: flex; justify-content: space-between; font-size: 11.5px; color: #64748b; }
  @media print { body { margin: 0; padding: 0; background: #ffffff; } .sheet { box-shadow: none; width: 100%; min-height: 271mm; border: 1px solid #94a3b8; page-break-after: avoid; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <img src="${_escapeHtml(logoSrc)}" alt="College Crest" />
      <div class="header-text">
        <h1>${_escapeHtml(BRAND_CONFIG.institutionName)} College of ${_escapeHtml(BRAND_CONFIG.institutionSubtitle)}</h1>
        <p>Office of Accounts &amp; Finance · Institutional Fee Ledger</p>
      </div>
    </div>
    <div class="title-band">Fee Payment Receipt</div>
    <table class="grid-info">
      <tr>
        <td class="lbl">Receipt No.</td>
        <td class="val mono">${_escapeHtml(tx.receipt_no)}</td>
        <td class="lbl">Date &amp; Time</td>
        <td class="val">${_escapeHtml(tx.date_time)}</td>
      </tr>
      <tr>
        <td class="lbl">Student Name</td>
        <td class="val">${_escapeHtml(student.name)}</td>
        <td class="lbl">Register No.</td>
        <td class="val mono">${_escapeHtml(student.regNo)}</td>
      </tr>
      <tr>
        <td class="lbl">Department</td>
        <td class="val">${_escapeHtml(student.department)}</td>
        <td class="lbl">Payment Status</td>
        <td class="val paid-txt">${_escapeHtml(tx.status)}</td>
      </tr>
    </table>
    <table class="ledger">
      <thead>
        <tr>
          <th class="sno">S.No.</th>
          <th>Fee Particulars</th>
          <th class="num">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr class="item-row">
          <td class="sno">1</td>
          <td>${_escapeHtml(tx.title)}</td>
          <td class="num">₹${amountFormatted}</td>
        </tr>
        <tr class="words-row">
          <td colspan="3"><strong>Amount in Words:</strong> ${_escapeHtml(amountWords)}</td>
        </tr>
        <tr class="net-row">
          <td colspan="2">Total Amount Paid</td>
          <td class="num">₹${amountFormatted}</td>
        </tr>
      </tbody>
    </table>
    <div class="footer-note">
      <span>Computer-generated official receipt. Verified against institutional fee records.</span>
      <span class="mono">Ref: ${_escapeHtml(tx.receipt_no)}</span>
    </div>
  </div>
</body>
</html>`;
}

function _loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function FeesSection({ token }: { token: string }) {
  const { session } = useAuth();
  const [data, setData] = useState<StudentFeesData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feesView, setFeesView] = useState<'ledger' | 'pay'>('ledger');
  const [previewTx, setPreviewTx] = useState<StudentFeesData['fee_transactions'][number] | null>(
    null
  );

  // Pay Fees page state
  const [checkRegNo, setCheckRegNo] = useState('');
  const [checkDob, setCheckDob] = useState('');
  const [checkName, setCheckName] = useState('');
  const [verifyingIdentity, setVerifyingIdentity] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedData, setVerifiedData] = useState<FeeVerifyPayableResponse | null>(null);
  const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});
  const [payerPhone, setPayerPhone] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<{
    order: RazorpayCreateOrderResponse;
    items: Array<{ fee_id: number; amount_inr: number }>;
  } | null>(null);
  const [checkoutMethod, setCheckoutMethod] = useState<'UPI / QR' | 'Debit / Credit Card' | 'NetBanking'>(
    'UPI / QR'
  );
  const [completingPayment, setCompletingPayment] = useState(false);
  const [paymentReceiptResult, setPaymentReceiptResult] =
    useState<RazorpayVerifyPaymentResponse | null>(null);

  const loadFees = useCallback(() => {
    studentApi
      .getFees(token)
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load fees details.'));
  }, [token]);

  useEffect(() => {
    loadFees();
  }, [loadFees]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <PortalLoadingCard label="Loading fee ledger..." />;

  const paidTransactions = (data.fee_transactions || []).filter(
    (tx) => tx.status.toLowerCase() === 'paid' && tx.receipt_no !== '—'
  );
  const studentMeta = {
    name: session?.user.full_name || 'Student',
    regNo: session?.user.student_profile?.reg_no || 'N/A',
    department: session?.user.student_profile?.department || 'Engineering',
  };

  const handleDownloadReceipt = (tx: StudentFeesData['fee_transactions'][number]) => {
    const html = _buildFeeReceiptHtml(tx, studentMeta, window.location.origin);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeNo = (tx.receipt_no || 'receipt').replace(/[^a-zA-Z0-9_-]+/g, '-');
    link.href = url;
    link.download = `FeeReceipt_${safeNo}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openPayPage = () => {
    setVerifyError(null);
    setPayError(null);
    setPaymentReceiptResult(null);
    setVerifiedData(null);
    setPayAmounts({});
    setActiveOrder(null);
    setCheckRegNo('');
    setCheckDob('');
    setCheckName('');
    setPayerPhone('');
    setPayerEmail('');
    setFeesView('pay');
  };

  const handleCheckPayable = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setPayError(null);
    setPaymentReceiptResult(null);
    setVerifyingIdentity(true);
    try {
      const res = await studentApi.verifyPayableFees(token, {
        reg_no: checkRegNo,
        date_of_birth: checkDob,
        full_name: checkName,
      });
      setVerifiedData(res);
      const initialAmounts: Record<number, string> = {};
      for (const item of res.payable_items) {
        initialAmounts[item.fee_id] = '';
      }
      setPayAmounts(initialAmounts);
    } catch (err) {
      setVerifiedData(null);
      setVerifyError(
        err instanceof ApiError
          ? err.message
          : 'Unable to verify Roll Number, Date of Birth, and Name.'
      );
    } finally {
      setVerifyingIdentity(false);
    }
  };

  const enteredItems = (verifiedData?.payable_items || [])
    .map((item) => {
      const parsed = Number.parseInt((payAmounts[item.fee_id] || '').trim(), 10);
      return {
        item,
        amount: Number.isNaN(parsed) ? 0 : parsed,
      };
    })
    .filter((entry) => entry.amount > 0);

  const hasOverLimit = enteredItems.some((entry) => entry.amount > entry.item.due_amount_inr);
  const totalPayingNow = enteredItems.reduce((sum, entry) => sum + entry.amount, 0);
  const phoneDigits = payerPhone.replace(/\D/g, '');
  const isPhoneValid = phoneDigits.length >= 10;
  const isEmailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payerEmail.trim());
  const canActivateRazorpay =
    Boolean(verifiedData) &&
    enteredItems.length > 0 &&
    !hasOverLimit &&
    totalPayingNow > 0 &&
    isPhoneValid &&
    isEmailValid &&
    !creatingOrder;

  const finalizeVerifiedPayment = async (
    orderId: string,
    paymentId: string,
    signature: string | undefined,
    itemsPayload: Array<{ fee_id: number; amount_inr: number }>
  ) => {
    setCompletingPayment(true);
    setPayError(null);
    try {
      const verified = await studentApi.verifyRazorpayFeePayment(token, {
        order_id: orderId,
        payment_id: paymentId,
        signature,
        phone: payerPhone.trim(),
        email: payerEmail.trim(),
        items: itemsPayload,
      });
      setActiveOrder(null);
      setPaymentReceiptResult(verified);
      loadFees();
      if (verifiedData) {
        const refreshed = await studentApi.verifyPayableFees(token, {
          reg_no: checkRegNo,
          date_of_birth: checkDob,
          full_name: checkName,
        });
        setVerifiedData(refreshed);
        const resetAmounts: Record<number, string> = {};
        for (const item of refreshed.payable_items) {
          resetAmounts[item.fee_id] = '';
        }
        setPayAmounts(resetAmounts);
      }
    } catch (err) {
      setPayError(
        err instanceof ApiError
          ? err.message
          : 'Razorpay payment verification failed. Fee ledger was not changed.'
      );
    } finally {
      setCompletingPayment(false);
    }
  };

  const handleActivateRazorpay = async () => {
    if (!canActivateRazorpay || !verifiedData) return;
    setPayError(null);
    setCreatingOrder(true);
    const itemsPayload = enteredItems.map((entry) => ({
      fee_id: entry.item.fee_id,
      amount_inr: entry.amount,
    }));
    try {
      const order = await studentApi.createRazorpayFeeOrder(token, {
        reg_no: checkRegNo,
        date_of_birth: checkDob,
        full_name: checkName,
        phone: payerPhone.trim(),
        email: payerEmail.trim(),
        items: itemsPayload,
      });

      if (order.mode === 'LIVE') {
        const loaded = await _loadRazorpayCheckoutScript();
        const RazorpayCtor = (
          window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;
        if (!loaded || !RazorpayCtor) {
          setPayError('Unable to load Razorpay Checkout script. Please try again.');
          return;
        }
        const rzp = new RazorpayCtor({
          key: order.key_id,
          amount: order.amount_paise,
          currency: order.currency,
          name: order.merchant_name,
          description: order.summary_title,
          order_id: order.order_id,
          prefill: {
            name: order.student_name,
            email: order.email,
            contact: order.phone,
          },
          handler: (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            finalizeVerifiedPayment(
              response.razorpay_order_id || order.order_id,
              response.razorpay_payment_id,
              response.razorpay_signature,
              itemsPayload
            );
          },
        });
        rzp.open();
        return;
      }

      setActiveOrder({ order, items: itemsPayload });
    } catch (err) {
      setPayError(
        err instanceof ApiError ? err.message : 'Unable to start Razorpay checkout session.'
      );
    } finally {
      setCreatingOrder(false);
    }
  };

  if (feesView === 'pay') {
    return (
      <div className="sp-section-stack">
        <div className="sp-section-header">
          <div>
            <h1 className="sp-page-title">Online Fee Payment</h1>
            <p className="sp-page-subtitle">
              Verify Roll Number, Date of Birth, and Name to check payable fees and pay via Razorpay.
            </p>
          </div>
          <button type="button" className="sp-day-btn sp-ht-action-btn" onClick={() => setFeesView('ledger')}>
            <ArrowLeft size={14} />
            <span>Back to Fees</span>
          </button>
        </div>

        <div className="sp-panel">
          <h2 className="sp-panel-title">Step 1 · Verify Student Details &amp; Check Payable Fees</h2>
          {verifyError && <div className="form-error">{verifyError}</div>}
          <form className="sp-form-grid" onSubmit={handleCheckPayable}>
            <div className="field-group">
              <label htmlFor="pay-reg-no">Roll / Register Number</label>
              <input
                id="pay-reg-no"
                className="plain-input sp-input"
                placeholder="e.g. BET24CS001"
                value={checkRegNo}
                onChange={(e) => setCheckRegNo(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="pay-dob">Date of Birth</label>
              <input
                id="pay-dob"
                type="date"
                className="plain-input sp-input"
                value={checkDob}
                onChange={(e) => setCheckDob(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="pay-full-name">Actual Student Name</label>
              <input
                id="pay-full-name"
                className="plain-input sp-input"
                placeholder="Enter full name as per student record"
                value={checkName}
                onChange={(e) => setCheckName(e.target.value)}
                required
              />
            </div>

            <div className="field-group sp-pay-verify-btn-wrap">
              <label>&nbsp;</label>
              <button type="submit" className="btn-admin-dark sp-btn" disabled={verifyingIdentity}>
                {verifyingIdentity ? 'Checking...' : 'Check Payable Fees'}
              </button>
            </div>
          </form>
        </div>

        {paymentReceiptResult && (
          <div className="sp-panel sp-pay-success-panel">
            <div className="sp-pay-success-head">
              <CheckCircle2 size={20} />
              <div>
                <strong>{paymentReceiptResult.message}</strong>
                <div className="sp-pay-success-meta">
                  Razorpay Payment ID: <span className="sp-mono">{paymentReceiptResult.payment_id}</span> ·
                  Receipt No: <span className="sp-mono">{paymentReceiptResult.receipt_no}</span> ·
                  Paid At: {paymentReceiptResult.paid_at_label}
                </div>
                <div className="sp-pay-success-meta">
                  SMS: {paymentReceiptResult.sms_status} · Email: {paymentReceiptResult.email_status}
                </div>
              </div>
            </div>
            <div className="fp-actions-row">
              <button
                type="button"
                className="btn-admin-dark sp-btn"
                onClick={() => setFeesView('ledger')}
              >
                View Updated Fees &amp; Download Receipt
              </button>
            </div>
          </div>
        )}

        {verifiedData && (
          <div className="sp-panel">
            <div className="sp-panel-head-row">
              <div>
                <h2 className="sp-panel-title">Step 2 · Payable Fee List &amp; Amount Entry</h2>
                <p className="sp-pay-verified-sub">
                  Verified: <strong>{verifiedData.student_name}</strong> ({verifiedData.reg_no} ·{' '}
                  {verifiedData.department})
                </p>
              </div>
              <span className="sp-residence-tag">
                Total Paying Now: ₹{totalPayingNow.toLocaleString('en-IN')}
              </span>
            </div>

            {payError && <div className="form-error">{payError}</div>}

            {verifiedData.payable_items.length === 0 ? (
              <p className="muted-copy">All semester fees are settled. Zero balance remaining.</p>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="sp-table">
                    <thead>
                      <tr>
                        <th>Fee Title</th>
                        <th className="sp-num">Paid So Far</th>
                        <th className="sp-num">Balance Due</th>
                        <th className="sp-num">Amount Paying (INR)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {verifiedData.payable_items.map((item) => {
                        const rawVal = payAmounts[item.fee_id] ?? '';
                        const numericVal = Number.parseInt(rawVal.trim(), 10) || 0;
                        const over = numericVal > item.due_amount_inr;
                        return (
                          <tr key={item.fee_id}>
                            <td>{item.title}</td>
                            <td className="sp-num">₹{item.paid_amount_inr.toLocaleString('en-IN')}</td>
                            <td className="sp-num">
                              <strong>₹{item.due_amount_inr.toLocaleString('en-IN')}</strong>
                            </td>
                            <td className="sp-num">
                              <div className="sp-pay-input-cell">
                                <input
                                  type="number"
                                  min={0}
                                  max={item.due_amount_inr}
                                  className={`plain-input sp-input sp-pay-amt-input${over ? ' sp-pay-input-err' : ''}`}
                                  placeholder="0"
                                  value={rawVal}
                                  onChange={(e) =>
                                    setPayAmounts((prev) => ({
                                      ...prev,
                                      [item.fee_id]: e.target.value,
                                    }))
                                  }
                                />
                                {over && (
                                  <span className="sp-pay-err-hint">
                                    Max ₹{item.due_amount_inr.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="sp-pay-contact-box">
                  <h3 className="sp-pay-subhead">Step 3 · Payer Contact &amp; Razorpay Payment</h3>
                  <div className="sp-form-grid">
                    <div className="field-group">
                      <label htmlFor="payer-phone">Phone Number</label>
                      <input
                        id="payer-phone"
                        type="tel"
                        className="plain-input sp-input"
                        placeholder="Enter 10-digit phone number"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="payer-email">Email ID</label>
                      <input
                        id="payer-email"
                        type="email"
                        className="plain-input sp-input"
                        placeholder="Enter email address"
                        value={payerEmail}
                        onChange={(e) => setPayerEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="sp-pay-razorpay-bar">
                    <span className="sp-pay-note">
                      SMS and Email alerts will be connected later. Enter a payable amount, phone
                      number, and email ID to activate Razorpay.
                    </span>
                    <button
                      type="button"
                      className="btn-admin-dark sp-btn sp-ht-action-btn"
                      disabled={!canActivateRazorpay}
                      onClick={handleActivateRazorpay}
                    >
                      <CreditCard size={15} />
                      <span>
                        {creatingOrder
                          ? 'Initializing Razorpay...'
                          : totalPayingNow > 0
                            ? `Pay ₹${totalPayingNow.toLocaleString('en-IN')} with Razorpay`
                            : 'Pay with Razorpay'}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeOrder && (
          <div
            className="sp-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sp-rzp-checkout-title"
          >
            <div className="sp-modal-box sp-rzp-modal">
              <div className="sp-rzp-header">
                <div>
                  <div className="sp-rzp-merchant" id="sp-rzp-checkout-title">
                    {activeOrder.order.merchant_name}
                  </div>
                  <div className="sp-rzp-order">
                    Order ID: <span className="sp-mono">{activeOrder.order.order_id}</span>
                  </div>
                </div>
                <div className="sp-rzp-amount">
                  ₹{activeOrder.order.amount_inr.toLocaleString('en-IN')}
                </div>
              </div>

              <div className="sp-modal-body">
                <div className="sp-rzp-payer-meta">
                  <span>
                    <strong>{activeOrder.order.student_name}</strong> ({activeOrder.order.reg_no})
                  </span>
                  <span>
                    {activeOrder.order.phone} · {activeOrder.order.email}
                  </span>
                  <span>Paying For: {activeOrder.order.summary_title}</span>
                </div>

                <div className="sp-rzp-methods">
                  <div className="sp-rzp-methods-lbl">Select Payment Option</div>
                  {(['UPI / QR', 'Debit / Credit Card', 'NetBanking'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      className={`sp-rzp-method-btn${checkoutMethod === method ? ' active' : ''}`}
                      onClick={() => setCheckoutMethod(method)}
                    >
                      <span>{method}</span>
                      <ShieldCheck size={15} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="sp-modal-footer">
                <button
                  type="button"
                  className="sp-day-btn"
                  disabled={completingPayment}
                  onClick={() => setActiveOrder(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-admin-dark sp-btn"
                  disabled={completingPayment}
                  onClick={() => {
                    const testPayId = `pay_${Date.now().toString(36).toUpperCase()}`;
                    finalizeVerifiedPayment(
                      activeOrder.order.order_id,
                      testPayId,
                      undefined,
                      activeOrder.items
                    );
                  }}
                >
                  {completingPayment
                    ? 'Verifying Payment...'
                    : `Complete Payment ₹${activeOrder.order.amount_inr.toLocaleString('en-IN')}`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Fees</h1>
          <p className="sp-page-subtitle">
            Academic Year {data.academic_year} · Semester {data.semester} fee summary and receipts.
          </p>
        </div>
        <button
          type="button"
          className="btn-admin-dark sp-btn sp-ht-action-btn"
          onClick={openPayPage}
        >
          <CreditCard size={14} />
          <span>Pay Fees</span>
        </button>
      </div>

      <div className="sp-fees-highlight-grid">
        <div className="sp-fee-highlight-card sp-fee-due">
          <span className="sp-fee-highlight-label">Total Due</span>
          <strong className="sp-fee-highlight-value">
            ₹{data.balance_due_inr.toLocaleString('en-IN')}
          </strong>
          <span className="sp-fee-highlight-sub">{data.payment_status}</span>
        </div>

        <div
          className={`sp-fee-highlight-card ${
            data.scholarship_amount_inr > 0 ? 'sp-fee-scholarship' : 'sp-fee-scholarship-none'
          }`}
        >
          <span className="sp-fee-highlight-label">Scholarship Amount</span>
          <strong className="sp-fee-highlight-value">
            ₹{data.scholarship_amount_inr.toLocaleString('en-IN')}
          </strong>
          <span className="sp-fee-highlight-sub">
            {data.scholarship_amount_inr > 0
              ? data.scholarship_scheme || 'Approved by Admission Office'
              : 'No Scholarship Availed'}
          </span>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Fee Details &amp; Receipts</h2>
        <div className="table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Date &amp; Time</th>
                <th>Receipt Number</th>
                <th>Fee Title</th>
                <th>Status</th>
                <th className="sp-num">Amount</th>
                <th>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {paidTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sp-empty-cell">
                    No paid fee receipts recorded yet.
                  </td>
                </tr>
              ) : (
                paidTransactions.map((tx) => (
                  <tr key={`${tx.date_time}-${tx.receipt_no}-${tx.title}`}>
                    <td className="sp-num">{tx.date_time}</td>
                    <td className="sp-mono">{tx.receipt_no}</td>
                    <td>{tx.title}</td>
                    <td>
                      <StatusText value={tx.status} />
                    </td>
                    <td className="sp-num">₹{tx.amount_inr.toLocaleString('en-IN')}</td>
                    <td>
                      <button
                        type="button"
                        className="sp-day-btn sp-ht-action-btn"
                        onClick={() => setPreviewTx(tx)}
                      >
                        <Download size={13} />
                        <span>Download</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewTx && (
        <div
          className="sp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sp-receipt-preview-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewTx(null);
          }}
        >
          <div className="sp-modal-box sp-ht-modal-box">
            <div className="sp-modal-header">
              <div className="sp-modal-title-wrap">
                <h2 id="sp-receipt-preview-title">Fee Receipt Preview</h2>
              </div>
              <button
                type="button"
                className="sp-drawer-close"
                onClick={() => setPreviewTx(null)}
                aria-label="Close fee receipt preview"
              >
                <X size={16} />
              </button>
            </div>

            <div className="sp-modal-body">
              <div className="sp-rcpt-sheet">
                <div className="sp-rcpt-header">
                  <img src="/college-logo.png" alt="College Crest" className="sp-ht-logo" />
                  <div className="sp-ht-banner-center">
                    <div className="sp-ht-clg-name">
                      {BRAND_CONFIG.institutionName} College of {BRAND_CONFIG.institutionSubtitle}
                    </div>
                    <div className="sp-rcpt-sub">
                      Office of Accounts &amp; Finance · Institutional Fee Ledger
                    </div>
                  </div>
                </div>

                <div className="sp-rcpt-title-band">Fee Payment Receipt</div>

                <div className="table-wrap">
                  <table className="sp-rcpt-grid-table">
                    <tbody>
                      <tr>
                        <td className="sp-rcpt-lbl">Receipt No.</td>
                        <td className="sp-rcpt-val sp-mono">{previewTx.receipt_no}</td>
                        <td className="sp-rcpt-lbl">Date &amp; Time</td>
                        <td className="sp-rcpt-val">{previewTx.date_time}</td>
                      </tr>
                      <tr>
                        <td className="sp-rcpt-lbl">Student Name</td>
                        <td className="sp-rcpt-val">{studentMeta.name}</td>
                        <td className="sp-rcpt-lbl">Register No.</td>
                        <td className="sp-rcpt-val sp-mono">{studentMeta.regNo}</td>
                      </tr>
                      <tr>
                        <td className="sp-rcpt-lbl">Department</td>
                        <td className="sp-rcpt-val">{studentMeta.department}</td>
                        <td className="sp-rcpt-lbl">Payment Status</td>
                        <td className="sp-rcpt-val sp-rcpt-paid">{previewTx.status}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="table-wrap">
                  <table className="sp-rcpt-ledger">
                    <thead>
                      <tr>
                        <th className="sp-rcpt-sno">S.No.</th>
                        <th>Fee Particulars</th>
                        <th className="sp-num">Amount (INR)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="sp-rcpt-item-row">
                        <td className="sp-rcpt-sno">1</td>
                        <td>{previewTx.title}</td>
                        <td className="sp-num">
                          ₹{previewTx.amount_inr.toLocaleString('en-IN')}.00
                        </td>
                      </tr>
                      <tr className="sp-rcpt-words-row">
                        <td colSpan={3}>
                          <strong>Amount in Words:</strong>{' '}
                          {_numberToIndianWords(previewTx.amount_inr)}
                        </td>
                      </tr>
                      <tr className="sp-rcpt-net-row">
                        <td colSpan={2}>Total Amount Paid</td>
                        <td className="sp-num">
                          ₹{previewTx.amount_inr.toLocaleString('en-IN')}.00
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="sp-rcpt-footer-note">
                  <span>
                    Computer-generated official receipt. Verified against institutional fee records.
                  </span>
                  <span className="sp-mono">Ref: {previewTx.receipt_no}</span>
                </div>
              </div>
            </div>

            <div className="sp-modal-footer">
              <button
                type="button"
                className="sp-day-btn"
                onClick={() => setPreviewTx(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-admin-dark sp-btn sp-ht-action-btn"
                onClick={() => handleDownloadReceipt(previewTx)}
              >
                <Download size={14} />
                <span>Download Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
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
  if (!data) return <PortalLoadingCard label="Loading student services..." />;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Other Services &amp; Notices</h1>
          <p className="sp-page-subtitle">
            Hall ticket status, class mentor contact, and campus notices.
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
                <StatusText value={data.hall_ticket.eligible ? 'Eligible' : 'Low Attendance'} />
              </strong>
            </div>
            <div className="sp-detail-row">
              <span>Status Note</span>
              <strong>{data.hall_ticket.status_label}</strong>
            </div>
          </div>
        </div>

        <div className="sp-panel">
          <h2 className="sp-panel-title">Assigned Class Mentor</h2>
          <div className="sp-detail-list">
            <div className="sp-detail-row">
              <span>Mentor Name</span>
              <strong>{data.academic_mentor.mentor_name}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Designation</span>
              <strong>{data.academic_mentor.designation}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Email</span>
              <strong>{data.academic_mentor.email}</strong>
            </div>
            <div className="sp-detail-row">
              <span>Consultation Hours</span>
              <strong>{data.academic_mentor.office_hours}</strong>
            </div>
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
              className="plain-input sp-input"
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
              className="plain-input sp-input"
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
            <button type="submit" className="btn-admin-dark sp-btn" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Submitted Feedback History</h2>
        {loading ? (
          <PortalLoadingCard label="Loading feedback history..." compact />
        ) : (
          <div className="table-wrap">
            <table className="sp-table">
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
                      <td className="sp-num">{new Date(item.created_at).toLocaleDateString()}</td>
                      <td>{item.category}</td>
                      <td>
                        <strong>{item.subject}</strong>
                      </td>
                      <td>{item.message}</td>
                      <td>
                        <StatusText value={item.status} />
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
