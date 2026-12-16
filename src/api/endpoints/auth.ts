import { apiClient } from '../client';
import {
  DEMO_TOKEN,
  demoLoginResponse,
  demoMember,
  isDemoToken,
  matchesDemoCredentials,
} from '../demoAuth';
import { clearToken, getToken, setToken } from '../token';
import type { LoginRequest, LoginResponse, Member, MessageResponse } from '../types';

/** POST /api/auth/login — falls back to local demo account when backend is unreachable */
export async function login(body: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
  try {
    const result = await apiClient<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body,
      signal,
    });
    setToken(result.token);
    return result;
  } catch (error) {
    // Frontend-only / GitHub Pages: accept the default demo account when API is down
    if (matchesDemoCredentials(body.email, body.password)) {
      const demo = demoLoginResponse();
      setToken(demo.token);
      return demo;
    }
    throw error;
  }
}

/** POST /api/auth/activate-login — pay ₹499 reactivation fee for a Suspended account */
export async function activateLogin(body: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
  const result = await apiClient<LoginResponse>('/api/auth/activate-login', {
    method: 'POST',
    body,
    signal,
  });
  setToken(result.token);
  return result;
}

/** GET /api/auth/me — returns demo member when using frontend-only session */
export async function getMe(signal?: AbortSignal): Promise<Member & { gates?: import('../types').LoginGate[] }> {
  if (isDemoToken(getToken())) {
    return demoMember;
  }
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

/** POST /api/auth/logout — clears local token */
export async function logout(signal?: AbortSignal): Promise<MessageResponse> {
  if (isDemoToken(getToken())) {
    clearToken();
    return { message: 'Logged out' };
  }

  try {
    return await apiClient<MessageResponse>('/api/auth/logout', {
      method: 'POST',
      signal,
    });
  } finally {
    clearToken();
  }
}

export { DEMO_TOKEN };

/** POST /api/auth/forgot-password — emails a one-hour reset link (same reply whether or not the account exists) */
export async function requestPasswordReset(email: string): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/forgot-password', { method: 'POST', body: { email } });
}

/** POST /api/auth/reset-password — set a new password with the emailed token */
export async function resetPassword(token: string, password: string): Promise<MessageResponse> {
  return apiClient<MessageResponse>('/api/auth/reset-password', { method: 'POST', body: { token, password } });
}
