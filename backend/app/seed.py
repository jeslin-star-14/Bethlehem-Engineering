"""Database seeding and lightweight SQLite schema sync for local development."""

from datetime import date, timedelta

from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from app.models import (
    AttendanceRecord,
    CourseAttendance,
    ExamResult,
    FacultyProfile,
    HostelRoommate,
    LabPracticumConfig,
    LeaveApplication,
    StudentEvent,
    StudentFeedback,
    StudentFeeTransaction,
    StudentInternalMark,
    StudentPayableFee,
    StudentPracticumMark,
    StudentProfile,
    TimetableSlot,
    User,
)
from app.security import hash_password, record_audit_log


def ensure_sqlite_columns(engine: Engine) -> None:
    """Safely add newly introduced columns to existing SQLite tables if missing."""
    required_columns = {
        "gender": "VARCHAR(30)",
        "blood_group": "VARCHAR(12)",
        "aadhar_number": "VARCHAR(20)",
        "nationality": "VARCHAR(80)",
        "nativity": "VARCHAR(120)",
        "personal_email": "VARCHAR(255)",
        "religion": "VARCHAR(80)",
        "denomination": "VARCHAR(120)",
        "mother_tongue": "VARCHAR(80)",
        "community": "VARCHAR(80)",
        "caste": "VARCHAR(120)",
        "preferred_communication": "VARCHAR(80)",
        "admission_batch": "VARCHAR(60)",
        "admitted_semester": "VARCHAR(40)",
        "admission_type": "VARCHAR(60)",
        "admission_quota": "VARCHAR(120)",
        "entrance_exam_type": "VARCHAR(80)",
        "entrance_total_marks": "INTEGER NOT NULL DEFAULT 0",
        "entrance_marks_scored": "INTEGER NOT NULL DEFAULT 0",
        "entrance_rank": "INTEGER NOT NULL DEFAULT 0",
        "date_of_admission": "VARCHAR(20)",
        "joined_date": "VARCHAR(20)",
        "has_guardian_only": "BOOLEAN NOT NULL DEFAULT 0",
        "father_name": "VARCHAR(200)",
        "father_phone": "VARCHAR(40)",
        "father_email": "VARCHAR(255)",
        "father_qualification": "VARCHAR(120)",
        "father_occupation": "VARCHAR(120)",
        "father_office_address": "TEXT",
        "father_annual_income": "VARCHAR(60)",
        "mother_name": "VARCHAR(200)",
        "mother_phone": "VARCHAR(40)",
        "mother_email": "VARCHAR(255)",
        "mother_qualification": "VARCHAR(120)",
        "mother_occupation": "VARCHAR(120)",
        "mother_office_address": "TEXT",
        "mother_annual_income": "VARCHAR(60)",
        "guardian_qualification": "VARCHAR(120)",
        "guardian_occupation": "VARCHAR(120)",
        "guardian_office_address": "TEXT",
        "guardian_annual_income": "VARCHAR(60)",
        "student_phone": "VARCHAR(40)",
        "house_address": "TEXT",
        "is_hosteler": "BOOLEAN NOT NULL DEFAULT 0",
        "hostel_name": "VARCHAR(150)",
        "hostel_room_no": "VARCHAR(40)",
        "warden_contact": "VARCHAR(120)",
        "photo_url": "TEXT",
        "scholarship_amount_inr": "INTEGER NOT NULL DEFAULT 0",
        "scholarship_scheme": "VARCHAR(200)",
    }
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(student_profiles)"))}
        for col_name, col_def in required_columns.items():
            if col_name not in cols:
                conn.execute(text(f"ALTER TABLE student_profiles ADD COLUMN {col_name} {col_def}"))

        att_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(student_attendance_records)"))
        }
        if att_cols and "academic_term" not in att_cols:
            conn.execute(
                text(
                    "ALTER TABLE student_attendance_records "
                    "ADD COLUMN academic_term VARCHAR(80) NOT NULL DEFAULT '2026-27 Even Semester'"
                )
            )


