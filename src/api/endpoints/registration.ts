import { apiClient, apiUpload } from '../client';

export type RegisterRequest = {
  first_name: string;
  last_name: string;
  mobile: string;
  email: string;
  dob: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  qualification: string;
  is_psychologist: boolean;
};

export type Registration = {
  id: number;
  name: string;
  login_email: string;
  mobile: string;
  dob: string | null;
  city: string;
  state: string;
  uid: string;
  email: string;
  address: string;
  qualification: string;
  is_psychologist?: boolean | null;
  /** Their uploaded report: GET /api/admin/registration-reports/{id}. */
  report_id: number | null;
  registered_at: string;
};

export type ApproveRegistrationRequest = {
  /** Counsellor, Consultant, Smart Life Coach, Expert, Trainer, Mentor or Admin; the subscription follows. */
  role: string;
  mentored_by_id?: number | null;
  /** H.O fills in the UID after reading their report. */
  uid?: string | null;
};

/** POST /api/auth/register */
/** Multipart: the details plus their report (PDF or photo), saved in the database. */
export async function registerAccount(body: RegisterRequest, report: File): Promise<{ message: string; login_email: string }> {
  const form = new FormData();
  Object.entries(body).forEach(([key, value]) => form.append(key, String(value)));
  form.append('report', report, report.name);
  return apiUpload('/api/auth/register', form, { method: 'POST', timeoutMs: 60_000 });
}

export function registrationReportPath(id: number): string {
  return `/api/admin/registration-reports/${id}`;
}


/** GET /api/admin/registrations (Super Admin) */
export async function getRegistrations(signal?: AbortSignal): Promise<Registration[]> {
  const out = await apiClient<{ registrations: Registration[] }>('/api/admin/registrations', { signal });
  return out.registrations;
}

export async function approveRegistration(id: number, body: ApproveRegistrationRequest): Promise<Registration[]> {
  const out = await apiClient<{ registrations: Registration[] }>(`/api/admin/registrations/${id}/approve`, {
    method: 'POST',
    body,
  });
  return out.registrations;
}

export async function declineRegistration(id: number): Promise<Registration[]> {
  const out = await apiClient<{ registrations: Registration[] }>(`/api/admin/registrations/${id}/decline`, {
    method: 'POST',
  });
  return out.registrations;
}

/** POST /api/admin/members/{id}/registration-report — attach or replace their report (Associate Master). */
export async function uploadMemberReport(memberId: number, report: File): Promise<{ registration_report_id: number }> {
  const form = new FormData();
  form.append('report', report, report.name);
  return apiUpload(`/api/admin/members/${memberId}/registration-report`, form, { method: 'POST', timeoutMs: 60_000 });
}
