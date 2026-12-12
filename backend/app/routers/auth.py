"""Authentication routes for Students, Faculty, Parents, and Hidden Student Affairs Admin."""

from datetime import datetime, timezone
import json
from typing import Any
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from fastapi import APIRouter, Body, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.models import FacultyProfile, StudentProfile, User
from app.schemas import (
    AdminLoginRequest,
    AuthResponse,
    FacultyLoginRequest,
    ParentLoginRequest,
    ParentPortalPreviewResponse,
    StaffParentLoginRequest,
    StudentGoogleLoginRequest,
    StudentSimpleLoginRequest,
    UserSummary,
    normalize_dob_value,
)
from app.security import (
    ADMIN_ROLES,
    FACULTY_ROLES,
    create_access_token,
    get_current_claims,
    get_current_user,
    record_audit_log,
    revoke_session_by_jti,
    verify_password,
)


class LogoutRequest(BaseModel):
    reason: str | None = None

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _load_user_with_profiles(db: Session, user_id: int) -> User | None:
    stmt = (
        select(User)
        .options(selectinload(User.student_profile), selectinload(User.faculty_profile))
        .where(User.id == user_id)
    )
    return db.scalar(stmt)


def _issue_auth_response(
    db: Session,
    *,
    user: User,
    role: str,
    portal: str,
    action: str,
    detail: str,
    notice: str | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> AuthResponse:
    user.last_login_at = _utcnow()
    record_audit_log(
        db,
        actor_user_id=user.id,
        actor_role=role,
        action=action,
        target_type="USER",
        target_id=str(user.id),
        detail=detail,
    )
    db.commit()
    loaded = _load_user_with_profiles(db, user.id) or user
    token = create_access_token(
        subject=str(user.id),
        role=role,
        portal=portal,
        extra=extra_claims,
        db=db,
    )
    db.commit()
    return AuthResponse(
        access_token=token,
        portal=portal,
        user=UserSummary.model_validate(loaded),
        notice=notice,
    )


def _verify_google_id_token(id_token: str, expected_client_id: str) -> dict[str, Any]:
    """Verify a Google OIDC ID token using Google's tokeninfo endpoint."""
    query = urlencode({"id_token": id_token})
    url = f"https://oauth2.googleapis.com/tokeninfo?{query}"
    try:
        with urlopen(url, timeout=5) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to verify Google token with Google identity servers.",
        ) from exc

    if payload.get("aud") != expected_client_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token audience mismatch.",
        )
    if payload.get("email_verified") not in (True, "true"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email is not verified.",
        )
    return payload


@router.post("/student/login", response_model=AuthResponse)
def student_simple_login(payload: StudentSimpleLoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Temporary simple login for students during local development (before Google OAuth is live)."""
    settings = get_settings()
    if not settings.dev_simple_student_login:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Simple student login is disabled. Please sign in with Google.",
        )

    ident = payload.identifier.strip()
    ident_lower = ident.lower()

    stmt = (
        select(User)
        .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
        .options(selectinload(User.student_profile))
        .where(
            User.role == "STUDENT",
            or_(
                func.lower(User.username) == ident_lower,
                func.lower(User.email) == ident_lower,
                func.lower(User.google_email) == ident_lower,
                func.lower(StudentProfile.reg_no) == ident_lower,
            ),
        )
    )
    user = db.scalar(stmt)

    if not user or not verify_password(payload.password, user.password_hash):
        record_audit_log(
            db,
            actor_user_id=user.id if user else None,
            actor_role="STUDENT",
            action="STUDENT_LOGIN_FAILED",
            target_type="USER",
            target_id=ident,
            detail="Invalid student simple-login credentials.",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid student credentials.",
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student account is inactive.")

    return _issue_auth_response(
        db,
        user=user,
        role="STUDENT",
        portal="STUDENT_PORTAL",
        action="STUDENT_DEV_LOGIN_SUCCESS",
        detail=f"Student {user.username} signed in using development simple login.",
        notice="Signed in via temporary development login. Production will use Google OAuth.",
    )


@router.post("/student/google", response_model=AuthResponse)
def student_google_login(payload: StudentGoogleLoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Student Google Sign-In endpoint (verifies Google ID token in prod or dev email in dev mode)."""
    settings = get_settings()

    verified_email: str | None = None
    google_sub: str | None = None

    if payload.id_token and settings.google_client_id:
        claims = _verify_google_id_token(payload.id_token, settings.google_client_id)
        verified_email = str(claims.get("email", "")).strip().lower()
        google_sub = str(claims.get("sub", "")).strip() or None
    elif settings.dev_simple_student_login and payload.dev_email:
        verified_email = payload.dev_email.strip().lower()
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Google OAuth client is not configured yet. Set GOOGLE_CLIENT_ID on the backend "
                "or use the development simple login."
            ),
        )

    stmt = (
        select(User)
        .options(selectinload(User.student_profile))
        .where(
            User.role == "STUDENT",
            or_(
                func.lower(User.google_email) == verified_email,
                func.lower(User.email) == verified_email,
            ),
        )
    )
    user = db.scalar(stmt)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No provisioned student account matches that Google email. Contact Student Affairs.",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student account is inactive.")

    if google_sub and not user.google_sub:
        user.google_sub = google_sub

    return _issue_auth_response(
        db,
        user=user,
        role="STUDENT",
        portal="STUDENT_PORTAL",
        action="STUDENT_GOOGLE_LOGIN_SUCCESS",
        detail=f"Student {user.username} authenticated via Google identity ({verified_email}).",
    )


