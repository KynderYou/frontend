import { apiClient, apiUpload } from '../client';
import type {
  Certification,
  ChangePasswordPayload,
  MemberProfile,
  MessageResponse,
  ProfileUpdatePayload,
} from '../types';

/** GET /api/profile/me — returns demo profile for frontend-only sessions */
export async function getMyProfile(signal?: AbortSignal): Promise<MemberProfile> {
  return apiClient<MemberProfile>('/api/profile/me', { signal });
}

export async function updateMyProfile(body: ProfileUpdatePayload): Promise<MemberProfile> {
  return apiClient<MemberProfile>('/api/profile/me', { method: 'PATCH', body });
}

export async function uploadAvatar(file: Blob, filename = 'avatar.jpg'): Promise<MemberProfile> {
  const formData = new FormData();
  formData.append('file', file, filename);
  return apiUpload<MemberProfile>('/api/profile/avatar', formData);
}

/** The member's own GBP report (PDF or photo, max 10 MB), replacing the one on file. */
export async function uploadMyGbpReport(report: File): Promise<{ registration_report_id: number }> {
  const form = new FormData();
  form.append('report', report, report.name);
  return apiUpload('/api/profile/gbp-report', form, { method: 'POST', timeoutMs: 60_000 });
}

/** Admins: the payment QR their members see in Top up. */
export async function uploadPaymentQr(file: File): Promise<MemberProfile> {
  const form = new FormData();
  form.append('file', file, file.name);
  return apiUpload<MemberProfile>('/api/profile/payment-qr', form);
}

export async function getCertifications(signal?: AbortSignal): Promise<Certification[]> {
  return apiClient<Certification[]>('/api/profile/certifications', { signal });
}

export async function uploadCertification(file: File): Promise<Certification> {
  const formData = new FormData();
  formData.append('file', file);
  return apiUpload<Certification>('/api/profile/certifications', formData);
}

export async function deleteCertification(certId: number): Promise<void> {
  await apiClient<void>(`/api/profile/certifications/${certId}`, { method: 'DELETE' });
}

export async function changePassword(body: ChangePasswordPayload): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/change-password', { method: 'POST', body });
}
