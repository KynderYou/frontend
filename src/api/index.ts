/**
 * Public API surface for the frontend.
 *
 * Usage from UI / features:
 *   import { getHealth, ApiError } from '../api';
 *
 * Switch backends in `backendEnv.ts` via `ACTIVE_BACKEND`.
 * Prefer endpoint helpers over talking to `fetch` directly.
 */
export { fetchAuthenticatedAsset, openAuthenticatedAsset } from './assetUrl';
export { ACTIVE_BACKEND, API_BASE_URL, BACKEND_URLS } from './backendEnv';
export type { BackendEnv } from './backendEnv';
export { ApiError, isApiError } from './errors';
export * from './endpoints';
export { clearToken, getToken, setToken } from './token';
export { DEMO_EMAIL, DEMO_PASSWORD } from './demoAuth';
export type {
  Certification,
  ChangePasswordPayload,
  DashboardData,
  DashboardKpis,
  DashboardNotice,
  HealthResponse,
  HelloResponse,
  HttpMethod,
  LedgerData,
  LedgerEntryRow,
  LoginGate,
  LoginRequest,
  LoginResponse,
  Member,
  RightsMaster,
  RightsMasterInput,
  RightsMasterList,
  StatusMaster,
  StatusMasterInput,
  StatusMasterList,
  MemberNav,
  MemberProfile,
  MessageResponse,
  MlaScan,
  MlaScanUpdatePayload,
  ProfileUpdatePayload,
  ScanFamily,
  RequestOptions,
  TopPerformer,
} from './types';
