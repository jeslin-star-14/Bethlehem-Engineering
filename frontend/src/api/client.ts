import type {
  AdminCreateFacultyPayload,
  AdminCreateStudentPayload,
  AdminOverview,
  AuthResponse,
  FacultyInternalMarkRecord,
  FacultyMarkedRecord,
  FacultyPracticumConfig,
  FacultyPracticumOverviewData,
  FacultyRosterStudent,
  FacultyWorkspaceData,
  FeeVerifyPayableResponse,
  LeaveApplicationItem,
  ParentPortalPreview,
  PracticumItem,
  PublicFeeVerifyResponse,
  RazorpayCreateOrderResponse,
  RazorpayVerifyPaymentResponse,
  StudentAttendanceData,
  StudentDashboardData,
  StudentExamResultsData,
  StudentFeedbackItem,
  StudentFeesData,
  StudentOtherServicesData,
  StudentPersonalInfoData,
  SubjectAttendanceSummary,
  TimetableSlotRecord,
  UserSummary,
} from '../types/auth';

const API_BASE = '/api/v1';

type SecuritySignoutListener = (detail: string) => void;
let securitySignoutListener: SecuritySignoutListener | null = null;
let serverClockOffsetMs = 0;

export function getServerClockOffsetMs(): number {
  return serverClockOffsetMs;
}

export function registerSecuritySignoutHandler(listener: SecuritySignoutListener | null): void {
  securitySignoutListener = listener;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 2 : 1;
  let response: Response | null = null;
  let lastNetErr: unknown = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...options,
        cache: 'no-store',
        headers,
      });
      if (
        attempt + 1 < maxAttempts &&
        (response.status === 502 || response.status === 503 || response.status === 504)
      ) {
        await new Promise((r) => window.setTimeout(r, 300));
        continue;
      }
      lastNetErr = null;
      break;
    } catch (err) {
      lastNetErr = err;
      if (attempt + 1 < maxAttempts) {
        await new Promise((r) => window.setTimeout(r, 300));
        continue;
      }
    }
  }

  if (lastNetErr || !response) {
    throw new ApiError('Unable to connect to the server. Please verify the backend is running.', 0);
  }

  const serverTimeHdr = response.headers.get('X-Server-Time') || response.headers.get('Date');
  if (serverTimeHdr) {
    const parsedServerMs = Date.parse(serverTimeHdr);
    if (!Number.isNaN(parsedServerMs)) {
      serverClockOffsetMs = parsedServerMs - Date.now();
    }
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof payload.detail === 'string') {
        detail = payload.detail;
      } else if (Array.isArray(payload.detail) && payload.detail[0]?.msg) {
        detail = payload.detail[0].msg;
      }
    } catch {
      // keep default error message
    }
    if (
      token &&
      !path.startsWith('/public/fee-payment') &&
      path !== '/auth/logout' &&
      path !== '/auth/me' &&
      (response.status === 401 || response.status === 403)
    ) {
      securitySignoutListener?.(detail);
    }
    throw new ApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

export const authApi = {
  studentSimpleLogin(identifier: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/student/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
  },

  studentGoogleDevLogin(devEmail: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/student/google', {
      method: 'POST',
      body: JSON.stringify({ dev_email: devEmail }),
    });
  },

  staffParentLogin(username: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/staff-parent/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  facultyLogin(username: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/faculty/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  parentLogin(regNo: string, dateOfBirth: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/parent/login', {
      method: 'POST',
      body: JSON.stringify({ reg_no: regNo, date_of_birth: dateOfBirth }),
    });
  },

  hiddenAdminLogin(username: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  getMe(token: string): Promise<{ portal: string; session_role: string; user: UserSummary }> {
    return request('/auth/me', { method: 'GET' }, token);
  },

  getParentPreview(token: string): Promise<ParentPortalPreview> {
    return request<ParentPortalPreview>('/auth/parent/portal-preview', { method: 'GET' }, token);
  },

  logout(token: string, reason?: string): Promise<{ status: string }> {
    return request<{ status: string }>(
      '/auth/logout',
      {
        method: 'POST',
        keepalive: true,
        body: reason ? JSON.stringify({ reason }) : undefined,
      },
      token
    );
  },
};