def _seed_student_portal_records(db: Session, profile: StudentProfile, *, hosteler: bool) -> None:
    """Ensure sample attendance, exam results, leave, feedback, and family/hostel info exist."""
    if hosteler:
        if not profile.house_address:
            profile.student_phone = "+91-94462-31088"
            profile.house_address = (
                "Kurian Villa, Puthencruz P.O., Ernakulam District, Kerala - 682308"
            )
            profile.is_hosteler = True
            profile.hostel_name = "St. Thomas Men's Hostel (Block B)"
            profile.hostel_room_no = "B-204"
            profile.warden_contact = "Mr. Benny Varghese (+91-94470-22190)"
        if not profile.blood_group:
            profile.blood_group = "O+"
        if not profile.aadhar_number:
            profile.aadhar_number = "4829 6104 9372"
        if not profile.nationality:
            profile.nationality = "Indian"
        if not profile.gender:
            profile.gender = "Male"
            profile.nativity = "Kerala"
            profile.personal_email = "aarav.thomas.personal@gmail.com"
            profile.religion = "Christian"
            profile.denomination = "Malankara Orthodox"
            profile.mother_tongue = "Malayalam"
            profile.preferred_communication = "Email & SMS"
        if not profile.community:
            profile.community = "OBC"
            profile.caste = "Syrian Christian"
        if not profile.father_name:
            profile.has_guardian_only = False
            profile.father_name = "Thomas Kurian"
            profile.father_phone = "+91-98470-11223"
            profile.father_occupation = "Civil Engineer"
            profile.mother_name = "Elsa Kurian"
            profile.mother_phone = "+91-98470-11224"
            profile.mother_occupation = "Higher Secondary Teacher"
        if not profile.father_email:
            profile.father_email = "thomas.kurian@example.com"
            profile.father_qualification = "B.Tech Civil Engineering"
            profile.father_office_address = "PWD Sub-Division Office, Aluva, Ernakulam - 683101"
            profile.father_annual_income = "₹6,50,000"
            profile.mother_email = "elsa.kurian@example.com"
            profile.mother_qualification = "M.Sc., B.Ed."
            profile.mother_office_address = "St. Joseph HSS, Puthencruz, Ernakulam - 682308"
            profile.mother_annual_income = "₹4,20,000"
        if not profile.admission_batch:
            profile.admission_batch = "2024-25 Admissions"
            profile.admitted_semester = "Semester 1"
            profile.admission_type = "Regular"
            profile.entrance_exam_type = "KEAM"
            profile.entrance_total_marks = 300
            profile.entrance_marks_scored = 214
            profile.entrance_rank = 1428
            profile.date_of_admission = "2024-07-08"
            profile.joined_date = "2024-08-01"
        if not profile.admission_quota:
            profile.admission_quota = "Government Quota (Counselling)"

        has_roommates = db.scalar(
            select(HostelRoommate.id).where(HostelRoommate.student_id == profile.id).limit(1)
        )
        if not has_roommates:
            db.add(
                HostelRoommate(
                    student_id=profile.id,
                    roommate_name="Rohan Varghese",
                    roommate_reg_no="BET24CS019",
                )
            )
            db.add(
                HostelRoommate(
                    student_id=profile.id,
                    roommate_name="Nikhil Sebastian",
                    roommate_reg_no="BET24CS032",
                )
            )
    else:
        if not profile.house_address:
            profile.student_phone = "+91-94951-78412"
            profile.house_address = (
                "14/288 Rose Gardens, Marthandam, Kanyakumari District, Tamil Nadu - 629165"
            )
            profile.is_hosteler = False
        if not profile.blood_group:
            profile.blood_group = "A+"
        if not profile.aadhar_number:
            profile.aadhar_number = "6194 3820 5518"
        if not profile.nationality:
            profile.nationality = "Indian"
        if not profile.gender:
            profile.gender = "Female"
            profile.nativity = "Tamil Nadu"
            profile.personal_email = "meera.nair06@gmail.com"
            profile.religion = "Hindu"
            profile.denomination = "Not Applicable"
            profile.mother_tongue = "Tamil"
            profile.preferred_communication = "SMS & Phone Call"
        if not profile.community:
            profile.community = "OC"
            profile.caste = "Nair"
        if not profile.guardian_occupation:
            profile.has_guardian_only = True
            profile.guardian_occupation = "State Government Officer"
        if not profile.guardian_qualification:
            profile.guardian_qualification = "M.A. Public Administration"
            profile.guardian_office_address = "Taluk Office, Vilavancode, Kanyakumari - 629165"
            profile.guardian_annual_income = "₹5,40,000"
        if not profile.admission_batch:
            profile.admission_batch = "2025-26 Admissions"
            profile.admitted_semester = "Semester 1"
            profile.admission_type = "Regular"
            profile.entrance_exam_type = "TNEA"
            profile.entrance_total_marks = 200
            profile.entrance_marks_scored = 168
            profile.entrance_rank = 3120
            profile.date_of_admission = "2025-07-08"
            profile.joined_date = "2025-08-04"
        if not profile.admission_quota:
            profile.admission_quota = "Management Quota"

    has_attendance = db.scalar(
        select(AttendanceRecord.id).where(AttendanceRecord.student_id == profile.id).limit(1)
    )
    if not has_attendance:
        if profile.department.startswith("Computer Science"):
            rows = [
                ("2026-12-04", "Period 1 (09:00)", "CS401", "Operating Systems", "PRESENT", "Dr. Priya Krishnan"),
                ("2026-12-04", "Period 2 (09:55)", "CS402", "Database Management Systems", "PRESENT", "Prof. Samuel John"),
                ("2026-12-04", "Period 3 (11:00)", "CS403", "Computer Networks", "PRESENT", "Ms. Anitha George"),
                ("2026-12-04", "Period 4 (11:55)", "CS404", "Design & Analysis of Algorithms", "ABSENT", "Dr. Reji Mathew"),
                ("2026-12-03", "Period 1 (09:00)", "CS401", "Operating Systems", "PRESENT", "Dr. Priya Krishnan"),
                ("2026-12-03", "Period 2 (09:55)", "CS403", "Computer Networks", "PRESENT", "Ms. Anitha George"),
                ("2026-12-03", "Period 3 (11:00)", "CS405", "Software Engineering", "OD", "Mr. Arun Jose"),
                ("2026-12-03", "Period 4 (11:55)", "CS402", "Database Management Systems", "PRESENT", "Prof. Samuel John"),
                ("2026-12-02", "Period 1 (09:00)", "CS404", "Design & Analysis of Algorithms", "PRESENT", "Dr. Reji Mathew"),
                ("2026-12-02", "Period 2 (09:55)", "CS401", "Operating Systems", "ABSENT", "Dr. Priya Krishnan"),
                ("2026-12-02", "Period 3 (11:00)", "CS402", "Database Management Systems", "PRESENT", "Prof. Samuel John"),
                ("2026-12-02", "Period 4 (11:55)", "CS405", "Software Engineering", "PRESENT", "Mr. Arun Jose"),
                ("2026-12-01", "Period 1 (09:00)", "CS403", "Computer Networks", "PRESENT", "Ms. Anitha George"),
                ("2026-12-01", "Period 2 (09:55)", "CS404", "Design & Analysis of Algorithms", "PRESENT", "Dr. Reji Mathew"),
                ("2026-12-01", "Period 3 (11:00)", "CS401", "Operating Systems", "PRESENT", "Dr. Priya Krishnan"),
                ("2026-12-01", "Period 4 (11:55)", "CS405", "Software Engineering", "PRESENT", "Mr. Arun Jose"),
            ]
        else:
            rows = [
                ("2026-12-04", "Period 1 (09:00)", "EC201", "Electronic Circuits", "PRESENT", "Dr. Sunil Varma"),
                ("2026-12-04", "Period 2 (09:55)", "EC202", "Signals & Systems", "PRESENT", "Ms. Divya Thomas"),
                ("2026-12-03", "Period 1 (09:00)", "EC203", "Digital Logic Design", "PRESENT", "Mr. Robin Paul"),
                ("2026-12-03", "Period 2 (09:55)", "EC201", "Electronic Circuits", "ABSENT", "Dr. Sunil Varma"),
                ("2026-12-02", "Period 1 (09:00)", "EC202", "Signals & Systems", "PRESENT", "Ms. Divya Thomas"),
                ("2026-12-02", "Period 2 (09:55)", "EC203", "Digital Logic Design", "PRESENT", "Mr. Robin Paul"),
            ]
        current_term = f"2026-27 {'Even' if profile.semester % 2 == 0 else 'Odd'} Semester"
        for att_date, period, code, name, att_status, faculty in rows:
            db.add(
                AttendanceRecord(
                    student_id=profile.id,
                    academic_term=current_term,
                    attendance_date=att_date,
                    period=period,
                    subject_code=code,
                    subject_name=name,
                    status=att_status,
                    marked_by=faculty,
                )
            )
        db.flush()

    has_course_attendance = db.scalar(
        select(CourseAttendance.id).where(CourseAttendance.student_id == profile.id).limit(1)
    )
    if not has_course_attendance:
        current_term = f"2026-27 {'Even' if profile.semester % 2 == 0 else 'Odd'} Semester"
        att_rows = list(
            db.scalars(
                select(AttendanceRecord).where(
                    AttendanceRecord.student_id == profile.id,
                    AttendanceRecord.academic_term == current_term,
                )
            ).all()
        )
        grouped: dict[tuple[str, str], dict[str, int]] = {}
        for r in att_rows:
            bucket = grouped.setdefault(
                (r.subject_code, r.subject_name),
                {"present": 0, "od": 0, "absent": 0, "total": 0},
            )
            bucket["total"] += 1
            st = (r.status or "").strip().upper()
            if st in {"PRESENT", "P"}:
                bucket["present"] += 1
            elif st in {"OD", "O", "ON DUTY"}:
                bucket["od"] += 1
            else:
                bucket["absent"] += 1

        for (code, name), counts in sorted(grouped.items()):
            tot = counts["total"]
            pres = counts["present"]
            od_c = counts["od"]
            ab_c = counts["absent"]
            p_pct = round((pres / tot) * 100, 2) if tot > 0 else 100.0
            od_pct = round(((pres + od_c * 0.25) / tot) * 100, 2) if tot > 0 else 100.0
            db.add(
                CourseAttendance(
                    student_id=profile.id,
                    academic_term=current_term,
                    subject_code=code,
                    subject_name=name,
                    total_hours=tot,
                    present_hours=pres,
                    od_hours=od_c,
                    absent_hours=ab_c,
                    present_percentage=p_pct,
                    od_corrected_percentage=od_pct,
                    status="Eligible" if od_pct >= 75.0 else "Low Attendance",
                )
            )

        prev_term = "2025-26 Odd Semester"
        if profile.department.startswith("Computer Science"):
            prev_courses = [
                ("CS301", "Data Structures", 48, 44, 2, 2),
                ("CS302", "Digital Logic & Computer Design", 42, 37, 0, 5),
                ("CS303", "Discrete Mathematics", 45, 39, 1, 5),
                ("CS304", "Object Oriented Programming", 40, 36, 0, 4),
            ]
        else:
            prev_courses = [
                ("EC101", "Basic Electronics", 44, 39, 1, 4),
                ("MA101", "Engineering Mathematics I", 46, 42, 0, 4),
                ("PH101", "Applied Physics", 40, 34, 2, 4),
            ]
        for code, name, tot, pres, od_c, ab_c in prev_courses:
            p_pct = round((pres / tot) * 100, 2) if tot > 0 else 100.0
            od_pct = round(((pres + od_c * 0.25) / tot) * 100, 2) if tot > 0 else 100.0
            db.add(
                CourseAttendance(
                    student_id=profile.id,
                    academic_term=prev_term,
                    subject_code=code,
                    subject_name=name,
                    total_hours=tot,
                    present_hours=pres,
                    od_hours=od_c,
                    absent_hours=ab_c,
                    present_percentage=p_pct,
                    od_corrected_percentage=od_pct,
                    status="Eligible" if od_pct >= 75.0 else "Low Attendance",
                )
            )

    if profile.department.startswith("Computer Science"):
        result_rows = [
            (1, "End Semester", "MA101", "Engineering Mathematics I", 4, 44, 42, 86, 100, "A+", "PASS"),
            (1, "End Semester", "PH101", "Engineering Physics", 3, 41, 38, 79, 100, "A", "PASS"),
            (1, "End Semester", "CS101", "Problem Solving & Python", 4, 47, 45, 92, 100, "O", "PASS"),
            (2, "End Semester", "MA201", "Discrete Structures & Algebra", 4, 43, 40, 83, 100, "A+", "PASS"),
            (2, "End Semester", "CS201", "Computer Organization", 4, 42, 39, 81, 100, "A+", "PASS"),
            (2, "End Semester", "CS202", "Programming in C", 3, 45, 41, 86, 100, "A+", "PASS"),
            (3, "End Semester", "CS301", "Data Structures", 4, 46, 44, 90, 100, "O", "PASS"),
            (3, "End Semester", "CS302", "Digital Logic & Computer Design", 3, 41, 40, 81, 100, "A+", "PASS"),
            (3, "End Semester", "CS303", "Discrete Mathematics", 4, 39, 38, 77, 100, "A", "PASS"),
            (3, "End Semester", "CS304", "Object Oriented Programming", 3, 45, 42, 87, 100, "A+", "PASS"),
            (4, "Internal Assessment", "CS401", "Operating Systems", 4, 44, 43, 87, 100, "A+", "PASS"),
            (4, "Internal Assessment", "CS402", "Database Management Systems", 4, 42, 39, 81, 100, "A+", "PASS"),
            (4, "Internal Assessment", "CS403", "Computer Networks", 3, 40, 36, 76, 100, "A", "PASS"),
            (4, "Internal Assessment", "CS404", "Design & Analysis of Algorithms", 4, 38, 35, 73, 100, "B+", "PASS"),
        ]
    else:
        result_rows = [
            (1, "End Semester", "MA101", "Engineering Mathematics I", 4, 43, 41, 84, 100, "A+", "PASS"),
            (2, "Internal Assessment", "EC201", "Electronic Circuits", 4, 41, 38, 79, 100, "A", "PASS"),
            (2, "Internal Assessment", "EC202", "Signals & Systems", 4, 44, 40, 84, 100, "A+", "PASS"),
        ]

    existing_result_keys = set(
        db.execute(
            select(ExamResult.semester, ExamResult.subject_code).where(
                ExamResult.student_id == profile.id
            )
        ).all()
    )
    for sem, exam_type, code, name, credits, internal, external, total, max_m, grade, r_status in result_rows:
        if (sem, code) in existing_result_keys:
            continue
        db.add(
            ExamResult(
                student_id=profile.id,
                semester=sem,
                exam_type=exam_type,
                subject_code=code,
                subject_name=name,
                credits=credits,
                internal_marks=internal,
                external_marks=external,
                total_marks=total,
                max_marks=max_m,
                grade=grade,
                result_status=r_status,
            )
        )

    if profile.department.startswith("Computer Science"):
        internal_rows = [
            (4, "Internal 1", "CS401", "Operating Systems", 44, "Dr. Priya Krishnan"),
            (4, "Internal 1", "CS402", "Database Management Systems", 42, "Prof. Samuel John"),
            (4, "Internal 1", "CS403", "Computer Networks", 40, "Ms. Anitha George"),
            (4, "Internal 1", "CS404", "Design & Analysis of Algorithms", 38, "Dr. Reji Mathew"),
            (4, "Internal 2", "CS401", "Operating Systems", 45, "Dr. Priya Krishnan"),
            (4, "Internal 2", "CS402", "Database Management Systems", 43, "Prof. Samuel John"),
            (3, "Internal 1", "CS301", "Data Structures", 46, "Dr. Reji Mathew"),
            (3, "Internal 1", "CS302", "Digital Logic & Computer Design", 41, "Ms. Anitha George"),
            (3, "Internal 1", "CS303", "Discrete Mathematics", 39, "Prof. Samuel John"),
            (3, "Internal 1", "CS304", "Object Oriented Programming", 45, "Mr. Arun Jose"),
            (2, "Internal 1", "MA201", "Discrete Structures & Algebra", 43, "Dr. Reji Mathew"),
            (2, "Internal 1", "CS201", "Computer Organization", 42, "Dr. Priya Krishnan"),
            (2, "Internal 1", "CS202", "Programming in C", 45, "Mr. Arun Jose"),
            (1, "Internal 1", "MA101", "Engineering Mathematics I", 44, "Prof. Samuel John"),
            (1, "Internal 1", "PH101", "Engineering Physics", 41, "Ms. Anitha George"),
            (1, "Internal 1", "CS101", "Problem Solving & Python", 47, "Dr. Priya Krishnan"),
        ]
    else:
        internal_rows = [
            (2, "Internal 1", "EC201", "Electronic Circuits", 41, "Dr. Sunil Varma"),
            (2, "Internal 1", "EC202", "Signals & Systems", 44, "Ms. Divya Thomas"),
            (1, "Internal 1", "MA101", "Engineering Mathematics I", 43, "Dr. Robin Paul"),
        ]

    existing_internal_keys = set(
        db.execute(
            select(
                StudentInternalMark.semester,
                StudentInternalMark.assessment_name,
                StudentInternalMark.subject_code,
            ).where(StudentInternalMark.student_id == profile.id)
        ).all()
    )
    for sem, assess_name, code, name, marks, teacher in internal_rows:
        if (sem, assess_name, code) in existing_internal_keys:
            continue
        db.add(
            StudentInternalMark(
                student_id=profile.id,
                semester=sem,
                assessment_name=assess_name,
                subject_code=code,
                subject_name=name,
                marks_obtained=marks,
                max_marks=50,
                updated_by=teacher,
            )
        )

    if profile.department.startswith("Computer Science"):
        lab_specs = [
            (4, "CS401L", "Operating Systems Lab", 12, 9),
            (4, "CS402L", "Database Management Systems Lab", 10, 9),
            (4, "CS404L", "Algorithms Lab", 12, 8),
            (4, "CS405L", "Software Engineering Lab", 10, 9),
            (3, "CS301L", "Data Structures Lab", 12, 9),
            (3, "CS304L", "Object Oriented Programming Lab", 10, 9),
            (2, "CS202L", "C Programming Lab", 10, 8),
            (1, "CS101L", "Python Programming Lab", 12, 9),
        ]
    else:
        lab_specs = [
            (2, "EC211", "Analog Electronics Lab", 10, 9),
            (2, "EC212", "Digital Design Lab", 12, 9),
        ]

    existing_prac_keys = set(
        db.execute(
            select(
                StudentPracticumMark.semester,
                StudentPracticumMark.subject_code,
                StudentPracticumMark.practicum_number,
            ).where(StudentPracticumMark.student_id == profile.id)
        ).all()
    )
    for sem, code, _name, limit, base_score in lab_specs:
        for num in range(1, limit + 1):
            if (sem, code, num) in existing_prac_keys:
                continue
            score = min(10, max(6, base_score + (1 if num % 3 == 0 else 0) - (1 if num % 4 == 0 else 0)))
            db.add(
                StudentPracticumMark(
                    student_id=profile.id,
                    semester=sem,
                    subject_code=code,
                    practicum_number=num,
                    practicum_title=f"Practicum {num}",
                    marks_obtained=score,
                    max_marks=10,
                    updated_by="Lab Faculty",
                )
            )

    has_leaves = db.scalar(
        select(LeaveApplication.id).where(LeaveApplication.student_id == profile.id).limit(1)
    )
    if not has_leaves:
        db.add(
            LeaveApplication(
                student_id=profile.id,
                leave_type="On Duty (OD)",
                from_date="2026-11-28",
                to_date="2026-11-28",
                reason="Attended Inter-Collegiate Coding Hackathon representing CSE Department.",
                status="APPROVED",
                reviewed_remark="Approved by Class Mentor (Dr. Priya Krishnan).",
            )
        )

    has_feedback = db.scalar(
        select(StudentFeedback.id).where(StudentFeedback.student_id == profile.id).limit(1)
    )
    if not has_feedback:
        db.add(
            StudentFeedback(
                student_id=profile.id,
                category="Campus Facilities",
                subject="Extended Library Hours During University Exams",
                message="Requesting Central Library reading room extension until 9:00 PM during internal and semester examinations.",
                status="REVIEWED",
            )
        )

    ensure_student_fee_ledger(db, profile)


