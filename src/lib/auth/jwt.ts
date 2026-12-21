import { STAFF_LOGIN_ROLES } from './staff-roles';
// src/lib/auth/jwt.ts
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';

export function getSecret(): Uint8Array {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error('[jwt] NEXTAUTH_SECRET env var is required. Please set NEXTAUTH_SECRET in your environment variables.');
  }
  if (secret.length < 32) {
    throw new Error('[jwt] NEXTAUTH_SECRET must be at least 32 characters long for security.');
  }
  return new TextEncoder().encode(secret);
}
 
export type AdminRole = 'ADMIN' | 'SUPERADMIN' | 'MANAGER' | 'WAREHOUSE_STAFF' | 'SELLER' | 'COURIER';
export type CustomerRole = 'CUSTOMER' | 'COURIER';

export type AdminTokenPayload = JWTPayload & {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  type: 'admin';
  passwordHash?: string;
  tokenVersion?: number;
};

export type CustomerTokenPayload = JWTPayload & {
  sub: string;
  email: string;
  name: string;
  role: CustomerRole;
  type: 'customer';
  passwordHash?: string;
  tokenVersion?: number;
};

export type TokenPayload = AdminTokenPayload | CustomerTokenPayload;

export async function signAdminToken(
  payload: Omit<AdminTokenPayload, 'type' | 'iat' | 'exp'>
): Promise<string> {
  return new SignJWT({ ...payload, type: 'admin' as const })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getSecret());
}

export async function signCustomerToken(
  payload: Omit<CustomerTokenPayload, 'type' | 'iat' | 'exp'>
): Promise<string> {
  return new SignJWT({ ...payload, type: 'customer' as const })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecret());
}

async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ['HS256'] });
    if (payload.type !== 'admin' && payload.type !== 'customer') return null;
    if (typeof payload.sub !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sub)) return null;
    if (typeof payload.email !== 'string' || typeof payload.name !== 'string' || typeof payload.role !== 'string') return null;
    if (typeof payload.exp !== 'number' || typeof payload.iat !== 'number') return null;
    if (payload.tokenVersion !== undefined && (!Number.isSafeInteger(payload.tokenVersion) || Number(payload.tokenVersion) < 0)) return null;
    return payload as TokenPayload;
  } catch {
    return null;
  }
}

export async function verifyAdminToken(token: string): Promise<AdminTokenPayload | null> {
  const payload = await verifyToken(token);
  if (!payload || payload.type !== 'admin') return null;
  const validRoles: AdminRole[] = [...STAFF_LOGIN_ROLES, 'COURIER'];
  if (!validRoles.includes(payload.role)) return null;
  return payload as AdminTokenPayload;
}

export async function verifyCustomerToken(token: string): Promise<CustomerTokenPayload | null> {
  const payload = await verifyToken(token);
  if (!payload || payload.type !== 'customer' || !['CUSTOMER', 'COURIER'].includes(payload.role)) return null;
  return payload as CustomerTokenPayload;
}

export { COOKIE_ADMIN, COOKIE_CUSTOMER } from './constants';