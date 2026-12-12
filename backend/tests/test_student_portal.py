"""Pytest suite covering Student Portal endpoints, hosteler/address profile, and RBAC."""

from pathlib import Path
import sys
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database import Base, get_db  # noqa: E402
from app.main import create_app  # noqa: E402
from app.seed import seed_initial_data  # noqa: E402


@pytest.fixture()
def client():
    with tempfile.NamedTemporaryFile(suffix=".db") as tmp_db:
        db_url = f"sqlite:///{tmp_db.name}"
        test_engine = create_engine(db_url, connect_args={"check_same_thread": False})

        @event.listens_for(test_engine, "connect")
        def _fk_on(dbapi_conn, _rec):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.close()

        TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
        Base.metadata.create_all(bind=test_engine)

        seed_db = TestingSessionLocal()
        try:
            seed_initial_data(seed_db)
        finally:
            seed_db.close()

        app = create_app()

        def override_get_db():
            db = TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db

        with TestClient(app) as test_client:
            yield test_client


def _login_student(client: TestClient, reg_no: str) -> str:
    res = client.post(
        "/api/v1/auth/student/login",
        json={"identifier": reg_no, "password": "student123"},
    )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_student_dashboard_and_class_attendance(client: TestClient):
    token = _login_student(client, "BET24CS001")
    headers = {"Authorization": f"Bearer {token}"}

    dash = client.get("/api/v1/student/dashboard", headers=headers)
    assert dash.status_code == 200, dash.text
    d = dash.json()
    assert d["reg_no"] == "BET24CS001"
    assert d["total_classes"] >= 10
    assert d["overall_percentage"] > 0
    assert d["credits_earned"] == 51
    assert d["total_arrears"] == 0
    assert "photo_url" in d
    assert "Mon" in d["timetable"]
    assert len(d["timetable"]["Mon"]) >= 4
    assert len(d["upcoming_events"]) >= 2
    assert any(ev["is_near"] is True for ev in d["upcoming_events"])
    assert len(d["subject_summary"]) >= 4

    att = client.get(
        "/api/v1/student/attendance",
        params={"subject_code": "CS401", "status": "ABSENT"},
        headers=headers,
    )
    assert att.status_code == 200, att.text
    adata = att.json()
    assert all(r["subject_code"] == "CS401" and r["status"] == "ABSENT" for r in adata["records"])
    assert "Mon" in adata["timetable"]
    # Physical attendance does not include OD; OD Corrected adds 1/4 (0.25) per OD hour
    assert adata["total_classes"] == 16
    assert adata["present_classes"] == 13
    assert adata["attended_classes"] == 13
    assert adata["od_classes"] == 1
    assert adata["actual_percentage"] == 81.25
    assert adata["od_corrected_percentage"] == 82.81
    assert d["overall_percentage"] == 81.25
    cs405 = next(s for s in adata["subject_summary"] if s["subject_code"] == "CS405")
    assert cs405["total_classes"] == 3
    assert cs405["present_classes"] == 2
    assert cs405["od_classes"] == 1
    assert cs405["present_percentage"] == 66.67
    assert cs405["percentage"] == 75.0

    # Course-wise attendance is stored in student_course_attendance across academic terms
    course_curr = client.get("/api/v1/student/course-attendance", headers=headers)
    assert course_curr.status_code == 200, course_curr.text
    curr_courses = course_curr.json()
    assert len(curr_courses) == 5
    assert any(c["subject_code"] == "CS405" and c["percentage"] == 75.0 for c in curr_courses)

    prev_att = client.get(
        "/api/v1/student/attendance",
        params={"academic_term": "2025-26 Odd Semester"},
        headers=headers,
    )
    assert prev_att.status_code == 200, prev_att.text
    prev_data = prev_att.json()
    assert prev_data["selected_term"] == "2025-26 Odd Semester"
    assert len(prev_data["subject_summary"]) == 4
    cs301 = next(s for s in prev_data["subject_summary"] if s["subject_code"] == "CS301")
    assert cs301["total_classes"] == 48
    assert cs301["present_classes"] == 44
    assert cs301["od_classes"] == 2
    assert cs301["percentage"] == 92.71


