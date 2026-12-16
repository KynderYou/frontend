/** Session lifecycle signals: an API call found the session ended, or another tab signed in / out. */

const SESSION_ENDED = 'midna:session-ended';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('midna-auth') : null;

/** Called by the API client on a 401 whose detail code is session_* (replaced, expired, invalid…). */
export function notifySessionEnded(message: string): void {
  window.dispatchEvent(new CustomEvent(SESSION_ENDED, { detail: message }));
}

export function onSessionEnded(handler: (message: string) => void): () => void {
  const listener = (event: Event) => handler((event as CustomEvent<string>).detail);
  window.addEventListener(SESSION_ENDED, listener);
  return () => window.removeEventListener(SESSION_ENDED, listener);
}

/** Every tab shares the one session cookie, so a sign-in or sign-out here must reload the other tabs. */
export function announceAuthChange(): void {
  channel?.postMessage('changed');
}

export function onAuthChangeElsewhere(handler: () => void): () => void {
  if (!channel) return () => undefined;
  const listener = () => handler();
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}

/** `{detail: {code: "session_replaced", message}}` → message; anything else → null. */
export function sessionEndedMessage(body: unknown): string | null {
  const detail = (body as { detail?: { code?: unknown; message?: unknown } } | null)?.detail;
  if (detail && typeof detail === 'object' && typeof detail.code === 'string' && detail.code.startsWith('session_')) {
    return typeof detail.message === 'string' ? detail.message : 'Please sign in again.';
  }
  return null;
}
