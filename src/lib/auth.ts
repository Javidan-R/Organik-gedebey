import { ROLE_LEVELS, STAFF_LOGIN_ROLES, canManageAccount } from './auth/staff-roles';
// src/lib/auth.ts
import { logger } from '@/lib/logger';
import { NextRequest } from 'next/server';
import {
  verifyAdminToken,
  verifyCustomerToken,
  COOKIE_ADMIN,
  COOKIE_CUSTOMER,
  type AdminRole,
} from '@/lib/auth/jwt';
import { AuthError } from '@/lib/auth/server';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
import { withDbRetry } from '@/lib/db/retry';

export type SessionUser = {
  id: string;
  email: string;
  role: string;
  name: string;
  type: 'admin' | 'customer';
  tokenVersion?: number;
};

const ADMIN_ROLES: AdminRole[] = [...STAFF_LOGIN_ROLES];
const CUSTOMER_ROLES = ['CUSTOMER', 'COURIER'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(id: string): boolean {
  return UUID_RE.test(id);
}

export const DEV_ADMIN_SUB = '00000000-0000-0000-0000-000000000001';

// ─── İstifadəçi Keşi ──────────────────────────────────────────────────
const USER_CACHE_TTL_MS = 10_000;
const USER_CACHE_MAX_ENTRIES = 5000;

type CachedUser = { user: SessionUser; expiresAt: number };
const userCache = new Map<string, CachedUser>();
const pendingUserReads = new Map<string, Promise<SessionUser | null>>();

function getCachedUser(key: string): SessionUser | null {
  const hit = userCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    userCache.delete(key);
    return null;
  }
  return hit.user;
}

function setCachedUser(key: string, user: SessionUser): void {
  if (userCache.size >= USER_CACHE_MAX_ENTRIES) userCache.clear();
  userCache.set(key, { user, expiresAt: Date.now() + USER_CACHE_TTL_MS });
}

export function invalidateUserCache(userId: string): void {
  userCache.delete(`admin:${userId}`);
  userCache.delete(`customer:${userId}`);
  pendingUserReads.delete(`admin:${userId}`);
  pendingUserReads.delete(`customer:${userId}`);
}

class AuthUnavailableError extends Error {
  constructor() {
    super('Autentifikasiya xidməti müvəqqəti əlçatmazdır');
    this.name = 'AuthUnavailableError';
  }
}

type UserRow = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  isActive: boolean | null;
  isBlocked: boolean | null;
  passwordHash: string;
  tokenVersion: number;
};

async function getUserRowById(userId: string): Promise<UserRow | null> {
  try {
    const { db } = await import('@/lib/db');
    const { users } = await import('@/lib/db/schema');
    const { eq } = await import('drizzle-orm');

    const result = await withDbRetry(() => db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        isActive: users.isActive,
        isBlocked: users.isBlocked,
        passwordHash: users.passwordHash,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1), { retries: 1, baseDelayMs: 200, maxDelayMs: 500 });

    return (result[0] as UserRow | undefined) || null;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    logger.error('[auth] Failed to get user row:', { code: cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined, message: cause instanceof Error ? cause.message : error instanceof Error ? error.name : 'Unknown error' });
    throw new AuthUnavailableError();
  }
}

async function resolveUserFromDb(
  userId: string,
  type: 'admin' | 'customer',
  fresh = false
): Promise<SessionUser | null> {
  if (!isUuid(userId)) return null;

  const cacheKey = `${type}:${userId}`;
  const cached = getCachedUser(cacheKey);
  if (cached && !fresh) return cached;

  if (!fresh) {
    const pending = pendingUserReads.get(cacheKey);
    if (pending) return pending;
  }
  const read = async (): Promise<SessionUser | null> => {
    const row = await getUserRowById(userId);
    if (!row || row.isBlocked === true || row.isActive === false) return null;
    if (type === 'admin' && !ADMIN_ROLES.includes(row.role as AdminRole)) return null;
    if (type === 'customer' && !CUSTOMER_ROLES.includes(row.role)) return null;
    return {
      id: row.id, email: row.email, role: row.role,
      name: [row.firstName, row.lastName].filter(Boolean).join(' ').trim() || row.email,
      type, tokenVersion: row.tokenVersion,
    };
  };
  if (fresh) {
    // Mutation authorization always reads the current database state.
    invalidateUserCache(userId);
    return read();
  }
  const pending = read();
  pendingUserReads.set(cacheKey, pending);
  try {
    const user = await pending;
    if (pendingUserReads.get(cacheKey) === pending && user) setCachedUser(cacheKey, user);
    return user;
  } finally {
    if (pendingUserReads.get(cacheKey) === pending) pendingUserReads.delete(cacheKey);
  }
}

