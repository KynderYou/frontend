import { apiClient } from '../client';
import type { ReportRecordApi } from '../types';

/** GET /api/reports/me */
export async function getMyReports(signal?: AbortSignal): Promise<ReportRecordApi[]> {
  return apiClient<ReportRecordApi[]>('/api/reports/me', { signal });
}

/** POST /api/reports/{id}/download — authorize wallet + ready status */
export async function authorizeReportDownload(
  scanId: number,
): Promise<{ allowed: boolean; mode: string }> {
  return apiClient<{ allowed: boolean; mode: string }>(`/api/reports/${scanId}/download`, {
    method: 'POST',
  });
}

/** POST /api/reports/{id}/upgrade */
export async function upgradeReport(scanId: number, targetPlan: string): Promise<ReportRecordApi> {
  return apiClient<ReportRecordApi>(`/api/reports/${scanId}/upgrade`, {
    method: 'POST',
    body: { target_plan: targetPlan },
  });
}

/** PUT /api/reports/{id}/phone — X reports need the client's mobile number before download */
export async function setReportClientPhone(scanId: number, phone: string): Promise<ReportRecordApi> {
  return apiClient<ReportRecordApi>(`/api/reports/${scanId}/phone`, { method: 'PUT', body: { phone } });
}

/** POST /api/reports/{id}/exempt — skip the X-report upgrade with a 5% non-compliance wallet debit */
export async function exemptReport(scanId: number): Promise<ReportRecordApi> {
  return apiClient<ReportRecordApi>(`/api/reports/${scanId}/exempt`, { method: 'POST' });
}

/** DELETE /api/reports/{id} */
export async function deleteReport(scanId: number): Promise<{ message: string }> {
  return apiClient<{ message: string }>(`/api/reports/${scanId}`, { method: 'DELETE' });
}