def test_student_personal_info_hosteler_and_day_scholar(client: TestClient):
    hosteler_token = _login_student(client, "BET24CS001")
    h_res = client.get(
        "/api/v1/student/personal-info",
        headers={"Authorization": f"Bearer {hosteler_token}"},
    )
    assert h_res.status_code == 200, h_res.text
    h = h_res.json()
    assert h["blood_group"] == "O+"
    assert h["aadhar_number"] == "4829 6104 9372"
    assert h["nationality"] == "Indian"
    assert h["gender"] == "Male"
    assert h["nativity"] == "Kerala"
    assert h["religion"] == "Christian"
    assert h["denomination"] == "Malankara Orthodox"
    assert h["mother_tongue"] == "Malayalam"
    assert h["community"] == "OBC"
    assert h["caste"] == "Syrian Christian"
    assert h["preferred_communication"] == "Email & SMS"
    assert h["personal_email"] == "aarav.thomas.personal@gmail.com"
    assert h["has_guardian_only"] is False
    assert h["father_name"] == "Thomas Kurian"
    assert h["father_email"] == "thomas.kurian@example.com"
    assert h["father_qualification"] == "B.Tech Civil Engineering"
    assert h["father_occupation"] == "Civil Engineer"
    assert h["father_office_address"]
    assert h["father_annual_income"]
    assert h["mother_name"] == "Elsa Kurian"
    assert h["mother_email"] == "elsa.kurian@example.com"
    assert h["mother_qualification"] == "M.Sc., B.Ed."
    assert h["mother_occupation"] == "Higher Secondary Teacher"
    assert h["mother_office_address"]
    assert h["mother_annual_income"]
    assert h["admission_batch"] == "2024-25 Admissions"
    assert h["admitted_semester"] == "Semester 1"
    assert h["admission_type"] == "Regular"
    assert h["admission_quota"] == "Government Quota (Counselling)"
    assert h["entrance_exam_type"] == "KEAM"
    assert h["date_of_admission"] == "2024-07-08"
    assert h["joined_date"] == "2024-08-01"
    assert h["semester"] == 4
    assert "Ernakulam" in (h["house_address"] or "")
    assert h["is_hosteler"] is True
    assert h["residence_type"] == "Hosteler"
    assert h["hostel_name"]
    assert h["hostel_room_no"] == "B-204"
    assert len(h["roommates"]) == 2
    assert h["roommates"][0]["reg_no"] == "BET24CS019"

    day_token = _login_student(client, "BET24EC014")
    d_res = client.get(
        "/api/v1/student/personal-info",
        headers={"Authorization": f"Bearer {day_token}"},
    )
    assert d_res.status_code == 200, d_res.text
    day = d_res.json()
    assert day["blood_group"] == "A+"
    assert day["has_guardian_only"] is True
    assert day["father_name"] is None
    assert day["mother_name"] is None
    assert day["guardian_name"] == "Radha Nair"
    assert day["guardian_occupation"] == "State Government Officer"
    assert "Kanyakumari" in (day["house_address"] or "")
    assert day["is_hosteler"] is False
    assert day["residence_type"] == "Day Scholar"
    assert day["hostel_room_no"] is None
    assert day["roommates"] == []


