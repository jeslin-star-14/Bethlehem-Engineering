"""Pytest suite covering Student, Faculty, Parent, Hidden Student Affairs Admin, and Admin API."""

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
    """Provide an isolated SQLite database and TestClient per test."""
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


def test_student_simple_dev_and_google_dev_login(client: TestClient):
    res = client.post(
        "/api/v1/auth/student/login",
        json={"identifier": "BET24CS001", "password": "student123"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["portal"] == "STUDENT_PORTAL"
    assert body["user"]["role"] == "STUDENT"
    assert body["user"]["student_profile"]["reg_no"] == "BET24CS001"

    # Dev Google Sign-In flow
    gres = client.post(
        "/api/v1/auth/student/google",
        json={"dev_email": "aarav.thomas@bethlehem.edu"},
    )
    assert gres.status_code == 200, gres.text
    assert gres.json()["user"]["google_email"] == "aarav.thomas@bethlehem.edu"


def test_faculty_login_and_punching_machine_status(client: TestClient):
    res = client.post(
        "/api/v1/auth/faculty/login",
        json={"username": "FAC101", "password": "faculty123"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["portal"] == "FACULTY_PORTAL"
    assert body["user"]["faculty_profile"]["staff_code"] == "FAC101"
    assert body["user"]["faculty_profile"]["biometric_access_enabled"] is False
    assert body["user"]["faculty_profile"]["biometric_sync_status"] == "PENDING_SETUP"
    assert "punching machine" in (body["notice"] or "").lower()


def test_parent_login_with_reg_no_and_dob_and_preview(client: TestClient):
    # Support DD-MM-YYYY as well as YYYY-MM-DD
    res = client.post(
        "/api/v1/auth/parent/login",
        json={"reg_no": "BET24CS001", "date_of_birth": "15-08-2005"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["portal"] == "PARENT_PORTAL"
    token = body["access_token"]

    preview = client.get(
        "/api/v1/auth/parent/portal-preview",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert preview.status_code == 200, preview.text
    pdata = preview.json()
    assert pdata["reg_no"] == "BET24CS001"
    assert "attendance_preview" in pdata
    assert "marks_preview" in pdata
    assert "fees_preview" in pdata

    # Unified Staff & Parents login works automatically for Parent (Reg No + DOB) and Faculty (Staff ID + Password)
    unified_parent = client.post(
        "/api/v1/auth/staff-parent/login",
        json={"username": "BET24CS001", "password": "2005-08-15"},
    )
    assert unified_parent.status_code == 200, unified_parent.text
    assert unified_parent.json()["portal"] == "PARENT_PORTAL"

    unified_faculty = client.post(
        "/api/v1/auth/staff-parent/login",
        json={"username": "FAC101", "password": "faculty123"},
    )
    assert unified_faculty.status_code == 200, unified_faculty.text
    assert unified_faculty.json()["portal"] == "FACULTY_PORTAL"

    # Wrong DOB fails
    bad = client.post(
        "/api/v1/auth/parent/login",
        json={"reg_no": "BET24CS001", "date_of_birth": "2005-01-01"},
    )
    assert bad.status_code == 401


def test_hidden_admin_login_and_rbac_provisioning(client: TestClient):
    # Non-admin token must be rejected from admin endpoints
    student_res = client.post(
        "/api/v1/auth/student/login",
        json={"identifier": "BET24CS001", "password": "student123"},
    )
    student_token = student_res.json()["access_token"]
    forbidden = client.get(
        "/api/v1/admin/overview",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert forbidden.status_code == 403

    # Hidden Student Affairs Admin logs in
    admin_res = client.post(
        "/api/v1/auth/admin/login",
        json={"username": "student.affairs", "password": "Affairs@2026"},
    )
    assert admin_res.status_code == 200, admin_res.text
    admin_token = admin_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Admin provisions a new student with Reg No + DOB (for parent login) + Google email
    create_student = client.post(
        "/api/v1/admin/students",
        headers=headers,
        json={
            "reg_no": "BET25ME009",
            "full_name": "Kiran George",
            "email": "kiran.george@bethlehem.edu",
            "google_email": "kiran.george@bethlehem.edu",
            "date_of_birth": "2007-04-12",
            "department": "Mechanical Engineering",
            "programme": "B.E. Mechanical",
            "semester": 1,
            "section": "A",
            "guardian_name": "George Mathew",
            "parent_access_enabled": True,
        },
    )
    assert create_student.status_code == 201, create_student.text

    # Parent can immediately log in using newly provisioned Reg No + DOB
    parent_res = client.post(
        "/api/v1/auth/parent/login",
        json={"reg_no": "BET25ME009", "date_of_birth": "2007-04-12"},
    )
    assert parent_res.status_code == 200, parent_res.text

    # Admin updates faculty punching machine access
    bio_res = client.patch(
        "/api/v1/admin/faculty/FAC101/biometric",
        headers=headers,
        json={
            "punching_machine_id": "BM-1009",
            "biometric_access_enabled": True,
            "biometric_sync_status": "ACTIVE",
        },
    )
    assert bio_res.status_code == 200, bio_res.text
    assert bio_res.json()["faculty_profile"]["punching_machine_id"] == "BM-1009"
    assert bio_res.json()["faculty_profile"]["biometric_access_enabled"] is True

    overview = client.get("/api/v1/admin/overview", headers=headers)
    assert overview.status_code == 200
    assert overview.json()["total_students"] == 3
    assert overview.json()["biometric_enabled_faculty_count"] == 2
