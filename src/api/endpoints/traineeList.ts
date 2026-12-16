import { apiClient } from '../client';
import { isDemoToken } from '../demoAuth';
import { getToken } from '../token';

/** A trainee: below Copper, not a login. Their trainer uploads for them and picks them in Ref by. */
export type ListedTrainee = {
  id: number;
  name: string;
  phone: string;
  status: 'Active' | 'Inactive';
  trainer_id: number;
  trainer: string;
  /** Scans uploaded with this trainee in Ref by (10 to finish training). */
  scans: number;
  /** Their registration report, when they came in through registration. */
  report_id?: number | null;
};

export type TraineeOption = { id: number; name: string; phone: string; trainer: string };

export type TraineeInput = { name: string; phone: string; trainer_id: number; status?: string };

/** GET /api/trainee-list — admins: everyone; a Trainer / Mentor: their own */
export async function getTraineeList(signal?: AbortSignal): Promise<ListedTrainee[]> {
  return apiClient<ListedTrainee[]>('/api/trainee-list', { signal });
}

export async function addListedTrainee(body: TraineeInput): Promise<ListedTrainee[]> {
  return apiClient<ListedTrainee[]>('/api/trainee-list', { method: 'POST', body });
}

export async function updateListedTrainee(id: number, body: TraineeInput): Promise<ListedTrainee[]> {
  return apiClient<ListedTrainee[]>(`/api/trainee-list/${id}`, { method: 'PUT', body });
}

export async function removeListedTrainee(id: number): Promise<ListedTrainee[]> {
  return apiClient<ListedTrainee[]>(`/api/trainee-list/${id}`, { method: 'DELETE' });
}

/** GET /api/trainee-list/options — trainees this uploader may pick in Ref by */
export async function getTraineeOptions(signal?: AbortSignal): Promise<TraineeOption[]> {
  if (isDemoToken(getToken())) return [];
  return apiClient<TraineeOption[]>('/api/trainee-list/options', { signal });
}
