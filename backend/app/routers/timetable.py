"""Timetable management routes restricted to HOD and higher institutional managers."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import TimetableSlot, User
from app.schemas import TimetableSlotRecordOut, TimetableSlotUpsertRequest
from app.security import ADMIN_ROLES, record_audit_log, require_timetable_manager

router = APIRouter(prefix="/timetable", tags=["Timetable Management"])

DEFAULT_HOUR_DEFAULTS: dict[int, tuple[int, str, str]] = {
    1: (8, "Assembly", "08:30 - 09:00"),
    2: (9, "Hour 2", "09:10 - 10:00"),
    3: (10, "Hour 3", "10:05 - 10:55"),
    4: (11, "Hour 4", "11:00 - 11:50"),
    5: (12, "Hour 5", "11:55 - 12:45"),
    6: (13, "Hour 6", "01:00 - 01:50"),
    7: (14, "Hour 7", "02:00 - 02:50"),
    8: (15, "Hour 8", "02:55 - 03:45"),
    9: (16, "Hour 9", "03:50 - 04:40"),
}


def _check_department_scope(db: Session, manager: User, department: str) -> None:
    """Allow Admin/Principal across all departments, and HOD within their own department."""
    if manager.role in ADMIN_ROLES:
        return
    loaded = db.scalar(
        select(User).options(selectinload(User.faculty_profile)).where(User.id == manager.id)
    )
    hod_dept = loaded.faculty_profile.department if loaded and loaded.faculty_profile else None
    if not hod_dept or hod_dept.strip().lower() != department.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="HOD can only configure timetable hours for their own department.",
        )


@router.get("/slots", response_model=list[TimetableSlotRecordOut])
def list_timetable_slots(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    manager: User = Depends(require_timetable_manager),
    db: Session = Depends(get_db),
) -> list[TimetableSlotRecordOut]:
    """List configured timetable slots for a department and semester."""
    _check_department_scope(db, manager, department)
    rows = list(
        db.scalars(
            select(TimetableSlot)
            .where(
                func.lower(TimetableSlot.department) == department.strip().lower(),
                TimetableSlot.semester == semester,
            )
            .order_by(TimetableSlot.day_of_week.asc(), TimetableSlot.hour_number.asc())
        ).all()
    )
    return [TimetableSlotRecordOut.model_validate(r) for r in rows]


@router.put("/slots", response_model=TimetableSlotRecordOut)
def upsert_timetable_slot(
    payload: TimetableSlotUpsertRequest,
    manager: User = Depends(require_timetable_manager),
    db: Session = Depends(get_db),
) -> TimetableSlotRecordOut:
    """Fill an empty hour or update an existing timetable slot (HOD / higher managers only)."""
    _check_department_scope(db, manager, payload.department)
    dept_clean = payload.department.strip()
    start_hr, period_label, default_time = DEFAULT_HOUR_DEFAULTS[payload.hour_number]
    resolved_time = (payload.time_slot or default_time).strip()

    existing = db.scalar(
        select(TimetableSlot).where(
            func.lower(TimetableSlot.department) == dept_clean.lower(),
            TimetableSlot.semester == payload.semester,
            TimetableSlot.day_of_week == payload.day_of_week,
            TimetableSlot.hour_number == payload.hour_number,
        )
    )
    if existing:
        existing.subject_code = payload.subject_code.strip().upper()
        existing.subject_name = payload.subject_name.strip()
        existing.room = payload.room.strip()
        existing.time_slot = resolved_time
        existing.start_hour = start_hr
        existing.period_label = period_label
        existing.assigned_by_user_id = manager.id
        slot = existing
        action_name = "TIMETABLE_UPDATE_SLOT"
    else:
        slot = TimetableSlot(
            department=dept_clean,
            semester=payload.semester,
            day_of_week=payload.day_of_week,
            hour_number=payload.hour_number,
            start_hour=start_hr,
            period_label=period_label,
            time_slot=resolved_time,
            subject_code=payload.subject_code.strip().upper(),
            subject_name=payload.subject_name.strip(),
            room=payload.room.strip(),
            assigned_by_user_id=manager.id,
        )
        db.add(slot)
        action_name = "TIMETABLE_FILL_EMPTY_SLOT"

    db.flush()
    record_audit_log(
        db,
        actor_user_id=manager.id,
        actor_role=manager.role,
        action=action_name,
        target_type="TIMETABLE_SLOT",
        target_id=f"{dept_clean}:S{payload.semester}:{payload.day_of_week}:H{payload.hour_number}",
        detail=f"Assigned {slot.subject_code} ({slot.subject_name}) in {slot.room}.",
    )
    db.commit()
    db.refresh(slot)
    return TimetableSlotRecordOut.model_validate(slot)


@router.delete("/slots")
def clear_timetable_slot(
    department: str = Query(..., min_length=2),
    semester: int = Query(..., ge=1, le=12),
    day_of_week: str = Query(...),
    hour_number: int = Query(..., ge=1, le=9),
    manager: User = Depends(require_timetable_manager),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Clear a scheduled timetable slot back to empty."""
    _check_department_scope(db, manager, department)
    day_clean = day_of_week.strip().capitalize()[:3]
    existing = db.scalar(
        select(TimetableSlot).where(
            func.lower(TimetableSlot.department) == department.strip().lower(),
            TimetableSlot.semester == semester,
            TimetableSlot.day_of_week == day_clean,
            TimetableSlot.hour_number == hour_number,
        )
    )
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Timetable slot is already empty.")
    db.delete(existing)
    db.commit()
    return {"status": "cleared"}
