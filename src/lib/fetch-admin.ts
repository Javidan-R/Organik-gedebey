// src/lib/fetch-admin.ts
'use client';

import { storefrontSettingsChangedKey } from '@/lib/storefront/palette';
import { announceCatalogChange } from '@/lib/catalog-events';
import { COOKIE_ADMIN } from '@/lib/auth/constants';

type AdminFetchOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  cache?: RequestCache;
};

export async function adminRequest(
  url: string,
  options: AdminFetchOptions = {}
): Promise<Response> {
  const { body, headers = {}, signal, cache } = options;
  const method = (options.method || 'GET').toUpperCase();

  const token = getCookie(COOKIE_ADMIN);
  const writes = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const csrfToken = writes
    ? (getCsrfToken() || await loadCsrfToken()) : null;

  const combinedHeaders: Record<string, string> = {
    ...headers,
  };

  // Əgər FormData deyilsə və Content-Type verilməyibsə JSON təyin et
  if (body !== undefined && body !== null && !Object.keys(combinedHeaders).some(key => key.toLowerCase() === 'content-type') && !(body instanceof FormData) && !(body instanceof Blob)) {
    combinedHeaders['Content-Type'] = 'application/json';
  }

  if (token) {
    combinedHeaders['Authorization'] = `Bearer ${token}`;
  }

  if (writes && csrfToken) {
    combinedHeaders['x-csrf-token'] = csrfToken;
  }

  // DÜZƏLİŞ: Əgər body artıq string-dirsə yenidən JSON.stringify etmə!
  let finalBody: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (typeof body === 'string' || body instanceof FormData || body instanceof Blob) {
      finalBody = body as BodyInit;
    } else {
      finalBody = JSON.stringify(body);
    }
  }

  const res = await fetch(url, {
    method,
    headers: combinedHeaders,
    credentials: 'include',
    body: finalBody,
    signal,
    cache,
  });

  if (res.ok && writes && /\/api\/(?:admin\/)?(?:products|categories|inventory|baskets|settings|finance\/purchases)(?:\/|$)/.test(url)) {
    announceCatalogChange();
  }
  if (res.ok && writes && url.split('?')[0] === '/api/admin/settings') {
    try { localStorage.setItem(storefrontSettingsChangedKey, `${Date.now()}-${Math.random()}`); } catch { /* Storage can be unavailable. */ }
  }
  return res;
}

export class HttpError extends Error {
  constructor(message: string, public readonly status: number, public readonly details?: unknown) {
    super(message);
    this.name = 'HttpError';
  }
}

export async function adminFetch<T = unknown>(url: string, options: AdminFetchOptions = {}): Promise<T> {
  const response = await adminRequest(url, options);
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => undefined);
  if (!response.ok) {
    const message = data?.error || data?.message || `HTTP ${response.status}`;
    throw new HttpError(typeof message === 'string' ? message : JSON.stringify(message), response.status, data?.details);
  }
  if (data === undefined) throw new HttpError('Serverdən gözlənilməz cavab alındı', response.status);
  return data as T;
}

function getCookie(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
    if (match && match[1]) {
      return decodeURIComponent(match[1]);
    }
    return null;
  } catch {
    return null;
  }
}

function getCsrfToken(): string | null {
  try {
    const match = document.cookie.match(
      new RegExp('(?:^|;\\s*)(?:csrf_token|og_csrf|csrf|XSRF-TOKEN)=([^;]*)')
    );
    if (match && match[1]) {
      const signedToken = decodeURIComponent(match[1]);
      const [token] = signedToken.split('.');
      return token || null;
    }
    return null;
  } catch {
    return null;
  }
}
// Share concurrent token requests without retaining tokens across login sessions.
let csrfRequest: Promise<string | null> | undefined;
function loadCsrfToken(): Promise<string | null> {
  if (!csrfRequest) {
    csrfRequest = fetch('/api/admin/csrf', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => response.ok ? (await response.json()).token ?? null : null)
      .catch(() => null)
      .finally(() => { csrfRequest = undefined; });
  }
  return csrfRequest;
}
