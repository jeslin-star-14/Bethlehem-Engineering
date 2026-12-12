"""Student Portal routes: Dashboard (attendance), Personal Info, Class Attendance, Results, Leave, Other, Feedback."""

import base64
from collections import defaultdict
from datetime import date, datetime
import hashlib
import hmac
import json
import re
from typing import Any
from urllib import request as urllib_request
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.models import (
    AttendanceRecord,
    CourseAttendance,
    ExamResult,
    HostelRoommate,
    LabPracticumConfig,
    LeaveApplication,
    StudentEvent,
    StudentEventAlert,
    StudentFeedback,
    StudentFeeTransaction,
    StudentInternalMark,
    StudentPayableFee,
    StudentPracticumMark,
    StudentProfile,
    TimetableSlot,
    User,
)
from app.schemas import (
    AttendanceRecordOut,
    EventBellToggleOut,
    ExamResultOut,
    FeeVerifyPayableRequest,
    FeeVerifyPayableResponse,
    HallTicketOut,
    HallTicketPaperOut,
    HostelRoommateOut,
    InternalMarkOut,
    InternalSeatingOut,
    LeaveApplicationCreate,
    LeaveApplicationOut,
    PayableFeeItemOut,
    PracticalMarkOut,
    PracticumItemOut,
    RazorpayCreateOrderRequest,
    RazorpayCreateOrderResponse,
    RazorpayVerifyPaymentRequest,
    RazorpayVerifyPaymentResponse,
    SemesterGpaSummaryOut,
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
from app.seed import ensure_student_fee_ledger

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
    """Compute overall and subject-wise attendance figures from raw period rows.

    Rules:
    - Total hours increments for every recorded period (PRESENT, OD, MEDICAL, ABSENT).
    - Physical attendance (present_classes / actual_percentage) counts PRESENT only.
    - OD Corrected awards 1/4 (0.25) attendance credit per OD hour, added only in
      OD Corrected percentage (never in physical attendance).
    """
    by_subject: dict[tuple[str, str], dict[str, int]] = defaultdict(
        lambda: {"present": 0, "od": 0, "absent": 0, "total": 0}
    )
    present_total = 0
    od_total = 0
    absent_total = 0

    for row in records:
        bucket = by_subject[(row.subject_code, row.subject_name)]
        bucket["total"] += 1
        status_upper = (row.status or "").strip().upper()
        if status_upper in {"PRESENT", "P"}:
            bucket["present"] += 1
            present_total += 1
        elif status_upper in {"OD", "O", "ON DUTY"}:
            bucket["od"] += 1
            od_total += 1
        else:
            bucket["absent"] += 1
            absent_total += 1

    total_classes = len(records)
    attended_classes = present_total
    actual_pct = round((present_total / total_classes) * 100, 2) if total_classes > 0 else 100.0
    od_corrected_pct = (
        round(((present_total + (od_total * 0.25)) / total_classes) * 100, 2)
        if total_classes > 0
        else 100.0
    )

    summaries: list[SubjectAttendanceSummary] = []
    for (code, name), counts in sorted(by_subject.items(), key=lambda item: item[0][0]):
        subj_present = counts["present"]
        subj_total = counts["total"]
        present_pct = round((subj_present / subj_total) * 100, 2) if subj_total > 0 else 100.0
        subj_od_corrected_pct = (
            round(((subj_present + (counts["od"] * 0.25)) / subj_total) * 100, 2)
            if subj_total > 0
            else 100.0
        )
        subj_status = (
            "Eligible" if subj_od_corrected_pct >= MIN_REQUIRED_ATTENDANCE else "Low Attendance"
        )
        summaries.append(
            SubjectAttendanceSummary(
                subject_code=code,
                subject_name=name,
                present_classes=subj_present,
                attended_classes=subj_present,
                od_classes=counts["od"],
                absent_classes=counts["absent"],
                total_classes=subj_total,
                present_percentage=present_pct,
                percentage=subj_od_corrected_pct,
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
        od_corrected_pct,
        summaries,
    )


def _current_academic_term(semester: int) -> str:
    return f"2026-27 {'Even' if semester % 2 == 0 else 'Odd'} Semester"


def _course_rows_to_summaries(
    rows: list[CourseAttendance],
) -> tuple[int, int, int, int, int, float, float, list[SubjectAttendanceSummary]]:
    """Convert persisted CourseAttendance ORM rows into overall totals + subject summaries."""
    present_total = sum(r.present_hours for r in rows)
    od_total = sum(r.od_hours for r in rows)
    absent_total = sum(r.absent_hours for r in rows)
    total_classes = sum(r.total_hours for r in rows)
    actual_pct = round((present_total / total_classes) * 100, 2) if total_classes > 0 else 100.0
    od_corrected_pct = (
        round(((present_total + (od_total * 0.25)) / total_classes) * 100, 2)
        if total_classes > 0
        else 100.0
    )
    summaries = [
        SubjectAttendanceSummary(
            subject_code=r.subject_code,
            subject_name=r.subject_name,
            present_classes=r.present_hours,
            attended_classes=r.present_hours,
            od_classes=r.od_hours,
            absent_classes=r.absent_hours,
            total_classes=r.total_hours,
            present_percentage=r.present_percentage,
            percentage=r.od_corrected_percentage,
            status=r.status,
        )
        for r in sorted(rows, key=lambda item: item.subject_code)
    ]
    return (
        present_total,
        present_total,
        od_total,
        absent_total,
        total_classes,
        actual_pct,
        od_corrected_pct,
        summaries,
    )


def _sync_course_attendance_for_term(
    db: Session,
    student_id: int,
    academic_term: str,
    summaries: list[SubjectAttendanceSummary],
) -> list[CourseAttendance]:
    """Persist computed course-wise attendance summaries into student_course_attendance."""
    existing_rows = list(
        db.scalars(
            select(CourseAttendance).where(
                CourseAttendance.student_id == student_id,
                CourseAttendance.academic_term == academic_term,
            )
        ).all()
    )
    by_code = {row.subject_code: row for row in existing_rows}
    changed = False

    for s in summaries:
        row = by_code.get(s.subject_code)
        if row is None:
            row = CourseAttendance(
                student_id=student_id,
                academic_term=academic_term,
                subject_code=s.subject_code,
                subject_name=s.subject_name,
                total_hours=s.total_classes,
                present_hours=s.present_classes,
                od_hours=s.od_classes,
                absent_hours=s.absent_classes,
                present_percentage=s.present_percentage,
                od_corrected_percentage=s.percentage,
                status=s.status,
            )
            db.add(row)
            by_code[s.subject_code] = row
            changed = True
        else:
            if (
                row.subject_name != s.subject_name
                or row.total_hours != s.total_classes
                or row.present_hours != s.present_classes
                or row.od_hours != s.od_classes
                or row.absent_hours != s.absent_classes
                or row.present_percentage != s.present_percentage
                or row.od_corrected_percentage != s.percentage
                or row.status != s.status
            ):
                row.subject_name = s.subject_name
                row.total_hours = s.total_classes
                row.present_hours = s.present_classes
                row.od_hours = s.od_classes
                row.absent_hours = s.absent_classes
                row.present_percentage = s.present_percentage
                row.od_corrected_percentage = s.percentage
                row.status = s.status
                changed = True

    if changed:
        db.commit()

    return sorted(by_code.values(), key=lambda item: item.subject_code)


def _compute_gpa(rows: list[ExamResult]) -> float:
    total_credits = sum(r.credits for r in rows if r.credits > 0)
    if total_credits == 0:
        return 0.0
    weighted = sum(GRADE_POINTS.get(r.grade.upper(), 7.0) * r.credits for r in rows)
    return round(weighted / total_credits, 2)


NEAR_EVENT_DAYS = 3


def _load_student_timetable(
    db: Session, department: str, semester: int
) -> dict[str, list[TimetableSlotOut]]:
    """Load the live SQLite timetable slots for a student's department and semester."""
    rows = list(
        db.scalars(
            select(TimetableSlot)
            .where(
                func.lower(TimetableSlot.department) == department.strip().lower(),
                TimetableSlot.semester == semester,
            )
            .order_by(TimetableSlot.hour_number.asc())
        ).all()
    )
    grouped: dict[str, list[TimetableSlotOut]] = {
        "Mon": [],
        "Tue": [],
        "Wed": [],
        "Thu": [],
        "Fri": [],
    }
    for slot in rows:
        day_list = grouped.setdefault(slot.day_of_week, [])
        day_list.append(
            TimetableSlotOut(
                hour_number=slot.hour_number,
                start_hour=slot.start_hour,
                period=slot.period_label,
                time_slot=slot.time_slot,
                subject_code=slot.subject_code,
                subject_name=slot.subject_name,
                room=slot.room,
            )
        )
    return grouped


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
    current_term = _current_academic_term(sp.semester)
    records = list(
        db.scalars(
            select(AttendanceRecord)
            .where(
                AttendanceRecord.student_id == sp.id,
                AttendanceRecord.academic_term == current_term,
            )
            .order_by(AttendanceRecord.attendance_date.desc(), AttendanceRecord.id.desc())
        ).all()
    )
    present_total, attended, od_count, absent_count, total, actual_pct, _od_corrected_pct, computed_summaries = (
        _summarize_attendance(records)
    )
    db_course_rows = _sync_course_attendance_for_term(
        db, sp.id, current_term, computed_summaries
    )
    _, _, _, _, _, _, _, summaries = _course_rows_to_summaries(db_course_rows)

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
        if actual_pct >= MIN_REQUIRED_ATTENDANCE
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
        overall_percentage=actual_pct,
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
        timetable=_load_student_timetable(db, sp.department, sp.semester),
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
    academic_term: str | None = Query(default=None),
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentAttendanceResponse:
    """Return period-wise class attendance log and DB-backed course-wise breakdown by term."""
    _user, sp = ctx
    current_term = _current_academic_term(sp.semester)
    selected_term = academic_term.strip() if academic_term and academic_term.strip() else current_term

    stored_terms = list(
        db.scalars(
            select(CourseAttendance.academic_term)
            .where(CourseAttendance.student_id == sp.id)
            .distinct()
        ).all()
    )
    term_options = [current_term] + sorted(
        {t for t in stored_terms if t != current_term},
        reverse=True,
    )
    if selected_term not in term_options:
        term_options.append(selected_term)

    all_records = list(
        db.scalars(
            select(AttendanceRecord)
            .where(
                AttendanceRecord.student_id == sp.id,
                AttendanceRecord.academic_term == selected_term,
            )
            .order_by(AttendanceRecord.attendance_date.desc(), AttendanceRecord.id.desc())
        ).all()
    )

    if all_records:
        (
            present_total,
            attended,
            od_count,
            absent_count,
            total,
            actual_pct,
            od_corrected_pct,
            computed_summaries,
        ) = _summarize_attendance(all_records)
        db_course_rows = _sync_course_attendance_for_term(
            db, sp.id, selected_term, computed_summaries
        )
        _, _, _, _, _, _, _, summaries = _course_rows_to_summaries(db_course_rows)
    else:
        db_course_rows = list(
            db.scalars(
                select(CourseAttendance)
                .where(
                    CourseAttendance.student_id == sp.id,
                    CourseAttendance.academic_term == selected_term,
                )
                .order_by(CourseAttendance.subject_code.asc())
            ).all()
        )
        (
            present_total,
            attended,
            od_count,
            absent_count,
            total,
            actual_pct,
            od_corrected_pct,
            summaries,
        ) = _course_rows_to_summaries(db_course_rows)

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

    return StudentAttendanceResponse(
        overall_percentage=actual_pct,
        actual_percentage=actual_pct,
        od_corrected_percentage=od_corrected_pct,
        present_classes=present_total,
        attended_classes=attended,
        od_classes=od_count,
        absent_classes=absent_count,
        total_classes=total,
        academic_terms=term_options,
        selected_term=selected_term,
        subjects=subjects,
        subject_summary=summaries,
        records=[AttendanceRecordOut.model_validate(r) for r in filtered],
        timetable=_load_student_timetable(db, sp.department, sp.semester),
    )


@router.get("/course-attendance", response_model=list[SubjectAttendanceSummary])
def get_course_wise_attendance(
    academic_term: str | None = Query(default=None),
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> list[SubjectAttendanceSummary]:
    """Return persisted DB course-wise attendance rows for the selected academic term."""
    _user, sp = ctx
    selected_term = (
        academic_term.strip()
        if academic_term and academic_term.strip()
        else _current_academic_term(sp.semester)
    )
    rows = list(
        db.scalars(
            select(CourseAttendance)
            .where(
                CourseAttendance.student_id == sp.id,
                CourseAttendance.academic_term == selected_term,
            )
            .order_by(CourseAttendance.subject_code.asc())
        ).all()
    )
    _, _, _, _, _, _, _, summaries = _course_rows_to_summaries(rows)
    return summaries


@router.get("/exam-results", response_model=StudentExamResultsResponse)
def get_exam_results(
    semester: int | None = Query(default=None),
    internal_semester: int | None = Query(default=None),
    practical_semester: int | None = Query(default=None),
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentExamResultsResponse:
    """Return examination results, internal seating, internal marks, hall ticket, and practical marks."""
    user, sp = ctx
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

    # Automatic semester-by-semester SGPA & running CGPA progression (Sem 1 -> Current/Published)
    results_by_sem: dict[int, list[ExamResult]] = defaultdict(list)
    for row in all_results:
        results_by_sem[row.semester].append(row)
    max_sem = max([sp.semester] + list(results_by_sem.keys())) if (all_results or sp.semester) else 1
    semester_gpa_history: list[SemesterGpaSummaryOut] = []
    for sem_num in range(1, max_sem + 1):
        sem_rows = results_by_sem.get(sem_num, [])
        upto_rows = [r for r in all_results if r.semester <= sem_num]
        sem_sgpa = _compute_gpa(sem_rows)
        running_cgpa = _compute_gpa(upto_rows)
        sem_credits = sum(r.credits for r in sem_rows if r.result_status.upper() == "PASS")
        sem_passed = sum(1 for r in sem_rows if r.result_status.upper() == "PASS")
        sem_arrears = sum(1 for r in sem_rows if r.result_status.upper() != "PASS")
        semester_gpa_history.append(
            SemesterGpaSummaryOut(
                semester=sem_num,
                term_label=f"{'Even Sem' if sem_num % 2 == 0 else 'Odd Sem'} (Sem {sem_num})",
                sgpa=sem_sgpa,
                cumulative_cgpa=running_cgpa,
                credits=sem_credits,
                passed_count=sem_passed,
                arrears_count=sem_arrears,
                published=len(sem_rows) > 0,
            )
        )
    latest_pub = next((item for item in reversed(semester_gpa_history) if item.published), None)
    latest_sgpa = latest_pub.sgpa if latest_pub else 0.0
    latest_sgpa_semester = latest_pub.semester if latest_pub else None
    total_credits_all = sum(r.credits for r in all_results if r.result_status.upper() == "PASS")
    total_passed_all = sum(1 for r in all_results if r.result_status.upper() == "PASS")
    total_arrears_all = sum(1 for r in all_results if r.result_status.upper() != "PASS")

    all_internal_rows = list(
        db.scalars(
            select(StudentInternalMark)
            .where(StudentInternalMark.student_id == sp.id)
            .order_by(
                StudentInternalMark.semester.desc(),
                StudentInternalMark.assessment_name.asc(),
                StudentInternalMark.subject_code.asc(),
            )
        ).all()
    )
    internal_sems = sorted({r.semester for r in all_internal_rows} | {sp.semester}, reverse=True)
    target_internal_sem = (
        internal_semester
        if internal_semester is not None
        else (selected_sem if selected_sem is not None else sp.semester)
    )
    filtered_internals = [r for r in all_internal_rows if r.semester == target_internal_sem]
    internal_marks = [
        InternalMarkOut(
            semester=row.semester,
            assessment_name=row.assessment_name,
            subject_code=row.subject_code,
            subject_name=row.subject_name,
            marks_obtained=row.marks_obtained,
            max_marks=row.max_marks,
            updated_by=row.updated_by,
        )
        for row in filtered_internals
    ]

    # Department/semester specific internal seating & university exam schedule
    if sp.department.startswith("Computer Science"):
        seating_rows = [
            InternalSeatingOut(
                exam_date="2026-12-16",
                session_time="09:30 AM - 11:00 AM",
                subject_code="CS401",
                subject_name="Operating Systems",
                hall="Academic Block A - Hall 201",
                seat_no="A-14",
            ),
            InternalSeatingOut(
                exam_date="2026-12-17",
                session_time="09:30 AM - 11:00 AM",
                subject_code="CS402",
                subject_name="Database Management Systems",
                hall="Academic Block A - Hall 201",
                seat_no="A-14",
            ),
            InternalSeatingOut(
                exam_date="2026-12-18",
                session_time="09:30 AM - 11:00 AM",
                subject_code="CS403",
                subject_name="Computer Networks",
                hall="Academic Block A - Hall 203",
                seat_no="B-09",
            ),
            InternalSeatingOut(
                exam_date="2026-12-19",
                session_time="09:30 AM - 11:00 AM",
                subject_code="CS404",
                subject_name="Design & Analysis of Algorithms",
                hall="Academic Block A - Hall 203",
                seat_no="B-09",
            ),
            InternalSeatingOut(
                exam_date="2026-12-21",
                session_time="09:30 AM - 11:00 AM",
                subject_code="CS405",
                subject_name="Software Engineering",
                hall="Academic Block A - Hall 205",
                seat_no="C-04",
            ),
        ]
        practical_rows = [
            PracticalMarkOut(
                semester=4,
                subject_code="CS401L",
                subject_name="Operating Systems Lab",
                record_viva_marks=46,
                lab_exam_marks=44,
                total_marks=90,
                max_marks=100,
                grade="O",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=4,
                subject_code="CS402L",
                subject_name="Database Management Systems Lab",
                record_viva_marks=44,
                lab_exam_marks=42,
                total_marks=86,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=4,
                subject_code="CS404L",
                subject_name="Algorithms Lab",
                record_viva_marks=43,
                lab_exam_marks=40,
                total_marks=83,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=4,
                subject_code="CS405L",
                subject_name="Software Engineering Lab",
                record_viva_marks=45,
                lab_exam_marks=41,
                total_marks=86,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=3,
                subject_code="CS301L",
                subject_name="Data Structures Lab",
                record_viva_marks=47,
                lab_exam_marks=44,
                total_marks=91,
                max_marks=100,
                grade="O",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=3,
                subject_code="CS304L",
                subject_name="Object Oriented Programming Lab",
                record_viva_marks=45,
                lab_exam_marks=42,
                total_marks=87,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=2,
                subject_code="CS202L",
                subject_name="C Programming Lab",
                record_viva_marks=44,
                lab_exam_marks=41,
                total_marks=85,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=1,
                subject_code="CS101L",
                subject_name="Python Programming Lab",
                record_viva_marks=46,
                lab_exam_marks=45,
                total_marks=91,
                max_marks=100,
                grade="O",
                result_status="PASS",
            ),
        ]
    else:
        seating_rows = [
            InternalSeatingOut(
                exam_date="2026-12-16",
                session_time="09:30 AM - 11:00 AM",
                subject_code="EC201",
                subject_name="Electronic Circuits",
                hall="Academic Block B - Hall 104",
                seat_no="D-11",
            ),
            InternalSeatingOut(
                exam_date="2026-12-17",
                session_time="09:30 AM - 11:00 AM",
                subject_code="EC202",
                subject_name="Signals & Systems",
                hall="Academic Block B - Hall 104",
                seat_no="D-11",
            ),
            InternalSeatingOut(
                exam_date="2026-12-18",
                session_time="09:30 AM - 11:00 AM",
                subject_code="EC203",
                subject_name="Digital Logic Design",
                hall="Academic Block B - Hall 106",
                seat_no="E-06",
            ),
        ]
        practical_rows = [
            PracticalMarkOut(
                semester=2,
                subject_code="EC211",
                subject_name="Analog Electronics Lab",
                record_viva_marks=44,
                lab_exam_marks=41,
                total_marks=85,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
            PracticalMarkOut(
                semester=2,
                subject_code="EC212",
                subject_name="Digital Design Lab",
                record_viva_marks=45,
                lab_exam_marks=43,
                total_marks=88,
                max_marks=100,
                grade="A+",
                result_status="PASS",
            ),
        ]

    existing_prac_keys = {(p.semester, p.subject_code.upper()) for p in practical_rows}
    for er in all_results:
        if any(tok in er.exam_type.lower() for tok in ("practical", "lab")):
            key = (er.semester, er.subject_code.upper())
            if key not in existing_prac_keys:
                practical_rows.append(
                    PracticalMarkOut(
                        semester=er.semester,
                        subject_code=er.subject_code,
                        subject_name=er.subject_name,
                        record_viva_marks=er.internal_marks,
                        lab_exam_marks=er.external_marks,
                        total_marks=er.total_marks,
                        max_marks=er.max_marks,
                        grade=er.grade,
                        result_status=er.result_status,
                    )
                )
                existing_prac_keys.add(key)

    practical_sems = sorted({p.semester for p in practical_rows} | {sp.semester}, reverse=True)
    target_prac_sem = practical_semester if practical_semester is not None else selected_sem
    if target_prac_sem is not None:
        practical_rows = [p for p in practical_rows if p.semester == target_prac_sem]

    # Attach faculty-configured practicum limits (10-15) & individual practicum marks from SQLite
    lab_configs = list(
        db.scalars(
            select(LabPracticumConfig).where(
                func.lower(LabPracticumConfig.department) == sp.department.strip().lower()
            )
        ).all()
    )
    config_map = {(c.semester, c.subject_code.upper()): c for c in lab_configs}
    prac_mark_rows = list(
        db.scalars(
            select(StudentPracticumMark)
            .where(StudentPracticumMark.student_id == sp.id)
            .order_by(StudentPracticumMark.practicum_number.asc())
        ).all()
    )
    marks_by_lab: dict[tuple[int, str], dict[int, StudentPracticumMark]] = defaultdict(dict)
    for pm in prac_mark_rows:
        marks_by_lab[(pm.semester, pm.subject_code.upper())][pm.practicum_number] = pm

    for p in practical_rows:
        key = (p.semester, p.subject_code.upper())
        cfg = config_map.get(key)
        limit = cfg.practicum_limit if cfg else 10
        max_per = cfg.max_marks_per_practicum if cfg else 10
        saved_map = marks_by_lab.get(key, {})
        items: list[PracticumItemOut] = []
        for num in range(1, limit + 1):
            row = saved_map.get(num)
            items.append(
                PracticumItemOut(
                    practicum_number=num,
                    practicum_title=row.practicum_title if row else f"Practicum {num}",
                    marks_obtained=row.marks_obtained if row else 0,
                    max_marks=row.max_marks if row else max_per,
                    updated_by=row.updated_by if row else (cfg.updated_by if cfg else "Faculty"),
                )
            )
        p.practicum_limit = limit
        p.practicum_scored = sum(i.marks_obtained for i in items)
        p.practicum_max = limit * max_per
        p.practicums = items

    current_term = _current_academic_term(sp.semester)
    att_records = list(
        db.scalars(
            select(AttendanceRecord).where(
                AttendanceRecord.student_id == sp.id,
                AttendanceRecord.academic_term == current_term,
            )
        ).all()
    )
    _pres, _att, _od, _abs, _tot, actual_pct, od_corrected_pct, _sum = _summarize_attendance(
        att_records
    )
    eligible = od_corrected_pct >= MIN_REQUIRED_ATTENDANCE

    hall_ticket = HallTicketOut(
        student_name=user.full_name,
        reg_no=sp.reg_no,
        department=sp.department,
        programme=sp.programme,
        semester=sp.semester,
        photo_url=sp.photo_url,
        exam_session="Nov / Dec 2026 University Examinations",
        attendance_percentage=f"{od_corrected_pct:.2f}% (Actual: {actual_pct:.2f}%)",
        eligible=eligible,
        status_label="Eligible — Ready for Hall Ticket Preview & Download"
        if eligible
        else "Hold — Attendance below 75% threshold",
        exams=[
            HallTicketPaperOut(
                exam_date=item.exam_date,
                session_time="FN",
                subject_code=item.subject_code,
                subject_name=item.subject_name,
                venue=item.hall,
                seat_no=item.seat_no,
            )
            for item in seating_rows
        ],
        instructions=[
            "Candidates must report to the examination hall at least 20 minutes before the commencement of the exam.",
            "Bring this Hall Ticket and a valid College Identity Card to every examination session.",
            "Obtain the Invigilator's signature in the corresponding exam row inside the examination hall.",
            "Mobile phones, smartwatches, and unauthorized electronic gadgets are strictly prohibited inside the exam hall.",
        ],
    )

    return StudentExamResultsResponse(
        current_semester=sp.semester,
        available_semesters=semesters,
        internal_semesters=internal_sems,
        practical_semesters=practical_sems,
        selected_semester=selected_sem,
        sgpa=sgpa,
        cgpa=cgpa,
        latest_sgpa=latest_sgpa,
        latest_sgpa_semester=latest_sgpa_semester,
        total_credits=total_credits,
        total_credits_all=total_credits_all,
        passed_count=passed_count,
        total_passed_all=total_passed_all,
        failed_count=failed_count,
        total_arrears_all=total_arrears_all,
        semester_gpa_history=semester_gpa_history,
        results=[ExamResultOut.model_validate(r) for r in display_rows],
        internal_seating=seating_rows,
        internal_marks=internal_marks,
        hall_ticket=hall_ticket,
        practical_marks=practical_rows,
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


def _verify_student_payment_identity(
    user: User, sp: StudentProfile, reg_no: str, date_of_birth: str, full_name: str
) -> None:
    if sp.reg_no.strip().upper() != reg_no.strip().upper():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Roll / Register Number does not match your student record.",
        )
    if sp.date_of_birth.strip() != date_of_birth.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Date of Birth does not match your student record.",
        )
    norm_input_name = re.sub(r"\s+", " ", full_name.strip()).lower()
    norm_user_name = re.sub(r"\s+", " ", user.full_name.strip()).lower()
    if norm_input_name != norm_user_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student Name does not match your registered name.",
        )


def _validate_contact(phone: str, email: str) -> tuple[str, str]:
    digits = re.sub(r"\D", "", phone)
    if len(digits) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid 10-digit Phone Number.",
        )
    email_clean = email.strip()
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email_clean):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid Email ID.",
        )
    return phone.strip(), email_clean


