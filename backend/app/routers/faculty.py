"""Faculty & HOD attendance marking and timetable read routes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import (
    AttendanceRecord,
    LabPracticumConfig,
    StudentInternalMark,
    StudentPracticumMark,
    StudentProfile,
    TimetableSlot,
    User,
)
from app.routers.student import (
    _current_academic_term,
    _summarize_attendance,
    _sync_course_attendance_for_term,
)
from app.routers.timetable import DEFAULT_HOUR_DEFAULTS
from app.schemas import (
    FacultyInternalMarkRecordOut,
    FacultyInternalMarkSaveRequest,
    FacultyInternalMarkSaveResponse,
    FacultyMarkAttendanceRequest,
    FacultyMarkAttendanceResponse,
    FacultyMarkedRecordOut,
    FacultyPracticumConfigOut,
    FacultyPracticumLimitRequest,
    FacultyPracticumOverviewResponse,
    FacultyPracticumSaveRequest,
    FacultyRosterStudentOut,
    FacultyWorkspaceResponse,
    PracticumItemOut,
    TimetableSlotRecordOut,
)
from app.security import (
    ADMIN_ROLES,
    TIMETABLE_MANAGER_ROLES,
    record_audit_log,
    require_faculty_member,
)

router = APIRouter(prefix="/faculty", tags=["Faculty Attendance & Timetable"])


def _load_faculty_department(db: Session, actor: User) -> tuple[User, str]:
    loaded = db.scalar(
        select(User).options(selectinload(User.faculty_profile)).where(User.id == actor.id)
    )
    if not loaded:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Faculty user not found.")
    dept = (
        loaded.faculty_profile.department
        if loaded.faculty_profile
        else "Computer Science & Engineering"
    )
    return loaded, dept


def _check_faculty_department(db: Session, actor: User, department: str) -> str:
    loaded, actor_dept = _load_faculty_department(db, actor)
    if loaded.role in ADMIN_ROLES:
        return department.strip()
    if actor_dept.strip().lower() != department.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty can only manage classes within their assigned department.",
        )
    return actor_dept


def _matches_hour(period_text: str, hour_number: int) -> bool:
    if hour_number == 1 and period_text.strip().lower() == "assembly":
        return True
    if period_text.strip().lower() == f"hour {hour_number}":
        return True
    if period_text.strip().lower().startswith(f"period {hour_number} "):
        return True
    return False


@router.get("/workspace", response_model=FacultyWorkspaceResponse)
def get_faculty_workspace(
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> FacultyWorkspaceResponse:
    """Return profile metadata, timetable management permission, and department options."""
    loaded, actor_dept = _load_faculty_department(db, actor)
    fp = loaded.faculty_profile
    depts = sorted(
        {
            d
            for d in db.scalars(select(StudentProfile.department).distinct()).all()
            if d and d.strip()
        }
        | {actor_dept}
    )
    sems = sorted(
        {
            s
            for s in db.scalars(select(StudentProfile.semester).distinct()).all()
            if s is not None
        }
        or [1, 2, 3, 4, 5, 6, 7, 8]
    )
    if loaded.role not in ADMIN_ROLES:
        depts = [actor_dept]
    return FacultyWorkspaceResponse(
        staff_code=fp.staff_code if fp else loaded.username,
        full_name=loaded.full_name,
        role=loaded.role,
        department=actor_dept,
        designation=fp.designation if fp else loaded.role,
        is_mentor=fp.is_mentor if fp else False,
        can_manage_timetable=loaded.role in TIMETABLE_MANAGER_ROLES,
        available_departments=depts,
        available_semesters=sems,
    )


@router.get("/timetable", response_model=list[TimetableSlotRecordOut])
def get_faculty_timetable(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> list[TimetableSlotRecordOut]:
    """Return HOD-configured timetable slots for Faculty attendance entry or HOD management."""
    scoped_dept = _check_faculty_department(db, actor, department)
    rows = list(
        db.scalars(
            select(TimetableSlot)
            .where(
                func.lower(TimetableSlot.department) == scoped_dept.lower(),
                TimetableSlot.semester == semester,
            )
            .order_by(TimetableSlot.day_of_week.asc(), TimetableSlot.hour_number.asc())
        ).all()
    )
    return [TimetableSlotRecordOut.model_validate(r) for r in rows]


@router.get("/students", response_model=list[FacultyRosterStudentOut])
def list_class_students(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> list[FacultyRosterStudentOut]:
    """Return active students enrolled in the given department and semester."""
    scoped_dept = _check_faculty_department(db, actor, department)
    rows = list(
        db.scalars(
            select(StudentProfile)
            .options(selectinload(StudentProfile.user))
            .where(
                func.lower(StudentProfile.department) == scoped_dept.lower(),
                StudentProfile.semester == semester,
                StudentProfile.student_status == "ACTIVE",
            )
            .order_by(StudentProfile.reg_no.asc())
        ).all()
    )
    return [
        FacultyRosterStudentOut(
            student_id=sp.id,
            reg_no=sp.reg_no,
            full_name=sp.user.full_name if sp.user else sp.reg_no,
            department=sp.department,
            semester=sp.semester,
            section=sp.section,
        )
        for sp in rows
    ]


@router.get("/attendance", response_model=list[FacultyMarkedRecordOut])
def list_marked_attendance(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    attendance_date: str | None = Query(default=None),
    hour_number: int | None = Query(default=None, ge=1, le=9),
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> list[FacultyMarkedRecordOut]:
    """List hour-wise attendance entries already marked for the given class."""
    scoped_dept = _check_faculty_department(db, actor, department)
    student_rows = list(
        db.scalars(
            select(StudentProfile)
            .options(selectinload(StudentProfile.user))
            .where(
                func.lower(StudentProfile.department) == scoped_dept.lower(),
                StudentProfile.semester == semester,
            )
        ).all()
    )
    by_student_id = {sp.id: sp for sp in student_rows}
    if not by_student_id:
        return []

    stmt = (
        select(AttendanceRecord)
        .where(AttendanceRecord.student_id.in_(list(by_student_id.keys())))
        .order_by(AttendanceRecord.attendance_date.desc(), AttendanceRecord.id.desc())
    )
    if attendance_date and attendance_date.strip():
        stmt = stmt.where(AttendanceRecord.attendance_date == attendance_date.strip())

    records = list(db.scalars(stmt).all())
    if hour_number is not None:
        records = [r for r in records if _matches_hour(r.period, hour_number)]

    result: list[FacultyMarkedRecordOut] = []
    for rec in records:
        sp = by_student_id.get(rec.student_id)
        if not sp:
            continue
        result.append(
            FacultyMarkedRecordOut(
                id=rec.id,
                student_id=rec.student_id,
                reg_no=sp.reg_no,
                student_name=sp.user.full_name if sp.user else sp.reg_no,
                academic_term=rec.academic_term,
                attendance_date=rec.attendance_date,
                period=rec.period,
                subject_code=rec.subject_code,
                subject_name=rec.subject_name,
                status=rec.status,
                marked_by=rec.marked_by,
            )
        )
    return result


@router.post("/attendance", response_model=FacultyMarkAttendanceResponse)
def mark_class_attendance(
    payload: FacultyMarkAttendanceRequest,
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> FacultyMarkAttendanceResponse:
    """Save hour-wise class attendance for students and recompute course-wise DB summaries."""
    scoped_dept = _check_faculty_department(db, actor, payload.department)
    _, period_label, _ = DEFAULT_HOUR_DEFAULTS[payload.hour_number]
    academic_term = (
        payload.academic_term.strip()
        if payload.academic_term and payload.academic_term.strip()
        else _current_academic_term(payload.semester)
    )
    subject_code_clean = payload.subject_code.strip().upper()
    subject_name_clean = payload.subject_name.strip()

    student_ids = [entry.student_id for entry in payload.entries]
    students = list(
        db.scalars(
            select(StudentProfile).where(
                StudentProfile.id.in_(student_ids),
                func.lower(StudentProfile.department) == scoped_dept.lower(),
                StudentProfile.semester == payload.semester,
            )
        ).all()
    )
    valid_students = {sp.id: sp for sp in students}
    if len(valid_students) != len(set(student_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more selected students do not belong to the specified department and semester.",
        )

    for entry in payload.entries:
        existing_same_date = list(
            db.scalars(
                select(AttendanceRecord).where(
                    AttendanceRecord.student_id == entry.student_id,
                    AttendanceRecord.academic_term == academic_term,
                    AttendanceRecord.attendance_date == payload.attendance_date,
                )
            ).all()
        )
        matched = next(
            (r for r in existing_same_date if _matches_hour(r.period, payload.hour_number)),
            None,
        )
        if matched:
            matched.period = period_label
            matched.subject_code = subject_code_clean
            matched.subject_name = subject_name_clean
            matched.status = entry.status
            matched.marked_by = actor.full_name
        else:
            db.add(
                AttendanceRecord(
                    student_id=entry.student_id,
                    academic_term=academic_term,
                    attendance_date=payload.attendance_date,
                    period=period_label,
                    subject_code=subject_code_clean,
                    subject_name=subject_name_clean,
                    status=entry.status,
                    marked_by=actor.full_name,
                )
            )

    db.flush()

    for sid in set(student_ids):
        term_records = list(
            db.scalars(
                select(AttendanceRecord).where(
                    AttendanceRecord.student_id == sid,
                    AttendanceRecord.academic_term == academic_term,
                )
            ).all()
        )
        _, _, _, _, _, _, _, summaries = _summarize_attendance(term_records)
        _sync_course_attendance_for_term(db, sid, academic_term, summaries)

    record_audit_log(
        db,
        actor_user_id=actor.id,
        actor_role=actor.role,
        action="FACULTY_MARK_ATTENDANCE",
        target_type="ATTENDANCE_HOUR",
        target_id=f"{scoped_dept}:S{payload.semester}:{payload.attendance_date}:H{payload.hour_number}",
        detail=(
            f"Marked {len(payload.entries)} students for {subject_code_clean} "
            f"({period_label}) on {payload.attendance_date}."
        ),
    )
    db.commit()

    return FacultyMarkAttendanceResponse(
        saved_count=len(payload.entries),
        academic_term=academic_term,
        attendance_date=payload.attendance_date,
        period=period_label,
        subject_code=subject_code_clean,
        subject_name=subject_name_clean,
        marked_by=actor.full_name,
    )


@router.get("/internal-marks", response_model=list[FacultyInternalMarkRecordOut])
def list_internal_marks(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    assessment_name: str | None = Query(default=None),
    subject_code: str | None = Query(default=None),
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> list[FacultyInternalMarkRecordOut]:
    """List saved internal assessment marks for students in a department and semester."""
    scoped_dept = _check_faculty_department(db, actor, department)
    student_rows = list(
        db.scalars(
            select(StudentProfile)
            .options(selectinload(StudentProfile.user))
            .where(
                func.lower(StudentProfile.department) == scoped_dept.lower(),
                StudentProfile.semester == semester,
            )
        ).all()
    )
    by_student_id = {sp.id: sp for sp in student_rows}
    if not by_student_id:
        return []

    stmt = (
        select(StudentInternalMark)
        .where(
            StudentInternalMark.student_id.in_(list(by_student_id.keys())),
            StudentInternalMark.semester == semester,
        )
        .order_by(StudentInternalMark.assessment_name.asc(), StudentInternalMark.subject_code.asc())
    )
    if assessment_name and assessment_name.strip():
        stmt = stmt.where(
            func.lower(StudentInternalMark.assessment_name) == assessment_name.strip().lower()
        )
    if subject_code and subject_code.strip():
        stmt = stmt.where(
            func.upper(StudentInternalMark.subject_code) == subject_code.strip().upper()
        )

    rows = list(db.scalars(stmt).all())
    result: list[FacultyInternalMarkRecordOut] = []
    for row in rows:
        sp = by_student_id.get(row.student_id)
        if not sp:
            continue
        result.append(
            FacultyInternalMarkRecordOut(
                id=row.id,
                student_id=row.student_id,
                reg_no=sp.reg_no,
                student_name=sp.user.full_name if sp.user else sp.reg_no,
                semester=row.semester,
                assessment_name=row.assessment_name,
                subject_code=row.subject_code,
                subject_name=row.subject_name,
                marks_obtained=row.marks_obtained,
                max_marks=row.max_marks,
                updated_by=row.updated_by,
            )
        )
    return result


@router.post("/internal-marks", response_model=FacultyInternalMarkSaveResponse)
def save_internal_marks(
    payload: FacultyInternalMarkSaveRequest,
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> FacultyInternalMarkSaveResponse:
    """Save or update internal marks (/ 50) strictly for students currently in that semester."""
    scoped_dept = _check_faculty_department(db, actor, payload.department)
    student_ids = [entry.student_id for entry in payload.entries]
    students = list(
        db.scalars(
            select(StudentProfile).where(
                StudentProfile.id.in_(student_ids),
                func.lower(StudentProfile.department) == scoped_dept.lower(),
            )
        ).all()
    )
    by_id = {sp.id: sp for sp in students}
    if len(by_id) != len(set(student_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more selected students do not belong to the specified department.",
        )

    for sp in by_id.values():
        if sp.semester != payload.semester:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Only the student's current semester (Semester {sp.semester}) "
                    f"internal marks can be updated."
                ),
            )

    assess_clean = payload.assessment_name.strip()
    code_clean = payload.subject_code.strip().upper()
    name_clean = payload.subject_name.strip()

    for entry in payload.entries:
        existing = db.scalar(
            select(StudentInternalMark).where(
                StudentInternalMark.student_id == entry.student_id,
                StudentInternalMark.semester == payload.semester,
                func.lower(StudentInternalMark.assessment_name) == assess_clean.lower(),
                func.upper(StudentInternalMark.subject_code) == code_clean,
            )
        )
        if existing:
            existing.subject_name = name_clean
            existing.marks_obtained = entry.marks_obtained
            existing.max_marks = 50
            existing.updated_by = actor.full_name
        else:
            db.add(
                StudentInternalMark(
                    student_id=entry.student_id,
                    semester=payload.semester,
                    assessment_name=assess_clean,
                    subject_code=code_clean,
                    subject_name=name_clean,
                    marks_obtained=entry.marks_obtained,
                    max_marks=50,
                    updated_by=actor.full_name,
                )
            )

    record_audit_log(
        db,
        actor_user_id=actor.id,
        actor_role=actor.role,
        action="FACULTY_UPDATE_INTERNAL_MARKS",
        target_type="INTERNAL_MARKS",
        target_id=f"{scoped_dept}:S{payload.semester}:{assess_clean}:{code_clean}",
        detail=f"Updated {len(payload.entries)} students ({assess_clean}, {code_clean}, /50).",
    )
    db.commit()

    return FacultyInternalMarkSaveResponse(
        saved_count=len(payload.entries),
        semester=payload.semester,
        assessment_name=assess_clean,
        subject_code=code_clean,
        subject_name=name_clean,
        updated_by=actor.full_name,
    )


@router.get("/practicums", response_model=FacultyPracticumOverviewResponse)
def get_faculty_practicums(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    subject_code: str | None = Query(default=None),
    student_id: int | None = Query(default=None),
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> FacultyPracticumOverviewResponse:
    """List lab practicum configs (10-15 limit) and individual student practicum marks."""
    scoped_dept = _check_faculty_department(db, actor, department)
    configs = list(
        db.scalars(
            select(LabPracticumConfig)
            .where(
                func.lower(LabPracticumConfig.department) == scoped_dept.lower(),
                LabPracticumConfig.semester == semester,
            )
            .order_by(LabPracticumConfig.subject_code.asc())
        ).all()
    )
    config_outs = [
        FacultyPracticumConfigOut(
            department=c.department,
            semester=c.semester,
            subject_code=c.subject_code,
            subject_name=c.subject_name,
            practicum_limit=c.practicum_limit,
            max_marks_per_practicum=c.max_marks_per_practicum,
            updated_by=c.updated_by,
        )
        for c in configs
    ]

    chosen_cfg: FacultyPracticumConfigOut | None = None
    if subject_code and subject_code.strip():
        code_up = subject_code.strip().upper()
        chosen_cfg = next((c for c in config_outs if c.subject_code.upper() == code_up), None)
        if chosen_cfg is None:
            chosen_cfg = FacultyPracticumConfigOut(
                department=scoped_dept,
                semester=semester,
                subject_code=code_up,
                subject_name=f"{code_up} Practical Lab",
                practicum_limit=12,
                max_marks_per_practicum=10,
                updated_by=actor.full_name,
            )
    elif config_outs:
        chosen_cfg = config_outs[0]
    else:
        chosen_cfg = FacultyPracticumConfigOut(
            department=scoped_dept,
            semester=semester,
            subject_code="LAB101",
            subject_name="Practical Laboratory",
            practicum_limit=12,
            max_marks_per_practicum=10,
            updated_by=actor.full_name,
        )

    marks_by_num: dict[int, StudentPracticumMark] = {}
    if student_id is not None:
        pm_rows = list(
            db.scalars(
                select(StudentPracticumMark).where(
                    StudentPracticumMark.student_id == student_id,
                    StudentPracticumMark.semester == semester,
                    func.upper(StudentPracticumMark.subject_code) == chosen_cfg.subject_code.upper(),
                )
            ).all()
        )
        marks_by_num = {r.practicum_number: r for r in pm_rows}

    mark_items = [
        PracticumItemOut(
            practicum_number=num,
            practicum_title=(
                marks_by_num[num].practicum_title if num in marks_by_num else f"Practicum {num}"
            ),
            marks_obtained=marks_by_num[num].marks_obtained if num in marks_by_num else 0,
            max_marks=(
                marks_by_num[num].max_marks
                if num in marks_by_num
                else chosen_cfg.max_marks_per_practicum
            ),
            updated_by=marks_by_num[num].updated_by if num in marks_by_num else actor.full_name,
        )
        for num in range(1, chosen_cfg.practicum_limit + 1)
    ]

    return FacultyPracticumOverviewResponse(
        configs=config_outs,
        selected_config=chosen_cfg,
        marks=mark_items,
    )


@router.put("/practicums/limit", response_model=FacultyPracticumConfigOut)
def update_practicum_limit(
    payload: FacultyPracticumLimitRequest,
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> FacultyPracticumConfigOut:
    """Update the practicum count limit (10-15) for a lab subject."""
    scoped_dept = _check_faculty_department(db, actor, payload.department)
    code_clean = payload.subject_code.strip().upper()
    name_clean = payload.subject_name.strip()

    existing = db.scalar(
        select(LabPracticumConfig).where(
            func.lower(LabPracticumConfig.department) == scoped_dept.lower(),
            LabPracticumConfig.semester == payload.semester,
            func.upper(LabPracticumConfig.subject_code) == code_clean,
        )
    )
    if existing:
        existing.subject_name = name_clean
        existing.practicum_limit = payload.practicum_limit
        existing.max_marks_per_practicum = payload.max_marks_per_practicum
        existing.updated_by = actor.full_name
        cfg = existing
    else:
        cfg = LabPracticumConfig(
            department=scoped_dept,
            semester=payload.semester,
            subject_code=code_clean,
            subject_name=name_clean,
            practicum_limit=payload.practicum_limit,
            max_marks_per_practicum=payload.max_marks_per_practicum,
            updated_by=actor.full_name,
        )
        db.add(cfg)

    record_audit_log(
        db,
        actor_user_id=actor.id,
        actor_role=actor.role,
        action="FACULTY_UPDATE_PRACTICUM_LIMIT",
        target_type="LAB_PRACTICUM_CONFIG",
        target_id=f"{scoped_dept}:S{payload.semester}:{code_clean}",
        detail=f"Set practicum limit to {payload.practicum_limit} (max {payload.max_marks_per_practicum}/each).",
    )
    db.commit()
    db.refresh(cfg)
    return FacultyPracticumConfigOut(
        department=cfg.department,
        semester=cfg.semester,
        subject_code=cfg.subject_code,
        subject_name=cfg.subject_name,
        practicum_limit=cfg.practicum_limit,
        max_marks_per_practicum=cfg.max_marks_per_practicum,
        updated_by=cfg.updated_by,
    )


@router.post("/practicums/marks", response_model=list[PracticumItemOut])
def save_student_practicum_marks(
    payload: FacultyPracticumSaveRequest,
    actor: User = Depends(require_faculty_member),
    db: Session = Depends(get_db),
) -> list[PracticumItemOut]:
    """Save individual practicum marks (1..limit) for a student within the configured limit."""
    scoped_dept = _check_faculty_department(db, actor, payload.department)
    student = db.scalar(
        select(StudentProfile).where(
            StudentProfile.id == payload.student_id,
            func.lower(StudentProfile.department) == scoped_dept.lower(),
        )
    )
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found in department.")

    code_clean = payload.subject_code.strip().upper()
    cfg = db.scalar(
        select(LabPracticumConfig).where(
            func.lower(LabPracticumConfig.department) == scoped_dept.lower(),
            LabPracticumConfig.semester == payload.semester,
            func.upper(LabPracticumConfig.subject_code) == code_clean,
        )
    )
    limit = cfg.practicum_limit if cfg else 12
    max_per = cfg.max_marks_per_practicum if cfg else 10

    for entry in payload.entries:
        if entry.practicum_number < 1 or entry.practicum_number > limit:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Practicum number {entry.practicum_number} exceeds configured limit ({limit}).",
            )
        if entry.marks_obtained > max_per:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Marks ({entry.marks_obtained}) cannot exceed max {max_per} per practicum.",
            )

        title = (entry.practicum_title or f"Practicum {entry.practicum_number}").strip()
        existing = db.scalar(
            select(StudentPracticumMark).where(
                StudentPracticumMark.student_id == payload.student_id,
                StudentPracticumMark.semester == payload.semester,
                func.upper(StudentPracticumMark.subject_code) == code_clean,
                StudentPracticumMark.practicum_number == entry.practicum_number,
            )
        )
        if existing:
            existing.practicum_title = title
            existing.marks_obtained = entry.marks_obtained
            existing.max_marks = max_per
            existing.updated_by = actor.full_name
        else:
            db.add(
                StudentPracticumMark(
                    student_id=payload.student_id,
                    semester=payload.semester,
                    subject_code=code_clean,
                    practicum_number=entry.practicum_number,
                    practicum_title=title,
                    marks_obtained=entry.marks_obtained,
                    max_marks=max_per,
                    updated_by=actor.full_name,
                )
            )

    record_audit_log(
        db,
        actor_user_id=actor.id,
        actor_role=actor.role,
        action="FACULTY_UPDATE_PRACTICUM_MARKS",
        target_type="PRACTICUM_MARKS",
        target_id=f"{student.reg_no}:S{payload.semester}:{code_clean}",
        detail=f"Updated {len(payload.entries)} practicum mark(s) for {student.reg_no}.",
    )
    db.commit()

    saved_rows = list(
        db.scalars(
            select(StudentPracticumMark)
            .where(
                StudentPracticumMark.student_id == payload.student_id,
                StudentPracticumMark.semester == payload.semester,
                func.upper(StudentPracticumMark.subject_code) == code_clean,
            )
            .order_by(StudentPracticumMark.practicum_number.asc())
        ).all()
    )
    return [
        PracticumItemOut(
            practicum_number=r.practicum_number,
            practicum_title=r.practicum_title,
            marks_obtained=r.marks_obtained,
            max_marks=r.max_marks,
            updated_by=r.updated_by,
        )
        for r in saved_rows
        if r.practicum_number <= limit
    ]
