import { SignJWT, jwtVerify } from 'jose';
import { getSecret } from './jwt';

const audience = 'password-reset';
export function createPasswordResetToken(user: { id: string; tokenVersion: number }) {
  return new SignJWT({ purpose: audience, tokenVersion: user.tokenVersion })
    .setSubject(user.id).setAudience(audience).setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt().setExpirationTime('15m').sign(getSecret());
}

export async function readPasswordResetToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ['HS256'], audience });
    if (payload.purpose !== audience || typeof payload.sub !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sub) || !Number.isSafeInteger(payload.tokenVersion) || Number(payload.tokenVersion) < 0) return null;
    return { userId: payload.sub, tokenVersion: payload.tokenVersion as number };
  } catch { return null; }
}
