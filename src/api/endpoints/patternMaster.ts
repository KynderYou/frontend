import { apiClient } from '../client';
import type { PatternScore } from '../types';

/** GET /api/pattern-master — admins */
export async function getPatternMaster(signal?: AbortSignal): Promise<PatternScore[]> {
  return apiClient<PatternScore[]>('/api/pattern-master', { signal });
}

/** PUT /api/pattern-master/{sub} — Super Admin; null clears a value. */
export async function updatePatternScore(
  subPattern: string,
  body: { fpars: number | null; result: number | null },
): Promise<PatternScore> {
  return apiClient<PatternScore>(`/api/pattern-master/${encodeURIComponent(subPattern)}`, { method: 'PUT', body });
}
