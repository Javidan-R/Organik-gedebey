/** Shared session shape returned by login, signup and /me. Never includes secrets. */
export type CustomerSessionUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: 'CUSTOMER' | 'COURIER';
  avatarUrl?: string | null;
  isEmailVerified?: boolean | null;
  loyaltyPoints?: number | null;
  totalOrders?: number | null;
};

export function customerSession(user: CustomerSessionUser) {
  return {
    id: user.id, email: user.email,
    firstName: user.firstName, lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`.trim(),
    type: 'customer' as const, role: user.role,
    phone: user.phone ?? null, avatarUrl: user.avatarUrl ?? null,
    isEmailVerified: user.isEmailVerified ?? false,
    loyaltyPoints: user.loyaltyPoints ?? 0, totalOrders: user.totalOrders ?? 0,
  };
}

/** Reject external, encoded and backslash-based redirects. */
export function safeReturnPath(value: string | null | undefined, fallback = '/account', admin = false): string {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020]/.test(value)) return fallback;
  try {
    const url = new URL(value, 'https://local.invalid');
    let pathname = url.pathname;
    for (let depth = 0; depth < 4; depth++) {
      const decoded = decodeURIComponent(pathname);
      if (decoded === pathname) break;
      pathname = decoded;
    }
    if (/%[0-9a-f]{2}/i.test(pathname) || pathname.startsWith('//') || /[\\?#\u0000-\u0020]/.test(pathname)) return fallback;
    const canonical = new URL(pathname, 'https://local.invalid');
    if (canonical.origin !== 'https://local.invalid') return fallback;
    pathname = canonical.pathname;
    if (admin && (!/^\/admin(?:\/|$)/.test(pathname) || /^\/admin\/login(?:\/|$)/.test(pathname))) return fallback;
    if (!admin && /^\/(login|signup|forgot-password|reset-password|api|admin)(\/|$)/.test(pathname)) return fallback;
    return pathname + url.search + url.hash;
  } catch { return fallback; }
}
