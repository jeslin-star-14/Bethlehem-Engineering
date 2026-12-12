import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Fingerprint,
  FlaskConical,
  LayoutDashboard,
  Users,
  X,
} from 'lucide-react';
import { ApiError, facultyApi, timetableApi } from '../api/client';
import { PortalBrandLogo } from '../components/BrandLogo';
import { PortalDbDisconnectedView, PortalLoadingCard } from '../components/LoadingState';
import { useAuth } from '../context/AuthContext';
import { LIVE_REFRESH_EVENT } from '../utils/liveSync';
import type {
  FacultyInternalMarkRecord,
  FacultyMarkedRecord,
  FacultyPracticumConfig,
  FacultyRosterStudent,
  FacultyWorkspaceData,
  TimetableSlotRecord,
} from '../types/auth';

type FacultySectionKey = 'overview' | 'attendance' | 'timetable' | 'internal_marks' | 'practicums';
type MarkCode = 'PRESENT' | 'ABSENT' | 'OD' | 'MEDICAL';

const TIMETABLE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;
const TIMETABLE_HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const DEFAULT_HOUR_TIMES: Record<number, { label: string; time: string }> = {
  1: { label: 'Assembly', time: '08:30 - 09:00' },
  2: { label: 'Hour 2', time: '09:10 - 10:00' },
  3: { label: 'Hour 3', time: '10:05 - 10:55' },
  4: { label: 'Hour 4', time: '11:00 - 11:50' },
  5: { label: 'Hour 5', time: '11:55 - 12:45' },
  6: { label: 'Hour 6', time: '01:00 - 01:50' },
  7: { label: 'Hour 7', time: '02:00 - 02:50' },
  8: { label: 'Hour 8', time: '02:55 - 03:45' },
  9: { label: 'Hour 9', time: '03:50 - 04:40' },
};

function _todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function _weekdayShortFromISO(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 'Mon';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const name = names[d.getDay()];
  return TIMETABLE_DAYS.includes(name as (typeof TIMETABLE_DAYS)[number]) ? name : 'Mon';
}

function _markBadge(status: string): { label: string; cls: string } {
  const up = status.trim().toUpperCase();
  if (up === 'PRESENT' || up === 'P') return { label: 'P', cls: 'ok' };
  if (up === 'OD' || up === 'O') return { label: 'O', cls: 'warn' };
  if (up === 'MEDICAL' || up === 'ML' || up === 'M') return { label: 'M', cls: 'info' };
  return { label: 'U', cls: 'bad' };
}

function _periodHour(period: string): number | null {
  if (/assembly/i.test(period)) return 1;
  const m = period.match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 9 ? n : null;
}

const FACULTY_SECTION_PATHS: Record<FacultySectionKey, string> = {
  attendance: '/portal/attendance-entry',
  internal_marks: '/portal/internal-marks',
  practicums: '/portal/practicums',
  timetable: '/portal/timetable',
  overview: '/portal/faculty-overview',
};

function _facultySectionFromPath(path: string): FacultySectionKey | null {
  const entry = (Object.entries(FACULTY_SECTION_PATHS) as Array<[FacultySectionKey, string]>).find(
    ([, routePath]) => routePath === path
  );
  return entry ? entry[0] : null;
}

