"""Professional Student Affairs Administration API (protected by ADMIN / STUDENT_AFFAIRS RBAC)."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import AuditLog, FacultyProfile, StudentProfile, User
from app.schemas import (
    AdminCreateFacultyRequest,
    AdminCreateStudentRequest,
    AdminOverviewResponse,
    AdminUpdateFacultyBiometricRequest,
    AdminUpdateStudentRequest,
    AuditLogOut,
    UserSummary,
)
from app.security import (
    FACULTY_ROLES,
    hash_password,
    record_audit_log,
    require_student_affairs_admin,
)

router = APIRouter(prefix="/admin", tags=["Student Affairs Administration"])


def _get_students(db: Session) -> list[User]:
    stmt = (
        select(User)
        .options(selectinload(User.student_profile))
        .where(User.role == "STUDENT")
        .order_by(User.id.desc())
    )
    return list(db.scalars(stmt).all())


def _get_faculty(db: Session) -> list[User]:
    stmt = (
        select(User)
        .options(selectinload(User.faculty_profile))
        .where(User.role.in_(FACULTY_ROLES))
        .order_by(User.id.desc())
    )
    return list(db.scalars(stmt).all())


@router.get("/overview", response_model=AdminOverviewResponse)
def get_admin_overview(
    _admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> AdminOverviewResponse:
    """Return full institutional user, parent-access, biometric, and audit log overview."""
    students = _get_students(db)
    faculty = _get_faculty(db)
    total_users = db.scalar(select(func.count(User.id))) or 0
    recent_logs = list(
        db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(30)).all()
    )

    parent_enabled = sum(
        1 for s in students if s.student_profile and s.student_profile.parent_access_enabled
    )
    bio_enabled = sum(
        1 for f in faculty if f.faculty_profile and f.faculty_profile.biometric_access_enabled
    )
    bio_pending = sum(
        1
        for f in faculty
        if f.faculty_profile and not f.faculty_profile.biometric_access_enabled
    )

    return AdminOverviewResponse(
        total_users=total_users,
        total_students=len(students),
        total_faculty=len(faculty),
        parent_access_enabled_count=parent_enabled,
        biometric_enabled_faculty_count=bio_enabled,
        biometric_pending_faculty_count=bio_pending,
        students=[UserSummary.model_validate(s) for s in students],
        faculty=[UserSummary.model_validate(f) for f in faculty],
        recent_audit_logs=[AuditLogOut.model_validate(log) for log in recent_logs],
    )


@router.get("/students", response_model=list[UserSummary])
def list_students(
    _admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> list[UserSummary]:
    """List all student accounts along with Parent DOB login configuration."""
    return [UserSummary.model_validate(s) for s in _get_students(db)]


@router.post("/students", response_model=UserSummary, status_code=status.HTTP_201_CREATED)
def create_student(
    payload: AdminCreateStudentRequest,
    admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> UserSummary:
    """Create a student account, bind Google email, and configure Parent Reg No + DOB login."""
    reg_no = payload.reg_no.strip().upper()
    email = payload.email.strip().lower()
    google_email = (payload.google_email or payload.email).strip().lower()

    existing_reg = db.scalar(
        select(StudentProfile).where(func.upper(StudentProfile.reg_no) == reg_no)
    )
    if existing_reg:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Student with Reg No '{reg_no}' already exists.",
        )

    existing_user = db.scalar(
        select(User).where(
            (func.lower(User.username) == reg_no.lower()) | (func.lower(User.email) == email)
        )
    )
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with that username or email already exists.",
        )

    user = User(
        username=reg_no,
        email=email,
        google_email=google_email,
        full_name=payload.full_name.strip(),
        role="STUDENT",
        password_hash=hash_password(payload.dev_password) if payload.dev_password else None,
        is_active=True,
    )
    db.add(user)
    db.flush()

    profile = StudentProfile(
        user_id=user.id,
        reg_no=reg_no,
        date_of_birth=payload.date_of_birth,
        department=payload.department.strip(),
        programme=payload.programme.strip(),
        semester=payload.semester,
        section=payload.section.strip(),
        guardian_name=payload.guardian_name.strip() if payload.guardian_name else None,
        guardian_phone=payload.guardian_phone.strip() if payload.guardian_phone else None,
        guardian_email=payload.guardian_email.strip().lower() if payload.guardian_email else None,
        student_phone=payload.student_phone.strip() if payload.student_phone else None,
        house_address=payload.house_address.strip() if payload.house_address else None,
        is_hosteler=payload.is_hosteler,
        hostel_name=payload.hostel_name.strip() if payload.hostel_name else None,
        hostel_room_no=payload.hostel_room_no.strip() if payload.hostel_room_no else None,
        warden_contact=payload.warden_contact.strip() if payload.warden_contact else None,
        scholarship_amount_inr=payload.scholarship_amount_inr,
        scholarship_scheme=(
            payload.scholarship_scheme.strip()
            if payload.scholarship_scheme and payload.scholarship_amount_inr > 0
            else None
        ),
        parent_access_enabled=payload.parent_access_enabled,
        student_status="ACTIVE",
    )
    db.add(profile)

    record_audit_log(
        db,
        actor_user_id=admin.id,
        actor_role=admin.role,
        action="ADMIN_CREATE_STUDENT",
        target_type="STUDENT_PROFILE",
        target_id=reg_no,
        detail=f"Provisioned student {reg_no} ({user.full_name}) with parent_access={payload.parent_access_enabled}.",
    )
    db.commit()

    created = db.scalar(
        select(User).options(selectinload(User.student_profile)).where(User.id == user.id)
    )
    return UserSummary.model_validate(created)


@router.patch("/students/{reg_no}", response_model=UserSummary)
def update_student(
    reg_no: str,
    payload: AdminUpdateStudentRequest,
    admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> UserSummary:
    """Update student profile, Date of Birth (parent login), Google email, or status."""
    reg_no_clean = reg_no.strip().upper()
    profile = db.scalar(
        select(StudentProfile)
        .options(selectinload(StudentProfile.user))
        .where(func.upper(StudentProfile.reg_no) == reg_no_clean)
    )
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    user = profile.user
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.google_email is not None:
        user.google_email = payload.google_email.strip().lower()
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.date_of_birth is not None:
        profile.date_of_birth = payload.date_of_birth
    if payload.department is not None:
        profile.department = payload.department.strip()
    if payload.programme is not None:
        profile.programme = payload.programme.strip()
    if payload.semester is not None:
        profile.semester = payload.semester
    if payload.section is not None:
        profile.section = payload.section.strip()
    if payload.guardian_name is not None:
        profile.guardian_name = payload.guardian_name.strip()
    if payload.guardian_phone is not None:
        profile.guardian_phone = payload.guardian_phone.strip()
    if payload.guardian_email is not None:
        profile.guardian_email = payload.guardian_email.strip().lower()
    if payload.student_phone is not None:
        profile.student_phone = payload.student_phone.strip()
    if payload.house_address is not None:
        profile.house_address = payload.house_address.strip()
    if payload.is_hosteler is not None:
        profile.is_hosteler = payload.is_hosteler
    if payload.hostel_name is not None:
        profile.hostel_name = payload.hostel_name.strip()
    if payload.hostel_room_no is not None:
        profile.hostel_room_no = payload.hostel_room_no.strip()
    if payload.warden_contact is not None:
        profile.warden_contact = payload.warden_contact.strip()
    if payload.photo_url is not None:
        profile.photo_url = payload.photo_url.strip() or None
    if payload.scholarship_amount_inr is not None:
        profile.scholarship_amount_inr = payload.scholarship_amount_inr
        if payload.scholarship_amount_inr == 0:
            profile.scholarship_scheme = None
    if payload.scholarship_scheme is not None and profile.scholarship_amount_inr > 0:
        profile.scholarship_scheme = payload.scholarship_scheme.strip() or None
    if payload.parent_access_enabled is not None:
        profile.parent_access_enabled = payload.parent_access_enabled
    if payload.student_status is not None:
        profile.student_status = payload.student_status.strip().upper()

    record_audit_log(
        db,
        actor_user_id=admin.id,
        actor_role=admin.role,
        action="ADMIN_UPDATE_STUDENT",
        target_type="STUDENT_PROFILE",
        target_id=reg_no_clean,
        detail=f"Updated student {reg_no_clean} configuration.",
    )
    db.commit()

    updated = db.scalar(
        select(User).options(selectinload(User.student_profile)).where(User.id == user.id)
    )
    return UserSummary.model_validate(updated)


@router.get("/faculty", response_model=list[UserSummary])
def list_faculty(
    _admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> list[UserSummary]:
    """List all faculty members and their punching machine access status."""
    return [UserSummary.model_validate(f) for f in _get_faculty(db)]


@router.post("/faculty", response_model=UserSummary, status_code=status.HTTP_201_CREATED)
def create_faculty(
    payload: AdminCreateFacultyRequest,
    admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> UserSummary:
    """Create a faculty account with administration-issued password and punching machine metadata."""
    role = payload.role.strip().upper()
    if role not in FACULTY_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid faculty role '{role}'. Must be one of {sorted(FACULTY_ROLES)}.",
        )

    staff_code = payload.staff_code.strip().upper()
    username = payload.username.strip()
    email = payload.email.strip().lower()

    existing_staff = db.scalar(
        select(FacultyProfile).where(func.upper(FacultyProfile.staff_code) == staff_code)
    )
    if existing_staff:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Faculty with staff code '{staff_code}' already exists.",
        )

    existing_user = db.scalar(
        select(User).where(
            (func.lower(User.username) == username.lower()) | (func.lower(User.email) == email)
        )
    )
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with that username or email already exists.",
        )

    if payload.punching_machine_id:
        existing_bio = db.scalar(
            select(FacultyProfile).where(
                FacultyProfile.punching_machine_id == payload.punching_machine_id.strip()
            )
        )
        if existing_bio:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Punching machine ID is already assigned to another faculty member.",
            )

    user = User(
        username=username,
        email=email,
        full_name=payload.full_name.strip(),
        role=role,
        password_hash=hash_password(payload.initial_password),
        is_active=True,
        must_change_password=True,
    )
    db.add(user)
    db.flush()

    profile = FacultyProfile(
        user_id=user.id,
        staff_code=staff_code,
        department=payload.department.strip(),
        designation=payload.designation.strip(),
        is_mentor=payload.is_mentor or role == "MENTOR",
        punching_machine_id=payload.punching_machine_id.strip() if payload.punching_machine_id else None,
        biometric_access_enabled=payload.biometric_access_enabled,
        biometric_sync_status=payload.biometric_sync_status.strip().upper(),
    )
    db.add(profile)

    record_audit_log(
        db,
        actor_user_id=admin.id,
        actor_role=admin.role,
        action="ADMIN_CREATE_FACULTY",
        target_type="FACULTY_PROFILE",
        target_id=staff_code,
        detail=f"Provisioned faculty {staff_code} ({user.full_name}), biometric={payload.biometric_sync_status}.",
    )
    db.commit()

    created = db.scalar(
        select(User).options(selectinload(User.faculty_profile)).where(User.id == user.id)
    )
    return UserSummary.model_validate(created)


@router.patch("/faculty/{staff_code}/biometric", response_model=UserSummary)
def update_faculty_biometric(
    staff_code: str,
    payload: AdminUpdateFacultyBiometricRequest,
    admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> UserSummary:
    """Assign or update a faculty member's punching machine ID and biometric access status."""
    staff_code_clean = staff_code.strip().upper()
    profile = db.scalar(
        select(FacultyProfile)
        .options(selectinload(FacultyProfile.user))
        .where(func.upper(FacultyProfile.staff_code) == staff_code_clean)
    )
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Faculty member not found.")

    if payload.punching_machine_id:
        cleaned_pid = payload.punching_machine_id.strip()
        conflict = db.scalar(
            select(FacultyProfile).where(
                FacultyProfile.punching_machine_id == cleaned_pid,
                FacultyProfile.id != profile.id,
            )
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Punching machine ID '{cleaned_pid}' is already assigned.",
            )
        profile.punching_machine_id = cleaned_pid
    elif payload.punching_machine_id == "":
        profile.punching_machine_id = None

    profile.biometric_access_enabled = payload.biometric_access_enabled
    profile.biometric_sync_status = payload.biometric_sync_status.strip().upper()

    record_audit_log(
        db,
        actor_user_id=admin.id,
        actor_role=admin.role,
        action="ADMIN_UPDATE_FACULTY_BIOMETRIC",
        target_type="FACULTY_PROFILE",
        target_id=staff_code_clean,
        detail=(
            f"Updated punching machine ID={profile.punching_machine_id}, "
            f"enabled={profile.biometric_access_enabled}, status={profile.biometric_sync_status}."
        ),
    )
    db.commit()

    updated = db.scalar(
        select(User).options(selectinload(User.faculty_profile)).where(User.id == profile.user_id)
    )
    return UserSummary.model_validate(updated)


@router.get("/audit-logs", response_model=list[AuditLogOut])
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    _admin: User = Depends(require_student_affairs_admin),
    db: Session = Depends(get_db),
) -> list[AuditLogOut]:
    """Return recent security and administration audit logs."""
    logs = list(db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(limit)).all())
    return [AuditLogOut.model_validate(log) for log in logs]