def test_exam_results_leave_feedback_and_rbac(client: TestClient):
    token = _login_student(client, "BET24CS001")
    headers = {"Authorization": f"Bearer {token}"}

    results = client.get("/api/v1/student/exam-results", params={"semester": 4}, headers=headers)
    assert results.status_code == 200, results.text
    rdata = results.json()
    assert rdata["selected_semester"] == 4
    assert rdata["cgpa"] > 0
    assert rdata["available_semesters"] == [4, 3, 2, 1]
    assert rdata["internal_semesters"] == [4, 3, 2, 1]
    assert all(row["semester"] == 4 for row in rdata["results"])
    assert len(rdata["internal_seating"]) >= 3
    assert len(rdata["internal_marks"]) >= 4
    assert all(m["max_marks"] == 50 and "assessment_name" in m for m in rdata["internal_marks"])
    assert rdata["hall_ticket"] is not None
    assert rdata["hall_ticket"]["reg_no"] == "BET24CS001"
    assert "photo_url" in rdata["hall_ticket"]
    assert len(rdata["hall_ticket"]["instructions"]) >= 3
    assert len(rdata["hall_ticket"]["exams"]) >= 3
    first_ht_exam = rdata["hall_ticket"]["exams"][0]
    assert first_ht_exam["exam_date"]
    assert first_ht_exam["subject_code"]
    assert first_ht_exam["venue"]
    assert first_ht_exam["seat_no"]
    assert len(rdata["practical_marks"]) >= 3

    # Student can switch internal_semester to view past Sem 3 internal marks
    sem3_res = client.get(
        "/api/v1/student/exam-results",
        params={"internal_semester": 3},
        headers=headers,
    ).json()
    assert all(m["semester"] == 3 for m in sem3_res["internal_marks"])

    # Faculty can update Sem 4 internal marks (/50) for a Sem 4 student, but NOT archived Sem 3
    fac_login = client.post(
        "/api/v1/auth/faculty/login",
        json={"username": "FAC101", "password": "faculty123"},
    )
    assert fac_login.status_code == 200, fac_login.text
    fac_headers = {"Authorization": f"Bearer {fac_login.json()['access_token']}"}
    students = client.get(
        "/api/v1/faculty/students",
        params={"department": "Computer Science & Engineering", "semester": 4},
        headers=fac_headers,
    ).json()
    stu_id = next(s["student_id"] for s in students if s["reg_no"] == "BET24CS001")

    save_sem4 = client.post(
        "/api/v1/faculty/internal-marks",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "assessment_name": "Internal 3",
            "subject_code": "CS401",
            "subject_name": "Operating Systems",
            "entries": [{"student_id": stu_id, "marks_obtained": 48}],
        },
    )
    assert save_sem4.status_code == 200, save_sem4.text

    updated_sem4 = client.get(
        "/api/v1/student/exam-results",
        params={"internal_semester": 4},
        headers=headers,
    ).json()
    assert any(
        m["assessment_name"] == "Internal 3"
        and m["subject_code"] == "CS401"
        and m["marks_obtained"] == 48
        and m["max_marks"] == 50
        for m in updated_sem4["internal_marks"]
    )

    reject_sem3 = client.post(
        "/api/v1/faculty/internal-marks",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 3,
            "assessment_name": "Internal 1",
            "subject_code": "CS301",
            "subject_name": "Data Structures",
            "entries": [{"student_id": stu_id, "marks_obtained": 40}],
        },
    )
    assert reject_sem3.status_code == 400

    # Practicum limits (10-15) & individual practicum marks updated by faculty
    cs401l = next(p for p in updated_sem4["practical_marks"] if p["subject_code"] == "CS401L")
    assert 10 <= cs401l["practicum_limit"] <= 15
    assert len(cs401l["practicums"]) == cs401l["practicum_limit"]

    # Reject limit outside 10-15
    bad_limit = client.put(
        "/api/v1/faculty/practicums/limit",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "subject_code": "CS401L",
            "subject_name": "Operating Systems Lab",
            "practicum_limit": 16,
            "max_marks_per_practicum": 10,
        },
    )
    assert bad_limit.status_code == 422

    # Faculty sets limit to 14 and updates Practicum 14 individual mark
    good_limit = client.put(
        "/api/v1/faculty/practicums/limit",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "subject_code": "CS401L",
            "subject_name": "Operating Systems Lab",
            "practicum_limit": 14,
            "max_marks_per_practicum": 10,
        },
    )
    assert good_limit.status_code == 200, good_limit.text
    assert good_limit.json()["practicum_limit"] == 14

    save_prac = client.post(
        "/api/v1/faculty/practicums/marks",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "student_id": stu_id,
            "subject_code": "CS401L",
            "subject_name": "Operating Systems Lab",
            "entries": [
                {"practicum_number": 14, "practicum_title": "Banker's Algorithm Lab", "marks_obtained": 9}
            ],
        },
    )
    assert save_prac.status_code == 200, save_prac.text

    after_prac = client.get("/api/v1/student/exam-results", headers=headers).json()
    cs401l_after = next(p for p in after_prac["practical_marks"] if p["subject_code"] == "CS401L")
    assert cs401l_after["practicum_limit"] == 14
    assert len(cs401l_after["practicums"]) == 14
    p14 = next(item for item in cs401l_after["practicums"] if item["practicum_number"] == 14)
    assert p14["practicum_title"] == "Banker's Algorithm Lab"
    assert p14["marks_obtained"] == 9
    assert after_prac["practical_semesters"] == [4, 3, 2, 1]

    prac_sem3 = client.get(
        "/api/v1/student/exam-results",
        params={"practical_semester": 3},
        headers=headers,
    ).json()
    assert all(p["semester"] == 3 for p in prac_sem3["practical_marks"])

    # Automatic CGPA, latest SGPA, and Sem 1 -> Current Sem SGPA progression
    assert after_prac["latest_sgpa_semester"] == 4
    assert after_prac["latest_sgpa"] > 0
    assert [row["semester"] for row in after_prac["semester_gpa_history"]] == [1, 2, 3, 4]
    assert after_prac["semester_gpa_history"][-1]["cumulative_cgpa"] == after_prac["cgpa"]
    assert all(row["published"] is True for row in after_prac["semester_gpa_history"])

    other = client.get("/api/v1/student/other-services", headers=headers)
    assert other.status_code == 200, other.text
    assert "hall_ticket" in other.json()
    assert "academic_mentor" in other.json()

    fees = client.get("/api/v1/student/fees", headers=headers)
    assert fees.status_code == 200, fees.text
    fdata = fees.json()
    assert fdata["tuition_and_exam_fee_inr"] == 48500
    assert fdata["balance_due_inr"] == 13500
    assert fdata["scholarship_amount_inr"] == 0
    assert all(tx["status"] == "Paid" for tx in fdata["fee_transactions"])

    # Admission Office assigns scholarship -> reflected immediately on student fees
    adm_login = client.post(
        "/api/v1/auth/admin/login",
        json={"username": "student.affairs", "password": "Affairs@2026"},
    )
    assert adm_login.status_code == 200, adm_login.text
    adm_headers = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}
    sch_set = client.patch(
        "/api/v1/admin/students/BET24CS001",
        headers=adm_headers,
        json={
            "scholarship_amount_inr": 15000,
            "scholarship_scheme": "First Graduate Scholarship",
        },
    )
    assert sch_set.status_code == 200, sch_set.text
    fees_after = client.get("/api/v1/student/fees", headers=headers).json()
    assert fees_after["scholarship_amount_inr"] == 15000
    assert fees_after["scholarship_scheme"] == "First Graduate Scholarship"

    # Reset back to 0 when cleared by Admission Office
    sch_clear = client.patch(
        "/api/v1/admin/students/BET24CS001",
        headers=adm_headers,
        json={"scholarship_amount_inr": 0},
    )
    assert sch_clear.status_code == 200, sch_clear.text
    assert client.get("/api/v1/student/fees", headers=headers).json()["scholarship_amount_inr"] == 0

    leave_res = client.post(
        "/api/v1/student/leaves",
        headers=headers,
        json={
            "leave_type": "Medical Leave",
            "from_date": "2026-12-10",
            "to_date": "2026-12-11",
            "reason": "Down with seasonal fever and doctor advised rest.",
        },
    )
    assert leave_res.status_code == 201, leave_res.text
    assert leave_res.json()["status"] == "PENDING"

    leaves_list = client.get("/api/v1/student/leaves", headers=headers)
    assert leaves_list.status_code == 200
    assert len(leaves_list.json()) >= 2

    fb_res = client.post(
        "/api/v1/student/feedback",
        headers=headers,
        json={
            "category": "Hostel & Mess",
            "subject": "Drinking Water Cooler Filter",
            "message": "Please service the second floor water cooler filter in Block B hostel.",
        },
    )
    assert fb_res.status_code == 201, fb_res.text
    assert fb_res.json()["status"] == "SUBMITTED"

    # Parent session cannot call student-only portal endpoints
    parent_login = client.post(
        "/api/v1/auth/staff-parent/login",
        json={"username": "BET24CS001", "password": "2005-08-15"},
    )
    parent_token = parent_login.json()["access_token"]
    forbidden = client.get(
        "/api/v1/student/dashboard",
        headers={"Authorization": f"Bearer {parent_token}"},
    )
    assert forbidden.status_code == 403


