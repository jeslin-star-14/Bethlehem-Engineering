"""SQLite ORM models for authentication, students, faculty punching access, and audit logs."""

from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    """Return current UTC timestamp."""
    return datetime.now(timezone.utc)


class User(Base):
    """Core institutional identity table across all portals."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    google_email: Mapped[str | None] = mapped_column(String(255), index=True, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    student_profile: Mapped["StudentProfile | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    faculty_profile: Mapped["FacultyProfile | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    sessions: Mapped[list["UserSession"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )


class UserSession(Base):
    """Server-side JWT session registry enabling immediate revocation on signout or tampering."""

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    jti: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    portal: Mapped[str] = mapped_column(String(40), nullable=False)
    is_revoked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    revoked_reason: Mapped[str | None] = mapped_column(String(160), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="sessions")


class StudentProfile(Base):
    """Student academic & parent-login configuration managed by Administration."""

    __tablename__ = "student_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    reg_no: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    # Stored in ISO format YYYY-MM-DD; verified when parent logs in with Reg No + DOB.
    date_of_birth: Mapped[str] = mapped_column(String(10), nullable=False)
    gender: Mapped[str | None] = mapped_column(String(30), nullable=True)
    blood_group: Mapped[str | None] = mapped_column(String(12), nullable=True)
    aadhar_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    nationality: Mapped[str | None] = mapped_column(String(80), nullable=True)
    nativity: Mapped[str | None] = mapped_column(String(120), nullable=True)
    personal_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    religion: Mapped[str | None] = mapped_column(String(80), nullable=True)
    denomination: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mother_tongue: Mapped[str | None] = mapped_column(String(80), nullable=True)
    community: Mapped[str | None] = mapped_column(String(80), nullable=True)
    caste: Mapped[str | None] = mapped_column(String(120), nullable=True)
    preferred_communication: Mapped[str | None] = mapped_column(String(80), nullable=True)
    department: Mapped[str] = mapped_column(String(120), nullable=False)
    programme: Mapped[str] = mapped_column(String(120), nullable=False)
    semester: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    section: Mapped[str] = mapped_column(String(20), default="A", nullable=False)
    admission_batch: Mapped[str | None] = mapped_column(String(60), nullable=True)
    admitted_semester: Mapped[str | None] = mapped_column(String(40), nullable=True)
    admission_type: Mapped[str | None] = mapped_column(String(60), nullable=True)
    admission_quota: Mapped[str | None] = mapped_column(String(120), nullable=True)
    entrance_exam_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    entrance_total_marks: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    entrance_marks_scored: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    entrance_rank: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    date_of_admission: Mapped[str | None] = mapped_column(String(20), nullable=True)
    joined_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    has_guardian_only: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    father_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    father_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    father_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    father_qualification: Mapped[str | None] = mapped_column(String(120), nullable=True)
    father_occupation: Mapped[str | None] = mapped_column(String(120), nullable=True)
    father_office_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    father_annual_income: Mapped[str | None] = mapped_column(String(60), nullable=True)
    mother_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    mother_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    mother_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mother_qualification: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mother_occupation: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mother_office_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    mother_annual_income: Mapped[str | None] = mapped_column(String(60), nullable=True)
    guardian_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    guardian_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    guardian_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    guardian_qualification: Mapped[str | None] = mapped_column(String(120), nullable=True)
    guardian_occupation: Mapped[str | None] = mapped_column(String(120), nullable=True)
    guardian_office_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    guardian_annual_income: Mapped[str | None] = mapped_column(String(60), nullable=True)
    student_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    house_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_hosteler: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    hostel_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    hostel_room_no: Mapped[str | None] = mapped_column(String(40), nullable=True)
    warden_contact: Mapped[str | None] = mapped_column(String(120), nullable=True)
    photo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    scholarship_amount_inr: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    scholarship_scheme: Mapped[str | None] = mapped_column(String(200), nullable=True)
    parent_access_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    student_status: Mapped[str] = mapped_column(String(40), default="ACTIVE", nullable=False)

    user: Mapped["User"] = relationship(back_populates="student_profile")
    attendance_records: Mapped[list["AttendanceRecord"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    course_attendance: Mapped[list["CourseAttendance"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    exam_results: Mapped[list["ExamResult"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    internal_marks: Mapped[list["StudentInternalMark"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    practicum_marks: Mapped[list["StudentPracticumMark"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    leave_applications: Mapped[list["LeaveApplication"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    feedbacks: Mapped[list["StudentFeedback"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    events: Mapped[list["StudentEvent"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    event_alerts: Mapped[list["StudentEventAlert"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    roommates: Mapped[list["HostelRoommate"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    payable_fees: Mapped[list["StudentPayableFee"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )
    fee_transactions: Mapped[list["StudentFeeTransaction"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
    )


class FacultyProfile(Base):
    """Faculty / Staff details including biometric punching machine access state."""

    __tablename__ = "faculty_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    staff_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False)
    designation: Mapped[str] = mapped_column(String(120), default="Assistant Professor", nullable=False)
    is_mentor: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # Biometric punching machine fields (hardware integration scheduled for a later phase).
    punching_machine_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    biometric_access_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    biometric_sync_status: Mapped[str] = mapped_column(String(40), default="PENDING_SETUP", nullable=False)
    last_punch_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship(back_populates="faculty_profile")


class AuditLog(Base):
    """Security and administrative audit trail."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    actor_user_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    actor_role: Mapped[str] = mapped_column(String(50), nullable=False)
    action: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    target_type: Mapped[str | None] = mapped_column(String(60), nullable=True)
    target_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class AttendanceRecord(Base):
    """Period-wise class attendance record for students."""

    __tablename__ = "student_attendance_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    academic_term: Mapped[str] = mapped_column(
        String(80), default="2026-27 Even Semester", index=True, nullable=False
    )
    attendance_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    period: Mapped[str] = mapped_column(String(40), nullable=False)
    subject_code: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    marked_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    student: Mapped["StudentProfile"] = relationship(back_populates="attendance_records")


