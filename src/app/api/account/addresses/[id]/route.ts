// src/app/api/account/addresses/[id]/route.ts
// User Address Details API
 
import { NextRequest, NextResponse } from 'next/server'
import { requireCustomerAuth, AuthError, invalidateUserCache } from '@/lib/auth'
import { db } from '@/lib/db'
import { addresses, users } from '@/lib/db/schema'
import { eq, and } from 'drizzle-orm'
import { z } from 'zod'
import { logger } from '@/lib/logger';

import { addressPatchSchema } from '@/lib/account/addresses'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user: sessionUser } = await requireCustomerAuth(request);
    const payload = { sub: sessionUser.id };

    const { id } = await params

    const address = await db.query.addresses.findFirst({
      where: and(
        eq(addresses.id, id),
        eq(addresses.userId, payload.sub)
      ),
    })

    if (!address) {
      return NextResponse.json({ error: 'Ünvan tapılmadı' }, { status: 404 })
    }

    return NextResponse.json({ address })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[account/addresses/[id]] GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user: sessionUser } = await requireCustomerAuth(request);
    const payload = { sub: sessionUser.id };

    const { id } = await params
    const body = await request.json()
    const validatedData = addressPatchSchema.parse(body)

    const updatedAddress = await db.transaction(async tx => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, payload.sub)).for('update')
      const existing = await tx.query.addresses.findFirst({ where: and(eq(addresses.id, id), eq(addresses.userId, payload.sub)) })
      if (!existing) return null
      // A missing/foreign ID must never clear the customer's current default.
      if (validatedData.isDefault) await tx.update(addresses).set({ isDefault: false, updatedAt: new Date() }).where(eq(addresses.userId, payload.sub))
      const [updated] = await tx.update(addresses).set({ ...validatedData, updatedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, payload.sub))).returning()
      if (validatedData.isDefault || (existing.isDefault && validatedData.isDefault === false)) await tx.update(users).set({ defaultAddressId: updated.isDefault ? id : null, updatedAt: new Date() }).where(eq(users.id, payload.sub))
      return updated
    })
    if (!updatedAddress) return NextResponse.json({ error: 'Ünvan tapılmadı' }, { status: 404 })
    invalidateUserCache(payload.sub)

    return NextResponse.json({ address: updatedAddress })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[account/addresses/[id]] PATCH error:', error)
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user: sessionUser } = await requireCustomerAuth(request);
    const payload = { sub: sessionUser.id };

    const { id } = await params

    const deletedAddress = await db.transaction(async tx => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, payload.sub)).for('update')
      const [deleted] = await tx.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, payload.sub))).returning()
      if (!deleted) return null
      if (deleted.isDefault) {
        const replacement = await tx.query.addresses.findFirst({ where: eq(addresses.userId, payload.sub) })
        if (replacement) await tx.update(addresses).set({ isDefault: true, updatedAt: new Date() }).where(eq(addresses.id, replacement.id))
        await tx.update(users).set({ defaultAddressId: replacement?.id ?? null, updatedAt: new Date() }).where(eq(users.id, payload.sub))
      }
      return deleted
    })
    if (!deletedAddress) return NextResponse.json({ error: 'Ünvan tapılmadı' }, { status: 404 })
    invalidateUserCache(payload.sub)

    return NextResponse.json({ message: 'Ünvan uğurla silindi' })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[account/addresses/[id]] DELETE error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
