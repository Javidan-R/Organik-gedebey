// src/app/api/auth/me/customer/route.ts
// Customer auth me endpoint - fetches current customer user data

import { NextRequest, NextResponse } from 'next/server';
import { verifyCustomerToken, COOKIE_CUSTOMER } from '@/lib/auth/jwt';
import { db } from '@/lib/db';
import { users, addresses } from '@/lib/db/schema';
import { desc, eq } from 'drizzle-orm';
import { customerSession } from '@/lib/auth/contracts';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    const cookie = request.cookies.get(COOKIE_CUSTOMER);
    if (!cookie?.value) {
      if (request.nextUrl.searchParams.get('optional') === '1') {
        return NextResponse.json({ user: null }, { headers: { 'Cache-Control': 'private, no-store' } });
      }
      return NextResponse.json({ error: 'Auth required' }, { status: 401 });
    }

    const payload = await verifyCustomerToken(cookie.value);
    if (!payload) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    // İki sorğu paralel işləyir — Neon soyuq başlanğıcında (pooler
    // bağlantısı ~saniyələrlə açılır) ardıcıl gözləmə request vaxtını
    // ikiqat artırırdı. addresses.userId = users.id = payload.sub.
    const [userRows, userAddresses] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
          role: users.role,
          isActive: users.isActive,
          isBlocked: users.isBlocked,
          tokenVersion: users.tokenVersion,
          avatarUrl: users.avatarUrl,
          isEmailVerified: users.isEmailVerified,
          loyaltyPoints: users.loyaltyPoints,
          totalOrders: users.totalOrders,
          totalSpent: users.totalSpent,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1),
      db
        .select()
        .from(addresses)
        .where(eq(addresses.userId, payload.sub))
        .orderBy(desc(addresses.isDefault), addresses.id),
    ]);
    const userData = userRows[0];

    if (!userData || !userData.isActive || userData.isBlocked || !['CUSTOMER', 'COURIER'].includes(userData.role) || (payload.tokenVersion ?? 0) !== userData.tokenVersion) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        ...customerSession({ ...userData, role: userData.role as 'CUSTOMER' | 'COURIER' }),
        totalSpent: userData.totalSpent,
        addresses: userAddresses,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    logger.error('Customer me GET error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