def ensure_student_fee_ledger(db: Session, profile: StudentProfile) -> None:
    """Idempotently initialize payable fee heads and initial paid receipts for a student."""
    has_payable = db.scalar(
        select(StudentPayableFee.id).where(StudentPayableFee.student_id == profile.id).limit(1)
    )
    if not has_payable:
        db.add_all(
            [
                StudentPayableFee(
                    student_id=profile.id,
                    fee_code="TUITION",
                    title=f"Semester {profile.semester} Tuition Fee",
                    paid_amount_inr=25000,
                    due_amount_inr=8500,
                ),
                StudentPayableFee(
                    student_id=profile.id,
                    fee_code="LAB",
                    title="Laboratory & Practical Fee",
                    paid_amount_inr=10000,
                    due_amount_inr=0,
                ),
                StudentPayableFee(
                    student_id=profile.id,
                    fee_code="EXAM",
                    title="University Exam Fees",
                    paid_amount_inr=0,
                    due_amount_inr=5000,
                ),
            ]
        )

    has_tx = db.scalar(
        select(StudentFeeTransaction.id)
        .where(StudentFeeTransaction.student_id == profile.id)
        .limit(1)
    )
    if not has_tx:
        db.add_all(
            [
                StudentFeeTransaction(
                    student_id=profile.id,
                    receipt_no=f"BIE/RCPT/2026/{profile.id:02d}94",
                    title="Laboratory & Practical Fee",
                    amount_inr=10000,
                    status="Paid",
                    paid_at_label="14 Aug 2026, 02:30 PM",
                ),
                StudentFeeTransaction(
                    student_id=profile.id,
                    receipt_no=f"BIE/RCPT/2026/{profile.id:02d}12",
                    title=f"Semester {profile.semester} Tuition Fee",
                    amount_inr=25000,
                    status="Paid",
                    paid_at_label="08 Jul 2026, 10:15 AM",
                ),
            ]
        )


