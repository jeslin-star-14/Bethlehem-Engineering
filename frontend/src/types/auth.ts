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
  student_phone?: string | null;
  house_address?: string | null;
  is_hosteler?: boolean;
  hostel_name?: string | null;
  hostel_room_no?: string | null;
  warden_contact?: string | null;
  photo_url?: string | null;
  scholarship_amount_inr?: number;
  scholarship_scheme?: string | null;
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
  scholarship_amount_inr?: number;
  scholarship_scheme?: string;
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

export interface SubjectAttendanceSummary {
  subject_code: string;
  subject_name: string;
  present_classes?: number;
  attended_classes: number;
  od_classes: number;
  absent_classes: number;
  total_classes: number;
  present_percentage?: number;
  percentage: number;
  status: string;
}

export interface AttendanceRecordItem {
  id: number;
  attendance_date: string;
  period: string;
  subject_code: string;
  subject_name: string;
  status: 'PRESENT' | 'ABSENT' | 'OD' | 'MEDICAL' | string;
  marked_by: string;
}

export interface FacultyInternalMarkRecord {
  id: number;
  student_id: number;
  reg_no: string;
  student_name: string;
  semester: number;
  assessment_name: string;
  subject_code: string;
  subject_name: string;
  marks_obtained: number;
  max_marks: number;
  updated_by: string;
}

export interface FacultyPracticumConfig {
  department: string;
  semester: number;
  subject_code: string;
  subject_name: string;
  practicum_limit: number;
  max_marks_per_practicum: number;
  updated_by: string;
}

export interface FacultyPracticumOverviewData {
  configs: FacultyPracticumConfig[];
  selected_config: FacultyPracticumConfig;
  marks: PracticumItem[];
}

export interface TimetableSlotItem {
  hour_number?: number;
  start_hour?: number;
  period: string;
  time_slot: string;
  subject_code: string;
  subject_name: string;
  room: string;
}

export interface UpcomingEventItem {
  id: number;
  title: string;
  event_date: string;
  event_time: string;
  venue: string;
  category: string;
  description: string;
  days_remaining: number;
  is_near: boolean;
  alert_enabled: boolean;
}

export interface StudentDashboardData {
  student_name: string;
  reg_no: string;
  department: string;
  programme: string;
  semester: number;
  section: string;
  photo_url: string | null;
  overall_percentage: number;
  attended_classes: number;
  od_classes: number;
  absent_classes: number;
  total_classes: number;
  credits_earned: number;
  total_arrears: number;
  eligibility_status: string;
  minimum_required_percentage: number;
  subject_summary: SubjectAttendanceSummary[];
  recent_classes: AttendanceRecordItem[];
  pending_leaves_count: number;
  latest_cgpa: number;
  timetable?: Record<string, TimetableSlotItem[]>;
  upcoming_events?: UpcomingEventItem[];
}

export interface HostelRoommateItem {
  name: string;
  reg_no: string;
}

export interface StudentPersonalInfoData {
  full_name: string;
  reg_no: string;
  date_of_birth: string;
  gender: string | null;
  blood_group: string | null;
  aadhar_number: string | null;
  nationality: string | null;
  nativity: string | null;
  personal_email: string | null;
  religion: string | null;
  denomination: string | null;
  mother_tongue: string | null;
  community: string | null;
  caste: string | null;
  preferred_communication: string | null;
  email: string | null;
  google_email: string | null;
  student_phone: string | null;
  department: string;
  programme: string;
  semester: number;
  student_status: string;
  admission_batch: string | null;
  admitted_semester: string | null;
  admission_type: string | null;
  admission_quota: string | null;
  entrance_exam_type: string | null;
  entrance_total_marks: number;
  entrance_marks_scored: number;
  entrance_rank: number;
  date_of_admission: string | null;
  joined_date: string | null;
  has_guardian_only: boolean;
  father_name: string | null;
  father_phone: string | null;
  father_email: string | null;
  father_qualification: string | null;
  father_occupation: string | null;
  father_office_address: string | null;
  father_annual_income: string | null;
  mother_name: string | null;
  mother_phone: string | null;
  mother_email: string | null;
  mother_qualification: string | null;
  mother_occupation: string | null;
  mother_office_address: string | null;
  mother_annual_income: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  guardian_qualification: string | null;
  guardian_occupation: string | null;
  guardian_office_address: string | null;
  guardian_annual_income: string | null;
  house_address: string | null;
  is_hosteler: boolean;
  residence_type: string;
  hostel_name: string | null;
  hostel_room_no: string | null;
  warden_contact: string | null;
  roommates: HostelRoommateItem[];
}

