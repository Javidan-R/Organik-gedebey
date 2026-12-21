import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { addresses, users } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

/** Explicit projection: never exports credentials, roles, internal notes or tokens. */
export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  try {
    const { user } = await requireCustomerAuth(request);
    if (!checkRateLimit('account:export', getClientIp(request), 5, 60_000).allowed) return NextResponse.json({ error: 'Bir qədər sonra yenidən cəhd edin.' }, { status: 429, headers });
    const [[profile], savedAddresses] = await Promise.all([
      db.select({ firstName: users.firstName, lastName: users.lastName, email: users.email, phone: users.phone, createdAt: users.createdAt }).from(users).where(eq(users.id, user.id)).limit(1),
      db.select({ label: addresses.label, fullName: addresses.fullName, phone: addresses.phone, city: addresses.city, district: addresses.district, street: addresses.street, building: addresses.building, apartment: addresses.apartment, isDefault: addresses.isDefault }).from(addresses).where(eq(addresses.userId, user.id)).limit(501),
    ]);
    if (!profile) throw new AuthError('Hesab tapılmadı', 401);
    const exportedAt = new Date().toISOString();
    return NextResponse.json({ schemaVersion: 1, exportedAt, profile, addresses: savedAddresses.slice(0, 500), addressesTruncated: savedAddresses.length > 500 }, { headers: { ...headers, 'Content-Disposition': `attachment; filename="yaylaq-profile-${exportedAt.slice(0, 10)}.json"` } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    return NextResponse.json({ error: 'Profil faylı hazırlanmadı. Yenidən cəhd edin.' }, { status: 503, headers });
  }
}
