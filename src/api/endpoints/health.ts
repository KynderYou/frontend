import { apiClient } from '../client';
import type { HealthResponse } from '../types';

/** GET /api/health */
export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiClient<HealthResponse>('/api/health', { signal });
}