export interface StudentAttendanceData {
  overall_percentage: number;
  actual_percentage?: number;
  od_corrected_percentage?: number;
  present_classes?: number;
  attended_classes: number;
  od_classes: number;
  absent_classes: number;
  total_classes: number;
  academic_terms?: string[];
  selected_term?: string;
  subjects: Array<{ subject_code: string; subject_name: string }>;
  subject_summary: SubjectAttendanceSummary[];
  records: AttendanceRecordItem[];
  timetable?: Record<string, TimetableSlotItem[]>;
}

export interface ExamResultItem {
  id: number;
  semester: number;
  exam_type: string;
  subject_code: string;
  subject_name: string;
  credits: number;
  internal_marks: number;
  external_marks: number;
  total_marks: number;
  max_marks: number;
  grade: string;
  result_status: string;
}

export interface InternalSeatingItem {
  exam_date: string;
  session_time: string;
  subject_code: string;
  subject_name: string;
  hall: string;
  seat_no: string;
}

export interface InternalMarkItem {
  semester: number;
  assessment_name: string;
  subject_code: string;
  subject_name: string;
  marks_obtained: number;
  max_marks: number;
  updated_by: string;
}

export interface FacultyPracticumConfig {
  department: string;
  semester: number;
  subject_code: string;
  subject_name: string;
  practicum_limit: number;
  max_marks_per_practicum: number;
  updated_by: string;
}

export interface FacultyPracticumOverviewData {
  configs: FacultyPracticumConfig[];
  selected_config: FacultyPracticumConfig;
  marks: PracticumItem[];
}

export interface HallTicketPaperItem {
  exam_date: string;
  session_time: string;
  subject_code: string;
  subject_name: string;
  venue: string;
  seat_no: string;
}

export interface HallTicketDetails {
  student_name: string;
  reg_no: string;
  department: string;
  programme: string;
  semester: number;
  photo_url?: string | null;
  exam_session: string;
  attendance_percentage: string;
  eligible: boolean;
  status_label: string;
  exams: HallTicketPaperItem[];
  instructions?: string[];
}

export interface PracticumItem {
  practicum_number: number;
  practicum_title: string;
  marks_obtained: number;
  max_marks: number;
  updated_by: string;
}

export interface PracticalMarkItem {
  semester: number;
  subject_code: string;
  subject_name: string;
  record_viva_marks: number;
  lab_exam_marks: number;
  total_marks: number;
  max_marks: number;
  grade: string;
  result_status: string;
  practicum_limit?: number;
  practicum_scored?: number;
  practicum_max?: number;
  practicums?: PracticumItem[];
}

export interface SemesterGpaSummary {
  semester: number;
  term_label: string;
  sgpa: number;
  cumulative_cgpa: number;
  credits: number;
  passed_count: number;
  arrears_count: number;
  published: boolean;
}

export interface StudentExamResultsData {
  current_semester?: number;
  available_semesters: number[];
  internal_semesters?: number[];
  practical_semesters?: number[];
  selected_semester: number | null;
  sgpa: number;
  cgpa: number;
  latest_sgpa?: number;
  latest_sgpa_semester?: number | null;
  total_credits: number;
  total_credits_all?: number;
  passed_count: number;
  total_passed_all?: number;
  failed_count: number;
  total_arrears_all?: number;
  semester_gpa_history?: SemesterGpaSummary[];
  results: ExamResultItem[];
  internal_seating?: InternalSeatingItem[];
  internal_marks?: InternalMarkItem[];
  hall_ticket?: HallTicketDetails | null;
  practical_marks?: PracticalMarkItem[];
}

