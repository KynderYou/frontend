import { env } from '../config/env';
import { notifySessionEnded, sessionEndedMessage } from './authEvents';
import { ApiError } from './errors';
import type { RequestOptions } from './types';

/** Full API URL for a path; also used for protected file downloads so they follow the same host rules. */
export function buildUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  const normalized = path.startsWith('/') ? path : `/${path}`;

  // When opened via Cloudflare Tunnel, always hit the public API host.
  if (typeof window !== 'undefined' && window.location.hostname === 'app.kynderyou.com') {
    return `https://api.kynderyou.com${normalized}`;
  }

  return `${env.apiBaseUrl}${normalized}`;
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  const text = await response.text();
  return text.length > 0 ? text : null;
}

/**
 * Shared HTTP client — only place that talks to `fetch`.
 * Endpoint modules should call this; UI should not.
 */
export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', headers, body, signal, timeoutMs = env.apiTimeoutMs } = options;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const response = await fetch(buildUrl(path), {
      method,
      // The session is an HttpOnly cookie set by the API; the page itself never sees it.
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const parsed = await parseBody(response);

    if (!response.ok) {
      const ended = response.status === 401 ? sessionEndedMessage(parsed) : null;
      if (ended) notifySessionEnded(ended);
      throw new ApiError(response.status, response.statusText, parsed);
    }

    return parsed as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(0, 'Aborted', null, 'Request timed out or was cancelled');
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Multipart upload helper — do not set Content-Type (browser adds boundary). */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: { method?: 'POST' | 'PUT' | 'PATCH'; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<T> {
  const { method = 'POST', signal, timeoutMs = env.apiTimeoutMs } = options;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const response = await fetch(buildUrl(path), {
      method,
      // The session is an HttpOnly cookie set by the API; the page itself never sees it.
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
      body: formData,
      signal: controller.signal,
    });

    const parsed = await parseBody(response);

    if (!response.ok) {
      const ended = response.status === 401 ? sessionEndedMessage(parsed) : null;
      if (ended) notifySessionEnded(ended);
      throw new ApiError(response.status, response.statusText, parsed);
    }

    return parsed as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(0, 'Aborted', null, 'Request timed out or was cancelled');
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Authenticated GET that saves the response body as a file in the browser. */
export async function apiDownload(path: string, fallbackName: string): Promise<void> {
  const response = await fetch(buildUrl(path), {
    credentials: 'include',
  });
  if (!response.ok) {
    throw new ApiError(response.status, response.statusText, await parseBody(response));
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