class ExamResult(Base):
    """Semester and subject examination result record."""

    __tablename__ = "student_exam_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    semester: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    exam_type: Mapped[str] = mapped_column(String(60), default="End Semester", nullable=False)
    subject_code: Mapped[str] = mapped_column(String(30), nullable=False)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    credits: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    internal_marks: Mapped[int] = mapped_column(Integer, nullable=False)
    external_marks: Mapped[int] = mapped_column(Integer, nullable=False)
    total_marks: Mapped[int] = mapped_column(Integer, nullable=False)
    max_marks: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    grade: Mapped[str] = mapped_column(String(10), nullable=False)
    result_status: Mapped[str] = mapped_column(String(20), default="PASS", nullable=False)

    student: Mapped["StudentProfile"] = relationship(back_populates="exam_results")


class LeaveApplication(Base):
    """Student leave and outpass applications."""

    __tablename__ = "student_leave_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    leave_type: Mapped[str] = mapped_column(String(60), nullable=False)
    from_date: Mapped[str] = mapped_column(String(10), nullable=False)
    to_date: Mapped[str] = mapped_column(String(10), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False)
    reviewed_remark: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    student: Mapped["StudentProfile"] = relationship(back_populates="leave_applications")


class StudentFeedback(Base):
    """Student feedback submissions to departments or administration."""

    __tablename__ = "student_feedbacks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    subject: Mapped[str] = mapped_column(String(180), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="SUBMITTED", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    student: Mapped["StudentProfile"] = relationship(back_populates="feedbacks")