def _seed_campus_events(db: Session) -> None:
    """Seed upcoming campus events if none exist yet, including near-term events."""
    has_events = db.scalar(select(StudentEvent.id).limit(1))
    if has_events:
        return

    today = date.today()
    events = [
        (
            "Internal Assessment Review & Hall Ticket Verification",
            (today + timedelta(days=1)).isoformat(),
            "10:00 AM",
            "Department Seminar Hall",
            "Academic",
            "Mandatory verification of internal marks and attendance eligibility before university exam schedule release.",
        ),
        (
            "Inter-Department Technical Symposium",
            (today + timedelta(days=2)).isoformat(),
            "09:30 AM",
            "Bethlehem Main Auditorium",
            "Technical",
            "Paper presentation, coding sprint, and hardware project showcase open to all engineering branches.",
        ),
        (
            "Campus Placement Pre-Assessment Workshop",
            (today + timedelta(days=6)).isoformat(),
            "02:00 PM",
            "Placement & Training Cell",
            "Placement",
            "Aptitude and technical interview preparation session for pre-final and final year students.",
        ),
        (
            "Semester Fee Payment Closing Date",
            (today + timedelta(days=11)).isoformat(),
            "04:00 PM",
            "Accounts Office / Online",
            "Administration",
            "Final deadline to clear pending semester tuition and exam fee balances without late fine.",
        ),
    ]
    for title, ev_date, ev_time, venue, category, desc in events:
        db.add(
            StudentEvent(
                student_id=None,
                title=title,
                event_date=ev_date,
                event_time=ev_time,
                venue=venue,
                category=category,
                description=desc,
            )
        )


