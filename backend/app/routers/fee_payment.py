"""Isolated public Fee Payment API (strictly scoped token; zero access to other portal endpoints)."""

import base64
from datetime import datetime
import hashlib
import hmac
import json
import re
from typing import Any
from urllib import request as urllib_request
import uuid

from fastapi import APIRouter, Body, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.models import StudentFeeTransaction, StudentPayableFee, StudentProfile, User
from app.schemas import (
    FeePaymentLineItem,
    FeeVerifyPayableRequest,
    PayableFeeItemOut,
    PublicFeeVerifyResponse,
    RazorpayCreateOrderRequest,
    RazorpayCreateOrderResponse,
    RazorpayVerifyPaymentRequest,
    RazorpayVerifyPaymentResponse,
)
from app.security import (
    PUBLIC_FEE_PORTAL,
    PUBLIC_FEE_SCOPE,
    create_fee_payment_token,
    get_current_claims,
    record_audit_log,
    revoke_session_by_jti,
)
from app.seed import ensure_student_fee_ledger

router = APIRouter(prefix="/public/fee-payment", tags=["Public Fee Payment"])


class PublicFeeLogoutRequest(BaseModel):
    reason: str | None = None


def verify_student_payment_identity(
    user: User, sp: StudentProfile, reg_no: str, date_of_birth: str, full_name: str
) -> None:
    """Strictly verify Roll/Reg No, Date of Birth, and Name against student DB records."""
    if sp.reg_no.strip().upper() != reg_no.strip().upper():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Roll / Register Number does not match student records.",
        )
    if sp.date_of_birth.strip() != date_of_birth.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Date of Birth does not match student records.",
        )
    norm_input_name = re.sub(r"\s+", " ", full_name.strip()).lower()
    norm_user_name = re.sub(r"\s+", " ", user.full_name.strip()).lower()
    if norm_input_name != norm_user_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student Name does not match registered name.",
        )


def validate_payer_contact(phone: str, email: str) -> tuple[str, str]:
    """Validate payer mobile number and email address."""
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


def create_razorpay_order_for_student(
    db: Session,
    user: User,
    sp: StudentProfile,
    *,
    phone: str,
    email: str,
    items: list[FeePaymentLineItem],
) -> RazorpayCreateOrderResponse:
    """Validate entered line-item amounts against DB dues and create a Razorpay order."""
    phone_clean, email_clean = validate_payer_contact(phone, email)

    fee_map = {
        row.id: row
        for row in db.scalars(
            select(StudentPayableFee).where(StudentPayableFee.student_id == sp.id)
        ).all()
    }
    total_inr = 0
    titles: list[str] = []
    seen_ids: set[int] = set()
    for line in items:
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
                detail=(
                    f"Entered amount ₹{line.amount_inr:,} exceeds balance "
                    f"₹{row.due_amount_inr:,} for {row.title}."
                ),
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
        except Exception as exc:  # pragma: no cover - live Razorpay network error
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


def verify_and_settle_razorpay_for_student(
    db: Session,
    user: User,
    sp: StudentProfile,
    payload: RazorpayVerifyPaymentRequest,
) -> RazorpayVerifyPaymentResponse:
    """Verify completed Razorpay payment signature/reference and settle fee ledger in SQLite."""
    phone_clean, email_clean = validate_payer_contact(payload.phone, payload.email)

    existing_payment = db.scalar(
        select(StudentFeeTransaction).where(
            or_(
                StudentFeeTransaction.razorpay_payment_id == payload.payment_id,
                StudentFeeTransaction.razorpay_order_id == payload.order_id,
            )
        )
    )
    if existing_payment:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Razorpay order or payment transaction has already been recorded.",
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
        actor_role="FEE_PAYER",
        action="STUDENT_FEE_PAYMENT_RAZORPAY",
        target_type="STUDENT_FEE_TRANSACTION",
        target_id=receipt_no,
        detail=(
            f"{sp.reg_no} paid ₹{total_paid_now:,} via Razorpay ({payload.payment_id}). "
            f"Remaining due ₹{updated_due:,}."
        ),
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


