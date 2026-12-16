import { apiClient } from '../client';
import type { MisNetworkStateApi, MisScansPageApi } from '../types';

/** GET /api/mis/network */
export async function getMisNetwork(year: number, signal?: AbortSignal): Promise<MisNetworkStateApi> {
  return apiClient<MisNetworkStateApi>(`/api/mis/network?year=${year}`, { signal });
}

type MisScansQuery = {
  year?: number;
  page?: number;
  pageSize?: number;
  mlaId?: number;
  month?: number;
  q?: string;
  /** Only scans whose images were deleted from the recycle bin (Scan Archive). */
  archived?: boolean;
};

/** GET /api/mis/scans */
export async function getMisScans(query: MisScansQuery = {}, signal?: AbortSignal): Promise<MisScansPageApi> {
  const params = new URLSearchParams();
  params.set('year', String(query.year ?? 2026));
  params.set('page', String(query.page ?? 1));
  params.set('page_size', String(query.pageSize ?? 12));
  if (query.mlaId !== undefined) params.set('mla_id', String(query.mlaId));
  if (query.month !== undefined) params.set('month', String(query.month));
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.archived) params.set('archived', 'true');
  return apiClient<MisScansPageApi>(`/api/mis/scans?${params.toString()}`, { signal });
}