def test_student_upcoming_events_restricted_and_bell_toggle(client: TestClient):
    token = _login_student(client, "BET24CS001")
    headers = {"Authorization": f"Bearer {token}"}

    # Students cannot add or modify institutional events
    create_attempt = client.post(
        "/api/v1/student/events",
        headers=headers,
        json={"title": "Unauthorized Event", "event_date": "2026-12-20"},
    )
    assert create_attempt.status_code == 403

    # Default bell alerts are off until the student clicks the bell button
    all_evs = client.get("/api/v1/student/events", headers=headers)
    assert all_evs.status_code == 200
    events = all_evs.json()
    assert len(events) >= 2
    assert all(ev["alert_enabled"] is False for ev in events)

    near_ev = next(ev for ev in events if ev["is_near"] is True)
    toggle_on = client.post(f"/api/v1/student/events/{near_ev['id']}/bell", headers=headers)
    assert toggle_on.status_code == 200
    assert toggle_on.json()["alert_enabled"] is True

    # Persists on dashboard load when student opens the web app
    dash = client.get("/api/v1/student/dashboard", headers=headers)
    assert dash.status_code == 200
    belled = [ev for ev in dash.json()["upcoming_events"] if ev["id"] == near_ev["id"]]
    assert belled and belled[0]["alert_enabled"] is True

    # Clicking again turns bell alert off
    toggle_off = client.post(f"/api/v1/student/events/{near_ev['id']}/bell", headers=headers)
    assert toggle_off.status_code == 200
    assert toggle_off.json()["alert_enabled"] is False


