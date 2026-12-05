import type {
  AdminCreateFacultyPayload,
  AdminCreateStudentPayload,
  AdminOverview,
  AuthResponse,
  ParentPortalPreview,
  UserSummary,
} from '../types/auth';

const API_BASE = '/api/v1';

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

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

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

  logout(token: string): Promise<{ status: string }> {
    return request<{ status: string }>('/auth/logout', { method: 'POST' }, token);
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