export function FacultyPortalView({
  currentPath = '/portal/attendance-entry',
  onNavigate,
  mobileOpen = false,
  onCloseMobile,
}: {
  currentPath?: string;
  onNavigate?: (path: string, replace?: boolean) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const { session, dbDisconnected } = useAuth();
  const token = session?.token || '';
  const fp = dbDisconnected ? undefined : session?.user?.faculty_profile;

  const sectionFromUrl = _facultySectionFromPath(currentPath);
  const [fallbackSection, setFallbackSection] = useState<FacultySectionKey>(() => {
    const saved = sessionStorage.getItem('bethlehem_faculty_tab');
    return saved === 'attendance' ||
      saved === 'timetable' ||
      saved === 'internal_marks' ||
      saved === 'practicums' ||
      saved === 'overview'
      ? saved
      : 'attendance';
  });
  const section: FacultySectionKey = sectionFromUrl ?? fallbackSection;

  useEffect(() => {
    if (!onNavigate) return;
    if (!sectionFromUrl) {
      onNavigate(FACULTY_SECTION_PATHS[fallbackSection], true);
    } else {
      sessionStorage.setItem('bethlehem_faculty_tab', sectionFromUrl);
    }
  }, [sectionFromUrl, fallbackSection, onNavigate]);
  const [workspace, setWorkspace] = useState<FacultyWorkspaceData | null>(null);
  const [department, setDepartment] = useState<string>(fp?.department || 'Computer Science & Engineering');
  const [semester, setSemester] = useState<number>(4);
  const [slots, setSlots] = useState<TimetableSlotRecord[]>([]);
  const [students, setStudents] = useState<FacultyRosterStudent[]>([]);
  const [markedRecords, setMarkedRecords] = useState<FacultyMarkedRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Class Attendance Entry state
  const [attDate, setAttDate] = useState<string>(() => _todayISO());
  const [attHour, setAttHour] = useState<number>(2);
  const [subjectCode, setSubjectCode] = useState<string>('');
  const [subjectName, setSubjectName] = useState<string>('');
  const [marksByStudent, setMarksByStudent] = useState<Record<number, MarkCode>>({});
  const [attSaving, setAttSaving] = useState(false);
  const [attMessage, setAttMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // HOD Timetable Editor state
  const [editDay, setEditDay] = useState<string>('Mon');
  const [editHour, setEditHour] = useState<number>(5);
  const [editCode, setEditCode] = useState<string>('');
  const [editName, setEditName] = useState<string>('');
  const [editRoom, setEditRoom] = useState<string>('');
  const [editTime, setEditTime] = useState<string>(DEFAULT_HOUR_TIMES[5].time);
  const [ttSaving, setTtSaving] = useState(false);
  const [ttMessage, setTtMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Faculty Internal Marks Entry state
  const [assessName, setAssessName] = useState<string>('Internal 1');
  const [imSubjectCode, setImSubjectCode] = useState<string>('CS401');
  const [imSubjectName, setImSubjectName] = useState<string>('Operating Systems');
  const [savedInternalMarks, setSavedInternalMarks] = useState<FacultyInternalMarkRecord[]>([]);
  const [internalValues, setInternalValues] = useState<Record<number, string>>({});
  const [imSaving, setImSaving] = useState(false);
  const [imMessage, setImMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Faculty Practicum Config & Marks state
  const [labConfigs, setLabConfigs] = useState<FacultyPracticumConfig[]>([]);
  const [labCode, setLabCode] = useState<string>('CS401L');
  const [labName, setLabName] = useState<string>('Operating Systems Lab');
  const [practicumLimit, setPracticumLimit] = useState<number>(12);
  const [maxPerPracticum, setMaxPerPracticum] = useState<number>(10);
  const [pracStudentId, setPracStudentId] = useState<number | ''>('');
  const [pracEntries, setPracEntries] = useState<
    Array<{ practicum_number: number; practicum_title: string; marks_obtained: number }>
  >([]);
  const [pracSaving, setPracSaving] = useState(false);
  const [pracMessage, setPracMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!token || dbDisconnected) return;
    facultyApi
      .getWorkspace(token)
      .then((ws) => {
        setWorkspace(ws);
        setDepartment(ws.department);
        const defaultSem = ws.available_semesters.includes(4)
          ? 4
          : ws.available_semesters[0] || 4;
        setSemester(defaultSem);
      })
      .catch((err) => {
        setLoadError(err instanceof ApiError ? err.message : 'Unable to load faculty workspace.');
      });
  }, [token]);

  const reloadClassContext = useCallback(async () => {
    if (!token || !department || dbDisconnected) return;
    try {
      setLoadError(null);
      const [ttRows, rosterRows, markedRows] = await Promise.all([
        facultyApi.getTimetable(token, department, semester),
        facultyApi.listStudents(token, department, semester),
        facultyApi.listMarkedAttendance(token, department, semester, attDate),
      ]);
      setSlots(ttRows);
      setStudents(rosterRows);
      setMarkedRecords(markedRows);

      const initialMarks: Record<number, MarkCode> = {};
      for (const st of rosterRows) {
        const existingForHour = markedRows.find(
          (r) => r.student_id === st.student_id && _periodHour(r.period) === attHour
        );
        if (existingForHour) {
          const stUpper = existingForHour.status.toUpperCase();
          initialMarks[st.student_id] =
            stUpper === 'OD' || stUpper === 'MEDICAL' || stUpper === 'ABSENT'
              ? (stUpper as MarkCode)
              : 'PRESENT';
        } else {
          initialMarks[st.student_id] = 'PRESENT';
        }
      }
      setMarksByStudent(initialMarks);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Unable to load class data.');
    }
  }, [token, department, semester, attDate, attHour, dbDisconnected]);

  useEffect(() => {
    reloadClassContext();
  }, [reloadClassContext]);

  useEffect(() => {
    if (!token || dbDisconnected) return;
    const onLiveRefresh = () => {
      if (section === 'attendance' || section === 'timetable') {
        void reloadClassContext();
      }
    };
    window.addEventListener(LIVE_REFRESH_EVENT, onLiveRefresh);
    return () => window.removeEventListener(LIVE_REFRESH_EVENT, onLiveRefresh);
  }, [token, dbDisconnected, section, reloadClassContext]);

  const reloadInternalMarks = useCallback(async () => {
    if (!token || !department || dbDisconnected) return;
    try {
      const rows = await facultyApi.listInternalMarks(token, department, semester);
      setSavedInternalMarks(rows);
      const nextInputs: Record<number, string> = {};
      for (const st of students) {
        const match = rows.find(
          (r) =>
            r.student_id === st.student_id &&
            r.assessment_name.toLowerCase() === assessName.trim().toLowerCase() &&
            r.subject_code.toUpperCase() === imSubjectCode.trim().toUpperCase()
        );
        nextInputs[st.student_id] = match ? String(match.marks_obtained) : '';
      }
      setInternalValues(nextInputs);
    } catch {
      // ignore if student list empty
    }
  }, [token, department, semester, students, assessName, imSubjectCode]);

  useEffect(() => {
    if (section === 'internal_marks') {
      void reloadInternalMarks();
    }
  }, [section, reloadInternalMarks]);

  const reloadPracticums = useCallback(async () => {
    if (!token || !department || dbDisconnected) return;
    const chosenStudentId =
      typeof pracStudentId === 'number'
        ? pracStudentId
        : students[0]?.student_id;
    try {
      const ov = await facultyApi.getPracticums(
        token,
        department,
        semester,
        labCode || undefined,
        chosenStudentId
      );
      setLabConfigs(ov.configs);
      setLabCode(ov.selected_config.subject_code);
      setLabName(ov.selected_config.subject_name);
      setPracticumLimit(ov.selected_config.practicum_limit);
      setMaxPerPracticum(ov.selected_config.max_marks_per_practicum);
      if (chosenStudentId && pracStudentId === '') {
        setPracStudentId(chosenStudentId);
      }
      setPracEntries(
        ov.marks.map((m) => ({
          practicum_number: m.practicum_number,
          practicum_title: m.practicum_title,
          marks_obtained: m.marks_obtained,
        }))
      );
    } catch {
      // ignore initial empty load
    }
  }, [token, department, semester, labCode, pracStudentId, students]);

  useEffect(() => {
    if (section === 'practicums') {
      void reloadPracticums();
    }
  }, [section, reloadPracticums]);

  const handleUpdatePracticumLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labCode.trim() || !labName.trim()) {
      setPracMessage({ kind: 'err', text: 'Lab code and subject name are required.' });
      return;
    }
    try {
      setPracSaving(true);
      setPracMessage(null);
      const updated = await facultyApi.updatePracticumLimit(token, {
        department,
        semester,
        subject_code: labCode.trim().toUpperCase(),
        subject_name: labName.trim(),
        practicum_limit: practicumLimit,
        max_marks_per_practicum: maxPerPracticum,
      });
      await reloadPracticums();
      setPracMessage({
        kind: 'ok',
        text: `Updated ${updated.subject_code} practicum limit to ${updated.practicum_limit} practicums.`,
      });
    } catch (err) {
      setPracMessage({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to update practicum limit.',
      });
    } finally {
      setPracSaving(false);
    }
  };

  const handleSavePracticumMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof pracStudentId !== 'number') {
      setPracMessage({ kind: 'err', text: 'Select a student first.' });
      return;
    }
    try {
      setPracSaving(true);
      setPracMessage(null);
      await facultyApi.savePracticumMarks(token, {
        department,
        semester,
        student_id: pracStudentId,
        subject_code: labCode.trim().toUpperCase(),
        subject_name: labName.trim(),
        entries: pracEntries,
      });
      await reloadPracticums();
      setPracMessage({
        kind: 'ok',
        text: `Saved ${pracEntries.length} practicum mark(s) for ${labCode.toUpperCase()}.`,
      });
    } catch (err) {
      setPracMessage({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save practicum marks.',
      });
    } finally {
      setPracSaving(false);
    }
  };

  const handleSaveInternalMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!students.length) {
      setImMessage({ kind: 'err', text: 'No active students found in this semester.' });
      return;
    }
    if (!imSubjectCode.trim() || !imSubjectName.trim()) {
      setImMessage({ kind: 'err', text: 'Subject code and subject name are required.' });
      return;
    }
    const entries: Array<{ student_id: number; marks_obtained: number }> = [];
    for (const st of students) {
      const raw = (internalValues[st.student_id] ?? '').trim();
      if (raw === '') continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > 50) {
        setImMessage({
          kind: 'err',
          text: `Marks for ${st.reg_no} must be between 0 and 50.`,
        });
        return;
      }
      entries.push({ student_id: st.student_id, marks_obtained: Math.round(num) });
    }
    if (entries.length === 0) {
      setImMessage({ kind: 'err', text: 'Enter at least one student mark (0–50) to save.' });
      return;
    }
    try {
      setImSaving(true);
      setImMessage(null);
      const res = await facultyApi.saveInternalMarks(token, {
        department,
        semester,
        assessment_name: assessName,
        subject_code: imSubjectCode.trim().toUpperCase(),
        subject_name: imSubjectName.trim(),
        entries,
      });
      await reloadInternalMarks();
      setImMessage({
        kind: 'ok',
        text: `Updated ${res.assessment_name} (${res.subject_code}) out of 50 for ${res.saved_count} student(s) in Semester ${res.semester}.`,
      });
    } catch (err) {
      setImMessage({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save internal marks.',
      });
    } finally {
      setImSaving(false);
    }
  };

  const slotMap = useMemo(() => {
    const map = new Map<string, TimetableSlotRecord>();
    for (const s of slots) {
      map.set(`${s.day_of_week}:${s.hour_number}`, s);
    }
    return map;
  }, [slots]);

  const selectedWeekday = useMemo(() => _weekdayShortFromISO(attDate), [attDate]);

  // Auto-populate subject from HOD's timetable for the chosen weekday + hour
  useEffect(() => {
    const existingMarked = markedRecords.find((r) => _periodHour(r.period) === attHour);
    if (existingMarked) {
      setSubjectCode(existingMarked.subject_code);
      setSubjectName(existingMarked.subject_name);
      return;
    }
    const scheduled = slotMap.get(`${selectedWeekday}:${attHour}`);
    if (scheduled) {
      setSubjectCode(scheduled.subject_code);
      setSubjectName(scheduled.subject_name);
    } else {
      setSubjectCode('');
      setSubjectName('');
    }
  }, [selectedWeekday, attHour, slotMap, markedRecords]);

  const handleSelectTimetableCell = (day: string, hr: number) => {
    setEditDay(day);
    setEditHour(hr);
    const existing = slotMap.get(`${day}:${hr}`);
    if (existing) {
      setEditCode(existing.subject_code);
      setEditName(existing.subject_name);
      setEditRoom(existing.room);
      setEditTime(existing.time_slot);
    } else {
      setEditCode('');
      setEditName('');
      setEditRoom('');
      setEditTime(DEFAULT_HOUR_TIMES[hr]?.time || '09:10 - 10:00');
    }
    setTtMessage(null);
  };

  const handleSaveTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCode.trim() || !editName.trim() || !editRoom.trim()) {
      setTtMessage({ kind: 'err', text: 'Subject code, subject name, and room are required.' });
      return;
    }
    try {
      setTtSaving(true);
      setTtMessage(null);
      await timetableApi.upsertSlot(token, {
        department,
        semester,
        day_of_week: editDay,
        hour_number: editHour,
        subject_code: editCode.trim().toUpperCase(),
        subject_name: editName.trim(),
        room: editRoom.trim(),
        time_slot: editTime.trim() || undefined,
      });
      await reloadClassContext();
      setTtMessage({
        kind: 'ok',
        text: `Saved ${editDay} Hour ${editHour} (${editCode.trim().toUpperCase()}) to timetable.`,
      });
    } catch (err) {
      setTtMessage({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save timetable slot.',
      });
    } finally {
      setTtSaving(false);
    }
  };

  const handleClearTimetableSlot = async () => {
    try {
      setTtSaving(true);
      setTtMessage(null);
      await timetableApi.clearSlot(token, department, semester, editDay, editHour);
      await reloadClassContext();
      setEditCode('');
      setEditName('');
      setEditRoom('');
      setTtMessage({ kind: 'ok', text: `Cleared ${editDay} Hour ${editHour}.` });
    } catch (err) {
      setTtMessage({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to clear slot.',
      });
    } finally {
      setTtSaving(false);
    }
  };

  const handleSaveClassAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!students.length) {
      setAttMessage({ kind: 'err', text: 'No active students found in this department and semester.' });
      return;
    }
    if (!subjectCode.trim() || !subjectName.trim()) {
      setAttMessage({
        kind: 'err',
        text: 'Select a scheduled timetable hour or enter Subject Code and Subject Name.',
      });
      return;
    }
    try {
      setAttSaving(true);
      setAttMessage(null);
      const res = await facultyApi.markAttendance(token, {
        department,
        semester,
        attendance_date: attDate,
        hour_number: attHour,
        subject_code: subjectCode.trim().toUpperCase(),
        subject_name: subjectName.trim(),
        entries: students.map((st) => ({
          student_id: st.student_id,
          status: marksByStudent[st.student_id] || 'PRESENT',
        })),
      });
      await reloadClassContext();
      setAttMessage({
        kind: 'ok',
        text: `Saved ${res.period} (${res.subject_code}) for ${res.saved_count} student(s) on ${res.attendance_date}. Course-wise & actual attendance updated.`,
      });
    } catch (err) {
      setAttMessage({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save class attendance.',
      });
    } finally {
      setAttSaving(false);
    }
  };

  const handleNavClick = (key: FacultySectionKey) => {
    sessionStorage.setItem('bethlehem_faculty_tab', key);
    setFallbackSection(key);
    onNavigate?.(FACULTY_SECTION_PATHS[key]);
    onCloseMobile?.();
  };

  const canManageTimetable = workspace?.can_manage_timetable ?? session?.user?.role === 'HOD';
  const navItems: Array<{ key: FacultySectionKey; label: string; icon: React.ReactNode }> = [
    { key: 'attendance', label: 'Mark Class Attendance', icon: <CalendarCheck size={16} /> },
    { key: 'internal_marks', label: 'Internal Marks (/ 50)', icon: <Award size={16} /> },
    { key: 'practicums', label: 'Practicum Marks (10–15)', icon: <FlaskConical size={16} /> },
    {
      key: 'timetable',
      label: canManageTimetable ? 'HOD Timetable Setup' : 'Class Timetable',
      icon: <CalendarPlus size={16} />,
    },
    { key: 'overview', label: 'Staff Overview', icon: <LayoutDashboard size={16} /> },
  ];

  const deptOptions = workspace?.available_departments?.length
    ? workspace.available_departments
    : [department];
  const semOptions = workspace?.available_semesters?.length
    ? workspace.available_semesters
    : [1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="sp-layout">
      {mobileOpen && (
        <div className="sp-drawer-backdrop" onClick={onCloseMobile} aria-hidden="true" />
      )}

      <aside
        className={`sp-sidebar ${mobileOpen ? 'open' : ''}`}
        aria-label="Faculty Portal Navigation"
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
          <div className="sp-student-name">
            {dbDisconnected ? 'Database Disconnected' : session?.user?.full_name || 'Faculty'}
          </div>
          <div className="sp-student-sub">
            {dbDisconnected
              ? 'API · Reloaded'
              : fp
                ? `${fp.staff_code} · ${session?.user?.role}`
                : session?.user?.role}
          </div>
          {!dbDisconnected && fp && <div className="sp-student-dept">{fp.department}</div>}
        </div>

        <nav className="sp-nav">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sp-nav-btn ${section === item.key ? 'active' : ''}`}
              onClick={() => handleNavClick(item.key)}
            >
              <span className="sp-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="sp-workspace">
        {dbDisconnected ? (
          <PortalDbDisconnectedView
            title={navItems.find((i) => i.key === section)?.label || 'Faculty Portal'}
          />
        ) : !workspace && !loadError ? (
          <PortalLoadingCard label="Loading faculty workspace..." />
        ) : (
          <>
            {loadError && <div className="form-error">{loadError}</div>}

        {section === 'attendance' && (
          <div className="sp-section-stack">
            <div className="sp-section-header">
              <div>
                <h1 className="sp-page-title">Mark Class Attendance</h1>
                <p className="sp-page-subtitle">
                  Hour-wise attendance entered here updates student Class Attendance & Course-wise
                  Attendance in real time.
                </p>
              </div>
            </div>

            <form className="sp-panel" onSubmit={handleSaveClassAttendance}>
              <div className="fp-controls-grid">
                <label className="fp-field">
                  <span>Department</span>
                  <select
                    className="plain-input"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    disabled={deptOptions.length <= 1}
                  >
                    {deptOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Semester</span>
                  <select
                    className="plain-input"
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                  >
                    {semOptions.map((s) => (
                      <option key={s} value={s}>
                        {s % 2 === 0 ? 'Even Sem' : 'Odd Sem'} (Sem {s})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Date ({selectedWeekday})</span>
                  <input
                    type="date"
                    className="plain-input"
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    required
                  />
                </label>

                <label className="fp-field">
                  <span>Class Hour (from HOD Timetable)</span>
                  <select
                    className="plain-input"
                    value={attHour}
                    onChange={(e) => setAttHour(Number(e.target.value))}
                  >
                    {TIMETABLE_HOURS.map((hr) => {
                      const slot = slotMap.get(`${selectedWeekday}:${hr}`);
                      const suffix = slot ? `${slot.subject_code} (${slot.room})` : 'Empty / Extra';
                      return (
                        <option key={hr} value={hr}>
                          {DEFAULT_HOUR_TIMES[hr].label} · {suffix}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Subject Code</span>
                  <input
                    type="text"
                    className="plain-input"
                    placeholder="e.g. CS401"
                    value={subjectCode}
                    onChange={(e) => setSubjectCode(e.target.value.toUpperCase())}
                    required
                  />
                </label>

                <label className="fp-field">
                  <span>Subject Name</span>
                  <input
                    type="text"
                    className="plain-input"
                    placeholder="e.g. Operating Systems"
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    required
                  />
                </label>
              </div>

              <div className="fp-toolbar-row">
                <div className="sp-att-legend" style={{ marginTop: 0 }}>
                  <span className="sp-att-legend-item">
                    <span className="sp-status ok">P</span> Present
                  </span>
                  <span className="sp-att-legend-item">
                    <span className="sp-status warn">O</span> OD (1/4 in OD Corrected)
                  </span>
                  <span className="sp-att-legend-item">
                    <span className="sp-status info">M</span> Medical
                  </span>
                  <span className="sp-att-legend-item">
                    <span className="sp-status bad">U</span> Absent
                  </span>
                </div>
                <button
                  type="button"
                  className="sp-day-btn"
                  onClick={() => {
                    const allP: Record<number, MarkCode> = {};
                    students.forEach((st) => {
                      allP[st.student_id] = 'PRESENT';
                    });
                    setMarksByStudent(allP);
                  }}
                >
                  Mark All Present (P)
                </button>
              </div>

              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Register No</th>
                      <th>Student Name</th>
                      <th>Section</th>
                      <th>Attendance Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="sp-empty-cell">
                          No active students found for {department} Semester {semester}.
                        </td>
                      </tr>
                    ) : (
                      students.map((st) => {
                        const current = marksByStudent[st.student_id] || 'PRESENT';
                        return (
                          <tr key={st.student_id}>
                            <td className="sp-mono">{st.reg_no}</td>
                            <td>{st.full_name}</td>
                            <td>{st.section}</td>
                            <td>
                              <div className="fp-mark-group" role="group" aria-label={`Status for ${st.reg_no}`}>
                                {(
                                  [
                                    { code: 'PRESENT', label: 'P', tone: 'ok' },
                                    { code: 'ABSENT', label: 'U', tone: 'bad' },
                                    { code: 'OD', label: 'O', tone: 'warn' },
                                    { code: 'MEDICAL', label: 'M', tone: 'info' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    className={`fp-mark-btn ${opt.tone} ${current === opt.code ? 'active' : ''}`}
                                    onClick={() =>
                                      setMarksByStudent((prev) => ({
                                        ...prev,
                                        [st.student_id]: opt.code,
                                      }))
                                    }
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {attMessage && (
                <div className={attMessage.kind === 'ok' ? 'form-success' : 'form-error'}>
                  {attMessage.text}
                </div>
              )}

              <div className="fp-actions-row">
                <button type="submit" className="btn-admin-dark sp-btn" disabled={attSaving || students.length === 0}>
                  {attSaving ? 'Saving...' : 'Save Class Attendance'}
                </button>
              </div>
            </form>

            <div className="sp-panel">
              <h2 className="sp-panel-title">Marked Records for {attDate}</h2>
              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Register No</th>
                      <th>Student</th>
                      <th>Hour</th>
                      <th>Course</th>
                      <th>Mark</th>
                      <th>Marked By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {markedRecords.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="sp-empty-cell">
                          No attendance saved yet on {attDate} for Semester {semester}.
                        </td>
                      </tr>
                    ) : (
                      markedRecords.map((rec) => {
                        const badge = _markBadge(rec.status);
                        return (
                          <tr key={rec.id}>
                            <td className="sp-mono">{rec.reg_no}</td>
                            <td>{rec.student_name}</td>
                            <td>{rec.period}</td>
                            <td>
                              <span className="sp-mono">{rec.subject_code}</span> · {rec.subject_name}
                            </td>
                            <td>
                              <span className={`sp-status ${badge.cls}`}>{badge.label}</span>
                            </td>
                            <td>{rec.marked_by}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {section === 'timetable' && (
          <div className="sp-section-stack">
            <div className="sp-section-header">
              <div>
                <h1 className="sp-page-title">
                  {canManageTimetable ? 'HOD Timetable Management' : 'Department Timetable'}
                </h1>
                <p className="sp-page-subtitle">
                  {canManageTimetable
                    ? 'Click any empty or scheduled cell below to assign or update class hours. Changes appear immediately for faculty and students.'
                    : 'Configured by HOD / Administration. Faculty can select these scheduled hours when marking class attendance.'}
                </p>
              </div>
            </div>

            <div className="sp-panel">
              <div className="sp-panel-head-row">
                <div className="sp-filter-bar">
                  <div className="sp-filter-inline">
                    <label htmlFor="tt-dept-select">Department</label>
                    <select
                      id="tt-dept-select"
                      className="plain-input sp-select-compact"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      disabled={deptOptions.length <= 1}
                    >
                      {deptOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sp-filter-inline">
                    <label htmlFor="tt-sem-select">Semester</label>
                    <select
                      id="tt-sem-select"
                      className="plain-input sp-select-compact"
                      value={semester}
                      onChange={(e) => setSemester(Number(e.target.value))}
                    >
                      {semOptions.map((s) => (
                        <option key={s} value={s}>
                          {s % 2 === 0 ? 'Even Sem' : 'Odd Sem'} (Sem {s})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {canManageTimetable && (
                <form className="fp-tt-editor" onSubmit={handleSaveTimetableSlot}>
                  <div className="fp-controls-grid">
                    <label className="fp-field">
                      <span>Day</span>
                      <select
                        className="plain-input"
                        value={editDay}
                        onChange={(e) => handleSelectTimetableCell(e.target.value, editHour)}
                      >
                        {TIMETABLE_DAYS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="fp-field">
                      <span>Hour</span>
                      <select
                        className="plain-input"
                        value={editHour}
                        onChange={(e) => handleSelectTimetableCell(editDay, Number(e.target.value))}
                      >
                        {TIMETABLE_HOURS.map((hr) => (
                          <option key={hr} value={hr}>
                            HOUR {hr} ({DEFAULT_HOUR_TIMES[hr].time})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="fp-field">
                      <span>Subject Code</span>
                      <input
                        type="text"
                        className="plain-input"
                        placeholder="e.g. CS406"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                      />
                    </label>
                    <label className="fp-field">
                      <span>Subject Name</span>
                      <input
                        type="text"
                        className="plain-input"
                        placeholder="e.g. Cloud Computing"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </label>
                    <label className="fp-field">
                      <span>Room / Lab</span>
                      <input
                        type="text"
                        className="plain-input"
                        placeholder="e.g. CSE-204"
                        value={editRoom}
                        onChange={(e) => setEditRoom(e.target.value)}
                      />
                    </label>
                    <label className="fp-field">
                      <span>Time Slot</span>
                      <input
                        type="text"
                        className="plain-input"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                      />
                    </label>
                  </div>

                  {ttMessage && (
                    <div className={ttMessage.kind === 'ok' ? 'form-success' : 'form-error'}>
                      {ttMessage.text}
                    </div>
                  )}

                  <div className="fp-actions-row">
                    <button type="submit" className="btn-admin-dark sp-btn" disabled={ttSaving}>
                      {ttSaving ? 'Saving...' : 'Save Timetable Slot'}
                    </button>
                    {slotMap.has(`${editDay}:${editHour}`) && (
                      <button
                        type="button"
                        className="sp-day-btn"
                        disabled={ttSaving}
                        onClick={handleClearTimetableSlot}
                      >
                        Clear Slot
                      </button>
                    )}
                  </div>
                </form>
              )}

              <div className="table-wrap">
                <table className="sp-table sp-tt-grid-table">
                  <thead>
                    <tr>
                      <th>DAY</th>
                      {TIMETABLE_HOURS.map((hr) => (
                        <th key={hr}>HOUR {hr}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {TIMETABLE_DAYS.map((day) => (
                      <tr key={day}>
                        <td className="sp-tt-day-cell">{day.toUpperCase()}</td>
                        {TIMETABLE_HOURS.map((hr) => {
                          const slot = slotMap.get(`${day}:${hr}`);
                          const isSelected = canManageTimetable && editDay === day && editHour === hr;
                          return (
                            <td
                              key={hr}
                              className={`${slot ? 'sp-tt-cell' : 'sp-tt-empty-cell'} ${
                                canManageTimetable ? 'fp-tt-clickable' : ''
                              } ${isSelected ? 'fp-tt-selected' : ''}`}
                              onClick={
                                canManageTimetable
                                  ? () => handleSelectTimetableCell(day, hr)
                                  : undefined
                              }
                            >
                              {slot ? (
                                slot.subject_code === 'ASM' ? (
                                  <span className="sp-tt-asm">Assembly</span>
                                ) : (
                                  <>
                                    <div className="sp-tt-code">{slot.subject_code}</div>
                                    <div className="sp-tt-name">{slot.subject_name}</div>
                                    <div className="sp-tt-room">{slot.room}</div>
                                  </>
                                )
                              ) : canManageTimetable ? (
                                <span className="fp-empty-hint">+ Add</span>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {section === 'internal_marks' && (
          <div className="sp-section-stack">
            <div className="sp-section-header">
              <div>
                <h1 className="sp-page-title">Internal Assessment Marks</h1>
                <p className="sp-page-subtitle">
                  Choose the internal assessment and update student marks out of 50. Only each
                  student&apos;s active semester marks can be updated.
                </p>
              </div>
            </div>

            <form className="sp-panel" onSubmit={handleSaveInternalMarks}>
              <div className="fp-controls-grid">
                <label className="fp-field">
                  <span>Department</span>
                  <select
                    className="plain-input"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    disabled={deptOptions.length <= 1}
                  >
                    {deptOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Current Semester</span>
                  <select
                    className="plain-input"
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                  >
                    {semOptions.map((s) => (
                      <option key={s} value={s}>
                        {s % 2 === 0 ? 'Even Sem' : 'Odd Sem'} (Sem {s})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Internal Assessment</span>
                  <select
                    className="plain-input"
                    value={assessName}
                    onChange={(e) => setAssessName(e.target.value)}
                  >
                    <option value="Internal 1">Internal 1</option>
                    <option value="Internal 2">Internal 2</option>
                    <option value="Internal 3">Internal 3</option>
                    <option value="Model Exam">Model Exam</option>
                  </select>
                </label>

                <label className="fp-field">
                  <span>Subject Code</span>
                  <input
                    type="text"
                    className="plain-input"
                    value={imSubjectCode}
                    onChange={(e) => setImSubjectCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CS401"
                    required
                  />
                </label>

                <label className="fp-field">
                  <span>Subject Name</span>
                  <input
                    type="text"
                    className="plain-input"
                    value={imSubjectName}
                    onChange={(e) => setImSubjectName(e.target.value)}
                    placeholder="e.g. Operating Systems"
                    required
                  />
                </label>
              </div>

              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Register No</th>
                      <th>Student Name</th>
                      <th>Internal</th>
                      <th>Marks (/ 50)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="sp-empty-cell">
                          No active students found in Semester {semester}.
                        </td>
                      </tr>
                    ) : (
                      students.map((st) => (
                        <tr key={`im-st-${st.student_id}`}>
                          <td className="sp-mono">{st.reg_no}</td>
                          <td>{st.full_name}</td>
                          <td>{assessName}</td>
                          <td>
                            <input
                              type="number"
                              min={0}
                              max={50}
                              className="plain-input sp-select-compact"
                              style={{ width: 96 }}
                              placeholder="0 - 50"
                              value={internalValues[st.student_id] ?? ''}
                              onChange={(e) =>
                                setInternalValues((prev) => ({
                                  ...prev,
                                  [st.student_id]: e.target.value,
                                }))
                              }
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {imMessage && (
                <div className={imMessage.kind === 'ok' ? 'form-success' : 'form-error'}>
                  {imMessage.text}
                </div>
              )}

              <div className="fp-actions-row">
                <button type="submit" className="btn-admin-dark sp-btn" disabled={imSaving || students.length === 0}>
                  {imSaving ? 'Saving...' : 'Save Internal Marks'}
                </button>
              </div>
            </form>

            <div className="sp-panel">
              <h2 className="sp-panel-title">Saved Semester {semester} Internal Marks</h2>
              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Register No</th>
                      <th>Code</th>
                      <th>Subject</th>
                      <th>Internal</th>
                      <th>Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {savedInternalMarks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="sp-empty-cell">
                          No internal marks recorded yet for Semester {semester}.
                        </td>
                      </tr>
                    ) : (
                      savedInternalMarks.map((row) => (
                        <tr key={`im-saved-${row.id}`}>
                          <td className="sp-mono">{row.reg_no}</td>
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
          </div>
        )}

        {section === 'practicums' && (
          <div className="sp-section-stack">
            <div className="sp-section-header">
              <div>
                <h1 className="sp-page-title">Practicum Limit &amp; Individual Marks</h1>
                <p className="sp-page-subtitle">
                  Set each lab&apos;s practicum count limit (10–15) and update individual practicum
                  marks for students.
                </p>
              </div>
            </div>

            <form className="sp-panel" onSubmit={handleUpdatePracticumLimit}>
              <h2 className="sp-panel-title">1. Lab Practicum Limit (10 – 15 Practicums)</h2>
              <div className="fp-controls-grid">
                <label className="fp-field">
                  <span>Department</span>
                  <select
                    className="plain-input"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    disabled={deptOptions.length <= 1}
                  >
                    {deptOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Semester</span>
                  <select
                    className="plain-input"
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                  >
                    {semOptions.map((s) => (
                      <option key={s} value={s}>
                        {s % 2 === 0 ? 'Even Sem' : 'Odd Sem'} (Sem {s})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Lab Subject</span>
                  <select
                    className="plain-input"
                    value={labCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setLabCode(code);
                      const cfg = labConfigs.find((c) => c.subject_code === code);
                      if (cfg) {
                        setLabName(cfg.subject_name);
                        setPracticumLimit(cfg.practicum_limit);
                        setMaxPerPracticum(cfg.max_marks_per_practicum);
                      }
                    }}
                  >
                    {labConfigs.length === 0 ? (
                      <option value={labCode}>{labCode}</option>
                    ) : (
                      labConfigs.map((cfg) => (
                        <option key={cfg.subject_code} value={cfg.subject_code}>
                          {cfg.subject_code} · {cfg.subject_name}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Practicum Limit (10 to 15)</span>
                  <select
                    className="plain-input"
                    value={practicumLimit}
                    onChange={(e) => setPracticumLimit(Number(e.target.value))}
                  >
                    {[10, 11, 12, 13, 14, 15].map((n) => (
                      <option key={n} value={n}>
                        {n} Practicums
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fp-field">
                  <span>Max Marks / Practicum</span>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    className="plain-input"
                    value={maxPerPracticum}
                    onChange={(e) => setMaxPerPracticum(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="fp-actions-row">
                <button type="submit" className="btn-admin-dark sp-btn" disabled={pracSaving}>
                  {pracSaving ? 'Updating...' : 'Update Practicum Limit'}
                </button>
              </div>
            </form>

            <form className="sp-panel" onSubmit={handleSavePracticumMarks}>
              <div className="sp-panel-head-row">
                <h2 className="sp-panel-title">
                  2. Individual Practicum Marks ({labCode} · {practicumLimit} Practicums)
                </h2>
                <div className="sp-filter-inline">
                  <label htmlFor="prac-student-select">Student</label>
                  <select
                    id="prac-student-select"
                    className="plain-input sp-select-compact"
                    value={pracStudentId}
                    onChange={(e) => setPracStudentId(Number(e.target.value))}
                  >
                    {students.map((st) => (
                      <option key={st.student_id} value={st.student_id}>
                        {st.reg_no} · {st.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Practicum #</th>
                      <th>Practicum Title</th>
                      <th>Marks (0 – {maxPerPracticum})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pracEntries.map((entry, idx) => (
                      <tr key={`fp-prac-${entry.practicum_number}`}>
                        <td className="sp-mono">#{entry.practicum_number}</td>
                        <td>
                          <input
                            type="text"
                            className="plain-input"
                            value={entry.practicum_title}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setPracEntries((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, practicum_title: nextVal } : it
                                )
                              );
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={maxPerPracticum}
                            className="plain-input sp-select-compact"
                            style={{ width: 92 }}
                            value={entry.marks_obtained}
                            onChange={(e) => {
                              const nextNum = Math.max(
                                0,
                                Math.min(maxPerPracticum, Number(e.target.value) || 0)
                              );
                              setPracEntries((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, marks_obtained: nextNum } : it
                                )
                              );
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {pracMessage && (
                <div className={pracMessage.kind === 'ok' ? 'form-success' : 'form-error'}>
                  {pracMessage.text}
                </div>
              )}

              <div className="fp-actions-row">
                <button
                  type="submit"
                  className="btn-admin-dark sp-btn"
                  disabled={pracSaving || typeof pracStudentId !== 'number'}
                >
                  {pracSaving ? 'Saving...' : 'Save Practicum Marks'}
                </button>
              </div>
            </form>
          </div>
        )}

        {section === 'overview' && (
          <div className="portal-grid">
            <div className="portal-card">
              <h2>
                <Users size={20} /> Faculty / Staff Workspace
              </h2>
              <p className="muted-copy">
                Signed in with administration-issued credentials. Use the sidebar to mark class
                attendance{canManageTimetable ? ' or configure HOD timetable hours' : ''}.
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
                    <span>Role Access</span>
                    <strong>{canManageTimetable ? 'HOD (Timetable + Attendance)' : 'Faculty (Attendance)'}</strong>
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
                </div>
              )}
            </div>
          </div>
        )}
          </>
        )}
      </section>
    </div>
  );
}