def test_hod_can_fill_empty_timetable_hour_and_student_sees_it(client: TestClient):
    student_token = _login_student(client, "BET24CS001")
    student_headers = {"Authorization": f"Bearer {student_token}"}

    # Verify Mon Hour 5 starts empty
    initial = client.get("/api/v1/student/attendance", headers=student_headers).json()
    mon_hours = [slot["hour_number"] for slot in initial["timetable"]["Mon"]]
    assert 5 not in mon_hours

    # Student and regular non-HOD faculty are forbidden from editing timetable slots
    forbidden_student = client.put(
        "/api/v1/timetable/slots",
        headers=student_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "day_of_week": "Mon",
            "hour_number": 5,
            "subject_code": "CS409",
            "subject_name": "Full Stack Development",
            "room": "CSE-205",
        },
    )
    assert forbidden_student.status_code == 403

    fac_login = client.post(
        "/api/v1/auth/faculty/login",
        json={"username": "FAC101", "password": "faculty123"},
    )
    assert fac_login.status_code == 200
    forbidden_fac = client.put(
        "/api/v1/timetable/slots",
        headers={"Authorization": f"Bearer {fac_login.json()['access_token']}"},
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "day_of_week": "Mon",
            "hour_number": 5,
            "subject_code": "CS409",
            "subject_name": "Full Stack Development",
            "room": "CSE-205",
        },
    )
    assert forbidden_fac.status_code == 403

    # HOD_CSE fills empty Mon Hour 5
    hod_login = client.post(
        "/api/v1/auth/faculty/login",
        json={"username": "HOD_CSE", "password": "faculty123"},
    )
    assert hod_login.status_code == 200, hod_login.text
    hod_headers = {"Authorization": f"Bearer {hod_login.json()['access_token']}"}

    fill_res = client.put(
        "/api/v1/timetable/slots",
        headers=hod_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "day_of_week": "Mon",
            "hour_number": 5,
            "subject_code": "CS409",
            "subject_name": "Full Stack Development",
            "room": "CSE-205",
        },
    )
    assert fill_res.status_code == 200, fill_res.text
    assert fill_res.json()["subject_code"] == "CS409"

    # Student immediately sees the newly filled hour
    updated = client.get("/api/v1/student/attendance", headers=student_headers).json()
    mon_slot_5 = [s for s in updated["timetable"]["Mon"] if s["hour_number"] == 5]
    assert len(mon_slot_5) == 1
    assert mon_slot_5[0]["subject_code"] == "CS409"
    assert mon_slot_5[0]["room"] == "CSE-205"

    # HOD cannot edit a different department
    cross_dept = client.put(
        "/api/v1/timetable/slots",
        headers=hod_headers,
        json={
            "department": "Electronics & Communication",
            "semester": 2,
            "day_of_week": "Mon",
            "hour_number": 5,
            "subject_code": "EC299",
            "subject_name": "VLSI Design",
            "room": "ECE-104",
        },
    )
    assert cross_dept.status_code == 403

    # Clearing the slot makes it empty again
    clear_res = client.delete(
        "/api/v1/timetable/slots",
        headers=hod_headers,
        params={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "day_of_week": "Mon",
            "hour_number": 5,
        },
    )
    assert clear_res.status_code == 200


