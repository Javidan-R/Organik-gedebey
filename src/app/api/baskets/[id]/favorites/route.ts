// src/app/api/baskets/[id]/favorites/route.ts
// Basket favorites management

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { baskets, basketFavorites } from '@/lib/db/schema'
import { eq, and, sql } from 'drizzle-orm'
import { requireAuth, AuthError } from '@/lib/auth'
import { logger } from '@/lib/logger';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request, ['CUSTOMER', 'ADMIN', 'MANAGER', 'SUPERADMIN'])
    
    // Check if basket exists
    const basket = await db.query.baskets.findFirst({
      where: eq(baskets.id, (await params).id),
    })
 
    if (!basket) {
      return NextResponse.json({ error: 'Səbət tapılmadı' }, { status: 404 })
    }

    const basketId = (await params).id
    const favorited = await db.transaction(async (tx) => {
      const inserted = await tx.insert(basketFavorites).values({
        userId: session.user.id,
        basketId,
      }).onConflictDoNothing().returning({ id: basketFavorites.id })

      if (inserted.length > 0) {
        await tx.update(baskets)
          .set({ favoriteCount: sql`coalesce(${baskets.favoriteCount}, 0) + 1` })
          .where(eq(baskets.id, basketId))
        return true
      }

      // Artıq favorit idi — sil
      await tx.delete(basketFavorites).where(and(
        eq(basketFavorites.userId, session.user.id),
        eq(basketFavorites.basketId, basketId),
      ))
      await tx.update(baskets)
        .set({ favoriteCount: sql`greatest(0, coalesce(${baskets.favoriteCount}, 0) - 1)` })
        .where(eq(baskets.id, basketId))
      return false
    })

    return NextResponse.json({ favorited })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('[baskets/[id]/favorites] error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request, ['CUSTOMER', 'ADMIN', 'MANAGER', 'SUPERADMIN'])
    
    const favorite = await db.query.basketFavorites.findFirst({
      where: and(
        eq(basketFavorites.userId, session.user.id),
        eq(basketFavorites.basketId, (await params).id)
      ),
    })

    return NextResponse.json({ favorited: !!favorite })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('[baskets/[id]/favorites] error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
