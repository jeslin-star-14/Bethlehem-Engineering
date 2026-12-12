"""Pydantic schemas for authentication and Student Affairs administration APIs."""

from datetime import datetime
import re
from pydantic import BaseModel, ConfigDict, Field, field_validator


DOB_REGEX = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class StudentSimpleLoginRequest(BaseModel):
    """Temporary simple login for local development before live Google OAuth keys are added."""

    identifier: str = Field(..., min_length=2, max_length=255, description="Student Reg No, username, or email")
    password: str = Field(..., min_length=1, max_length=128)


class StudentGoogleLoginRequest(BaseModel):
    """Google OAuth sign-in request (accepts verified ID token in prod or dev email when dev mode is on)."""

    id_token: str | None = Field(default=None, description="Google OIDC ID token")
    dev_email: str | None = Field(default=None, description="Development-only Google email simulation")


class FacultyLoginRequest(BaseModel):
    """Faculty / Staff login using administration-issued credentials."""

    username: str = Field(..., min_length=2, max_length=120, description="Staff ID, username, or email")
    password: str = Field(..., min_length=1, max_length=128)


class ParentLoginRequest(BaseModel):
    """Parent / Guardian login using Student Reg No and Student Date of Birth (YYYY-MM-DD)."""

    reg_no: str = Field(..., min_length=2, max_length=64, description="Student Registration Number")
    date_of_birth: str = Field(..., min_length=8, max_length=10, description="Student DOB in YYYY-MM-DD or DD-MM-YYYY")

    @field_validator("date_of_birth")
    @classmethod
    def normalize_dob(cls, value: str) -> str:
        """Accept YYYY-MM-DD or DD-MM-YYYY and normalize to YYYY-MM-DD."""
        cleaned = value.strip()
        if DOB_REGEX.match(cleaned):
            return cleaned
        dd_mm_yyyy = re.match(r"^(\d{2})[-/](\d{2})[-/](\d{4})$", cleaned)
        if dd_mm_yyyy:
            day, month, year = dd_mm_yyyy.groups()
            return f"{year}-{month}-{day}"
        raise ValueError("Date of birth must be in YYYY-MM-DD or DD-MM-YYYY format.")


def normalize_dob_value(value: str) -> str | None:
    """Normalize YYYY-MM-DD, DD-MM-YYYY, or DD/MM/YYYY into YYYY-MM-DD, or return None."""
    cleaned = value.strip()
    if DOB_REGEX.match(cleaned):
        return cleaned
    dd_mm_yyyy = re.match(r"^(\d{2})[-/](\d{2})[-/](\d{4})$", cleaned)
    if dd_mm_yyyy:
        day, month, year = dd_mm_yyyy.groups()
        return f"{year}-{month}-{day}"
    return None


class StaffParentLoginRequest(BaseModel):
    """Unified login payload for Faculty (Staff ID + Password) or Parent (Reg No + DOB)."""

    username: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class AdminLoginRequest(BaseModel):
    """Hidden Student Affairs Administration login."""

    username: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class StudentProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    reg_no: str
    date_of_birth: str
    gender: str | None = None
    blood_group: str | None = None
    aadhar_number: str | None = None
    nationality: str | None = None
    nativity: str | None = None
    personal_email: str | None = None
    religion: str | None = None
    denomination: str | None = None
    mother_tongue: str | None = None
    community: str | None = None
    caste: str | None = None
    preferred_communication: str | None = None
    department: str
    programme: str
    semester: int
    section: str
    admission_batch: str | None = None
    admitted_semester: str | None = None
    admission_type: str | None = None
    admission_quota: str | None = None
    entrance_exam_type: str | None = None
    entrance_total_marks: int = 0
    entrance_marks_scored: int = 0
    entrance_rank: int = 0
    date_of_admission: str | None = None
    joined_date: str | None = None
    has_guardian_only: bool = False
    father_name: str | None = None
    father_phone: str | None = None
    father_email: str | None = None
    father_qualification: str | None = None
    father_occupation: str | None = None
    father_office_address: str | None = None
    father_annual_income: str | None = None
    mother_name: str | None = None
    mother_phone: str | None = None
    mother_email: str | None = None
    mother_qualification: str | None = None
    mother_occupation: str | None = None
    mother_office_address: str | None = None
    mother_annual_income: str | None = None
    guardian_name: str | None
    guardian_phone: str | None
    guardian_email: str | None
    guardian_qualification: str | None = None
    guardian_occupation: str | None = None
    guardian_office_address: str | None = None
    guardian_annual_income: str | None = None
    student_phone: str | None = None
    house_address: str | None = None
    is_hosteler: bool = False
    hostel_name: str | None = None
    hostel_room_no: str | None = None
    warden_contact: str | None = None
    photo_url: str | None = None
    scholarship_amount_inr: int = 0
    scholarship_scheme: str | None = None
    parent_access_enabled: bool
    student_status: str


class FacultyProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    staff_code: str
    department: str
    designation: str
    is_mentor: bool
    punching_machine_id: str | None
    biometric_access_enabled: bool
    biometric_sync_status: str
    last_punch_at: datetime | None


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str | None
    full_name: str
    role: str
    google_email: str | None
    is_active: bool
    must_change_password: bool
    last_login_at: datetime | None
    student_profile: StudentProfileOut | None = None
    faculty_profile: FacultyProfileOut | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    portal: str
    user: UserSummary
    notice: str | None = None


class AdminCreateStudentRequest(BaseModel):
    """Professional Admin endpoint payload to register a student + parent login DOB + Google email."""

    reg_no: str = Field(..., min_length=3, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=200)
    email: str = Field(..., min_length=5, max_length=255)
    google_email: str | None = None
    date_of_birth: str = Field(..., description="YYYY-MM-DD (also acts as Parent Portal login password)")
    department: str = Field(..., min_length=2, max_length=120)
    programme: str = Field(default="B.E. / B.Tech", min_length=2, max_length=120)
    semester: int = Field(default=1, ge=1, le=12)
    section: str = Field(default="A", min_length=1, max_length=20)
    guardian_name: str | None = None
    guardian_phone: str | None = None
    guardian_email: str | None = None
    student_phone: str | None = None
    house_address: str | None = None
    is_hosteler: bool = False
    hostel_name: str | None = None
    hostel_room_no: str | None = None
    warden_contact: str | None = None
    photo_url: str | None = None
    scholarship_amount_inr: int = Field(default=0, ge=0)
    scholarship_scheme: str | None = None
    parent_access_enabled: bool = True
    dev_password: str | None = Field(
        default=None,
        description="Optional temporary password for dev simple student login before Google OAuth is live",
    )

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, value: str) -> str:
        cleaned = value.strip()
        if not DOB_REGEX.match(cleaned):
            raise ValueError("date_of_birth must be in YYYY-MM-DD format.")
        return cleaned


class AdminUpdateStudentRequest(BaseModel):
    full_name: str | None = None
    google_email: str | None = None
    date_of_birth: str | None = None
    department: str | None = None
    programme: str | None = None
    semester: int | None = Field(default=None, ge=1, le=12)
    section: str | None = None
    guardian_name: str | None = None
    guardian_phone: str | None = None
    guardian_email: str | None = None
    student_phone: str | None = None
    house_address: str | None = None
    is_hosteler: bool | None = None
    hostel_name: str | None = None
    hostel_room_no: str | None = None
    warden_contact: str | None = None
    photo_url: str | None = None
    scholarship_amount_inr: int | None = Field(default=None, ge=0)
    scholarship_scheme: str | None = None
    parent_access_enabled: bool | None = None
    student_status: str | None = None
    is_active: bool | None = None

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not DOB_REGEX.match(cleaned):
            raise ValueError("date_of_birth must be in YYYY-MM-DD format.")
        return cleaned


