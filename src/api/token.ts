export const TOKEN_STORAGE_KEY = 'midna_auth_token';
const TOKEN_KEY = TOKEN_STORAGE_KEY;

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}