def _seed_timetable_slots(db: Session) -> None:
    """Seed initial department/semester timetable hours while leaving unscheduled hours empty."""
    has_slots = db.scalar(select(TimetableSlot.id).limit(1))
    if has_slots:
        return

    cse_sem4 = {
        "Mon": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "CS402", "Database Management Systems", "CSE-201"),
            (3, 10, "Hour 3", "10:05 - 10:55", "CS402", "Database Management Systems", "CSE-201"),
            (4, 11, "Hour 4", "11:00 - 11:50", "CS402", "Database Management Systems", "CSE-201"),
            (7, 14, "Hour 7", "02:00 - 02:50", "CS404", "Design & Analysis of Algorithms", "CSE-203"),
            (8, 15, "Hour 8", "02:55 - 03:45", "CS404", "Design & Analysis of Algorithms", "CSE-203"),
            (9, 16, "Hour 9", "03:50 - 04:40", "CS404", "Design & Analysis of Algorithms", "CSE-203"),
        ],
        "Tue": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "CS403", "Computer Networks", "CSE-205"),
            (3, 10, "Hour 3", "10:05 - 10:55", "CS403", "Computer Networks", "CSE-205"),
            (4, 11, "Hour 4", "11:00 - 11:50", "CS403", "Computer Networks", "CSE-205"),
            (5, 12, "Hour 5", "11:55 - 12:45", "MENT", "Mentor Hour", "Lecture Hall I"),
            (7, 14, "Hour 7", "02:00 - 02:50", "CS401", "Operating Systems", "CSE-205"),
            (8, 15, "Hour 8", "02:55 - 03:45", "CS401", "Operating Systems", "CSE-205"),
        ],
        "Wed": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "CS401", "Operating Systems", "CSE-202"),
            (3, 10, "Hour 3", "10:05 - 10:55", "CS401", "Operating Systems", "CSE-202"),
            (4, 11, "Hour 4", "11:00 - 11:50", "CS401", "Operating Systems", "CSE-202"),
            (7, 14, "Hour 7", "02:00 - 02:50", "CS405", "Software Engineering", "CSE-205"),
            (8, 15, "Hour 8", "02:55 - 03:45", "CS405", "Software Engineering", "CSE-205"),
            (9, 16, "Hour 9", "03:50 - 04:40", "CS405", "Software Engineering", "CSE-205"),
        ],
        "Thu": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "CS401L", "Operating Systems Lab", "Lab Block B"),
            (3, 10, "Hour 3", "10:05 - 10:55", "CS401L", "Operating Systems Lab", "Lab Block B"),
            (4, 11, "Hour 4", "11:00 - 11:50", "CS404L", "Algorithms Lab", "Lab Block A"),
            (5, 12, "Hour 5", "11:55 - 12:45", "CS404L", "Algorithms Lab", "Lab Block A"),
            (7, 14, "Hour 7", "02:00 - 02:50", "CS402", "Database Management Systems", "CSE-205"),
            (8, 15, "Hour 8", "02:55 - 03:45", "CS402", "Database Management Systems", "CSE-205"),
            (9, 16, "Hour 9", "03:50 - 04:40", "CS402", "Database Management Systems", "CSE-205"),
        ],
        "Fri": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "CS405L", "Software Engineering Lab", "Lab Block B"),
            (3, 10, "Hour 3", "10:05 - 10:55", "CS405L", "Software Engineering Lab", "Lab Block B"),
            (4, 11, "Hour 4", "11:00 - 11:50", "CS402L", "DBMS Lab", "Lab Block A"),
            (5, 12, "Hour 5", "11:55 - 12:45", "CS402L", "DBMS Lab", "Lab Block A"),
            (7, 14, "Hour 7", "02:00 - 02:50", "CS403L", "Computer Networks Lab", "Lab Block A"),
            (8, 15, "Hour 8", "02:55 - 03:45", "CS403L", "Computer Networks Lab", "Lab Block A"),
        ],
    }

    ece_sem2 = {
        "Mon": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "EC201", "Electronic Circuits", "ECE-104"),
            (3, 10, "Hour 3", "10:05 - 10:55", "EC202", "Signals & Systems", "ECE-104"),
            (4, 11, "Hour 4", "11:00 - 11:50", "EC203", "Digital Logic Design", "ECE-104"),
            (7, 14, "Hour 7", "02:00 - 02:50", "EC211", "Analog Electronics Lab", "ECE Lab 2"),
            (8, 15, "Hour 8", "02:55 - 03:45", "EC211", "Analog Electronics Lab", "ECE Lab 2"),
        ],
        "Tue": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "EC202", "Signals & Systems", "ECE-104"),
            (3, 10, "Hour 3", "10:05 - 10:55", "EC203", "Digital Logic Design", "ECE-104"),
            (4, 11, "Hour 4", "11:00 - 11:50", "EC201", "Electronic Circuits", "ECE-104"),
            (5, 12, "Hour 5", "11:55 - 12:45", "MA202", "Engineering Mathematics II", "ECE-104"),
        ],
        "Wed": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "EC203", "Digital Logic Design", "ECE-104"),
            (3, 10, "Hour 3", "10:05 - 10:55", "EC201", "Electronic Circuits", "ECE-104"),
            (4, 11, "Hour 4", "11:00 - 11:50", "MA202", "Engineering Mathematics II", "ECE-104"),
            (7, 14, "Hour 7", "02:00 - 02:50", "EC212", "Digital Design Lab", "ECE Lab 1"),
            (8, 15, "Hour 8", "02:55 - 03:45", "EC212", "Digital Design Lab", "ECE Lab 1"),
        ],
        "Thu": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "EC201", "Electronic Circuits", "ECE-104"),
            (3, 10, "Hour 3", "10:05 - 10:55", "EC202", "Signals & Systems", "ECE-104"),
            (4, 11, "Hour 4", "11:00 - 11:50", "EC203", "Digital Logic Design", "ECE-104"),
            (7, 14, "Hour 7", "02:00 - 02:50", "MENT", "Mentor Hour", "ECE-104"),
        ],
        "Fri": [
            (1, 8, "Assembly", "08:30 - 09:00", "ASM", "Assembly", "Main Quad"),
            (2, 9, "Hour 2", "09:10 - 10:00", "MA202", "Engineering Mathematics II", "ECE-104"),
            (3, 10, "Hour 3", "10:05 - 10:55", "EC202", "Signals & Systems", "ECE-104"),
            (4, 11, "Hour 4", "11:00 - 11:50", "EC201", "Electronic Circuits", "ECE-104"),
            (5, 12, "Hour 5", "11:55 - 12:45", "EC203", "Digital Logic Design", "ECE-104"),
        ],
    }

    for dept, sem, schedule in [
        ("Computer Science & Engineering", 4, cse_sem4),
        ("Electronics & Communication", 2, ece_sem2),
    ]:
        for day, slots in schedule.items():
            for hr, sh, label, time_slot, code, name, room in slots:
                db.add(
                    TimetableSlot(
                        department=dept,
                        semester=sem,
                        day_of_week=day,
                        hour_number=hr,
                        start_hour=sh,
                        period_label=label,
                        time_slot=time_slot,
                        subject_code=code,
                        subject_name=name,
                        room=room,
                    )
                )


