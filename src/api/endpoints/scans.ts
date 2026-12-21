import { fetchAuthenticatedAsset } from '../assetUrl';
import { apiClient, apiDownload, apiUpload } from '../client';
import { isApiError } from '../errors';
import type {
  HoScan,
  HoScanActionPayload,
  HoScanEditApi,
  HoScanDetail,
  MlaScan,
  MlaScanUpdatePayload,
  ProcessDraftFinger,
  RecycleBinScan,
  ScanFamily,
} from '../types';

/** GET /api/scans/me */
export async function getMyMlaScans(signal?: AbortSignal): Promise<MlaScan[]> {
  return apiClient<MlaScan[]>('/api/scans/me', { signal });
}

/** GET /api/scans/families — families this uploader has started, newest first */
export async function getMyFamilies(signal?: AbortSignal): Promise<ScanFamily[]> {
  return apiClient<ScanFamily[]>('/api/scans/families', { signal });
}

/** POST /api/scans — multipart zip + consent card + client fields. A family member may skip the consent card. */
export async function createMlaScan(
  file: File,
  consentFile: File | null,
  fields: {
    client_name: string;
    age: string;
    phone: string;
    gender: string;
    client_type: string;
    referred_by: string;
    referrer_id?: number | null;
    mrp: string;
    client_price?: string;
    cw?: boolean;
    hide_price?: boolean;
    scan_code?: string;
    family_id?: number;
  },
): Promise<MlaScan> {
  const formData = new FormData();
  formData.append('file', file);
  if (consentFile) formData.append('consent_file', consentFile);
  if (fields.family_id != null) formData.append('family_id', String(fields.family_id));
  formData.append('client_name', fields.client_name);
  formData.append('age', fields.age);
  formData.append('phone', fields.phone);
  formData.append('gender', fields.gender);
  formData.append('client_type', fields.client_type);
  formData.append('referred_by', fields.referred_by);
  if (fields.referrer_id != null) formData.append('referrer_id', String(fields.referrer_id));
  formData.append('mrp', fields.mrp);
  if (fields.client_price) formData.append('client_price', fields.client_price);
  if (fields.cw) formData.append('cw', 'true');
  if (fields.hide_price) formData.append('hide_price', 'true');
  if (fields.scan_code) {
    formData.append('scan_code', fields.scan_code);
  }
  return apiUpload<MlaScan>('/api/scans', formData);
}

/** PATCH /api/scans/{id} */
export async function updateMlaScan(scanId: number, body: MlaScanUpdatePayload): Promise<MlaScan> {
  return apiClient<MlaScan>(`/api/scans/${scanId}`, { method: 'PATCH', body });
}

/** POST /api/scans/{id}/verify */
export async function verifyMlaScan(scanId: number): Promise<MlaScan> {
  return apiClient<MlaScan>(`/api/scans/${scanId}/verify`, { method: 'POST' });
}

/** POST /api/scans/{id}/export */
export async function exportMlaScan(scanId: number): Promise<MlaScan> {
  return apiClient<MlaScan>(`/api/scans/${scanId}/export`, { method: 'POST' });
}

/** POST /api/scans/{id}/prints-downloaded — unlocks Export */
export async function markPrintsDownloaded(scanId: number): Promise<MlaScan> {
  return apiClient<MlaScan>(`/api/scans/${scanId}/prints-downloaded`, { method: 'POST' });
}

/** DELETE /api/scans/{id} */
export async function deleteMlaScan(scanId: number): Promise<void> {
  await apiClient<void>(`/api/scans/${scanId}`, { method: 'DELETE' });
}

/** Resolve protected image URLs to temporary blob URLs for display. */
export async function resolveMlaScanImages(scan: MlaScan): Promise<MlaScan> {
  const images = await Promise.all(
    scan.images.map(async (image) => ({
      ...image,
      url: await fetchAuthenticatedAsset(image.url),
    })),
  );
  return { ...scan, images };
}

export async function resolveMlaScanListImages(scans: MlaScan[]): Promise<MlaScan[]> {
  return Promise.all(scans.map((scan) => resolveMlaScanImages(scan)));
}

/** GET /api/scans/ho */
export async function getHoScans(signal?: AbortSignal): Promise<HoScan[]> {
  return apiClient<HoScan[]>('/api/scans/ho', { signal });
}