export interface LeaveApplicationItem {
  id: number;
  leave_type: string;
  from_date: string;
  to_date: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  reviewed_remark: string | null;
  created_at: string;
}

export interface StudentOtherServicesData {
  hall_ticket: {
    exam_session: string;
    eligible: boolean;
    status_label: string;
    attendance_percentage: string;
  };
  fee_summary: {
    semester: number;
    tuition_and_exam_fee_inr: number;
    paid_inr: number;
    balance_due_inr: number;
    due_date: string;
    hostel_fee_status: string;
  };
  academic_mentor: {
    mentor_name: string;
    designation: string;
    department: string;
    email: string;
    office_hours: string;
  };
  notices: Array<{
    date: string;
    title: string;
    detail: string;
  }>;
}

export interface StudentFeedbackItem {
  id: number;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export interface StudentFeesData {
  semester: number;
  academic_year: string;
  tuition_and_exam_fee_inr: number;
  paid_inr: number;
  balance_due_inr: number;
  scholarship_amount_inr: number;
  scholarship_scheme: string;
  due_date: string;
  hostel_fee_status: string;
  payment_status: string;
  line_items: Array<{
    particular: string;
    amount_inr: number;
    status: string;
  }>;
  fee_transactions: Array<{
    date_time: string;
    receipt_no: string;
    title: string;
    amount_inr: number;
    status: string;
  }>;
}

export interface PayableFeeItem {
  fee_id: number;
  fee_code: string;
  title: string;
  paid_amount_inr: number;
  due_amount_inr: number;
}

export interface FeeVerifyPayableResponse {
  verified: boolean;
  student_name: string;
  reg_no: string;
  department: string;
  default_phone: string;
  default_email: string;
  payable_items: PayableFeeItem[];
}

export interface PublicFeeVerifyResponse {
  verified: boolean;
  payment_token: string;
  student_name: string;
  reg_no: string;
  department: string;
  payable_items: PayableFeeItem[];
}

export interface RazorpayCreateOrderResponse {
  mode: string;
  key_id: string;
  order_id: string;
  amount_paise: number;
  amount_inr: number;
  currency: string;
  merchant_name: string;
  student_name: string;
  reg_no: string;
  phone: string;
  email: string;
  summary_title: string;
}

export interface RazorpayVerifyPaymentResponse {
  receipt_no: string;
  payment_id: string;
  order_id: string;
  amount_inr: number;
  paid_at_label: string;
  updated_balance_due_inr: number;
  sms_status: string;
  email_status: string;
  message: string;
}

export interface FacultyWorkspaceData {
  staff_code: string;
  full_name: string;
  role: string;
  department: string;
  designation: string;
  is_mentor: boolean;
  can_manage_timetable: boolean;
  available_departments: string[];
  available_semesters: number[];
}

export interface TimetableSlotRecord {
  id: number;
  department: string;
  semester: number;
  day_of_week: string;
  hour_number: number;
  start_hour: number;
  period_label: string;
  time_slot: string;
  subject_code: string;
  subject_name: string;
  room: string;
}

export interface FacultyRosterStudent {
  student_id: number;
  reg_no: string;
  full_name: string;
  department: string;
  semester: number;
  section: string;
}

export interface FacultyMarkedRecord {
  id: number;
  student_id: number;
  reg_no: string;
  student_name: string;
  academic_term: string;
  attendance_date: string;
  period: string;
  subject_code: string;
  subject_name: string;
  status: 'PRESENT' | 'ABSENT' | 'OD' | 'MEDICAL' | string;
  marked_by: string;
}

export interface FacultyInternalMarkRecord {
  id: number;
  student_id: number;
  reg_no: string;
  student_name: string;
  semester: number;
  assessment_name: string;
  subject_code: string;
  subject_name: string;
  marks_obtained: number;
  max_marks: number;
  updated_by: string;
}

export interface FacultyPracticumConfig {
  department: string;
  semester: number;
  subject_code: string;
  subject_name: string;
  practicum_limit: number;
  max_marks_per_practicum: number;
  updated_by: string;
}

export interface FacultyPracticumOverviewData {
  configs: FacultyPracticumConfig[];
  selected_config: FacultyPracticumConfig;
  marks: PracticumItem[];
}
