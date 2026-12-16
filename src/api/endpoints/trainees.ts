import { apiClient } from '../client';
import type { TraineeScanApi, TraineesStateApi } from '../types';

/** GET /api/trainees/state — pass scope=mine for mentor Trainee List */
export async function getTraineesState(
  signal?: AbortSignal,
  scope?: 'mine',
): Promise<TraineesStateApi> {
  const query = scope === 'mine' ? '?scope=mine' : '';
  return apiClient<TraineesStateApi>(`/api/trainees/state${query}`, { signal });
}

/** GET /api/trainees/{id}/scans */
export async function getTraineeScans(traineeId: number, signal?: AbortSignal): Promise<TraineeScanApi[]> {
  return apiClient<TraineeScanApi[]>(`/api/trainees/${traineeId}/scans`, { signal });
}