def _find_faculty_user(db: Session, ident_lower: str) -> User | None:
    stmt = (
        select(User)
        .outerjoin(FacultyProfile, FacultyProfile.user_id == User.id)
        .options(selectinload(User.faculty_profile))
        .where(
            User.role.in_(FACULTY_ROLES),
            or_(
                func.lower(User.username) == ident_lower,
                func.lower(User.email) == ident_lower,
                func.lower(FacultyProfile.staff_code) == ident_lower,
            ),
        )
    )
    return db.scalar(stmt)


def _complete_faculty_login(db: Session, user: User) -> AuthResponse:
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Staff account is inactive.")

    biometric_notice = None
    if user.faculty_profile and not user.faculty_profile.biometric_access_enabled:
        biometric_notice = (
            "Biometric punching machine sync is pending hardware setup and will be activated later."
        )

    return _issue_auth_response(
        db,
        user=user,
        role=user.role,
        portal="FACULTY_PORTAL",
        action="FACULTY_LOGIN_SUCCESS",
        detail=f"Faculty {user.username} ({user.role}) signed in.",
        notice=biometric_notice,
    )


def _complete_parent_login(db: Session, profile: StudentProfile) -> AuthResponse:
    if not profile.parent_access_enabled or not profile.user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Parent portal access is currently disabled for this student. Contact Administration.",
        )

    return _issue_auth_response(
        db,
        user=profile.user,
        role="PARENT",
        portal="PARENT_PORTAL",
        action="PARENT_LOGIN_SUCCESS",
        detail=f"Parent/Guardian logged in for student {profile.reg_no}.",
        extra_claims={"student_reg_no": profile.reg_no},
    )


@router.post("/staff-parent/login", response_model=AuthResponse)
def unified_staff_parent_login(
    payload: StaffParentLoginRequest, db: Session = Depends(get_db)
) -> AuthResponse:
    """Unified Staff & Parents login: routes Faculty ID+Password or Student RegNo+DOB automatically."""
    raw_user = payload.username.strip()
    ident_lower = raw_user.lower()

    faculty_user = _find_faculty_user(db, ident_lower)
    if faculty_user:
        if not verify_password(payload.password, faculty_user.password_hash):
            record_audit_log(
                db,
                actor_user_id=faculty_user.id,
                actor_role="FACULTY",
                action="FACULTY_LOGIN_FAILED",
                target_type="USER",
                target_id=raw_user,
                detail="Invalid faculty credentials via unified Staff & Parents login.",
            )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password.",
            )
        return _complete_faculty_login(db, faculty_user)

    reg_no_clean = raw_user.upper()
    student_profile = db.scalar(
        select(StudentProfile)
        .options(selectinload(StudentProfile.user))
        .where(func.upper(StudentProfile.reg_no) == reg_no_clean)
    )
    normalized_dob = normalize_dob_value(payload.password)

    if student_profile and normalized_dob and student_profile.date_of_birth == normalized_dob:
        return _complete_parent_login(db, student_profile)

    record_audit_log(
        db,
        actor_user_id=student_profile.user_id if student_profile else None,
        actor_role="STAFF_OR_PARENT",
        action="STAFF_PARENT_LOGIN_FAILED",
        target_type="USER",
        target_id=raw_user,
        detail="Invalid credentials in unified Staff & Parents login.",
    )
    db.commit()
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid username or password.",
    )