def _seed_lab_practicum_configs(db: Session) -> None:
    """Seed default lab practicum limits (10-15) per department, semester, and lab subject."""
    defaults = [
        ("Computer Science & Engineering", 4, "CS401L", "Operating Systems Lab", 12, 10),
        ("Computer Science & Engineering", 4, "CS402L", "Database Management Systems Lab", 10, 10),
        ("Computer Science & Engineering", 4, "CS404L", "Algorithms Lab", 12, 10),
        ("Computer Science & Engineering", 4, "CS405L", "Software Engineering Lab", 10, 10),
        ("Computer Science & Engineering", 3, "CS301L", "Data Structures Lab", 12, 10),
        ("Computer Science & Engineering", 3, "CS304L", "Object Oriented Programming Lab", 10, 10),
        ("Computer Science & Engineering", 2, "CS202L", "C Programming Lab", 10, 10),
        ("Computer Science & Engineering", 1, "CS101L", "Python Programming Lab", 12, 10),
        ("Electronics & Communication", 2, "EC211", "Analog Electronics Lab", 10, 10),
        ("Electronics & Communication", 2, "EC212", "Digital Design Lab", 12, 10),
    ]
    existing = set(
        db.execute(
            select(
                LabPracticumConfig.department,
                LabPracticumConfig.semester,
                LabPracticumConfig.subject_code,
            )
        ).all()
    )
    for dept, sem, code, name, limit, max_per in defaults:
        if (dept, sem, code) in existing:
            continue
        db.add(
            LabPracticumConfig(
                department=dept,
                semester=sem,
                subject_code=code,
                subject_name=name,
                practicum_limit=limit,
                max_marks_per_practicum=max_per,
                updated_by="Department Faculty",
            )
        )


