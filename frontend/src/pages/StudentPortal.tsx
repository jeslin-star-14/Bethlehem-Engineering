import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  CalendarCheck,
  CalendarPlus,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { ApiError, studentApi } from '../api/client';
import { PortalBrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import type {
  LeaveApplicationItem,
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
  const [activeTab, setActiveTab] = useState<StudentSectionKey>('dashboard');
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

function _defaultWeekDay(): string {
  const dayIndex = new Date().getDay();
  const names = ['Mon', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Mon'];
  return names[dayIndex] || 'Mon';
}

function _formatDaysLabel(days: number): string {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

function DashboardSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>(_defaultWeekDay);
  const [planAttend, setPlanAttend] = useState(0);
  const [planMiss, setPlanMiss] = useState(0);

  // Upcoming events & auto pop-up reminder state
  const [events, setEvents] = useState<UpcomingEventItem[]>([]);
  const [popupEvents, setPopupEvents] = useState<UpcomingEventItem[] | null>(null);
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('10:00 AM');
  const [evVenue, setEvVenue] = useState('');
  const [evCategory, setEvCategory] = useState('Academic');
  const [evDesc, setEvDesc] = useState('');
  const [evSaving, setEvSaving] = useState(false);
  const [evError, setEvError] = useState<string | null>(null);

  useEffect(() => {
    studentApi
      .getDashboard(token)
      .then((res) => {
        setData(res);
        const list = res.upcoming_events || [];
        setEvents(list);
        const near = list.filter((item) => item.is_near);
        if (near.length > 0) {
          const seenKey = `sp_event_popup_${res.reg_no}_${near.map((e) => e.id).join('_')}`;
          if (!sessionStorage.getItem(seenKey)) {
            setPopupEvents(near);
            sessionStorage.setItem(seenKey, 'shown');
          }
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load dashboard.'));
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
  if (!data) return <div className="sp-panel">Loading student summary...</div>;

  const minPct = data.minimum_required_percentage || 75;
  const threshold = minPct / 100;
  const currentAttended = data.attended_classes;
  const currentTotal = data.total_classes;
  const maxSafeSkips =
    currentTotal > 0 && currentAttended / currentTotal >= threshold
      ? Math.max(0, Math.floor(currentAttended / threshold - currentTotal))
      : 0;
  const classesToRecover =
    currentTotal > 0 && currentAttended / currentTotal < threshold
      ? Math.max(1, Math.ceil((threshold * currentTotal - currentAttended) / (1 - threshold)))
      : 0;

  const simAttended = currentAttended + planAttend;
  const simTotal = currentTotal + planAttend + planMiss;
  const simPct = simTotal > 0 ? Number(((simAttended / simTotal) * 100).toFixed(1)) : 100;
  const simSafe = simPct >= minPct;

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const daySlots = data.timetable?.[selectedDay] || [];
  const nearEvents = events.filter((e) => e.is_near);

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvError(null);
    setEvSaving(true);
    try {
      const created = await studentApi.createEvent(token, {
        title: evTitle,
        event_date: evDate,
        event_time: evTime || '09:30 AM',
        venue: evVenue || 'Main Campus',
        category: evCategory,
        description: evDesc,
      });
      const updated = [...events, created].sort((a, b) =>
        a.event_date.localeCompare(b.event_date)
      );
      setEvents(updated);
      setEvTitle('');
      setEvVenue('');
      setEvDesc('');
      setShowAddEvent(false);
      if (created.is_near) {
        setPopupEvents([created]);
      }
    } catch (err) {
      setEvError(err instanceof ApiError ? err.message : 'Unable to save upcoming event.');
    } finally {
      setEvSaving(false);
    }
  };

  const handleDeleteEvent = async (eventId: number) => {
    setEvError(null);
    try {
      await studentApi.deleteEvent(token, eventId);
      setEvents((prev) => prev.filter((item) => item.id !== eventId));
    } catch (err) {
      setEvError(err instanceof ApiError ? err.message : 'Unable to delete event.');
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
                <Bell size={17} />
                <h2 id="sp-event-popup-title">Upcoming Event Alert</h2>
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
                  ? 'You have an event scheduled within the next 3 days:'
                  : `You have ${popupEvents.length} events scheduled within the next 3 days:`}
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
                Acknowledge &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="sp-section-header">
        <h1 className="sp-page-title">Student Dashboard</h1>
        {nearEvents.length > 0 && (
          <button
            type="button"
            className="btn-ghost-sm sp-alert-trigger"
            onClick={() => setPopupEvents(nearEvents)}
          >
            <Bell size={14} />
            <span>{nearEvents.length} Upcoming Alert</span>
          </button>
        )}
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
              {data.department} · Semester {data.semester}, Section {data.section}
            </div>
          </div>
        </div>

        <div className="sp-dashboard-metrics">
          <div className="sp-metric-cell">
            <span className="sp-metric-label">Attendance</span>
            <div className="sp-metric-main">
              <strong className="sp-metric-value">{data.overall_percentage}%</strong>
              <span className="sp-metric-count">
                ({data.attended_classes} / {data.total_classes})
              </span>
            </div>
          </div>

          <div className="sp-metric-cell">
            <span className="sp-metric-label">Credits Earned</span>
            <div className="sp-metric-main">
              <strong className="sp-metric-value">{data.credits_earned}</strong>
            </div>
          </div>

          <div className="sp-metric-cell">
            <span className="sp-metric-label">Total Arrears</span>
            <div className="sp-metric-main">
              <strong className="sp-metric-value">{data.total_arrears}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="sp-two-col">
        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <h2 className="sp-panel-title">Class Timetable</h2>
            <div className="sp-day-tabs" role="tablist" aria-label="Weekday timetable">
              {weekDays.map((day) => (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={selectedDay === day}
                  className={`sp-day-btn ${selectedDay === day ? 'active' : ''}`}
                  onClick={() => setSelectedDay(day)}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          <div className="table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Subject</th>
                  <th>Room</th>
                </tr>
              </thead>
              <tbody>
                {daySlots.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="sp-empty-cell">
                      No scheduled periods for {selectedDay}.
                    </td>
                  </tr>
                ) : (
                  daySlots.map((slot) => (
                    <tr key={`${slot.period}-${slot.subject_code}`}>
                      <td className="sp-num sp-time-col">{slot.time_slot}</td>
                      <td>
                        <span className="sp-mono">{slot.subject_code}</span> · {slot.subject_name}
                      </td>
                      <td>{slot.room}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <h2 className="sp-panel-title">75% Attendance Planner</h2>
            {(planAttend > 0 || planMiss > 0) && (
              <button
                type="button"
                className="sp-reset-link"
                onClick={() => {
                  setPlanAttend(0);
                  setPlanMiss(0);
                }}
              >
                Reset
              </button>
            )}
          </div>

          <div className="sp-planner-summary">
            {classesToRecover > 0 ? (
              <p className="sp-planner-note">
                Attend the next <strong>{classesToRecover}</strong> consecutive classes to reach{' '}
                {minPct}%.
              </p>
            ) : (
              <p className="sp-planner-note">
                Safe margin: you can miss up to <strong>{maxSafeSkips}</strong>{' '}
                {maxSafeSkips === 1 ? 'class' : 'classes'} and remain at or above {minPct}%.
              </p>
            )}
          </div>

          <div className="sp-stepper-grid">
            <div className="sp-stepper-box">
              <span className="sp-stepper-label">Upcoming classes attended</span>
              <div className="sp-stepper-controls">
                <button
                  type="button"
                  className="sp-step-btn"
                  onClick={() => setPlanAttend((v) => Math.max(0, v - 1))}
                  aria-label="Decrease planned attended classes"
                >
                  −
                </button>
                <strong className="sp-step-val">+{planAttend}</strong>
                <button
                  type="button"
                  className="sp-step-btn"
                  onClick={() => setPlanAttend((v) => v + 1)}
                  aria-label="Increase planned attended classes"
                >
                  +
                </button>
              </div>
            </div>

            <div className="sp-stepper-box">
              <span className="sp-stepper-label">Upcoming classes missed</span>
              <div className="sp-stepper-controls">
                <button
                  type="button"
                  className="sp-step-btn"
                  onClick={() => setPlanMiss((v) => Math.max(0, v - 1))}
                  aria-label="Decrease planned missed classes"
                >
                  −
                </button>
                <strong className="sp-step-val">+{planMiss}</strong>
                <button
                  type="button"
                  className="sp-step-btn"
                  onClick={() => setPlanMiss((v) => v + 1)}
                  aria-label="Increase planned missed classes"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="sp-planner-result">
            <div>
              <span className="sp-metric-label">Projected Attendance</span>
              <div className="sp-metric-main">
                <strong className="sp-planner-pct">{simPct}%</strong>
                <span className="sp-metric-count">
                  ({simAttended} / {simTotal})
                </span>
              </div>
            </div>
            <span className={`sp-status ${simSafe ? 'ok' : 'bad'}`}>
              {simSafe ? 'Eligible (>= 75%)' : 'Below 75%'}
            </span>
          </div>
        </div>
      </div>

      <div className="sp-panel">
        <div className="sp-panel-head-row">
          <div>
            <h2 className="sp-panel-title">Upcoming Events</h2>
            <p className="sp-page-subtitle">
              Events within the next 3 days trigger an automatic reminder pop-up on sign-in.
            </p>
          </div>
          <button
            type="button"
            className="btn-ghost-sm sp-alert-trigger"
            onClick={() => {
              setEvError(null);
              setShowAddEvent((prev) => !prev);
            }}
          >
            <Plus size={14} />
            <span>{showAddEvent ? 'Cancel' : 'Add Event'}</span>
          </button>
        </div>

        {evError && <div className="form-error">{evError}</div>}

        {showAddEvent && (
          <form className="sp-event-form" onSubmit={handleAddEvent}>
            <div className="sp-form-grid">
              <div className="field-group">
                <label htmlFor="ev-title">Event Title</label>
                <input
                  id="ev-title"
                  className="plain-input sp-input"
                  placeholder="e.g. Project Review / Club Meetup"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  required
                  minLength={3}
                />
              </div>

              <div className="field-group">
                <label htmlFor="ev-date">Event Date</label>
                <input
                  id="ev-date"
                  type="date"
                  className="plain-input sp-input"
                  min={new Date().toISOString().slice(0, 10)}
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="ev-time">Time</label>
                <input
                  id="ev-time"
                  className="plain-input sp-input"
                  placeholder="10:00 AM"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="ev-venue">Venue</label>
                <input
                  id="ev-venue"
                  className="plain-input sp-input"
                  placeholder="Seminar Hall / Auditorium"
                  value={evVenue}
                  onChange={(e) => setEvVenue(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="ev-category">Category</label>
                <select
                  id="ev-category"
                  className="plain-input sp-input"
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value)}
                >
                  <option value="Academic">Academic</option>
                  <option value="Technical">Technical</option>
                  <option value="Placement">Placement</option>
                  <option value="Examination">Examination</option>
                  <option value="Personal">Personal Reminder</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="ev-desc">Note (optional)</label>
                <input
                  id="ev-desc"
                  className="plain-input sp-input"
                  placeholder="Short event note"
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                />
              </div>
            </div>

            <div>
              <button type="submit" className="btn-admin-dark sp-btn" disabled={evSaving}>
                {evSaving ? 'Saving...' : 'Save Upcoming Event'}
              </button>
            </div>
          </form>
        )}

        <div className="table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>When</th>
                <th>Event</th>
                <th>Venue</th>
                <th>Category</th>
                <th>Action</th>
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
                      <div className="sp-event-actions">
                        {ev.is_near && (
                          <button
                            type="button"
                            className="btn-ghost-sm"
                            onClick={() => setPopupEvents([ev])}
                          >
                            View Alert
                          </button>
                        )}
                        {ev.is_personal && (
                          <button
                            type="button"
                            className="sp-del-btn"
                            onClick={() => handleDeleteEvent(ev.id)}
                            aria-label={`Delete ${ev.title}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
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
            Student record, parent/guardian details, permanent house address, and residence status.
          </p>
        </div>
        <span className="sp-residence-tag">
          {info.is_hosteler ? 'Hosteler' : 'Day Scholar'}
        </span>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Student Identity &amp; Academic Record</h2>
        <div className="sp-personal-top">
          <StudentPhotoSquare photoUrl={info.photo_url} studentName={info.full_name} />
          <div className="sp-kv-grid sp-personal-kv">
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
              <span>College Email</span>
              <strong>{info.google_email || info.email || 'Not linked'}</strong>
            </div>
            <div>
              <span>Student Mobile</span>
              <strong>{info.student_phone || 'Not updated'}</strong>
            </div>
            <div>
              <span>Academic Status</span>
              <strong>{info.student_status}</strong>
            </div>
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
                <StatusText value={info.is_hosteler ? 'Hosteler' : 'Day Scholar'} />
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
            Overall: {data.overall_percentage}% ({data.attended_classes} / {data.total_classes}{' '}
            classes · {data.absent_classes} absent · {data.od_classes} OD)
          </p>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Subject-wise Attendance</h2>
        <div className="table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Subject</th>
                <th>Attended / Total</th>
                <th>Percentage</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.subject_summary.map((subj) => (
                <tr key={subj.subject_code}>
                  <td className="sp-mono">{subj.subject_code}</td>
                  <td>{subj.subject_name}</td>
                  <td className="sp-num">
                    {subj.attended_classes} / {subj.total_classes}
                  </td>
                  <td className="sp-num">{subj.percentage}%</td>
                  <td>
                    <StatusText value={subj.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="sp-panel">
        <div className="sp-panel-head-row">
          <h2 className="sp-panel-title">Period-wise Attendance Register</h2>
          <div className="sp-filter-bar">
            <select
              aria-label="Filter by subject"
              className="plain-input sp-select-compact"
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

            <select
              aria-label="Filter by status"
              className="plain-input sp-select-compact"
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
          <table className="sp-table">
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
                    <td className="sp-num">{row.attendance_date}</td>
                    <td>{row.period}</td>
                    <td className="sp-mono">{row.subject_code}</td>
                    <td>{row.subject_name}</td>
                    <td>{row.marked_by}</td>
                    <td>
                      <StatusText value={row.status} />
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
            CGPA: {data.cgpa.toFixed(2)} · Credits: {data.total_credits} · Passed:{' '}
            {data.passed_count} · Arrears: {data.failed_count}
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
                  <td className="sp-mono">{r.subject_code}</td>
                  <td>{r.subject_name}</td>
                  <td className="sp-num">{r.credits}</td>
                  <td className="sp-num">{r.internal_marks} / 50</td>
                  <td className="sp-num">{r.external_marks} / 50</td>
                  <td className="sp-num">
                    <strong>
                      {r.total_marks} / {r.max_marks}
                    </strong>
                  </td>
                  <td className="sp-num">{r.grade}</td>
                  <td>
                    <StatusText value={r.result_status} />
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
          <p className="muted-copy">Loading leave applications...</p>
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

function FeesSection({ token }: { token: string }) {
  const [data, setData] = useState<StudentFeesData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studentApi
      .getFees(token)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load fees details.'));
  }, [token]);

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return <div className="sp-panel">Loading fee ledger...</div>;

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Fees</h1>
          <p className="sp-page-subtitle">
            Academic Year {data.academic_year} · Semester {data.semester} fee ledger and payment status.
          </p>
        </div>
        <span className="sp-residence-tag">{data.payment_status}</span>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Semester {data.semester} Fee Summary</h2>
        <div className="sp-detail-list">
          <div className="sp-detail-row">
            <span>Total Semester Fee</span>
            <strong>₹{data.tuition_and_exam_fee_inr.toLocaleString('en-IN')}</strong>
          </div>
          <div className="sp-detail-row">
            <span>Amount Paid</span>
            <strong>₹{data.paid_inr.toLocaleString('en-IN')}</strong>
          </div>
          <div className="sp-detail-row">
            <span>Balance Due</span>
            <strong>₹{data.balance_due_inr.toLocaleString('en-IN')}</strong>
          </div>
          <div className="sp-detail-row">
            <span>Payment Due Date</span>
            <strong>{data.due_date}</strong>
          </div>
          <div className="sp-detail-row">
            <span>Hostel Fee Ledger</span>
            <strong>{data.hostel_fee_status}</strong>
          </div>
        </div>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Fee Particulars</h2>
        <div className="table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Particular</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.line_items.map((item) => (
                <tr key={item.particular}>
                  <td>{item.particular}</td>
                  <td className="sp-num">₹{item.amount_inr.toLocaleString('en-IN')}</td>
                  <td>
                    <StatusText value={item.status} />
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
          <p className="muted-copy">Loading feedback history...</p>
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
