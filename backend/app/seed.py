"""Database seeding for local development and initial institutional setup."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import FacultyProfile, StudentProfile, User
from app.security import hash_password, record_audit_log


def seed_initial_data(db: Session) -> None:
    """Seed initial Student Affairs admin, sample students, and sample faculty if empty."""
    existing_admin = db.scalar(select(User).where(User.username == "student.affairs"))
    if existing_admin is not None:
        return

    admin_user = User(
        username="student.affairs",
        email="student.affairs@bethlehem.edu",
        full_name="Office of Student Affairs",
        role="STUDENT_AFFAIRS",
        password_hash=hash_password("Affairs@2026"),
        is_active=True,
        must_change_password=False,
    )
    db.add(admin_user)
    db.flush()

    student_one = User(
        username="BET24CS001",
        email="aarav.thomas@bethlehem.edu",
        google_email="aarav.thomas@bethlehem.edu",
        full_name="Aarav Thomas",
        role="STUDENT",
        password_hash=hash_password("student123"),
        is_active=True,
    )
    db.add(student_one)
    db.flush()
    db.add(
        StudentProfile(
            user_id=student_one.id,
            reg_no="BET24CS001",
            date_of_birth="2005-08-15",
            department="Computer Science & Engineering",
            programme="B.E. Computer Science",
            semester=4,
            section="A",
            guardian_name="Thomas Kurian",
            guardian_phone="+91-98470-11223",
            guardian_email="thomas.kurian@example.com",
            parent_access_enabled=True,
            student_status="ACTIVE",
        )
    )

    student_two = User(
        username="BET24EC014",
        email="meera.nair@bethlehem.edu",
        google_email="meera.nair@bethlehem.edu",
        full_name="Meera Nair",
        role="STUDENT",
        password_hash=hash_password("student123"),
        is_active=True,
    )
    db.add(student_two)
    db.flush()
    db.add(
        StudentProfile(
            user_id=student_two.id,
            reg_no="BET24EC014",
            date_of_birth="2006-02-20",
            department="Electronics & Communication",
            programme="B.E. ECE",
            semester=2,
            section="B",
            guardian_name="Radha Nair",
            guardian_phone="+91-98470-44556",
            guardian_email="radha.nair@example.com",
            parent_access_enabled=True,
            student_status="ACTIVE",
        )
    )

    faculty_one = User(
        username="FAC101",
        email="priya.krishnan@bethlehem.edu",
        full_name="Dr. Priya Krishnan",
        role="FACULTY",
        password_hash=hash_password("faculty123"),
        is_active=True,
        must_change_password=True,
    )
    db.add(faculty_one)
    db.flush()
    db.add(
        FacultyProfile(
            user_id=faculty_one.id,
            staff_code="FAC101",
            department="Computer Science & Engineering",
            designation="Associate Professor",
            is_mentor=True,
            punching_machine_id=None,
            biometric_access_enabled=False,
            biometric_sync_status="PENDING_SETUP",
        )
    )

    faculty_two = User(
        username="HOD_CSE",
        email="samuel.john@bethlehem.edu",
        full_name="Prof. Samuel John",
        role="HOD",
        password_hash=hash_password("faculty123"),
        is_active=True,
        must_change_password=False,
    )
    db.add(faculty_two)
    db.flush()
    db.add(
        FacultyProfile(
            user_id=faculty_two.id,
            staff_code="HOD_CSE",
            department="Computer Science & Engineering",
            designation="Professor & HOD",
            is_mentor=False,
            punching_machine_id="BM-1002",
            biometric_access_enabled=True,
            biometric_sync_status="ACTIVE",
        )
    )

    record_audit_log(
        db,
        actor_user_id=admin_user.id,
        actor_role="SYSTEM",
        action="INITIAL_SEED",
        target_type="DATABASE",
        target_id="sqlite",
        detail="Seeded Student Affairs admin, demo students, and demo faculty records.",
    )
    db.commit()
