import { apiClient } from '../client';
import type { DashboardData, TopPerformer } from '../types';

/** GET /api/dashboard/me */
export async function getDashboard(signal?: AbortSignal): Promise<DashboardData> {
  return apiClient<DashboardData>('/api/dashboard/me', { signal });
}

/** GET /api/dashboard/top-performers */
export async function getTopPerformers(signal?: AbortSignal): Promise<TopPerformer[]> {
  return apiClient<TopPerformer[]>('/api/dashboard/top-performers', { signal });
}
