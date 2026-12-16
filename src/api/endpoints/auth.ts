import { apiClient } from '../client';
import type { LoginRequest, LoginResponse, Member, MessageResponse } from '../types';

/** POST /api/auth/login — the API sets the HttpOnly session cookie; this tab ends any other session */
export async function login(body: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
  return apiClient<LoginResponse>('/api/auth/login', { method: 'POST', body, signal });
}

/** POST /api/auth/activate-login — pay ₹499 reactivation fee for a Suspended account */
export async function activateLogin(body: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
  return apiClient<LoginResponse>('/api/auth/activate-login', { method: 'POST', body, signal });
}

/** GET /api/auth/me — 401 when the session cookie is missing, ended or replaced */
export async function getMe(signal?: AbortSignal): Promise<Member & { gates?: import('../types').LoginGate[] }> {
  return apiClient<Member & { gates?: import('../types').LoginGate[] }>('/api/auth/me', { signal });
}

/** GET /api/auth/verify-email?token=... */
export async function verifyEmail(token: string, signal?: AbortSignal): Promise<{ message: string; email: string }> {
  const params = new URLSearchParams({ token });
  return apiClient<{ message: string; email: string }>(`/api/auth/verify-email?${params.toString()}`, { signal });
}

/** POST /api/auth/resend-verification */
export async function resendVerification(email: string, signal?: AbortSignal): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/resend-verification', {
    method: 'POST',
    body: { email },
    signal,
  });
}

/** POST /api/auth/logout — ends the session on the server and clears the cookie */
export async function logout(signal?: AbortSignal): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/logout', { method: 'POST', signal });
}


/** POST /api/auth/forgot-password — emails a one-hour reset link (same reply whether or not the account exists) */
export async function requestPasswordReset(email: string): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/forgot-password', { method: 'POST', body: { email } });
}

/** POST /api/auth/reset-password — set a new password with the emailed token */
export async function resetPassword(token: string, password: string): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/reset-password', { method: 'POST', body: { token, password } });
}