@router.get("/fees", response_model=StudentFeesResponse)
def get_student_fees(
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> StudentFeesResponse:
    """Return semester fee summary, real scholarship benefit, and paid receipts for the student."""
    _user, sp = ctx
    ensure_student_fee_ledger(db, sp)
    db.commit()

    payable_rows = list(
        db.scalars(
            select(StudentPayableFee)
            .where(StudentPayableFee.student_id == sp.id)
            .order_by(StudentPayableFee.id.asc())
        ).all()
    )
    tx_rows = list(
        db.scalars(
            select(StudentFeeTransaction)
            .where(StudentFeeTransaction.student_id == sp.id)
            .order_by(StudentFeeTransaction.id.desc())
        ).all()
    )

    paid_inr = sum(tx.amount_inr for tx in tx_rows if tx.status.lower() == "paid")
    balance_inr = sum(max(0, p.due_amount_inr) for p in payable_rows)
    total_inr = paid_inr + balance_inr

    scholarship_inr = max(0, int(sp.scholarship_amount_inr or 0))
    scholarship_scheme = (
        (sp.scholarship_scheme or "").strip() or "Scholarship Assigned"
        if scholarship_inr > 0
        else "No Scholarship Availed"
    )

    return StudentFeesResponse(
        semester=sp.semester,
        academic_year="2026-2027",
        tuition_and_exam_fee_inr=total_inr,
        paid_inr=paid_inr,
        balance_due_inr=balance_inr,
        scholarship_amount_inr=scholarship_inr,
        scholarship_scheme=scholarship_scheme,
        due_date="2026-12-31",
        hostel_fee_status=(
            f"Included in Semester {sp.semester} Hostel Ledger"
            if sp.is_hosteler
            else "Not Applicable (Day Scholar)"
        ),
        payment_status="Paid" if balance_inr == 0 else "Partially Paid",
        line_items=[
            {
                "particular": row.title,
                "amount_inr": row.paid_amount_inr + row.due_amount_inr,
                "status": "Paid" if row.due_amount_inr == 0 else f"Due ₹{row.due_amount_inr:,}",
            }
            for row in payable_rows
        ],
        fee_transactions=[
            {
                "date_time": tx.paid_at_label,
                "receipt_no": tx.receipt_no,
                "title": tx.title,
                "amount_inr": tx.amount_inr,
                "status": tx.status,
            }
            for tx in tx_rows
            if tx.status.lower() == "paid"
        ],
    )


@router.post("/fees/verify-payable", response_model=FeeVerifyPayableResponse)
def verify_student_payable_fees(
    payload: FeeVerifyPayableRequest,
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> FeeVerifyPayableResponse:
    """Verify Reg No, Date of Birth, and Name before listing payable fees."""
    user, sp = ctx
    _verify_student_payment_identity(
        user, sp, payload.reg_no, payload.date_of_birth, payload.full_name
    )
    ensure_student_fee_ledger(db, sp)
    db.commit()

    payable_rows = list(
        db.scalars(
            select(StudentPayableFee)
            .where(StudentPayableFee.student_id == sp.id)
            .order_by(StudentPayableFee.id.asc())
        ).all()
    )

    return FeeVerifyPayableResponse(
        verified=True,
        student_name=user.full_name,
        reg_no=sp.reg_no,
        department=sp.department,
        default_phone=sp.student_phone or "",
        default_email=sp.personal_email or user.email or "",
        payable_items=[
            PayableFeeItemOut(
                fee_id=row.id,
                fee_code=row.fee_code,
                title=row.title,
                paid_amount_inr=row.paid_amount_inr,
                due_amount_inr=row.due_amount_inr,
            )
            for row in payable_rows
            if row.due_amount_inr > 0
        ],
    )


@router.post("/fees/razorpay/create-order", response_model=RazorpayCreateOrderResponse)
def create_razorpay_fee_order(
    payload: RazorpayCreateOrderRequest,
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> RazorpayCreateOrderResponse:
    """Validate entered fee amounts, phone, and email, then create a Razorpay order."""
    user, sp = ctx
    _verify_student_payment_identity(
        user, sp, payload.reg_no, payload.date_of_birth, payload.full_name
    )
    phone_clean, email_clean = _validate_contact(payload.phone, payload.email)

    fee_map = {
        row.id: row
        for row in db.scalars(
            select(StudentPayableFee).where(StudentPayableFee.student_id == sp.id)
        ).all()
    }
    total_inr = 0
    titles: list[str] = []
    seen_ids: set[int] = set()
    for line in payload.items:
        if line.fee_id in seen_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Duplicate fee head in payment selection.",
            )
        seen_ids.add(line.fee_id)
        row = fee_map.get(line.fee_id)
        if not row or row.due_amount_inr <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="One of the selected fee heads has no remaining balance due.",
            )
        if line.amount_inr > row.due_amount_inr:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Entered amount ₹{line.amount_inr:,} exceeds balance ₹{row.due_amount_inr:,} for {row.title}.",
            )
        total_inr += line.amount_inr
        titles.append(row.title)

    if total_inr <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a payable amount greater than zero.",
        )

    amount_paise = total_inr * 100
    summary_title = ", ".join(titles)
    settings = get_settings()

    if settings.razorpay_key_id and settings.razorpay_key_secret:
        auth_bytes = f"{settings.razorpay_key_id}:{settings.razorpay_key_secret}".encode("utf-8")
        auth_hdr = base64.b64encode(auth_bytes).decode("ascii")
        req_body = json.dumps(
            {
                "amount": amount_paise,
                "currency": "INR",
                "receipt": f"BIE-{sp.reg_no}-{uuid.uuid4().hex[:8].upper()}",
                "notes": {"reg_no": sp.reg_no, "phone": phone_clean, "email": email_clean},
            }
        ).encode("utf-8")
        req = urllib_request.Request(
            "https://api.razorpay.com/v1/orders",
            data=req_body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Basic {auth_hdr}",
            },
            method="POST",
        )
        try:
            with urllib_request.urlopen(req, timeout=10) as resp:
                order_data = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:  # pragma: no cover - external Razorpay network path
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Unable to initialize Razorpay order: {exc}",
            ) from exc

        return RazorpayCreateOrderResponse(
            mode="LIVE",
            key_id=settings.razorpay_key_id,
            order_id=order_data["id"],
            amount_paise=amount_paise,
            amount_inr=total_inr,
            merchant_name="Bethlehem College of Engineering",
            student_name=user.full_name,
            reg_no=sp.reg_no,
            phone=phone_clean,
            email=email_clean,
            summary_title=summary_title,
        )

    return RazorpayCreateOrderResponse(
        mode="RAZORPAY_TEST",
        key_id="rzp_test_bethlehem_demo",
        order_id=f"order_BIE{uuid.uuid4().hex[:12].upper()}",
        amount_paise=amount_paise,
        amount_inr=total_inr,
        merchant_name="Bethlehem College of Engineering",
        student_name=user.full_name,
        reg_no=sp.reg_no,
        phone=phone_clean,
        email=email_clean,
        summary_title=summary_title,
    )


