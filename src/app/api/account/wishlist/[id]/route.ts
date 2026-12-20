import { NextRequest, NextResponse } from 'next/server'
import { requireCustomerAuth, AuthError } from '@/lib/auth'
import { db } from '@/lib/db'
import { wishlist, products } from '@/lib/db/schema'
import { eq, and } from 'drizzle-orm'
import { logger } from '@/lib/logger';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireCustomerAuth(request)
    const { id: productId } = await params

    // Check if product exists
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1)

    if (!product) {
      return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 })
    }

    // Add to wishlist
    const [newWishlistItem] = await db
      .insert(wishlist)
      .values({
        userId: user.id,
        productId: productId,
      })
      .returning()

    return NextResponse.json({ wishlistItem: newWishlistItem }, { status: 201 })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Add to wishlist error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireCustomerAuth(request)
    const { id: productId } = await params

    const [deletedItem] = await db
      .delete(wishlist)
      .where(and(eq(wishlist.userId, user.id), eq(wishlist.productId, productId)))
      .returning()

    if (!deletedItem) {
      return NextResponse.json({ error: 'Wishlist elementi tapılmadı' }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Remove from wishlist error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