export const adminApi = {
  getOverview(token: string): Promise<AdminOverview> {
    return request<AdminOverview>('/admin/overview', { method: 'GET' }, token);
  },

  createStudent(token: string, payload: AdminCreateStudentPayload): Promise<UserSummary> {
    return request<UserSummary>(
      '/admin/students',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  toggleParentAccess(
    token: string,
    regNo: string,
    parentAccessEnabled: boolean
  ): Promise<UserSummary> {
    return request<UserSummary>(
      `/admin/students/${encodeURIComponent(regNo)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ parent_access_enabled: parentAccessEnabled }),
      },
      token
    );
  },

  updateStudentScholarship(
    token: string,
    regNo: string,
    scholarshipAmountInr: number,
    scholarshipScheme: string
  ): Promise<UserSummary> {
    return request<UserSummary>(
      `/admin/students/${encodeURIComponent(regNo)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          scholarship_amount_inr: scholarshipAmountInr,
          scholarship_scheme: scholarshipScheme.trim() || null,
        }),
      },
      token
    );
  },

  createFaculty(token: string, payload: AdminCreateFacultyPayload): Promise<UserSummary> {
    return request<UserSummary>(
      '/admin/faculty',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  updateFacultyBiometric(
    token: string,
    staffCode: string,
    punchingMachineId: string | null,
    biometricAccessEnabled: boolean,
    biometricSyncStatus: string
  ): Promise<UserSummary> {
    return request<UserSummary>(
      `/admin/faculty/${encodeURIComponent(staffCode)}/biometric`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          punching_machine_id: punchingMachineId,
          biometric_access_enabled: biometricAccessEnabled,
          biometric_sync_status: biometricSyncStatus,
        }),
      },
      token
    );
  },
};