@router.post("/fees/razorpay/verify-payment", response_model=RazorpayVerifyPaymentResponse)
def verify_razorpay_fee_payment(
    payload: RazorpayVerifyPaymentRequest,
    ctx: tuple[User, StudentProfile] = Depends(_require_student_session),
    db: Session = Depends(get_db),
) -> RazorpayVerifyPaymentResponse:
    """Verify completed Razorpay payment and update student payable balance & receipts in SQLite."""
    user, sp = ctx
    phone_clean, email_clean = _validate_contact(payload.phone, payload.email)

    existing_payment = db.scalar(
        select(StudentFeeTransaction).where(
            StudentFeeTransaction.razorpay_payment_id == payload.payment_id
        )
    )
    if existing_payment:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This payment transaction has already been recorded.",
        )

    settings = get_settings()
    if settings.razorpay_key_id and settings.razorpay_key_secret:
        if not payload.signature:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing Razorpay payment signature.",
            )
        expected = hmac.new(
            settings.razorpay_key_secret.encode("utf-8"),
            f"{payload.order_id}|{payload.payment_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected, payload.signature):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Razorpay signature verification failed. Fee ledger was not modified.",
            )
    else:
        if not payload.order_id.startswith("order_") or not payload.payment_id.startswith("pay_"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid Razorpay checkout confirmation reference.",
            )

    fee_map = {
        row.id: row
        for row in db.scalars(
            select(StudentPayableFee).where(StudentPayableFee.student_id == sp.id)
        ).all()
    }
    total_paid_now = 0
    paid_titles: list[str] = []
    seen_ids: set[int] = set()

    for line in payload.items:
        if line.fee_id in seen_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Duplicate fee line in payment payload.",
            )
        seen_ids.add(line.fee_id)
        row = fee_map.get(line.fee_id)
        if not row or line.amount_inr > row.due_amount_inr:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment amount exceeds current fee balance.",
            )
        row.due_amount_inr -= line.amount_inr
        row.paid_amount_inr += line.amount_inr
        total_paid_now += line.amount_inr
        paid_titles.append(row.title)

    now_local = datetime.now()
    paid_at_label = now_local.strftime("%d %b %Y, %I:%M %p")
    receipt_no = f"BIE/RCPT/{now_local.year}/{uuid.uuid4().hex[:6].upper()}"

    tx = StudentFeeTransaction(
        student_id=sp.id,
        receipt_no=receipt_no,
        title=", ".join(paid_titles),
        amount_inr=total_paid_now,
        status="Paid",
        paid_at_label=paid_at_label,
        payer_phone=phone_clean,
        payer_email=email_clean,
        razorpay_order_id=payload.order_id,
        razorpay_payment_id=payload.payment_id,
    )
    db.add(tx)

    updated_due = sum(max(0, row.due_amount_inr) for row in fee_map.values())
    record_audit_log(
        db,
        actor_user_id=user.id,
        actor_role=user.role,
        action="STUDENT_FEE_PAYMENT_RAZORPAY",
        target_type="STUDENT_FEE_TRANSACTION",
        target_id=receipt_no,
        detail=f"{sp.reg_no} paid ₹{total_paid_now:,} via Razorpay ({payload.payment_id}). Remaining due ₹{updated_due:,}.",
    )
    db.commit()

    return RazorpayVerifyPaymentResponse(
        receipt_no=receipt_no,
        payment_id=payload.payment_id,
        order_id=payload.order_id,
        amount_inr=total_paid_now,
        paid_at_label=paid_at_label,
        updated_balance_due_inr=updated_due,
        sms_status="Scheduled (SMS design will be added later)",
        email_status="Scheduled (Email design will be added later)",
        message=f"Payment of ₹{total_paid_now:,} verified successfully. Receipt {receipt_no} generated.",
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
