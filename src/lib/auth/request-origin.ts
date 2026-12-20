/** Cookie-authenticated writes accept only this site's browser origin. */
export function isTrustedMutationOrigin(request: {
  url: string;
  method?: string;
  headers: { get(name: string): string | null };
}): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes((request.method ?? 'GET').toUpperCase())) return true;
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  // Non-browser clients do not have an Origin. They still need an authenticated cookie.
  if (!origin) return true;
  try {
    const target = new URL(request.url);
    const expected = new Set([target.origin]);
    // Next's development server may normalize a loopback request to localhost.
    // Aliases are local-only and must retain the exact protocol and port.
    const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];
    if (process.env.NODE_ENV === 'development' && loopbackHosts.includes(target.hostname)) {
      for (const hostname of loopbackHosts) {
        const alias = new URL(target.origin);
        alias.hostname = hostname;
        expected.add(alias.origin);
      }
    }
    for (const configured of [process.env.NEXTAUTH_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_URL]) {
      if (!configured) continue;
      try { expected.add(new URL(configured).origin); } catch { /* Ignore an invalid configured alias. */ }
    }
    return expected.has(origin) && new URL(origin).origin === origin;
  } catch { return false; }
}