export const studentApi = {
  getDashboard(token: string): Promise<StudentDashboardData> {
    return request<StudentDashboardData>('/student/dashboard', { method: 'GET' }, token);
  },

  getPersonalInfo(token: string): Promise<StudentPersonalInfoData> {
    return request<StudentPersonalInfoData>('/student/personal-info', { method: 'GET' }, token);
  },

  getAttendance(
    token: string,
    subjectCode?: string,
    statusFilter?: string,
    academicTerm?: string
  ): Promise<StudentAttendanceData> {
    const params = new URLSearchParams();
    if (subjectCode && subjectCode !== 'ALL') params.set('subject_code', subjectCode);
    if (statusFilter && statusFilter !== 'ALL') params.set('status', statusFilter);
    if (academicTerm) params.set('academic_term', academicTerm);
    const qs = params.toString();
    return request<StudentAttendanceData>(
      `/student/attendance${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      token
    );
  },

  getCourseAttendance(token: string, academicTerm?: string): Promise<SubjectAttendanceSummary[]> {
    const qs = academicTerm ? `?academic_term=${encodeURIComponent(academicTerm)}` : '';
    return request<SubjectAttendanceSummary[]>(
      `/student/course-attendance${qs}`,
      { method: 'GET' },
      token
    );
  },

  getExamResults(
    token: string,
    semester?: number,
    internalSemester?: number,
    practicalSemester?: number
  ): Promise<StudentExamResultsData> {
    const params = new URLSearchParams();
    if (semester) params.set('semester', String(semester));
    if (internalSemester) params.set('internal_semester', String(internalSemester));
    if (practicalSemester) params.set('practical_semester', String(practicalSemester));
    const qs = params.toString();
    return request<StudentExamResultsData>(
      `/student/exam-results${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      token
    );
  },

  listLeaves(token: string): Promise<LeaveApplicationItem[]> {
    return request<LeaveApplicationItem[]>('/student/leaves', { method: 'GET' }, token);
  },

  applyLeave(
    token: string,
    payload: { leave_type: string; from_date: string; to_date: string; reason: string }
  ): Promise<LeaveApplicationItem> {
    return request<LeaveApplicationItem>(
      '/student/leaves',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  getOtherServices(token: string): Promise<StudentOtherServicesData> {
    return request<StudentOtherServicesData>('/student/other-services', { method: 'GET' }, token);
  },

  getFees(token: string): Promise<StudentFeesData> {
    return request<StudentFeesData>('/student/fees', { method: 'GET' }, token);
  },

  verifyPayableFees(
    token: string,
    payload: { reg_no: string; date_of_birth: string; full_name: string }
  ): Promise<FeeVerifyPayableResponse> {
    return request<FeeVerifyPayableResponse>(
      '/student/fees/verify-payable',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  createRazorpayFeeOrder(
    token: string,
    payload: {
      reg_no: string;
      date_of_birth: string;
      full_name: string;
      phone: string;
      email: string;
      items: Array<{ fee_id: number; amount_inr: number }>;
    }
  ): Promise<RazorpayCreateOrderResponse> {
    return request<RazorpayCreateOrderResponse>(
      '/student/fees/razorpay/create-order',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  verifyRazorpayFeePayment(
    token: string,
    payload: {
      order_id: string;
      payment_id: string;
      signature?: string;
      phone: string;
      email: string;
      items: Array<{ fee_id: number; amount_inr: number }>;
    }
  ): Promise<RazorpayVerifyPaymentResponse> {
    return request<RazorpayVerifyPaymentResponse>(
      '/student/fees/razorpay/verify-payment',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  listFeedback(token: string): Promise<StudentFeedbackItem[]> {
    return request<StudentFeedbackItem[]>('/student/feedback', { method: 'GET' }, token);
  },

  submitFeedback(
    token: string,
    payload: { category: string; subject: string; message: string }
  ): Promise<StudentFeedbackItem> {
    return request<StudentFeedbackItem>(
      '/student/feedback',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  toggleEventBell(
    token: string,
    eventId: number
  ): Promise<{ event_id: number; alert_enabled: boolean }> {
    return request<{ event_id: number; alert_enabled: boolean }>(
      `/student/events/${eventId}/bell`,
      { method: 'POST' },
      token
    );
  },
};

export const publicFeeApi = {
  verifyStudent(payload: {
    reg_no: string;
    date_of_birth: string;
    full_name: string;
  }): Promise<PublicFeeVerifyResponse> {
    return request<PublicFeeVerifyResponse>('/public/fee-payment/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createRazorpayOrder(
    paymentToken: string,
    payload: {
      reg_no: string;
      date_of_birth: string;
      full_name: string;
      phone: string;
      email: string;
      items: Array<{ fee_id: number; amount_inr: number }>;
    }
  ): Promise<RazorpayCreateOrderResponse> {
    return request<RazorpayCreateOrderResponse>(
      '/public/fee-payment/razorpay/create-order',
      { method: 'POST', body: JSON.stringify(payload) },
      paymentToken
    );
  },

  verifyRazorpayPayment(
    paymentToken: string,
    payload: {
      order_id: string;
      payment_id: string;
      signature?: string;
      phone: string;
      email: string;
      items: Array<{ fee_id: number; amount_inr: number }>;
    }
  ): Promise<RazorpayVerifyPaymentResponse> {
    return request<RazorpayVerifyPaymentResponse>(
      '/public/fee-payment/razorpay/verify-payment',
      { method: 'POST', body: JSON.stringify(payload) },
      paymentToken
    );
  },

  logout(paymentToken: string, reason?: string): Promise<{ status: string }> {
    return request<{ status: string }>(
      '/public/fee-payment/logout',
      {
        method: 'POST',
        keepalive: true,
        body: reason ? JSON.stringify({ reason }) : undefined,
      },
      paymentToken
    );
  },
};

export const facultyApi = {
  getWorkspace(token: string): Promise<FacultyWorkspaceData> {
    return request<FacultyWorkspaceData>('/faculty/workspace', { method: 'GET' }, token);
  },

  getTimetable(token: string, department: string, semester: number): Promise<TimetableSlotRecord[]> {
    const params = new URLSearchParams({ department, semester: String(semester) });
    return request<TimetableSlotRecord[]>(`/faculty/timetable?${params.toString()}`, { method: 'GET' }, token);
  },

  listStudents(token: string, department: string, semester: number): Promise<FacultyRosterStudent[]> {
    const params = new URLSearchParams({ department, semester: String(semester) });
    return request<FacultyRosterStudent[]>(`/faculty/students?${params.toString()}`, { method: 'GET' }, token);
  },

  listMarkedAttendance(
    token: string,
    department: string,
    semester: number,
    attendanceDate?: string,
    hourNumber?: number
  ): Promise<FacultyMarkedRecord[]> {
    const params = new URLSearchParams({ department, semester: String(semester) });
    if (attendanceDate) params.set('attendance_date', attendanceDate);
    if (hourNumber) params.set('hour_number', String(hourNumber));
    return request<FacultyMarkedRecord[]>(`/faculty/attendance?${params.toString()}`, { method: 'GET' }, token);
  },

  markAttendance(
    token: string,
    payload: {
      department: string;
      semester: number;
      attendance_date: string;
      hour_number: number;
      subject_code: string;
      subject_name: string;
      entries: Array<{ student_id: number; status: string }>;
    }
  ): Promise<{
    saved_count: number;
    academic_term: string;
    attendance_date: string;
    period: string;
    subject_code: string;
    subject_name: string;
    marked_by: string;
  }> {
    return request(
      '/faculty/attendance',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  listInternalMarks(
    token: string,
    department: string,
    semester: number,
    assessmentName?: string,
    subjectCode?: string
  ): Promise<FacultyInternalMarkRecord[]> {
    const params = new URLSearchParams({ department, semester: String(semester) });
    if (assessmentName) params.set('assessment_name', assessmentName);
    if (subjectCode) params.set('subject_code', subjectCode);
    return request<FacultyInternalMarkRecord[]>(
      `/faculty/internal-marks?${params.toString()}`,
      { method: 'GET' },
      token
    );
  },

  saveInternalMarks(
    token: string,
    payload: {
      department: string;
      semester: number;
      assessment_name: string;
      subject_code: string;
      subject_name: string;
      entries: Array<{ student_id: number; marks_obtained: number }>;
    }
  ): Promise<{
    saved_count: number;
    semester: number;
    assessment_name: string;
    subject_code: string;
    subject_name: string;
    updated_by: string;
  }> {
    return request(
      '/faculty/internal-marks',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  getPracticums(
    token: string,
    department: string,
    semester: number,
    subjectCode?: string,
    studentId?: number
  ): Promise<FacultyPracticumOverviewData> {
    const params = new URLSearchParams({ department, semester: String(semester) });
    if (subjectCode) params.set('subject_code', subjectCode);
    if (studentId) params.set('student_id', String(studentId));
    return request<FacultyPracticumOverviewData>(
      `/faculty/practicums?${params.toString()}`,
      { method: 'GET' },
      token
    );
  },

  updatePracticumLimit(
    token: string,
    payload: {
      department: string;
      semester: number;
      subject_code: string;
      subject_name: string;
      practicum_limit: number;
      max_marks_per_practicum: number;
    }
  ): Promise<FacultyPracticumConfig> {
    return request<FacultyPracticumConfig>(
      '/faculty/practicums/limit',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    );
  },

  savePracticumMarks(
    token: string,
    payload: {
      department: string;
      semester: number;
      student_id: number;
      subject_code: string;
      subject_name: string;
      entries: Array<{ practicum_number: number; practicum_title?: string; marks_obtained: number }>;
    }
  ): Promise<PracticumItem[]> {
    return request<PracticumItem[]>(
      '/faculty/practicums/marks',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
};

export const timetableApi = {
  upsertSlot(
    token: string,
    payload: {
      department: string;
      semester: number;
      day_of_week: string;
      hour_number: number;
      subject_code: string;
      subject_name: string;
      room: string;
      time_slot?: string;
    }
  ): Promise<TimetableSlotRecord> {
    return request<TimetableSlotRecord>(
      '/timetable/slots',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    );
  },

  clearSlot(
    token: string,
    department: string,
    semester: number,
    dayOfWeek: string,
    hourNumber: number
  ): Promise<{ status: string }> {
    const params = new URLSearchParams({
      department,
      semester: String(semester),
      day_of_week: dayOfWeek,
      hour_number: String(hourNumber),
    });
    return request<{ status: string }>(`/timetable/slots?${params.toString()}`, { method: 'DELETE' }, token);
  },
};
