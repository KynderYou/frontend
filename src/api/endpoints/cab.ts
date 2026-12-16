import { apiClient, apiUpload } from '../client';
import type { CasStateApi } from '../types';

/** POST /api/cab/scans/{code}/request — MLA sends a recorded voice note asking their mentor for CAS inputs (once per scan) */
export async function requestCabInputs(
  scanCode: string,
  audio: Blob,
  filename: string,
  seconds?: number,
): Promise<{ scan_code: string; requested_at: string }> {
  const form = new FormData();
  form.append('audio', audio, filename);
  if (seconds != null) form.append('duration_sec', String(seconds));
  return apiUpload(`/api/cab/scans/${encodeURIComponent(scanCode)}/request`, form, { method: 'POST' });
}

/** GET /api/cab/cas — open CAS requests (mentor: their mentees'; admin: all; mentee: own) */
export async function getCasRequests(signal?: AbortSignal): Promise<CasStateApi> {
  return apiClient<CasStateApi>('/api/cab/cas', { signal });
}

/** POST /api/cab/cas/{scanId}/debit — mentor debits head office; the row then leaves the CAS page */
export async function debitCas(scanId: number): Promise<CasStateApi> {
  return apiClient<CasStateApi>(`/api/cab/cas/${scanId}/debit`, { method: 'POST' });
}

/** POST /api/cab/cas/{scanId}/reply — the mentor's voice note back to the mentee (up to 10 minutes) */
export async function replyCas(scanId: number, audio: Blob, filename: string, seconds: number): Promise<CasStateApi> {
  const form = new FormData();
  form.append('audio', audio, filename);
  form.append('duration_sec', String(seconds));
  return apiUpload(`/api/cab/cas/${scanId}/reply`, form, { method: 'POST' });
}