class AdminCreateFacultyRequest(BaseModel):
    """Professional Admin endpoint payload to onboard faculty with issued password & punching machine setup."""

    staff_code: str = Field(..., min_length=2, max_length=64)
    username: str = Field(..., min_length=2, max_length=120)
    full_name: str = Field(..., min_length=2, max_length=200)
    email: str = Field(..., min_length=5, max_length=255)
    initial_password: str = Field(..., min_length=6, max_length=128)
    department: str = Field(..., min_length=2, max_length=120)
    designation: str = Field(default="Assistant Professor", min_length=2, max_length=120)
    role: str = Field(default="FACULTY", description="FACULTY, HOD, or MENTOR")
    is_mentor: bool = False
    punching_machine_id: str | None = None
    biometric_access_enabled: bool = False
    biometric_sync_status: str = Field(default="PENDING_SETUP")


class AdminUpdateFacultyBiometricRequest(BaseModel):
    """Update faculty punching machine enrollment and biometric access status."""

    punching_machine_id: str | None = None
    biometric_access_enabled: bool
    biometric_sync_status: str = Field(default="ACTIVE")


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_user_id: int | None
    actor_role: str
    action: str
    target_type: str | None
    target_id: str | None
    detail: str | None
    created_at: datetime


class AdminOverviewResponse(BaseModel):
    total_users: int
    total_students: int
    total_faculty: int
    parent_access_enabled_count: int
    biometric_enabled_faculty_count: int
    biometric_pending_faculty_count: int
    students: list[UserSummary]
    faculty: list[UserSummary]
    recent_audit_logs: list[AuditLogOut]


class ParentPortalPreviewResponse(BaseModel):
    """Read-only Parent Portal landing preview (marks, attendance, fees structure ready for full module build)."""

    student_name: str
    reg_no: str
    department: str
    programme: str
    semester: int
    section: str
    guardian_name: str | None
    student_status: str
    attendance_preview: dict
    marks_preview: list[dict]
    fees_preview: dict
    notice: str


class SubjectAttendanceSummary(BaseModel):
    subject_code: str
    subject_name: str
    present_classes: int = 0
    attended_classes: int
    od_classes: int
    absent_classes: int
    total_classes: int
    present_percentage: float = 100.0
    percentage: float
    status: str


class AttendanceRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    attendance_date: str
    period: str
    subject_code: str
    subject_name: str
    status: str
    marked_by: str


class TimetableSlotOut(BaseModel):
    hour_number: int = 1
    start_hour: int = 9
    period: str
    time_slot: str
    subject_code: str
    subject_name: str
    room: str


class TimetableSlotUpsertRequest(BaseModel):
    """Payload for HOD / higher management to fill or update a timetable hour slot."""

    department: str = Field(..., min_length=2, max_length=120)
    semester: int = Field(..., ge=1, le=12)
    day_of_week: str = Field(..., description="Mon, Tue, Wed, Thu, or Fri")
    hour_number: int = Field(..., ge=1, le=9)
    subject_code: str = Field(..., min_length=2, max_length=30)
    subject_name: str = Field(..., min_length=2, max_length=160)
    room: str = Field(..., min_length=2, max_length=80)
    time_slot: str | None = Field(default=None, max_length=40)

    @field_validator("day_of_week")
    @classmethod
    def validate_day(cls, value: str) -> str:
        cleaned = value.strip().capitalize()[:3]
        if cleaned not in {"Mon", "Tue", "Wed", "Thu", "Fri"}:
            raise ValueError("day_of_week must be one of Mon, Tue, Wed, Thu, Fri.")
        return cleaned


class TimetableSlotRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    department: str
    semester: int
    day_of_week: str
    hour_number: int
    start_hour: int
    period_label: str
    time_slot: str
    subject_code: str
    subject_name: str
    room: str


