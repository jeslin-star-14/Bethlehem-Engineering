"""Student Portal routes: Dashboard (attendance), Personal Info, Class Attendance, Results, Leave, Other, Feedback."""

from collections import defaultdict
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import (
    AttendanceRecord,
    ExamResult,
    HostelRoommate,
    LeaveApplication,
    StudentEvent,
    StudentEventAlert,
    StudentFeedback,
    StudentProfile,
    User,
)
from app.schemas import (
    AttendanceRecordOut,
    EventBellToggleOut,
    ExamResultOut,
    HostelRoommateOut,
    LeaveApplicationCreate,
    LeaveApplicationOut,
    StudentAttendanceResponse,
    StudentDashboardResponse,
    StudentExamResultsResponse,
    StudentFeedbackCreate,
    StudentFeedbackOut,
    StudentFeesResponse,
    StudentOtherServicesResponse,
    StudentPersonalInfoResponse,
    SubjectAttendanceSummary,
    TimetableSlotOut,
    UpcomingEventOut,
)
from app.security import get_current_claims, get_current_user, record_audit_log

router = APIRouter(prefix="/student", tags=["Student Portal"])

GRADE_POINTS = {
    "O": 10.0,
    "A+": 9.0,
    "A": 8.5,
    "B+": 8.0,
    "B": 7.0,
    "C": 6.0,
    "P": 5.0,
    "F": 0.0,
}

MIN_REQUIRED_ATTENDANCE = 75.0


def _require_student_session(
    claims: dict[str, Any] = Depends(get_current_claims),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> tuple[User, StudentProfile]:
    """Ensure the caller holds an active Student Portal session."""
    session_role = claims.get("role", current_user.role)
    if current_user.role != "STUDENT" or session_role != "STUDENT":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student portal session required.",
        )

    loaded = db.scalar(
        select(User)
        .options(selectinload(User.student_profile))
        .where(User.id == current_user.id)
    )
    if not loaded or not loaded.student_profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile record not found.",
        )
    return loaded, loaded.student_profile


def _summarize_attendance(
    records: list[AttendanceRecord],
) -> tuple[int, int, int, int, int, float, float, list[SubjectAttendanceSummary]]:
    """Compute overall and subject-wise attendance figures from raw period rows."""
    by_subject: dict[tuple[str, str], dict[str, int]] = defaultdict(
        lambda: {"present": 0, "od": 0, "absent": 0, "total": 0}
    )
    present_total = 0
    od_total = 0
    absent_total = 0

    for row in records:
        bucket = by_subject[(row.subject_code, row.subject_name)]
        bucket["total"] += 1
        if row.status == "PRESENT":
            bucket["present"] += 1
            present_total += 1
        elif row.status == "OD":
            bucket["od"] += 1
            od_total += 1
        else:
            bucket["absent"] += 1
            absent_total += 1

    total_classes = len(records)
    attended_classes = present_total + od_total
    actual_pct = round((present_total / total_classes) * 100, 2) if total_classes > 0 else 100.0
    overall_pct = round((attended_classes / total_classes) * 100, 2) if total_classes > 0 else 100.0

    summaries: list[SubjectAttendanceSummary] = []
    for (code, name), counts in sorted(by_subject.items(), key=lambda item: item[0][0]):
        subj_attended = counts["present"] + counts["od"]
        subj_total = counts["total"]
        present_pct = round((counts["present"] / subj_total) * 100, 2) if subj_total > 0 else 100.0
        pct = round((subj_attended / subj_total) * 100, 2) if subj_total > 0 else 100.0
        subj_status = "Eligible" if pct >= MIN_REQUIRED_ATTENDANCE else "Low Attendance"
        summaries.append(
            SubjectAttendanceSummary(
                subject_code=code,
                subject_name=name,
                present_classes=counts["present"],
                attended_classes=subj_attended,
                od_classes=counts["od"],
                absent_classes=counts["absent"],
                total_classes=subj_total,
                present_percentage=present_pct,
                percentage=pct,
                status=subj_status,
            )
        )

    return (
        present_total,
        attended_classes,
        od_total,
        absent_total,
        total_classes,
        actual_pct,
        overall_pct,
        summaries,
    )


