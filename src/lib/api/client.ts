/** Browser transport shared by authentication and public queries. No automatic write retries. */
export class RequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly fields: Record<string, string> = {}, public readonly retryAfter?: number) {
    super(message);
    this.name = 'RequestError';
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown };
export async function requestJson<T>(url: string, { body, headers, ...options }: RequestOptions = {}): Promise<T> {
  const requestHeaders = new Headers(headers);
  const rawBody = body instanceof FormData || body instanceof Blob || typeof body === 'string';
  if (body !== undefined && !rawBody && !requestHeaders.has('Content-Type')) requestHeaders.set('Content-Type', 'application/json');
  requestHeaders.set('Accept', 'application/json');
  const response = await fetch(url, {
    credentials: 'same-origin', ...options, headers: requestHeaders,
    body: body === undefined ? undefined : rawBody ? body as BodyInit : JSON.stringify(body),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : typeof data?.message === 'string' ? data.message : `Sorğu uğursuz oldu (${response.status})`;
    throw new RequestError(message, response.status, data?.fields ?? {}, Number(response.headers.get('Retry-After')) || undefined);
  }
  if (data === null) throw new RequestError('Serverdən gözlənilməz cavab alındı', response.status);
  return data as T;
}