class UpcomingEventOut(BaseModel):
    id: int
    title: str
    event_date: str
    event_time: str
    venue: str
    category: str
    description: str
    days_remaining: int
    is_near: bool
    alert_enabled: bool = False


class EventBellToggleOut(BaseModel):
    event_id: int
    alert_enabled: bool


class StudentDashboardResponse(BaseModel):
    student_name: str
    reg_no: str
    department: str
    programme: str
    semester: int
    section: str
    photo_url: str | None = None
    overall_percentage: float
    attended_classes: int
    od_classes: int
    absent_classes: int
    total_classes: int
    credits_earned: int
    total_arrears: int
    eligibility_status: str
    minimum_required_percentage: float
    subject_summary: list[SubjectAttendanceSummary]
    recent_classes: list[AttendanceRecordOut]
    pending_leaves_count: int
    latest_cgpa: float
    timetable: dict[str, list[TimetableSlotOut]] = Field(default_factory=dict)
    upcoming_events: list[UpcomingEventOut] = Field(default_factory=list)


class HostelRoommateOut(BaseModel):
    name: str
    reg_no: str


class StudentPersonalInfoResponse(BaseModel):
    full_name: str
    reg_no: str
    date_of_birth: str
    gender: str | None = None
    blood_group: str | None = None
    aadhar_number: str | None = None
    nationality: str | None = None
    nativity: str | None = None
    personal_email: str | None = None
    religion: str | None = None
    denomination: str | None = None
    mother_tongue: str | None = None
    community: str | None = None
    caste: str | None = None
    preferred_communication: str | None = None
    email: str | None
    google_email: str | None
    student_phone: str | None
    department: str
    programme: str
    semester: int
    student_status: str
    admission_batch: str | None = None
    admitted_semester: str | None = None
    admission_type: str | None = None
    admission_quota: str | None = None
    entrance_exam_type: str | None = None
    entrance_total_marks: int = 0
    entrance_marks_scored: int = 0
    entrance_rank: int = 0
    date_of_admission: str | None = None
    joined_date: str | None = None
    has_guardian_only: bool = False
    father_name: str | None = None
    father_phone: str | None = None
    father_email: str | None = None
    father_qualification: str | None = None
    father_occupation: str | None = None
    father_office_address: str | None = None
    father_annual_income: str | None = None
    mother_name: str | None = None
    mother_phone: str | None = None
    mother_email: str | None = None
    mother_qualification: str | None = None
    mother_occupation: str | None = None
    mother_office_address: str | None = None
    mother_annual_income: str | None = None
    guardian_name: str | None
    guardian_phone: str | None
    guardian_email: str | None
    guardian_qualification: str | None = None
    guardian_occupation: str | None = None
    guardian_office_address: str | None = None
    guardian_annual_income: str | None = None
    house_address: str | None
    is_hosteler: bool
    residence_type: str
    hostel_name: str | None
    hostel_room_no: str | None
    warden_contact: str | None
    roommates: list[HostelRoommateOut] = Field(default_factory=list)


class StudentAttendanceResponse(BaseModel):
    overall_percentage: float
    actual_percentage: float = 100.0
    od_corrected_percentage: float = 100.0
    present_classes: int = 0
    attended_classes: int
    od_classes: int
    absent_classes: int
    total_classes: int
    academic_terms: list[str] = Field(default_factory=list)
    selected_term: str = "2026-27 Even Semester"
    subjects: list[dict[str, str]]
    subject_summary: list[SubjectAttendanceSummary]
    records: list[AttendanceRecordOut]
    timetable: dict[str, list[TimetableSlotOut]] = Field(default_factory=dict)


class ExamResultOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    semester: int
    exam_type: str
    subject_code: str
    subject_name: str
    credits: int
    internal_marks: int
    external_marks: int
    total_marks: int
    max_marks: int
    grade: str
    result_status: str


class InternalSeatingOut(BaseModel):
    exam_date: str
    session_time: str
    subject_code: str
    subject_name: str
    hall: str
    seat_no: str