def test_end_to_end_hod_timetable_and_faculty_attendance_sync(client: TestClient):
    # 1. HOD configures an empty timetable hour
    hod_login = client.post(
        "/api/v1/auth/faculty/login",
        json={"username": "HOD_CSE", "password": "faculty123"},
    )
    assert hod_login.status_code == 200, hod_login.text
    hod_headers = {"Authorization": f"Bearer {hod_login.json()['access_token']}"}

    hod_ws = client.get("/api/v1/faculty/workspace", headers=hod_headers)
    assert hod_ws.status_code == 200, hod_ws.text
    assert hod_ws.json()["can_manage_timetable"] is True

    slot_res = client.put(
        "/api/v1/timetable/slots",
        headers=hod_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "day_of_week": "Wed",
            "hour_number": 5,
            "subject_code": "CS406",
            "subject_name": "Cloud Computing",
            "room": "CSE-204",
        },
    )
    assert slot_res.status_code == 200, slot_res.text

    # 2. Regular Faculty sees HOD's timetable & marks class attendance
    fac_login = client.post(
        "/api/v1/auth/faculty/login",
        json={"username": "FAC101", "password": "faculty123"},
    )
    assert fac_login.status_code == 200, fac_login.text
    fac_headers = {"Authorization": f"Bearer {fac_login.json()['access_token']}"}

    fac_ws = client.get("/api/v1/faculty/workspace", headers=fac_headers)
    assert fac_ws.status_code == 200, fac_ws.text
    assert fac_ws.json()["can_manage_timetable"] is False

    fac_tt = client.get(
        "/api/v1/faculty/timetable",
        params={"department": "Computer Science & Engineering", "semester": 4},
        headers=fac_headers,
    )
    assert fac_tt.status_code == 200, fac_tt.text
    assert any(
        s["day_of_week"] == "Wed" and s["hour_number"] == 5 and s["subject_code"] == "CS406"
        for s in fac_tt.json()
    )

    roster_res = client.get(
        "/api/v1/faculty/students",
        params={"department": "Computer Science & Engineering", "semester": 4},
        headers=fac_headers,
    )
    assert roster_res.status_code == 200, roster_res.text
    target_student = next(s for s in roster_res.json() if s["reg_no"] == "BET24CS001")

    # Mark Hour 5 as OD (O) and Hour 6 as MEDICAL (M) for BET24CS001 on 2026-12-09
    mark_od = client.post(
        "/api/v1/faculty/attendance",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "attendance_date": "2026-12-09",
            "hour_number": 5,
            "subject_code": "CS406",
            "subject_name": "Cloud Computing",
            "entries": [{"student_id": target_student["student_id"], "status": "OD"}],
        },
    )
    assert mark_od.status_code == 200, mark_od.text
    assert mark_od.json()["saved_count"] == 1

    mark_med = client.post(
        "/api/v1/faculty/attendance",
        headers=fac_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "attendance_date": "2026-12-09",
            "hour_number": 6,
            "subject_code": "CS406",
            "subject_name": "Cloud Computing",
            "entries": [{"student_id": target_student["student_id"], "status": "M"}],
        },
    )
    assert mark_med.status_code == 200, mark_med.text

    # 3. Student immediately sees timetable + marked records + updated course-wise attendance
    stu_token = _login_student(client, "BET24CS001")
    stu_headers = {"Authorization": f"Bearer {stu_token}"}

    # Student cannot invoke faculty attendance marking endpoint
    forbidden_stu = client.post(
        "/api/v1/faculty/attendance",
        headers=stu_headers,
        json={
            "department": "Computer Science & Engineering",
            "semester": 4,
            "attendance_date": "2026-12-09",
            "hour_number": 7,
            "subject_code": "CS406",
            "subject_name": "Cloud Computing",
            "entries": [{"student_id": target_student["student_id"], "status": "PRESENT"}],
        },
    )
    assert forbidden_stu.status_code == 403

    stu_att = client.get("/api/v1/student/attendance", headers=stu_headers)
    assert stu_att.status_code == 200, stu_att.text
    sdata = stu_att.json()
    assert any(
        r["attendance_date"] == "2026-12-09"
        and r["period"] == "Hour 5"
        and r["status"] == "OD"
        for r in sdata["records"]
    )
    assert any(
        r["attendance_date"] == "2026-12-09"
        and r["period"] == "Hour 6"
        and r["status"] == "MEDICAL"
        for r in sdata["records"]
    )

    # Total hours increased from 16 to 18; physical present stays 13; OD count is 2 (1 seeded + 1 new)
    # Actual % = 13 / 18 * 100 = 72.22; OD Corrected % = (13 + 2 * 0.25) / 18 * 100 = 75.0
    assert sdata["total_classes"] == 18
    assert sdata["present_classes"] == 13
    assert sdata["od_classes"] == 2
    assert sdata["actual_percentage"] == 72.22
    assert sdata["od_corrected_percentage"] == 75.0

    # Course-wise DB summary has CS406 (2 total hours, 0 present, 1 OD, 1 medical/absent -> 12.5%)
    course_rows = client.get("/api/v1/student/course-attendance", headers=stu_headers).json()
    cs406 = next(c for c in course_rows if c["subject_code"] == "CS406")
    assert cs406["total_classes"] == 2
    assert cs406["present_classes"] == 0
    assert cs406["od_classes"] == 1
    assert course_rows
    assert cs406["present_percentage"] == 0.0
    assert cs406["percentage"] == 12.5


