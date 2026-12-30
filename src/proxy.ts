import { requireAdminAuth, AuthError } from '@/lib/auth';
import { requirePermissionPage, permissionForAdminPath } from '@/lib/auth/page-permissions';
import { isManagedPermission } from '@/lib/auth/role-policy';
import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyAdminToken, COOKIE_ADMIN } from '@/lib/auth/jwt';
import { logger } from '@/lib/logger';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';

// Security headers for admin routes
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'none';",
};

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'unknown'
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const clientIp = getClientIp(request);

  // Yalnız /admin və /api/admin ilə başlayan yollar
  if (!pathname.startsWith('/admin') && !pathname.startsWith('/api/admin')) {
    return NextResponse.next();
  }

  // Login and authenticated writes share the same browser-origin check.
  if (pathname.startsWith('/api/admin') && !isTrustedMutationOrigin(request)) {
    return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 });
  }
  if (pathname === '/api/admin/login') return NextResponse.next();

  // 2. Login səhifəsinə birbaşa icazə ver (əgər artıq auth varsa dashboard-a yönləndir)
  // A signed token may have been revoked in the database. Login stays reachable;
  // its client redirects only after /api/admin/me validates the current session.
  if (pathname === '/admin/login') return NextResponse.next();

  // 3. Qorunan route yoxlanışı
  const token = request.cookies.get(COOKIE_ADMIN)?.value;

  if (!token) {
    logger.info('[Middleware] No admin cookie', { pathname, ip: clientIp });

    // API sorğusudursa JSON xətası, səhifədirsə login-ə yönləndir
    if (pathname.startsWith('/api/admin')) {
      return NextResponse.json(
        { error: 'Giriş tələb olunur' },
        { status: 401 }
      );
    }

    const loginUrl = new URL('/admin/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const payload = await verifyAdminToken(token);
  if (!payload) {
    logger.warn('[Middleware] Invalid token', { pathname, ip: clientIp });

    if (pathname.startsWith('/api/admin')) {
      const response = NextResponse.json(
        { error: 'Sessiya bitmişdir' },
        { status: 401 }
      );
      response.cookies.delete(COOKIE_ADMIN);
      return response;
    }

    const response = NextResponse.redirect(new URL('/admin/login', request.url));
    response.cookies.delete(COOKIE_ADMIN);
    return response;
  }

  if (pathname.startsWith('/admin/') || pathname === '/admin') {
    try {
      const { user } = await requireAdminAuth(request);
      if (!requirePermissionPage(user.role, pathname)) return NextResponse.redirect(new URL('/admin/forbidden', request.url));
      const permission = user.role === 'COURIER' && pathname.startsWith('/admin/orders') ? 'orders:read:assigned' : permissionForAdminPath(pathname);
      if (permission && isManagedPermission(permission)) await assertManagedPermission(user.role, permission);
    } catch (error) {
      if (error instanceof AuthError && error.status === 401) { const response = NextResponse.redirect(new URL('/admin/login', request.url)); response.cookies.delete(COOKIE_ADMIN); return response; }
      if (error instanceof AuthError && error.status === 403) return NextResponse.redirect(new URL('/admin/forbidden', request.url));
      return new NextResponse('İdarəetmə bağlantısı müvəqqəti əlçatan deyil', { status: 503 });
    }
  }
  // 4. Token valid — security headers əlavə et
  const response = NextResponse.next();

  Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
    response.headers.set(key, value);
  });

  response.headers.set('Cache-Control', 'private, no-store');


  logger.debug('[Middleware] Admin access granted', {
    pathname,
    userId: payload.sub,
    ip: clientIp,
  });

  return response;
}

// Next.js standart matcher konfiqurasiyası
export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};