class InternalMarkOut(BaseModel):
    semester: int
    assessment_name: str
    subject_code: str
    subject_name: str
    marks_obtained: int
    max_marks: int = 50
    updated_by: str = "Faculty"


class HallTicketPaperOut(BaseModel):
    exam_date: str
    session_time: str
    subject_code: str
    subject_name: str
    venue: str
    seat_no: str


class HallTicketOut(BaseModel):
    student_name: str
    reg_no: str
    department: str
    programme: str
    semester: int
    photo_url: str | None = None
    exam_session: str
    attendance_percentage: str
    eligible: bool
    status_label: str
    exams: list[HallTicketPaperOut] = Field(default_factory=list)
    instructions: list[str] = Field(default_factory=list)


class PracticumItemOut(BaseModel):
    practicum_number: int
    practicum_title: str
    marks_obtained: int
    max_marks: int
    updated_by: str = "Faculty"


class PracticalMarkOut(BaseModel):
    semester: int
    subject_code: str
    subject_name: str
    record_viva_marks: int
    lab_exam_marks: int
    total_marks: int
    max_marks: int = 100
    grade: str
    result_status: str
    practicum_limit: int = 12
    practicum_scored: int = 0
    practicum_max: int = 120
    practicums: list[PracticumItemOut] = Field(default_factory=list)


class SemesterGpaSummaryOut(BaseModel):
    semester: int
    term_label: str
    sgpa: float
    cumulative_cgpa: float
    credits: int
    passed_count: int
    arrears_count: int
    published: bool = True


class StudentExamResultsResponse(BaseModel):
    current_semester: int = 4
    available_semesters: list[int]
    internal_semesters: list[int] = Field(default_factory=list)
    practical_semesters: list[int] = Field(default_factory=list)
    selected_semester: int | None
    sgpa: float
    cgpa: float
    latest_sgpa: float = 0.0
    latest_sgpa_semester: int | None = None
    total_credits: int
    total_credits_all: int = 0
    passed_count: int
    total_passed_all: int = 0
    failed_count: int
    total_arrears_all: int = 0
    semester_gpa_history: list[SemesterGpaSummaryOut] = Field(default_factory=list)
    results: list[ExamResultOut]
    internal_seating: list[InternalSeatingOut] = Field(default_factory=list)
    internal_marks: list[InternalMarkOut] = Field(default_factory=list)
    hall_ticket: HallTicketOut | None = None
    practical_marks: list[PracticalMarkOut] = Field(default_factory=list)


class LeaveApplicationCreate(BaseModel):
    leave_type: str = Field(..., min_length=2, max_length=60)
    from_date: str = Field(..., description="YYYY-MM-DD")
    to_date: str = Field(..., description="YYYY-MM-DD")
    reason: str = Field(..., min_length=5, max_length=1000)

    @field_validator("from_date", "to_date")
    @classmethod
    def validate_date(cls, value: str) -> str:
        cleaned = value.strip()
        if not DOB_REGEX.match(cleaned):
            raise ValueError("Date must be in YYYY-MM-DD format.")
        return cleaned


class LeaveApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    leave_type: str
    from_date: str
    to_date: str
    reason: str
    status: str
    reviewed_remark: str | None
    created_at: datetime


class StudentOtherServicesResponse(BaseModel):
    hall_ticket: dict[str, str | bool]
    fee_summary: dict[str, int | str]
    academic_mentor: dict[str, str]
    notices: list[dict[str, str]]


class StudentFeesResponse(BaseModel):
    semester: int
    academic_year: str
    tuition_and_exam_fee_inr: int
    paid_inr: int
    balance_due_inr: int
    scholarship_amount_inr: int = 0
    scholarship_scheme: str = ""
    due_date: str
    hostel_fee_status: str
    payment_status: str
    line_items: list[dict[str, int | str]]
    fee_transactions: list[dict[str, int | str]] = Field(default_factory=list)


