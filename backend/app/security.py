"""Authentication security utilities: password hashing, JWT tokens, and RBAC guards."""

from datetime import datetime, timedelta, timezone
from typing import Any
import uuid

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import AuditLog, User, UserSession

bearer_scheme = HTTPBearer(auto_error=False)

ADMIN_ROLES = {"ADMIN", "STUDENT_AFFAIRS", "PRINCIPAL"}
FACULTY_ROLES = {"FACULTY", "TEACHER", "HOD", "MENTOR"}
TIMETABLE_MANAGER_ROLES = {"HOD", "ADMIN", "STUDENT_AFFAIRS", "PRINCIPAL"}
PUBLIC_FEE_PORTAL = "PUBLIC_FEE_PAYMENT"
PUBLIC_FEE_SCOPE = "FEE_PAYMENT_ONLY"


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str | None) -> bool:
    """Verify a plaintext password against its stored bcrypt hash."""
    if not password_hash:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    subject: str,
    role: str,
    portal: str,
    extra: dict[str, Any] | None = None,
    db: Session | None = None,
) -> str:
    """Create a signed, server-tracked JWT access token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    jti = uuid.uuid4().hex
    payload: dict[str, Any] = {
        "sub": subject,
        "jti": jti,
        "role": role,
        "portal": portal,
        "iat": now,
        "exp": expire,
    }
    if extra:
        payload.update(extra)
    if db is not None and str(subject).isdigit():
        db.add(
            UserSession(
                jti=jti,
                user_id=int(subject),
                portal=portal,
                is_revoked=False,
                expires_at=expire,
            )
        )
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_fee_payment_token(
    db: Session,
    *,
    user_id: int,
    student_id: int,
    reg_no: str,
) -> str:
    """Issue a short-lived, server-tracked JWT strictly scoped to public fee payment APIs."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=15)
    jti = uuid.uuid4().hex
    payload: dict[str, Any] = {
        "sub": str(student_id),
        "jti": jti,
        "reg_no": reg_no,
        "role": "FEE_PAYER",
        "portal": PUBLIC_FEE_PORTAL,
        "scope": PUBLIC_FEE_SCOPE,
        "iat": now,
        "exp": expire,
    }
    db.add(
        UserSession(
            jti=jti,
            user_id=user_id,
            portal=PUBLIC_FEE_PORTAL,
            is_revoked=False,
            expires_at=expire,
        )
    )
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def revoke_session_by_jti(db: Session, jti: str | None, reason: str) -> None:
    """Mark a JWT session revoked in SQLite so it can never be replayed."""
    if not jti:
        return
    row = db.scalar(select(UserSession).where(UserSession.jti == jti))
    if row and not row.is_revoked:
        row.is_revoked = True
        row.revoked_reason = reason[:160]


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    try:
        return jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


def record_audit_log(
    db: Session,
    *,
    actor_user_id: int | None,
    actor_role: str,
    action: str,
    target_type: str | None = None,
    target_id: str | None = None,
    detail: str | None = None,
) -> None:
    """Persist an audit trail event in SQLite."""
    entry = AuditLog(
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        target_type=target_type,
        target_id=target_id,
        detail=detail,
    )
    db.add(entry)


def get_current_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Validate JWT signature AND verify active unrevoked session in SQLite."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    claims = decode_access_token(credentials.credentials)
    jti = claims.get("jti")
    if not jti:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or unverified session token.",
        )

    session_row = db.scalar(select(UserSession).where(UserSession.jti == jti))
    if not session_row or session_row.is_revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been signed out or revoked. Please sign in again.",
        )

    exp = session_row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        )
    return claims


def get_current_user(
    claims: dict[str, Any] = Depends(get_current_claims),
    db: Session = Depends(get_db),
) -> User:
    """Load the authenticated user from SQLite and reject public fee-payment-only tokens."""
    if claims.get("portal") == PUBLIC_FEE_PORTAL or claims.get("scope") == PUBLIC_FEE_SCOPE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Public fee payment session cannot access protected portal resources.",
        )

    user_id = claims.get("sub")
    if not user_id or not str(user_id).isdigit():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")

    user = db.get(User, int(user_id))
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is inactive or not found.",
        )
    return user


def require_student_affairs_admin(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the caller belongs to Student Affairs / Administration."""
    if current_user.role not in ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student Affairs / Administration privileges required.",
        )
    return current_user


def require_timetable_manager(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the caller is an HOD or higher institutional manager allowed to configure timetables."""
    if current_user.role not in TIMETABLE_MANAGER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="HOD or higher management privileges required to configure timetable hours.",
        )
    return current_user


def require_faculty_member(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the caller belongs to Faculty / HOD / Administration roles."""
    if current_user.role not in (FACULTY_ROLES | ADMIN_ROLES):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty or HOD portal privileges required.",
        )
    return current_user
