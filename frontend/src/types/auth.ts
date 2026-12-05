export interface StudentProfile {
  reg_no: string;
  date_of_birth: string;
  department: string;
  programme: string;
  semester: number;
  section: string;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  parent_access_enabled: boolean;
  student_status: string;
}

export interface FacultyProfile {
  staff_code: string;
  department: string;
  designation: string;
  is_mentor: boolean;
  punching_machine_id: string | null;
  biometric_access_enabled: boolean;
  biometric_sync_status: string;
  last_punch_at: string | null;
}

export interface UserSummary {
  id: number;
  username: string;
  email: string | null;
  full_name: string;
  role: string;
  google_email: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  student_profile: StudentProfile | null;
  faculty_profile: FacultyProfile | null;
}

export type PortalKind =
  | 'STUDENT_PORTAL'
  | 'FACULTY_PORTAL'
  | 'PARENT_PORTAL'
  | 'STUDENT_AFFAIRS_ADMIN';

export interface AuthResponse {
  access_token: string;
  token_type: string;
  portal: PortalKind;
  user: UserSummary;
  notice?: string | null;
}

export interface ParentPortalPreview {
  student_name: string;
  reg_no: string;
  department: string;
  programme: string;
  semester: number;
  section: string;
  guardian_name: string | null;
  student_status: string;
  attendance_preview: {
    overall_percentage: number;
    classes_attended: number;
    total_classes: number;
    note: string;
  };
  marks_preview: Array<{
    subject_code: string;
    subject_name: string;
    internal: number;
    grade: string;
  }>;
  fees_preview: {
    semester_fee_inr: number;
    paid_amount_inr: number;
    pending_due_inr: number;
    due_date: string;
    payment_gateway_status: string;
  };
  notice: string;
}

export interface AuditLogItem {
  id: number;
  actor_user_id: number | null;
  actor_role: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: string | null;
  created_at: string;
}

export interface AdminOverview {
  total_users: number;
  total_students: number;
  total_faculty: number;
  parent_access_enabled_count: number;
  biometric_enabled_faculty_count: number;
  biometric_pending_faculty_count: number;
  students: UserSummary[];
  faculty: UserSummary[];
  recent_audit_logs: AuditLogItem[];
}

export interface AdminCreateStudentPayload {
  reg_no: string;
  full_name: string;
  email: string;
  google_email?: string;
  date_of_birth: string;
  department: string;
  programme: string;
  semester: number;
  section: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_email?: string;
  parent_access_enabled: boolean;
  dev_password?: string;
}

export interface AdminCreateFacultyPayload {
  staff_code: string;
  username: string;
  full_name: string;
  email: string;
  initial_password: string;
  department: string;
  designation: string;
  role: 'FACULTY' | 'HOD' | 'MENTOR';
  is_mentor: boolean;
  punching_machine_id?: string;
  biometric_access_enabled: boolean;
  biometric_sync_status: string;
}