class FeeVerifyPayableRequest(BaseModel):
    reg_no: str = Field(..., min_length=3, max_length=64)
    date_of_birth: str = Field(..., min_length=8, max_length=20)
    full_name: str = Field(..., min_length=2, max_length=200)


class PayableFeeItemOut(BaseModel):
    fee_id: int
    fee_code: str
    title: str
    paid_amount_inr: int
    due_amount_inr: int


class FeeVerifyPayableResponse(BaseModel):
    verified: bool
    student_name: str
    reg_no: str
    department: str
    default_phone: str
    default_email: str
    payable_items: list[PayableFeeItemOut]


class PublicFeeVerifyResponse(BaseModel):
    verified: bool
    payment_token: str
    student_name: str
    reg_no: str
    department: str
    payable_items: list[PayableFeeItemOut]


class FeePaymentLineItem(BaseModel):
    fee_id: int
    amount_inr: int = Field(..., ge=1)


class RazorpayCreateOrderRequest(BaseModel):
    reg_no: str = Field(..., min_length=3, max_length=64)
    date_of_birth: str = Field(..., min_length=8, max_length=20)
    full_name: str = Field(..., min_length=2, max_length=200)
    phone: str = Field(..., min_length=7, max_length=40)
    email: str = Field(..., min_length=5, max_length=255)
    items: list[FeePaymentLineItem] = Field(..., min_length=1)


class RazorpayCreateOrderResponse(BaseModel):
    mode: str
    key_id: str
    order_id: str
    amount_paise: int
    amount_inr: int
    currency: str = "INR"
    merchant_name: str
    student_name: str
    reg_no: str
    phone: str
    email: str
    summary_title: str


class RazorpayVerifyPaymentRequest(BaseModel):
    order_id: str = Field(..., min_length=5, max_length=120)
    payment_id: str = Field(..., min_length=5, max_length=120)
    signature: str | None = None
    phone: str = Field(..., min_length=7, max_length=40)
    email: str = Field(..., min_length=5, max_length=255)
    items: list[FeePaymentLineItem] = Field(..., min_length=1)


class RazorpayVerifyPaymentResponse(BaseModel):
    receipt_no: str
    payment_id: str
    order_id: str
    amount_inr: int
    paid_at_label: str
    updated_balance_due_inr: int
    sms_status: str
    email_status: str
    message: str


class StudentFeedbackCreate(BaseModel):
    category: str = Field(..., min_length=2, max_length=60)
    subject: str = Field(..., min_length=3, max_length=180)
    message: str = Field(..., min_length=8, max_length=2000)


class StudentFeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: str
    subject: str
    message: str
    status: str
    created_at: datetime


class FacultyWorkspaceResponse(BaseModel):
    staff_code: str
    full_name: str
    role: str
    department: str
    designation: str
    is_mentor: bool
    can_manage_timetable: bool
    available_departments: list[str]
    available_semesters: list[int]


class FacultyRosterStudentOut(BaseModel):
    student_id: int
    reg_no: str
    full_name: str
    department: str
    semester: int
    section: str


class FacultyAttendanceEntryIn(BaseModel):
    student_id: int
    status: str = Field(..., min_length=1, max_length=20)

    @field_validator("status")
    @classmethod
    def normalize_status(cls, value: str) -> str:
        upper = value.strip().upper()
        mapping = {
            "P": "PRESENT",
            "PRESENT": "PRESENT",
            "U": "ABSENT",
            "ABSENT": "ABSENT",
            "O": "OD",
            "OD": "OD",
            "ON DUTY": "OD",
            "M": "MEDICAL",
            "ML": "MEDICAL",
            "MEDICAL": "MEDICAL",
            "MEDICAL LEAVE": "MEDICAL",
        }
        if upper not in mapping:
            raise ValueError("status must be one of PRESENT (P), ABSENT (U), OD (O), or MEDICAL (M).")
        return mapping[upper]