def _compute_gpa(rows: list[ExamResult]) -> float:
    total_credits = sum(r.credits for r in rows if r.credits > 0)
    if total_credits == 0:
        return 0.0
    weighted = sum(GRADE_POINTS.get(r.grade.upper(), 7.0) * r.credits for r in rows)
    return round(weighted / total_credits, 2)


NEAR_EVENT_DAYS = 3


def _department_timetable(department: str) -> dict[str, list[TimetableSlotOut]]:
    """Return a Mon-Fri 9-hour class timetable grid (Hour 1 Assembly .. Hour 9) tailored by department."""
    if department.startswith("Computer Science"):
        raw = {
            "Mon": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "CS402", "Database Management Systems", "CSE-201"),
                (3, 10, "Hour 3", "10:05 - 10:55", "CS402", "Database Management Systems", "CSE-201"),
                (4, 11, "Hour 4", "11:00 - 11:50", "CS402", "Database Management Systems", "CSE-201"),
                (7, 14, "Hour 7", "02:00 - 02:50", "CS404", "Design & Analysis of Algorithms", "CSE-203"),
                (8, 15, "Hour 8", "02:55 - 03:45", "CS404", "Design & Analysis of Algorithms", "CSE-203"),
                (9, 16, "Hour 9", "03:50 - 04:40", "CS404", "Design & Analysis of Algorithms", "CSE-203"),
            ],
            "Tue": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "CS403", "Computer Networks", "CSE-205"),
                (3, 10, "Hour 3", "10:05 - 10:55", "CS403", "Computer Networks", "CSE-205"),
                (4, 11, "Hour 4", "11:00 - 11:50", "CS403", "Computer Networks", "CSE-205"),
                (5, 12, "Hour 5", "11:55 - 12:45", "MENT", "Mentor Hour", "Lecture Hall I"),
                (7, 14, "Hour 7", "02:00 - 02:50", "CS401", "Operating Systems", "CSE-205"),
                (8, 15, "Hour 8", "02:55 - 03:45", "CS401", "Operating Systems", "CSE-205"),
            ],
            "Wed": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "CS401", "Operating Systems", "CSE-202"),
                (3, 10, "Hour 3", "10:05 - 10:55", "CS401", "Operating Systems", "CSE-202"),
                (4, 11, "Hour 4", "11:00 - 11:50", "CS401", "Operating Systems", "CSE-202"),
                (7, 14, "Hour 7", "02:00 - 02:50", "CS405", "Software Engineering", "CSE-205"),
                (8, 15, "Hour 8", "02:55 - 03:45", "CS405", "Software Engineering", "CSE-205"),
                (9, 16, "Hour 9", "03:50 - 04:40", "CS405", "Software Engineering", "CSE-205"),
            ],
            "Thu": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "CS401L", "Operating Systems Lab", "Lab Block B"),
                (3, 10, "Hour 3", "10:05 - 10:55", "CS401L", "Operating Systems Lab", "Lab Block B"),
                (4, 11, "Hour 4", "11:00 - 11:50", "CS404L", "Algorithms Lab", "Lab Block A"),
                (5, 12, "Hour 5", "11:55 - 12:45", "CS404L", "Algorithms Lab", "Lab Block A"),
                (7, 14, "Hour 7", "02:00 - 02:50", "CS402", "Database Management Systems", "CSE-205"),
                (8, 15, "Hour 8", "02:55 - 03:45", "CS402", "Database Management Systems", "CSE-205"),
                (9, 16, "Hour 9", "03:50 - 04:40", "CS402", "Database Management Systems", "CSE-205"),
            ],
            "Fri": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "CS405L", "Software Engineering Lab", "Lab Block B"),
                (3, 10, "Hour 3", "10:05 - 10:55", "CS405L", "Software Engineering Lab", "Lab Block B"),
                (4, 11, "Hour 4", "11:00 - 11:50", "CS402L", "DBMS Lab", "Lab Block A"),
                (5, 12, "Hour 5", "11:55 - 12:45", "CS402L", "DBMS Lab", "Lab Block A"),
                (7, 14, "Hour 7", "02:00 - 02:50", "CS403L", "Computer Networks Lab", "Lab Block A"),
                (8, 15, "Hour 8", "02:55 - 03:45", "CS403L", "Computer Networks Lab", "Lab Block A"),
            ],
        }
    else:
        raw = {
            "Mon": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "EC201", "Electronic Circuits", "ECE-104"),
                (3, 10, "Hour 3", "10:05 - 10:55", "EC202", "Signals & Systems", "ECE-104"),
                (4, 11, "Hour 4", "11:00 - 11:50", "EC203", "Digital Logic Design", "ECE-104"),
                (7, 14, "Hour 7", "02:00 - 02:50", "EC211", "Analog Electronics Lab", "ECE Lab 2"),
                (8, 15, "Hour 8", "02:55 - 03:45", "EC211", "Analog Electronics Lab", "ECE Lab 2"),
            ],
            "Tue": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "EC202", "Signals & Systems", "ECE-104"),
                (3, 10, "Hour 3", "10:05 - 10:55", "EC203", "Digital Logic Design", "ECE-104"),
                (4, 11, "Hour 4", "11:00 - 11:50", "EC201", "Electronic Circuits", "ECE-104"),
                (5, 12, "Hour 5", "11:55 - 12:45", "MA202", "Engineering Mathematics II", "ECE-104"),
            ],
            "Wed": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "EC203", "Digital Logic Design", "ECE-104"),
                (3, 10, "Hour 3", "10:05 - 10:55", "EC201", "Electronic Circuits", "ECE-104"),
                (4, 11, "Hour 4", "11:00 - 11:50", "MA202", "Engineering Mathematics II", "ECE-104"),
                (7, 14, "Hour 7", "02:00 - 02:50", "EC212", "Digital Design Lab", "ECE Lab 1"),
                (8, 15, "Hour 8", "02:55 - 03:45", "EC212", "Digital Design Lab", "ECE Lab 1"),
            ],
            "Thu": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "EC201", "Electronic Circuits", "ECE-104"),
                (3, 10, "Hour 3", "10:05 - 10:55", "EC202", "Signals & Systems", "ECE-104"),
                (4, 11, "Hour 4", "11:00 - 11:50", "EC203", "Digital Logic Design", "ECE-104"),
                (7, 14, "Hour 7", "02:00 - 02:50", "MENT", "Mentor Hour", "ECE-104"),
            ],
            "Fri": [
                (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
                (2, 9, "Hour 2", "09:10 - 10:00", "MA202", "Engineering Mathematics II", "ECE-104"),
                (3, 10, "Hour 3", "10:05 - 10:55", "EC202", "Signals & Systems", "ECE-104"),
                (4, 11, "Hour 4", "11:00 - 11:50", "EC201", "Electronic Circuits", "ECE-104"),
                (5, 12, "Hour 5", "11:55 - 12:45", "EC203", "Digital Logic Design", "ECE-104"),
            ],
        }

    return {
        day: [
            TimetableSlotOut(
                hour_number=hr,
                start_hour=sh,
                period=p,
                time_slot=t,
                subject_code=c,
                subject_name=n,
                room=r,
            )
            for hr, sh, p, t, c, n, r in slots
        ]
        for day, slots in raw.items()
    }