def _require_public_fee_session(
    claims: dict[str, Any] = Depends(get_current_claims),
    db: Session = Depends(get_db),
) -> tuple[User, StudentProfile]:
    """Ensure the caller holds a verified, strictly scoped PUBLIC_FEE_PAYMENT token."""
    if claims.get("portal") != PUBLIC_FEE_PORTAL or claims.get("scope") != PUBLIC_FEE_SCOPE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A verified fee payment session token is required for this endpoint.",
        )

    sp_id = claims.get("sub")
    if not sp_id or not str(sp_id).isdigit():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid fee payment token."
        )

    sp = db.scalar(
        select(StudentProfile)
        .options(selectinload(StudentProfile.user))
        .where(StudentProfile.id == int(sp_id))
    )
    if not sp or not sp.user or not sp.user.is_active or sp.student_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Student account is inactive or unavailable."
        )
    return sp.user, sp


@router.post("/verify", response_model=PublicFeeVerifyResponse)
def public_verify_student_for_fee_payment(
    payload: FeeVerifyPayableRequest,
    db: Session = Depends(get_db),
) -> PublicFeeVerifyResponse:
    """Public standalone verification: check Reg No + DOB + Name and issue scoped payment token."""
    reg_clean = payload.reg_no.strip().upper()
    sp = db.scalar(
        select(StudentProfile)
        .options(selectinload(StudentProfile.user))
        .where(func.upper(StudentProfile.reg_no) == reg_clean)
    )
    if not sp or not sp.user or not sp.user.is_active or sp.student_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student details could not be verified. Check Roll Number, DOB, and Full Name.",
        )

    try:
        verify_student_payment_identity(
            sp.user, sp, payload.reg_no, payload.date_of_birth, payload.full_name
        )
    except HTTPException as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student details could not be verified. Check Roll Number, DOB, and Full Name.",
        ) from exc

    ensure_student_fee_ledger(db, sp)
    db.commit()

    payable_rows = list(
        db.scalars(
            select(StudentPayableFee)
            .where(StudentPayableFee.student_id == sp.id)
            .order_by(StudentPayableFee.id.asc())
        ).all()
    )
    token = create_fee_payment_token(
        db, user_id=sp.user.id, student_id=sp.id, reg_no=sp.reg_no
    )
    db.commit()

    return PublicFeeVerifyResponse(
        verified=True,
        payment_token=token,
        student_name=sp.user.full_name,
        reg_no=sp.reg_no,
        department=sp.department,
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


@router.post("/razorpay/create-order", response_model=RazorpayCreateOrderResponse)
def public_create_razorpay_order(
    payload: RazorpayCreateOrderRequest,
    ctx: tuple[User, StudentProfile] = Depends(_require_public_fee_session),
    db: Session = Depends(get_db),
) -> RazorpayCreateOrderResponse:
    """Create a Razorpay order using a verified public fee payment token."""
    user, sp = ctx
    verify_student_payment_identity(
        user, sp, payload.reg_no, payload.date_of_birth, payload.full_name
    )
    return create_razorpay_order_for_student(
        db, user, sp, phone=payload.phone, email=payload.email, items=payload.items
    )


@router.post("/razorpay/verify-payment", response_model=RazorpayVerifyPaymentResponse)
def public_verify_razorpay_payment(
    payload: RazorpayVerifyPaymentRequest,
    ctx: tuple[User, StudentProfile] = Depends(_require_public_fee_session),
    db: Session = Depends(get_db),
) -> RazorpayVerifyPaymentResponse:
    """Verify completed Razorpay payment using public fee token and settle DB balances."""
    user, sp = ctx
    return verify_and_settle_razorpay_for_student(db, user, sp, payload)


@router.post("/logout")
def public_fee_logout(
    payload: PublicFeeLogoutRequest | None = Body(default=None),
    claims: dict[str, Any] = Depends(get_current_claims),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Revoke the scoped PUBLIC_FEE_PAYMENT token in SQLite on sign-out or back navigation."""
    if claims.get("portal") != PUBLIC_FEE_PORTAL or claims.get("scope") != PUBLIC_FEE_SCOPE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only public fee payment sessions can be revoked here.",
        )
    reason = (
        payload.reason.strip()
        if payload and payload.reason
        else "Public fee payment session terminated."
    )
    revoke_session_by_jti(db, claims.get("jti"), reason)
    db.commit()
    return {"status": "signed_out"}