async function validateTokenUser(
  payload: { sub: string; email: string; role: string; name: string; passwordHash?: string; tokenVersion?: number },
  type: 'admin' | 'customer',
  fresh = false
): Promise<SessionUser | null> {
  if (!isUuid(payload.sub)) return null;

  const user = await resolveUserFromDb(payload.sub, type, fresh);
  if (!user || (payload.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) return null;

  // Əgər token daxilində passwordHash varsa, yalnız o zaman yoxlanılır
  if (payload.passwordHash) {
    const row = await getUserRowById(payload.sub);
    if (!row || !row.passwordHash || row.passwordHash !== payload.passwordHash) {
      return null;
    }
  }

  return user;
}

export const ROLE_LEVEL = ROLE_LEVELS;

export function getRoleLevel(role: string): number {
  return ROLE_LEVEL[role] ?? 0;
}

export function canActOnRole(actorRole: string, targetRole: string): boolean {
  return canManageAccount(actorRole, targetRole);
}

function rethrowAsAuthError(error: unknown): never {
  if (error instanceof AuthUnavailableError) {
    throw new AuthError(error.message, 503);
  }
  throw error;
}

function assertTrustedMutation(request: NextRequest): void {
  if (!isTrustedMutationOrigin(request)) throw new AuthError('Sorğunun mənbəyi etibarsızdır', 403);
}
function isMutation(request: NextRequest): boolean {
  return !['GET', 'HEAD', 'OPTIONS'].includes(request.method ?? 'GET');
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: string[]
): Promise<{ user: SessionUser }> {
  assertTrustedMutation(req);
  try {
    const adminToken = req.cookies.get(COOKIE_ADMIN)?.value;
    if (adminToken) {
      const payload = await verifyAdminToken(adminToken);
      if (payload) {
        const user = await validateTokenUser(payload, 'admin', isMutation(req));
        if (!user) {
          throw new AuthError('Sessiya etibarsızdır. Yenidən giriş edin.', 401);
        }
        if (allowedRoles && !allowedRoles.includes(user.role)) {
          throw new AuthError('Bu əməliyyat üçün icazəniz yoxdur', 403);
        }
        return { user };
      }
    }

    const customerToken = req.cookies.get(COOKIE_CUSTOMER)?.value;
    if (customerToken) {
      const payload = await verifyCustomerToken(customerToken);
      if (payload) {
        const user = await validateTokenUser(payload, 'customer', isMutation(req));
        if (!user) {
          throw new AuthError('Sessiya etibarsızdır. Yenidən giriş edin.', 401);
        }
        if (allowedRoles && !allowedRoles.includes(user.role)) {
          throw new AuthError('Bu əməliyyat üçün icazəniz yoxdur', 403);
        }
        return { user };
      }
    }

    throw new AuthError('Giriş tələb olunur', 401);
  } catch (error) {
    if (error instanceof AuthError) throw error;
    return rethrowAsAuthError(error);
  }
}

export async function requireAdminAuth(
  req: NextRequest,
  allowedRoles?: string[]
): Promise<{ user: SessionUser }> {
  assertTrustedMutation(req);
  try {
    const adminToken = req.cookies.get(COOKIE_ADMIN)?.value;
    if (!adminToken) throw new AuthError('Admin girişi tələb olunur', 401);

    const payload = await verifyAdminToken(adminToken);
    if (!payload) throw new AuthError('Sessiya bitmişdir. Yenidən giriş edin.', 401);

    const user = await validateTokenUser(payload, 'admin', isMutation(req));
    if (!user) throw new AuthError('Sessiya etibarsızdır. Yenidən giriş edin.', 401);

    if (allowedRoles && !allowedRoles.includes(user.role)) {
      throw new AuthError('Bu əməliyyat üçün icazəniz yoxdur', 403);
    }

    return { user };
  } catch (error) {
    if (error instanceof AuthError) throw error;
    return rethrowAsAuthError(error);
  }
}

export async function optionalAuth(
  req: NextRequest
): Promise<{ user: SessionUser | null }> {
  assertTrustedMutation(req);
  try {
    const adminToken = req.cookies.get(COOKIE_ADMIN)?.value;
    if (adminToken) {
      const payload = await verifyAdminToken(adminToken);
      if (payload) {
        const user = await validateTokenUser(payload, 'admin', isMutation(req));
        if (user) return { user };
      }
    }

    const customerToken = req.cookies.get(COOKIE_CUSTOMER)?.value;
    if (customerToken) {
      const payload = await verifyCustomerToken(customerToken);
      if (payload) {
        const user = await validateTokenUser(payload, 'customer', isMutation(req));
        if (user) return { user };
      }
    }

    return { user: null };
  } catch {
    return { user: null };
  }
}

export async function getServerSession() {
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();

    const adminToken = cookieStore.get(COOKIE_ADMIN)?.value;
    if (adminToken) {
      const payload = await verifyAdminToken(adminToken);
      if (payload) {
        const user = await validateTokenUser(payload, 'admin');
        if (user) return { user };
      }
    }

    const customerToken = cookieStore.get(COOKIE_CUSTOMER)?.value;
    if (customerToken) {
      const payload = await verifyCustomerToken(customerToken);
      if (payload) {
        const user = await validateTokenUser(payload, 'customer');
        if (user) return { user };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export { AuthError } from '@/lib/auth/server';
export async function requireCustomerAuth(request: NextRequest): Promise<{ user: SessionUser }> {
  assertTrustedMutation(request);
  try {
    const token = request.cookies.get(COOKIE_CUSTOMER)?.value;
    const payload = token ? await verifyCustomerToken(token) : null;
    if (!payload) throw new AuthError('Hesabınıza daxil olun', 401);
    const user = await validateTokenUser(payload, 'customer', isMutation(request));
    if (!user) throw new AuthError('Sessiya etibarsızdır', 401);
    return { user };
  } catch (error) {
    if (error instanceof AuthError) throw error;
    return rethrowAsAuthError(error);
  }
}