def _to_upcoming_event_out(
    ev: StudentEvent,
    today: date,
    alerted_event_ids: set[int],
) -> UpcomingEventOut | None:
    """Convert StudentEvent to UpcomingEventOut and mark near-date alerts (0..3 days)."""
    try:
        ev_date = date.fromisoformat(ev.event_date)
    except ValueError:
        return None
    days_remaining = (ev_date - today).days
    if days_remaining < 0:
        return None
    return UpcomingEventOut(
        id=ev.id,
        title=ev.title,
        event_date=ev.event_date,
        event_time=ev.event_time,
        venue=ev.venue,
        category=ev.category,
        description=ev.description,
        days_remaining=days_remaining,
        is_near=days_remaining <= NEAR_EVENT_DAYS,
        alert_enabled=ev.id in alerted_event_ids,
    )


def _list_upcoming_events(db: Session, student_id: int) -> list[UpcomingEventOut]:
    today = date.today()
    alerted_ids = set(
        db.scalars(
            select(StudentEventAlert.event_id).where(
                StudentEventAlert.student_id == student_id
            )
        ).all()
    )
    rows = list(
        db.scalars(
            select(StudentEvent)
            .where(StudentEvent.student_id.is_(None))
            .order_by(StudentEvent.event_date.asc(), StudentEvent.id.asc())
        ).all()
    )
    items: list[UpcomingEventOut] = []
    for row in rows:
        converted = _to_upcoming_event_out(row, today, alerted_ids)
        if converted is not None:
            items.append(converted)
    return items


