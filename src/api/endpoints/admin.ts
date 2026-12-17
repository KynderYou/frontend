import { apiClient } from '../client';
import type {
  AdminMemberApi,
  AdminMembersStateApi,
  AdminMembershipFieldsPayload,
  AdminMentorsApi,
  AdminMemberUpdatePayload,
  DeleteAdminMemberResultApi,
  UpdateAdminMembershipResultApi,
  UpdateAdminMemberStatusResultApi,
  UpdateAdminVisibilityResultApi,
} from '../types';

/** GET /api/admin/members */
export async function getAdminMembers(signal?: AbortSignal): Promise<AdminMembersStateApi> {
  return apiClient<AdminMembersStateApi>('/api/admin/members', { signal });
}

/** GET /api/admin/mentors — includeAdmins adds Admins (registration approval only). */
export async function getAdminMentors(signal?: AbortSignal, includeAdmins = false): Promise<AdminMentorsApi> {
  return apiClient<AdminMentorsApi>(`/api/admin/mentors${includeAdmins ? '?include_admins=true' : ''}`, { signal });
}

/** PATCH /api/admin/members/{id}/membership */
export async function updateAdminMemberMembership(
  memberId: number,
  payload: AdminMembershipFieldsPayload,
  signal?: AbortSignal,
): Promise<UpdateAdminMembershipResultApi> {
  return apiClient<UpdateAdminMembershipResultApi>(`/api/admin/members/${memberId}/membership`, {
    method: 'PATCH',
    body: payload,
    signal,
  });
}

/** PATCH /api/admin/members/{id}/visibility */
export async function updateAdminMemberVisibility(
  memberId: number,
  payload: AdminMemberUpdatePayload,
  signal?: AbortSignal,
): Promise<UpdateAdminVisibilityResultApi> {
  return apiClient<UpdateAdminVisibilityResultApi>(`/api/admin/members/${memberId}/visibility`, {
    method: 'PATCH',
    body: payload,
    signal,
  });
}

/** PATCH /api/admin/members/{id}/status */
export async function updateAdminMemberStatus(
  memberId: number,
  status: 'Active' | 'Invited' | 'Disabled' | 'Suspended',
  signal?: AbortSignal,
): Promise<UpdateAdminMemberStatusResultApi> {
  return apiClient<UpdateAdminMemberStatusResultApi>(`/api/admin/members/${memberId}/status`, {
    method: 'PATCH',
    body: { status },
    signal,
  });
}

/** POST /api/admin/members/{id}/resend-verification */
export async function resendAdminMemberVerification(
  memberId: number,
  signal?: AbortSignal,
): Promise<{ message: string }> {
  return apiClient<{ message: string }>(`/api/admin/members/${memberId}/resend-verification`, {
    method: 'POST',
    signal,
  });
}

/** DELETE /api/admin/members/{id} */
export async function deleteAdminMember(
  memberId: number,
  signal?: AbortSignal,
): Promise<DeleteAdminMemberResultApi> {
  return apiClient<DeleteAdminMemberResultApi>(`/api/admin/members/${memberId}`, {
    method: 'DELETE',
    signal,
  });
}

/** GET /api/admin/topups/pending */
export async function getPendingTopUps(signal?: AbortSignal) {
  return apiClient<{ requests: import('../notificationTypes').AdminTopUpRequest[] }>(
    '/api/admin/topups/pending',
    { signal },
  );
}

/** GET /api/admin/topups/history — Super Admin: verified, rejected and declined top-ups */
export async function getTopUpHistory(signal?: AbortSignal) {
  return apiClient<{ requests: import('../notificationTypes').AdminTopUpRequest[] }>('/api/admin/topups/history', {
    signal,
  });
}

/** POST /api/admin/topups/{id}/approve */
export async function approveTopUp(entryId: number, signal?: AbortSignal) {
  return apiClient<{ message: string; id: number }>(`/api/admin/topups/${entryId}/approve`, {
    method: 'POST',
    signal,
  });
}

/** POST /api/admin/topups/{id}/decline */
export async function declineTopUp(entryId: number, signal?: AbortSignal) {
  return apiClient<{ message: string; id: number }>(`/api/admin/topups/${entryId}/decline`, {
    method: 'POST',
    signal,
  });
}

export type CreateAccountPayload = {
  name: string;
  email: string;
  phone: string;
  password: string;
  /** Counsellor, Consultant, Smart Life Coach, Expert, Trainer, Mentor, Admin or Super Admin; the subscription follows. */
  role: string;
  mentored_by_id?: number | null;
};

/** POST /api/admin/members — create an account (Mentor and field roles get a verification email) */
export async function createAdminMember(body: CreateAccountPayload): Promise<{ message: string; member: AdminMemberApi }> {
  return apiClient('/api/admin/members', { method: 'POST', body });
}