def test_fee_payment_verification_and_razorpay_update(client: TestClient):
    stu_token = _login_student(client, "BET24CS001")
    headers = {"Authorization": f"Bearer {stu_token}"}

    bad_verify = client.post(
        "/api/v1/student/fees/verify-payable",
        headers=headers,
        json={
            "reg_no": "BET24CS001",
            "date_of_birth": "1999-01-01",
            "full_name": "Aarav Thomas",
        },
    )
    assert bad_verify.status_code == 400

    verified = client.post(
        "/api/v1/student/fees/verify-payable",
        headers=headers,
        json={
            "reg_no": "BET24CS001",
            "date_of_birth": "2005-08-15",
            "full_name": "Aarav Thomas",
        },
    )
    assert verified.status_code == 200, verified.text
    vdata = verified.json()
    assert vdata["verified"] is True
    exam_fee = next(i for i in vdata["payable_items"] if i["fee_code"] == "EXAM")
    assert exam_fee["due_amount_inr"] == 5000

    # Create Razorpay order for partial/item payment -> balance must NOT mutate yet
    order_res = client.post(
        "/api/v1/student/fees/razorpay/create-order",
        headers=headers,
        json={
            "reg_no": "BET24CS001",
            "date_of_birth": "2005-08-15",
            "full_name": "Aarav Thomas",
            "phone": "9876543210",
            "email": "aarav.thomas@bethlehem.edu",
            "items": [{"fee_id": exam_fee["fee_id"], "amount_inr": 5000}],
        },
    )
    assert order_res.status_code == 200, order_res.text
    odata = order_res.json()
    assert odata["amount_inr"] == 5000
    assert client.get("/api/v1/student/fees", headers=headers).json()["balance_due_inr"] == 13500

    # Verify Razorpay payment -> ONLY now should balance drop to 8500 and receipt be created
    verify_res = client.post(
        "/api/v1/student/fees/razorpay/verify-payment",
        headers=headers,
        json={
            "order_id": odata["order_id"],
            "payment_id": "pay_TESTBIE001",
            "phone": "9876543210",
            "email": "aarav.thomas@bethlehem.edu",
            "items": [{"fee_id": exam_fee["fee_id"], "amount_inr": 5000}],
        },
    )
    assert verify_res.status_code == 200, verify_res.text
    vpdata = verify_res.json()
    assert vpdata["updated_balance_due_inr"] == 8500
    assert vpdata["receipt_no"].startswith("BIE/RCPT/")

    updated_fees = client.get("/api/v1/student/fees", headers=headers).json()
    assert updated_fees["paid_inr"] == 40000
    assert updated_fees["balance_due_inr"] == 8500
    assert any(tx["receipt_no"] == vpdata["receipt_no"] for tx in updated_fees["fee_transactions"])