/** GET /api/scans/ho/{id} — includes fingerprint image URLs */
export async function getHoScanDetail(scanId: number, signal?: AbortSignal): Promise<HoScanDetail> {
  return apiClient<HoScanDetail>(`/api/scans/ho/${scanId}`, { signal });
}

/** POST /api/scans/ho/{id}/claim — open a Process scan; it becomes yours (409 when another admin has it). */
export async function claimHoScan(scanId: number, signal?: AbortSignal): Promise<HoScanDetail> {
  return apiClient<HoScanDetail>(`/api/scans/ho/${scanId}/claim`, { method: 'POST', signal });
}

/** PUT /api/scans/ho/{id}/draft — autosave of the Process Scan values typed so far. */
export async function saveHoScanDraft(scanId: number, fingers: ProcessDraftFinger[]): Promise<void> {
  await apiClient<void>(`/api/scans/ho/${scanId}/draft`, { method: 'PUT', body: { fingers } });
}

/** Resolve protected HO scan images to temporary blob URLs for display. */
export async function resolveHoScanImages(detail: HoScanDetail): Promise<HoScanDetail> {
  const scan_images = await Promise.all(
    detail.scan_images.map(async (image) => ({
      ...image,
      url: await fetchAuthenticatedAsset(image.url),
    })),
  );
  return { ...detail, scan_images };
}

/** GET /api/scans/ho/{id}/excel — saves the scan sheet as {scanCode}.xlsx */
export async function downloadHoScanExcel(scanId: number, scanCode: string): Promise<void> {
  await apiDownload(`/api/scans/ho/${scanId}/excel`, `${scanCode}.xlsx`);
}

/** "View data" on Download is a 3-month check of what the Excel sheet fetches. */
export const VIEW_DATA_UNTIL = new Date('2027-03-03T23:59:59');

/** GET /api/scans/ho/{id}/excel/data — the Excel rows as JSON */
export async function getHoScanExcelData(
  scanId: number,
): Promise<{ headers: string[]; rows: (string | number)[][] }> {
  return apiClient(`/api/scans/ho/${scanId}/excel/data`);
}

/** GET /api/scans/ho/recycle-bin — debited scans that still hold fingerprint images (Admin) */
export async function getRecycleBin(signal?: AbortSignal): Promise<RecycleBinScan[]> {
  return apiClient<RecycleBinScan[]>('/api/scans/ho/recycle-bin', { signal });
}

/** GET /api/scans/ho/recycle-bin/{id} — includes fingerprint image URLs */
export async function getRecycleBinScan(scanId: number, signal?: AbortSignal): Promise<HoScanDetail> {
  return apiClient<HoScanDetail>(`/api/scans/ho/recycle-bin/${scanId}`, { signal });
}

/** DELETE /api/scans/ho/recycle-bin/{id}/images — permanently removes the ZIP and fingerprint images */
export async function purgeRecycleBinImages(scanId: number): Promise<void> {
  await apiClient<void>(`/api/scans/ho/recycle-bin/${scanId}/images`, { method: 'DELETE' });
}

/** DELETE /api/scans/ho/recycle-bin — Super Admin purges every scan's ZIP and fingerprint images */
export async function emptyRecycleBin(): Promise<{ purged: number }> {
  return apiClient<{ purged: number }>('/api/scans/ho/recycle-bin', { method: 'DELETE' });
}

/** POST /api/scans/ho/{id}/report — attach the report PDF (Admin) */
export async function uploadHoScanReport(scanId: number, file: File): Promise<HoScan> {
  const formData = new FormData();
  formData.append('file', file);
  return apiUpload<HoScan>(`/api/scans/ho/${scanId}/report`, formData, { timeoutMs: 120000 });
}

/** POST /api/scans/ho/{id}/action */
export async function getHoScanEdit(scanId: number): Promise<HoScanEditApi> {
  return apiClient<HoScanEditApi>(`/api/scans/ho/${scanId}/edit`);
}

export async function hoScanAction(scanId: number, body: HoScanActionPayload): Promise<HoScan | null> {
  try {
    return await apiClient<HoScan>(`/api/scans/ho/${scanId}/action`, { method: 'POST', body });
  } catch (error) {
    if (body.action === 'delete' && isApiError(error) && error.status === 404) {
      return null;
    }
    throw error;
  }
}
