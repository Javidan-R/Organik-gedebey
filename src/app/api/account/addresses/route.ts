// src/app/api/account/addresses/route.ts
// İstifadəçinin ünvanları
 
import { NextRequest, NextResponse } from 'next/server'
import { requireCustomerAuth, AuthError, invalidateUserCache } from '@/lib/auth'
import { db } from '@/lib/db'
import { addresses, users, orders } from '@/lib/db/schema'
import { and, desc, eq, isNull, notInArray } from 'drizzle-orm'
import { PICKUP_ADDRESS_MARKERS } from '@/lib/commerce/order-view'
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { addressSchema } from '@/lib/account/addresses'
import { z } from 'zod'

export async function GET(req: NextRequest) {
  try {
    const { user: sessionUser } = await requireCustomerAuth(req);
    const payload = { sub: sessionUser.id };

    const userAddresses = await db.query.addresses.findMany({
      where: eq(addresses.userId, payload.sub),
      orderBy: [desc(addresses.isDefault), desc(addresses.updatedAt)],
    })

    const lastDelivery = userAddresses.length ? null : await db.query.orders.findFirst({
      where: and(eq(orders.userId, payload.sub), isNull(orders.pickupDate), isNull(orders.pickupSlotId),
        notInArray(orders.deliveryAddressText, [...PICKUP_ADDRESS_MARKERS])),
      columns: { deliveryAddressText: true },
      orderBy: [desc(orders.createdAt)],
    });
    return NextResponse.json({ addresses: userAddresses, lastDeliveryAddress: lastDelivery?.deliveryAddressText ?? null }, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0].message }, { status: 400 })
    logger.error('[account/addresses] error:', { error })
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const { allowed, retryAfterSec } = checkRateLimit('account:addresses', ip, 20, 60 * 1000)
  if (!allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayda cəhd. 1 dəqiqə sonra yenidən cəhd edin.',
      retryAfterSec
    )
    return NextResponse.json(body, { status, headers })
  }

  try {
    const { user: sessionUser } = await requireCustomerAuth(req);
    const payload = { sub: sessionUser.id };

    const data = addressSchema.parse(await req.json())
    const newAddress = await db.transaction(async tx => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, payload.sub)).for('update')
      const existing = await tx.query.addresses.findFirst({ where: eq(addresses.userId, payload.sub) })
      const isDefault = data.isDefault || !existing
      if (isDefault) await tx.update(addresses).set({ isDefault: false, updatedAt: new Date() }).where(eq(addresses.userId, payload.sub))
      const [created] = await tx.insert(addresses).values({ ...data, isDefault, userId: payload.sub }).returning()
      if (isDefault) await tx.update(users).set({ defaultAddressId: created.id, updatedAt: new Date() }).where(eq(users.id, payload.sub))
      return created
    })
    invalidateUserCache(payload.sub)

    return NextResponse.json({ address: newAddress }, { status: 201 })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0].message }, { status: 400 })
    logger.error('[account/addresses] error:', { error })
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