@router.post("/faculty/login", response_model=AuthResponse)
def faculty_login(payload: FacultyLoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Faculty / Staff login using administration-issued username and password."""
    ident = payload.username.strip().lower()
    user = _find_faculty_user(db, ident)

    if not user or not verify_password(payload.password, user.password_hash):
        record_audit_log(
            db,
            actor_user_id=user.id if user else None,
            actor_role="FACULTY",
            action="FACULTY_LOGIN_FAILED",
            target_type="USER",
            target_id=payload.username.strip(),
            detail="Invalid faculty credentials.",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff username or password.",
        )

    return _complete_faculty_login(db, user)


@router.post("/parent/login", response_model=AuthResponse)
def parent_login(payload: ParentLoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Parent / Guardian login using Student Reg No and Student Date of Birth (YYYY-MM-DD)."""
    reg_no_clean = payload.reg_no.strip().upper()

    stmt = (
        select(StudentProfile)
        .options(selectinload(StudentProfile.user))
        .where(func.upper(StudentProfile.reg_no) == reg_no_clean)
    )
    profile = db.scalar(stmt)

    if not profile or profile.date_of_birth != payload.date_of_birth:
        record_audit_log(
            db,
            actor_user_id=profile.user_id if profile else None,
            actor_role="PARENT",
            action="PARENT_LOGIN_FAILED",
            target_type="STUDENT_PROFILE",
            target_id=reg_no_clean,
            detail="Parent login failed due to invalid Reg No or Date of Birth.",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Student Registration Number or Date of Birth.",
        )

    return _complete_parent_login(db, profile)


@router.post("/admin/login", response_model=AuthResponse)
def hidden_admin_login(payload: AdminLoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Hidden Student Affairs Administration login (not exposed on the public role selector)."""
    ident = payload.username.strip().lower()
    stmt = select(User).where(
        User.role.in_(ADMIN_ROLES),
        or_(func.lower(User.username) == ident, func.lower(User.email) == ident),
    )
    user = db.scalar(stmt)

    if not user or not verify_password(payload.password, user.password_hash):
        record_audit_log(
            db,
            actor_user_id=user.id if user else None,
            actor_role="STUDENT_AFFAIRS",
            action="ADMIN_LOGIN_FAILED",
            target_type="USER",
            target_id=payload.username.strip(),
            detail="Invalid Student Affairs admin credentials.",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Student Affairs administrator credentials.",
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator account is inactive.")

    return _issue_auth_response(
        db,
        user=user,
        role=user.role,
        portal="STUDENT_AFFAIRS_ADMIN",
        action="ADMIN_LOGIN_SUCCESS",
        detail=f"Student Affairs admin {user.username} signed in.",
    )


@router.get("/me")
def get_me(
    claims: dict[str, Any] = Depends(get_current_claims),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return the authenticated user's profile and active portal context."""
    loaded = _load_user_with_profiles(db, current_user.id) or current_user
    return {
        "portal": claims.get("portal"),
        "session_role": claims.get("role", loaded.role),
        "user": UserSummary.model_validate(loaded),
    }


@router.get("/parent/portal-preview", response_model=ParentPortalPreviewResponse)
def get_parent_portal_preview(
    claims: dict[str, Any] = Depends(get_current_claims),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ParentPortalPreviewResponse:
    """Return parent-scoped student summary (marks, attendance, fee cards) after Parent Login."""
    if claims.get("role") != "PARENT" and current_user.role not in ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Parent portal session required.",
        )

    loaded = _load_user_with_profiles(db, current_user.id)
    if not loaded or not loaded.student_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked student profile not found.")

    sp = loaded.student_profile
    return ParentPortalPreviewResponse(
        student_name=loaded.full_name,
        reg_no=sp.reg_no,
        department=sp.department,
        programme=sp.programme,
        semester=sp.semester,
        section=sp.section,
        guardian_name=sp.guardian_name,
        student_status=sp.student_status,
        attendance_preview={
            "overall_percentage": 89.5,
            "classes_attended": 136,
            "total_classes": 152,
            "note": "Live subject-wise attendance module will connect here in Phase 3.",
        },
        marks_preview=[
            {"subject_code": "CS401", "subject_name": "Operating Systems", "internal": 44, "grade": "A+"},
            {"subject_code": "CS402", "subject_name": "Database Management Systems", "internal": 42, "grade": "A"},
            {"subject_code": "CS403", "subject_name": "Computer Networks", "internal": 40, "grade": "A"},
        ],
        fees_preview={
            "semester_fee_inr": 48500,
            "paid_amount_inr": 35000,
            "pending_due_inr": 13500,
            "due_date": "2026-12-31",
            "payment_gateway_status": "Pending gateway integration (Phase 5)",
        },
        notice="Parent Portal Preview: Authentication is live. Marks, Attendance, and Online Fee Payment modules will connect to institutional records in upcoming phases.",
    )


@router.post("/logout")
def logout(
    payload: LogoutRequest | None = Body(default=None),
    claims: dict[str, Any] = Depends(get_current_claims),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Revoke the JWT session in SQLite and record user/security sign-out in audit logs."""
    reason_clean = (
        payload.reason.strip()
        if payload and payload.reason
        else f"Signed out from {claims.get('portal', 'PORTAL')}."
    )
    revoke_session_by_jti(db, claims.get("jti"), reason_clean)
    record_audit_log(
        db,
        actor_user_id=current_user.id,
        actor_role=str(claims.get("role", current_user.role)),
        action="SECURITY_SIGNOUT" if payload and payload.reason else "LOGOUT",
        target_type="USER",
        target_id=str(current_user.id),
        detail=reason_clean,
    )
    db.commit()
    return {"status": "signed_out"}