class StudentEvent(Base):
    """Upcoming campus events and student-saved event reminders."""

    __tablename__ = "student_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=True
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    event_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    event_time: Mapped[str] = mapped_column(String(40), default="09:30 AM", nullable=False)
    venue: Mapped[str] = mapped_column(String(160), default="Main Campus", nullable=False)
    category: Mapped[str] = mapped_column(String(60), default="Academic", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    student: Mapped["StudentProfile | None"] = relationship(back_populates="events")
    alerts: Mapped[list["StudentEventAlert"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
    )


class StudentEventAlert(Base):
    """Per-student bell alert subscription for upcoming campus events."""

    __tablename__ = "student_event_alerts"
    __table_args__ = (
        UniqueConstraint("student_id", "event_id", name="uq_student_event_alert"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    event_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_events.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    student: Mapped["StudentProfile"] = relationship(back_populates="event_alerts")
    event: Mapped["StudentEvent"] = relationship(back_populates="alerts")


class HostelRoommate(Base):
    """Hostel roommates sharing the same room with a hosteler student."""

    __tablename__ = "student_hostel_roommates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    roommate_name: Mapped[str] = mapped_column(String(200), nullable=False)
    roommate_reg_no: Mapped[str] = mapped_column(String(64), nullable=False)

    student: Mapped["StudentProfile"] = relationship(back_populates="roommates")


class TimetableSlot(Base):
    """Department & semester class timetable hour managed by HOD or higher managers."""

    __tablename__ = "timetable_slots"
    __table_args__ = (
        UniqueConstraint(
            "department",
            "semester",
            "day_of_week",
            "hour_number",
            name="uq_timetable_dept_sem_day_hr",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    department: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    semester: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    day_of_week: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    hour_number: Mapped[int] = mapped_column(Integer, nullable=False)
    start_hour: Mapped[int] = mapped_column(Integer, nullable=False)
    period_label: Mapped[str] = mapped_column(String(30), nullable=False)
    time_slot: Mapped[str] = mapped_column(String(40), nullable=False)
    subject_code: Mapped[str] = mapped_column(String(30), nullable=False)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    room: Mapped[str] = mapped_column(String(80), nullable=False)
    assigned_by_user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )


class CourseAttendance(Base):
    """Persisted course-wise attendance summary per student and academic term."""

    __tablename__ = "student_course_attendance"
    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "academic_term",
            "subject_code",
            name="uq_student_term_subject",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    academic_term: Mapped[str] = mapped_column(
        String(80), default="2026-27 Even Semester", index=True, nullable=False
    )
    subject_code: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    total_hours: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    present_hours: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    od_hours: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    absent_hours: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    present_percentage: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    od_corrected_percentage: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Eligible", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    student: Mapped["StudentProfile"] = relationship(back_populates="course_attendance")


class StudentInternalMark(Base):
    """Per-semester internal assessment marks out of 50 entered by faculty for current semester."""

    __tablename__ = "student_internal_marks"
    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "semester",
            "assessment_name",
            "subject_code",
            name="uq_student_sem_internal_subj",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    semester: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    assessment_name: Mapped[str] = mapped_column(String(60), default="Internal 1", nullable=False)
    subject_code: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    marks_obtained: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_marks: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    updated_by: Mapped[str] = mapped_column(String(120), default="Faculty", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    student: Mapped["StudentProfile"] = relationship(back_populates="internal_marks")


class LabPracticumConfig(Base):
    """Per-lab practicum count limit (10-15) and max mark configuration managed by faculty."""

    __tablename__ = "lab_practicum_configs"
    __table_args__ = (
        UniqueConstraint(
            "department",
            "semester",
            "subject_code",
            name="uq_lab_practicum_dept_sem_subj",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    department: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    semester: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    subject_code: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    practicum_limit: Mapped[int] = mapped_column(Integer, default=12, nullable=False)
    max_marks_per_practicum: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    updated_by: Mapped[str] = mapped_column(String(120), default="Faculty", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )


class StudentPracticumMark(Base):
    """Individual practicum experiment marks (1..15) per lab subject for each student."""

    __tablename__ = "student_practicum_marks"
    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "semester",
            "subject_code",
            "practicum_number",
            name="uq_student_sem_lab_practicum",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    semester: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    subject_code: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    practicum_number: Mapped[int] = mapped_column(Integer, nullable=False)
    practicum_title: Mapped[str] = mapped_column(String(160), nullable=False)
    marks_obtained: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_marks: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    updated_by: Mapped[str] = mapped_column(String(120), default="Faculty", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    student: Mapped["StudentProfile"] = relationship(back_populates="practicum_marks")


class StudentPayableFee(Base):
    """Per-student payable fee heads and live remaining balances."""

    __tablename__ = "student_payable_fees"
    __table_args__ = (
        UniqueConstraint("student_id", "fee_code", name="uq_student_payable_fee_code"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    fee_code: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    paid_amount_inr: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    due_amount_inr: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    student: Mapped["StudentProfile"] = relationship(back_populates="payable_fees")


class StudentFeeTransaction(Base):
    """Verified fee payment receipts generated after online/institutional settlement."""

    __tablename__ = "student_fee_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    receipt_no: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Paid", nullable=False)
    paid_at_label: Mapped[str] = mapped_column(String(60), nullable=False)
    payer_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    payer_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    razorpay_order_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )

    student: Mapped["StudentProfile"] = relationship(back_populates="fee_transactions")