def test_public_fee_payment_standalone_and_security_isolation(client: TestClient):
    # Unauthenticated direct call to create-order without verify token must fail
    no_auth_order = client.post(
        "/api/v1/public/fee-payment/razorpay/create-order",
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2006-02-20",
            "full_name": "Meera Nair",
            "phone": "9847044556",
            "email": "meera.nair@bethlehem.edu",
            "items": [{"fee_id": 1, "amount_inr": 1000}],
        },
    )
    assert no_auth_order.status_code == 401

    # Wrong student details cannot obtain a public fee payment token
    bad_verify = client.post(
        "/api/v1/public/fee-payment/verify",
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2000-01-01",
            "full_name": "Meera Nair",
        },
    )
    assert bad_verify.status_code == 400

    # Valid standalone verification WITHOUT any portal login
    pub_verify = client.post(
        "/api/v1/public/fee-payment/verify",
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2006-02-20",
            "full_name": "Meera Nair",
        },
    )
    assert pub_verify.status_code == 200, pub_verify.text
    pv = pub_verify.json()
    assert pv["verified"] is True
    assert "default_phone" not in pv
    assert "default_email" not in pv
    pay_token = pv["payment_token"]
    pay_headers = {"Authorization": f"Bearer {pay_token}"}

    # SECURITY ISOLATION: public fee payment token MUST NOT open any other endpoint/page API
    protected_paths = [
        "/api/v1/auth/me",
        "/api/v1/student/dashboard",
        "/api/v1/student/personal-info",
        "/api/v1/student/attendance",
        "/api/v1/student/fees",
        "/api/v1/student/exam-results",
        "/api/v1/student/leaves",
        "/api/v1/faculty/workspace",
        "/api/v1/admin/overview",
    ]
    for path in protected_paths:
        res = client.get(path, headers=pay_headers)
        assert res.status_code == 403, f"Expected 403 on {path}, got {res.status_code}"

    # Regular portal token cannot call public fee-payment scoped endpoints directly
    stu_token = _login_student(client, "BET24EC014")
    cross_res = client.post(
        "/api/v1/public/fee-payment/razorpay/create-order",
        headers={"Authorization": f"Bearer {stu_token}"},
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2006-02-20",
            "full_name": "Meera Nair",
            "phone": "9847044556",
            "email": "meera.nair@bethlehem.edu",
            "items": [{"fee_id": pv["payable_items"][0]["fee_id"], "amount_inr": 1000}],
        },
    )
    assert cross_res.status_code == 403

    # Standalone Razorpay order + verification updates student fee ledger in SQLite
    exam_item = next(i for i in pv["payable_items"] if i["fee_code"] == "EXAM")
    pub_order = client.post(
        "/api/v1/public/fee-payment/razorpay/create-order",
        headers=pay_headers,
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2006-02-20",
            "full_name": "Meera Nair",
            "phone": "9847044556",
            "email": "meera.nair@bethlehem.edu",
            "items": [{"fee_id": exam_item["fee_id"], "amount_inr": 2500}],
        },
    )
    assert pub_order.status_code == 200, pub_order.text
    po = pub_order.json()

    pub_paid = client.post(
        "/api/v1/public/fee-payment/razorpay/verify-payment",
        headers=pay_headers,
        json={
            "order_id": po["order_id"],
            "payment_id": "pay_PUBLICMEERA01",
            "phone": "9847044556",
            "email": "meera.nair@bethlehem.edu",
            "items": [{"fee_id": exam_item["fee_id"], "amount_inr": 2500}],
        },
    )
    assert pub_paid.status_code == 200, pub_paid.text
    pp = pub_paid.json()
    assert pp["updated_balance_due_inr"] == 11000

    # Confirm authenticated Student Portal Fees reflects the exact public payment update
    meera_fees = client.get(
        "/api/v1/student/fees",
        headers={"Authorization": f"Bearer {stu_token}"},
    ).json()
    assert meera_fees["paid_inr"] == 37500
    assert meera_fees["balance_due_inr"] == 11000
    assert any(tx["receipt_no"] == pp["receipt_no"] for tx in meera_fees["fee_transactions"])

    # STRICT DB SESSION REVOCATION: revoking public fee token or portal token prevents any replay
    pub_logout = client.post(
        "/api/v1/public/fee-payment/logout",
        headers=pay_headers,
        json={"reason": "Backspace security signout check"},
    )
    assert pub_logout.status_code == 200
    replay_pub = client.post(
        "/api/v1/public/fee-payment/razorpay/create-order",
        headers=pay_headers,
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2006-02-20",
            "full_name": "Meera Nair",
            "phone": "9847044556",
            "email": "meera.nair@bethlehem.edu",
            "items": [{"fee_id": exam_item["fee_id"], "amount_inr": 1000}],
        },
    )
    assert replay_pub.status_code == 401

    stu_logout = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {stu_token}"},
        json={"reason": "Browser back button onto login screen"},
    )
    assert stu_logout.status_code == 200
    assert (
        client.get(
            "/api/v1/student/fees",
            headers={"Authorization": f"Bearer {stu_token}"},
        ).status_code
        == 401
    )
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {stu_token}"},
        ).status_code
        == 401
    )

    # Duplicate order_id or payment_id settlement must fail with 409 Conflict
    verify_again_pub = client.post(
        "/api/v1/public/fee-payment/verify",
        json={
            "reg_no": "BET24EC014",
            "date_of_birth": "2006-02-20",
            "full_name": "Meera Nair",
        },
    ).json()
    dup_order_attempt = client.post(
        "/api/v1/public/fee-payment/razorpay/verify-payment",
        headers={"Authorization": f"Bearer {verify_again_pub['payment_token']}"},
        json={
            "order_id": po["order_id"],
            "payment_id": "pay_NEWREF999",
            "phone": "9847044556",
            "email": "meera.nair@bethlehem.edu",
            "items": [{"fee_id": exam_item["fee_id"], "amount_inr": 1000}],
        },
    )
    assert dup_order_attempt.status_code == 409


def test_all_protected_endpoints_reject_unauthenticated_and_emit_security_headers(client: TestClient):
    health = client.get("/health")
    assert health.status_code == 200
    assert "no-store" in health.headers.get("cache-control", "")
    assert health.headers.get("x-frame-options") == "DENY"
    assert health.headers.get("x-content-type-options") == "nosniff"
    assert "x-server-time" in {k.lower() for k in health.headers.keys()}

    protected_get_endpoints = [
        "/api/v1/auth/me",
        "/api/v1/auth/parent/portal-preview",
        "/api/v1/student/dashboard",
        "/api/v1/student/personal-info",
        "/api/v1/student/attendance",
        "/api/v1/student/course-attendance",
        "/api/v1/student/exam-results",
        "/api/v1/student/fees",
        "/api/v1/student/leaves",
        "/api/v1/student/other-services",
        "/api/v1/student/feedback",
        "/api/v1/student/events",
        "/api/v1/faculty/workspace",
        "/api/v1/admin/overview",
        "/api/v1/admin/students",
        "/api/v1/admin/faculty",
        "/api/v1/timetable/slots?department=Computer+Science&semester=4",
    ]
    for endpoint in protected_get_endpoints:
        resp = client.get(endpoint)
        assert resp.status_code == 401, f"Expected 401 for unauthenticated {endpoint}, got {resp.status_code}"