def seed_initial_data(db: Session) -> None:
    """Seed initial Student Affairs admin, sample students, faculty, and student portal records."""
    existing_admin = db.scalar(select(User).where(User.username == "student.affairs"))
    if existing_admin is None:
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
        sp1 = StudentProfile(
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
            student_phone="+91-94462-31088",
            house_address="Kurian Villa, Puthencruz P.O., Ernakulam District, Kerala - 682308",
            is_hosteler=True,
            hostel_name="St. Thomas Men's Hostel (Block B)",
            hostel_room_no="B-204",
            warden_contact="Mr. Benny Varghese (+91-94470-22190)",
            parent_access_enabled=True,
            student_status="ACTIVE",
        )
        db.add(sp1)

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
        sp2 = StudentProfile(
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
            student_phone="+91-94951-78412",
            house_address="14/288 Rose Gardens, Marthandam, Kanyakumari District, Tamil Nadu - 629165",
            is_hosteler=False,
            parent_access_enabled=True,
            student_status="ACTIVE",
        )
        db.add(sp2)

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
        db.flush()

    # Backfill student portal data idempotently (works even when DB already existed before Student Portal tables).
    seeded_sp1 = db.scalar(select(StudentProfile).where(StudentProfile.reg_no == "BET24CS001"))
    if seeded_sp1:
        _seed_student_portal_records(db, seeded_sp1, hosteler=True)

    seeded_sp2 = db.scalar(select(StudentProfile).where(StudentProfile.reg_no == "BET24EC014"))
    if seeded_sp2:
        _seed_student_portal_records(db, seeded_sp2, hosteler=False)

    _seed_campus_events(db)
    _seed_timetable_slots(db)
    _seed_lab_practicum_configs(db)
    db.commit()