@router.get("/dashboard", response_model=StudentDashboardResponse)
def get_student_dashboard(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentDashboardResponse:
    """Dashboard endpoint focused on live attendance checking and academic overview."""
    user, sp = ctx
    records = list(
        db.scalars(
            select(AttendanceRecord)
            .where(AttendanceRecord.student_id == sp.id)
            .order_by(AttendanceRecord.attendance_date.desc(), AttendanceRecord.id.desc())
        ).all()
    )
    present_total, attended, od_count, absent_count, total, _actual_pct, pct, summaries = (
        _summarize_attendance(records)
    )

    pending_leaves = len(
        list(
            db.scalars(
                select(LeaveApplication.id).where(
                    LeaveApplication.student_id == sp.id,
                    LeaveApplication.status == "PENDING",
                )
            ).all()
        )
    )
    all_results = list(
        db.scalars(select(ExamResult).where(ExamResult.student_id == sp.id)).all()
    )
    credits_earned = sum(r.credits for r in all_results if r.result_status.upper() == "PASS")
    total_arrears = sum(1 for r in all_results if r.result_status.upper() != "PASS")

    eligibility = (
        "Eligible for University Exams"
        if pct >= MIN_REQUIRED_ATTENDANCE
        else "Attendance Below 75% Threshold"
    )

    return StudentDashboardResponse(
        student_name=user.full_name,
        reg_no=sp.reg_no,
        department=sp.department,
        programme=sp.programme,
        semester=sp.semester,
        section=sp.section,
        photo_url=sp.photo_url,
        overall_percentage=pct,
        attended_classes=attended,
        od_classes=od_count,
        absent_classes=absent_count,
        total_classes=total,
        credits_earned=credits_earned,
        total_arrears=total_arrears,
        eligibility_status=eligibility,
        minimum_required_percentage=MIN_REQUIRED_ATTENDANCE,
        subject_summary=summaries,
        recent_classes=[AttendanceRecordOut.model_validate(r) for r in records[:6]],
        pending_leaves_count=pending_leaves,
        latest_cgpa=_compute_gpa(all_results),
        timetable=_department_timetable(sp.department),
        upcoming_events=_list_upcoming_events(db, sp.id),
    )


@router.get("/events", response_model=list[UpcomingEventOut])
def list_student_events(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> list[UpcomingEventOut]:
    """Return upcoming campus events sorted by date along with student bell state."""
    _user, sp = ctx
    return _list_upcoming_events(db, sp.id)


@router.post("/events", status_code=status.HTTP_403_FORBIDDEN)
def reject_student_event_mutation(
    _ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
) -> None:
    """Students are restricted from adding or modifying institutional events."""
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Students cannot add or edit institutional events.",
    )


@router.post("/events/{event_id}/bell", response_model=EventBellToggleOut)
def toggle_event_bell_alert(
    event_id: int,
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> EventBellToggleOut:
    """Toggle bell reminder alert for an upcoming campus event for the signed-in student."""
    _user, sp = ctx
    ev = db.scalar(
        select(StudentEvent).where(
            StudentEvent.id == event_id,
            StudentEvent.student_id.is_(None),
        )
    )
    if not ev:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found.",
        )

    existing = db.scalar(
        select(StudentEventAlert).where(
            StudentEventAlert.student_id == sp.id,
            StudentEventAlert.event_id == event_id,
        )
    )
    if existing:
        db.delete(existing)
        db.commit()
        return EventBellToggleOut(event_id=event_id, alert_enabled=False)

    db.add(StudentEventAlert(student_id=sp.id, event_id=event_id))
    db.commit()
    return EventBellToggleOut(event_id=event_id, alert_enabled=True)


@router.get("/personal-info", response_model=StudentPersonalInfoResponse)
def get_personal_info(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentPersonalInfoResponse:
    """Return student personal details, family/guardian records, residence, and roommates."""
    user, sp = ctx
    roommates: list[HostelRoommateOut] = []
    if sp.is_hosteler:
        rm_rows = list(
            db.scalars(
                select(HostelRoommate)
                .where(HostelRoommate.student_id == sp.id)
                .order_by(HostelRoommate.id.asc())
            ).all()
        )
        roommates = [
            HostelRoommateOut(name=rm.roommate_name, reg_no=rm.roommate_reg_no)
            for rm in rm_rows
        ]

    return StudentPersonalInfoResponse(
        full_name=user.full_name,
        reg_no=sp.reg_no,
        date_of_birth=sp.date_of_birth,
        gender=sp.gender,
        blood_group=sp.blood_group,
        aadhar_number=sp.aadhar_number,
        nationality=sp.nationality,
        nativity=sp.nativity,
        personal_email=sp.personal_email,
        religion=sp.religion,
        denomination=sp.denomination,
        mother_tongue=sp.mother_tongue,
        community=sp.community,
        caste=sp.caste,
        preferred_communication=sp.preferred_communication,
        email=user.email,
        google_email=user.google_email,
        student_phone=sp.student_phone,
        department=sp.department,
        programme=sp.programme,
        semester=sp.semester,
        student_status=sp.student_status,
        admission_batch=sp.admission_batch,
        admitted_semester=sp.admitted_semester,
        admission_type=sp.admission_type,
        admission_quota=sp.admission_quota,
        entrance_exam_type=sp.entrance_exam_type,
        entrance_total_marks=sp.entrance_total_marks,
        entrance_marks_scored=sp.entrance_marks_scored,
        entrance_rank=sp.entrance_rank,
        date_of_admission=sp.date_of_admission,
        joined_date=sp.joined_date,
        has_guardian_only=sp.has_guardian_only,
        father_name=None if sp.has_guardian_only else sp.father_name,
        father_phone=None if sp.has_guardian_only else sp.father_phone,
        father_email=None if sp.has_guardian_only else sp.father_email,
        father_qualification=None if sp.has_guardian_only else sp.father_qualification,
        father_occupation=None if sp.has_guardian_only else sp.father_occupation,
        father_office_address=None if sp.has_guardian_only else sp.father_office_address,
        father_annual_income=None if sp.has_guardian_only else sp.father_annual_income,
        mother_name=None if sp.has_guardian_only else sp.mother_name,
        mother_phone=None if sp.has_guardian_only else sp.mother_phone,
        mother_email=None if sp.has_guardian_only else sp.mother_email,
        mother_qualification=None if sp.has_guardian_only else sp.mother_qualification,
        mother_occupation=None if sp.has_guardian_only else sp.mother_occupation,
        mother_office_address=None if sp.has_guardian_only else sp.mother_office_address,
        mother_annual_income=None if sp.has_guardian_only else sp.mother_annual_income,
        guardian_name=sp.guardian_name,
        guardian_phone=sp.guardian_phone,
        guardian_email=sp.guardian_email,
        guardian_qualification=sp.guardian_qualification,
        guardian_occupation=sp.guardian_occupation,
        guardian_office_address=sp.guardian_office_address,
        guardian_annual_income=sp.guardian_annual_income,
        house_address=sp.house_address,
        is_hosteler=sp.is_hosteler,
        residence_type="Hosteler" if sp.is_hosteler else "Day Scholar",
        hostel_name=sp.hostel_name if sp.is_hosteler else None,
        hostel_room_no=sp.hostel_room_no if sp.is_hosteler else None,
        warden_contact=sp.warden_contact if sp.is_hosteler else None,
        roommates=roommates,
    )


@router.get("/attendance", response_model=StudentAttendanceResponse)
def get_class_attendance(
    subject_code: str | None = Query(default=None),
    attendance_status: str | None = Query(default=None, alias="status"),
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentAttendanceResponse:
    """Return period-wise class attendance log and subject breakdown with optional filters."""
    _user, sp = ctx
    all_records = list(
        db.scalars(
            select(AttendanceRecord)
            .where(AttendanceRecord.student_id == sp.id)
            .order_by(AttendanceRecord.attendance_date.desc(), AttendanceRecord.id.desc())
        ).all()
    )
    present_total, attended, od_count, absent_count, total, actual_pct, pct, summaries = (
        _summarize_attendance(all_records)
    )

    subjects = [
        {"subject_code": item.subject_code, "subject_name": item.subject_name}
        for item in summaries
    ]

    filtered = all_records
    if subject_code and subject_code.strip().upper() != "ALL":
        code_clean = subject_code.strip().upper()
        filtered = [r for r in filtered if r.subject_code.upper() == code_clean]
    if attendance_status and attendance_status.strip().upper() != "ALL":
        status_clean = attendance_status.strip().upper()
        filtered = [r for r in filtered if r.status.upper() == status_clean]

    current_term = f"2026-27 {'Even' if sp.semester % 2 == 0 else 'Odd'} Semester"
    return StudentAttendanceResponse(
        overall_percentage=pct,
        actual_percentage=actual_pct,
        od_corrected_percentage=pct,
        present_classes=present_total,
        attended_classes=attended,
        od_classes=od_count,
        absent_classes=absent_count,
        total_classes=total,
        academic_terms=[current_term, "2025-26 Odd Semester"],
        selected_term=current_term,
        subjects=subjects,
        subject_summary=summaries,
        records=[AttendanceRecordOut.model_validate(r) for r in filtered],
        timetable=_department_timetable(sp.department),
    )


@router.get("/exam-results", response_model=StudentExamResultsResponse)
def get_exam_results(
    semester: int | None = Query(default=None),
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentExamResultsResponse:
    """Return examination results and GPA calculation for the student."""
    _user, sp = ctx
    all_results = list(
        db.scalars(
            select(ExamResult)
            .where(ExamResult.student_id == sp.id)
            .order_by(ExamResult.semester.desc(), ExamResult.subject_code.asc())
        ).all()
    )
    semesters = sorted({r.semester for r in all_results}, reverse=True)
    selected_sem = semester if (semester is not None and semester in semesters) else None

    display_rows = (
        [r for r in all_results if r.semester == selected_sem]
        if selected_sem is not None
        else all_results
    )

    sgpa = _compute_gpa(display_rows)
    cgpa = _compute_gpa(all_results)
    total_credits = sum(r.credits for r in display_rows)
    passed_count = sum(1 for r in display_rows if r.result_status.upper() == "PASS")
    failed_count = sum(1 for r in display_rows if r.result_status.upper() != "PASS")

    return StudentExamResultsResponse(
        available_semesters=semesters,
        selected_semester=selected_sem,
        sgpa=sgpa,
        cgpa=cgpa,
        total_credits=total_credits,
        passed_count=passed_count,
        failed_count=failed_count,
        results=[ExamResultOut.model_validate(r) for r in display_rows],
    )


@router.get("/leaves", response_model=list[LeaveApplicationOut])
def list_leaves(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> list[LeaveApplicationOut]:
    """List leave applications submitted by the signed-in student."""
    _user, sp = ctx
    leaves = list(
        db.scalars(
            select(LeaveApplication)
            .where(LeaveApplication.student_id == sp.id)
            .order_by(LeaveApplication.id.desc())
        ).all()
    )
    return [LeaveApplicationOut.model_validate(item) for item in leaves]


@router.post("/leaves", response_model=LeaveApplicationOut, status_code=status.HTTP_201_CREATED)
def apply_leave(
    payload: LeaveApplicationCreate,
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> LeaveApplicationOut:
    """Submit a new student leave application."""
    user, sp = ctx
    if payload.to_date < payload.from_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="To Date cannot be earlier than From Date.",
        )

    leave = LeaveApplication(
        student_id=sp.id,
        leave_type=payload.leave_type.strip(),
        from_date=payload.from_date,
        to_date=payload.to_date,
        reason=payload.reason.strip(),
        status="PENDING",
    )
    db.add(leave)
    db.flush()

    record_audit_log(
        db,
        actor_user_id=user.id,
        actor_role="STUDENT",
        action="STUDENT_APPLY_LEAVE",
        target_type="LEAVE_APPLICATION",
        target_id=str(leave.id),
        detail=f"{sp.reg_no} applied for {leave.leave_type} ({leave.from_date} to {leave.to_date}).",
    )
    db.commit()
    db.refresh(leave)
    return LeaveApplicationOut.model_validate(leave)


@router.get("/fees", response_model=StudentFeesResponse)
def get_student_fees(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
) -> StudentFeesResponse:
    """Return semester fee summary and particulars for the student."""
    _user, sp = ctx
    tuition_inr = 38500
    exam_lab_inr = 10000
    total_inr = tuition_inr + exam_lab_inr
    paid_inr = 35000
    balance_inr = total_inr - paid_inr

    return StudentFeesResponse(
        semester=sp.semester,
        academic_year="2026-2027",
        tuition_and_exam_fee_inr=total_inr,
        paid_inr=paid_inr,
        balance_due_inr=balance_inr,
        due_date="2026-12-31",
        hostel_fee_status=(
            f"Included in Semester {sp.semester} Hostel Ledger"
            if sp.is_hosteler
            else "Not Applicable (Day Scholar)"
        ),
        payment_status="Partially Paid" if balance_inr > 0 else "Paid",
        line_items=[
            {"particular": f"Semester {sp.semester} Tuition Fee", "amount_inr": tuition_inr, "status": "Paid ₹35,000"},
            {"particular": "Laboratory & University Exam Fee", "amount_inr": exam_lab_inr, "status": "Due"},
        ],
    )


@router.get("/other-services", response_model=StudentOtherServicesResponse)
def get_other_services(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentOtherServicesResponse:
    """Return hall ticket readiness, fee overview, academic mentor info, and notices."""
    _user, sp = ctx
    records = list(
        db.scalars(select(AttendanceRecord).where(AttendanceRecord.student_id == sp.id)).all()
    )
    _present, _att, _od, _abs, _tot, _actual_pct, pct, _sum = _summarize_attendance(records)
    eligible = pct >= MIN_REQUIRED_ATTENDANCE

    return StudentOtherServicesResponse(
        hall_ticket={
            "exam_session": "Nov / Dec 2026 University Examinations",
            "eligible": eligible,
            "status_label": "Eligible — Download opens 7 days before exam"
            if eligible
            else "Hold — Attendance below 75%",
            "attendance_percentage": f"{pct}%",
        },
        fee_summary={
            "semester": sp.semester,
            "tuition_and_exam_fee_inr": 48500,
            "paid_inr": 35000,
            "balance_due_inr": 13500,
            "due_date": "2026-12-31",
            "hostel_fee_status": "Included in Semester 4 Hostel Ledger"
            if sp.is_hosteler
            else "Not Applicable (Day Scholar)",
        },
        academic_mentor={
            "mentor_name": "Dr. Priya Krishnan",
            "designation": "Associate Professor & Class Mentor",
            "department": sp.department,
            "email": "priya.krishnan@bethlehem.edu",
            "office_hours": "Mon–Fri, 03:30 PM – 04:30 PM",
        },
        notices=[
            {
                "date": "2026-12-05",
                "title": "Even Semester Course Registration",
                "detail": "Students are advised to verify elective selections with their class mentor before Dec 18.",
            },
            {
                "date": "2026-12-02",
                "title": "Internal Assessment Mark Verification",
                "detail": "Discrepancies in internal marks should be reported to the Department Exam Cell within 5 working days.",
            },
            {
                "date": "2026-11-29",
                "title": "Library Extended Working Hours",
                "detail": "Central Library reading hall remains open until 8:30 PM on all working days.",
            },
        ],
    )


@router.get("/feedback", response_model=list[StudentFeedbackOut])
def list_feedback(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> list[StudentFeedbackOut]:
    """List feedback entries submitted by the signed-in student."""
    _user, sp = ctx
    items = list(
        db.scalars(
            select(StudentFeedback)
            .where(StudentFeedback.student_id == sp.id)
            .order_by(StudentFeedback.id.desc())
        ).all()
    )
    return [StudentFeedbackOut.model_validate(item) for item in items]


@router.post("/feedback", response_model=StudentFeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: StudentFeedbackCreate,
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentFeedbackOut:
    """Submit student feedback to department or campus administration."""
    user, sp = ctx
    feedback = StudentFeedback(
        student_id=sp.id,
        category=payload.category.strip(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        status="SUBMITTED",
    )
    db.add(feedback)
    db.flush()

    record_audit_log(
        db,
        actor_user_id=user.id,
        actor_role="STUDENT",
        action="STUDENT_SUBMIT_FEEDBACK",
        target_type="STUDENT_FEEDBACK",
        target_id=str(feedback.id),
        detail=f"{sp.reg_no} submitted feedback under '{feedback.category}'.",
    )
    db.commit()
    db.refresh(feedback)
    return StudentFeedbackOut.model_validate(feedback)