class FacultyMarkAttendanceRequest(BaseModel):
    department: str = Field(..., min_length=2, max_length=120)
    semester: int = Field(..., ge=1, le=12)
    attendance_date: str = Field(..., description="YYYY-MM-DD")
    hour_number: int = Field(..., ge=1, le=9)
    subject_code: str = Field(..., min_length=2, max_length=30)
    subject_name: str = Field(..., min_length=2, max_length=160)
    academic_term: str | None = Field(default=None, max_length=80)
    entries: list[FacultyAttendanceEntryIn] = Field(..., min_length=1)

    @field_validator("attendance_date")
    @classmethod
    def validate_att_date(cls, value: str) -> str:
        cleaned = value.strip()
        if not DOB_REGEX.match(cleaned):
            raise ValueError("attendance_date must be in YYYY-MM-DD format.")
        return cleaned


class FacultyMarkAttendanceResponse(BaseModel):
    saved_count: int
    academic_term: str
    attendance_date: str
    period: str
    subject_code: str
    subject_name: str
    marked_by: str


class FacultyMarkedRecordOut(BaseModel):
    id: int
    student_id: int
    reg_no: str
    student_name: str
    academic_term: str
    attendance_date: str
    period: str
    subject_code: str
    subject_name: str
    status: str
    marked_by: str


class FacultyInternalMarkEntryIn(BaseModel):
    student_id: int
    marks_obtained: int = Field(..., ge=0, le=50)


class FacultyInternalMarkSaveRequest(BaseModel):
    department: str = Field(..., min_length=2, max_length=120)
    semester: int = Field(..., ge=1, le=12)
    assessment_name: str = Field(..., min_length=2, max_length=60)
    subject_code: str = Field(..., min_length=2, max_length=30)
    subject_name: str = Field(..., min_length=2, max_length=160)
    entries: list[FacultyInternalMarkEntryIn] = Field(..., min_length=1)


class FacultyInternalMarkSaveResponse(BaseModel):
    saved_count: int
    semester: int
    assessment_name: str
    subject_code: str
    subject_name: str
    updated_by: str


class FacultyInternalMarkRecordOut(BaseModel):
    id: int
    student_id: int
    reg_no: str
    student_name: str
    semester: int
    assessment_name: str
    subject_code: str
    subject_name: str
    marks_obtained: int
    max_marks: int
    updated_by: str


class FacultyPracticumConfigOut(BaseModel):
    department: str
    semester: int
    subject_code: str
    subject_name: str
    practicum_limit: int
    max_marks_per_practicum: int
    updated_by: str


class FacultyPracticumLimitRequest(BaseModel):
    department: str = Field(..., min_length=2, max_length=120)
    semester: int = Field(..., ge=1, le=12)
    subject_code: str = Field(..., min_length=2, max_length=30)
    subject_name: str = Field(..., min_length=2, max_length=160)
    practicum_limit: int = Field(..., ge=10, le=15)
    max_marks_per_practicum: int = Field(default=10, ge=5, le=50)


class FacultyPracticumMarkEntryIn(BaseModel):
    practicum_number: int = Field(..., ge=1, le=15)
    practicum_title: str | None = Field(default=None, max_length=160)
    marks_obtained: int = Field(..., ge=0, le=50)


class FacultyPracticumSaveRequest(BaseModel):
    department: str = Field(..., min_length=2, max_length=120)
    semester: int = Field(..., ge=1, le=12)
    student_id: int
    subject_code: str = Field(..., min_length=2, max_length=30)
    subject_name: str = Field(..., min_length=2, max_length=160)
    entries: list[FacultyPracticumMarkEntryIn] = Field(..., min_length=1)


class FacultyPracticumOverviewResponse(BaseModel):
    configs: list[FacultyPracticumConfigOut]
    selected_config: FacultyPracticumConfigOut
    marks: list[PracticumItemOut]
