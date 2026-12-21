import { z } from 'zod';
import { handleStockAdjustment } from '@/lib/services/inventoryAdjustment';
// src/app/api/admin/products/[id]/inventory/route.ts
// Product Inventory Status API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError } from '@/lib/auth'
import { db } from '@/lib/db'
import { productVariants, inventoryLogs, products } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'
import { logger } from '@/lib/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SUPERADMIN'])

    const { id } = await params
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Məhsul ID-si düzgün deyil' }, { status: 400 });

    const product = await db.query.products.findFirst({
      where: eq(products.id, id),
      with: {
        variants: {
          orderBy: [desc(productVariants.createdAt)],
        },
      },
    })

    if (!product) {
      return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 })
    }

    const totalStock = product.variants?.reduce((sum, v) => sum + (v.stock || 0), 0) || 0
    const needsRestock = totalStock < (product.minStock ?? 10)

    const variants = product.variants?.map((variant) => {
      const stock = variant.stock || 0
      const minStock = variant.minStock ?? product.minStock ?? 10
      let status: 'in_stock' | 'low_stock' | 'out_of_stock'

      if (stock === 0) {
        status = 'out_of_stock'
      } else if (stock < minStock) {
        status = 'low_stock'
      } else {
        status = 'in_stock'
      }

      return {
        variantId: variant.id,
        variantName: variant.name,
        sku: variant.sku,
        stock,
        minStock,
        status,
        batchDate: variant.batchDate,
        expiryDate: variant.expiryDate,
      }
    }) || []

    const overallStatus: 'in_stock' | 'low_stock' | 'out_of_stock' =
      totalStock === 0 ? 'out_of_stock' : needsRestock ? 'low_stock' : 'in_stock'

    const inventoryStatus = {
      productId: id,
      productName: product.name,
      variants,
      overallStatus,
      totalStock,
      needsRestock,
    }

    const recentMovements = request.nextUrl.searchParams.get('history') === '1'
      ? await db.select({
          id: inventoryLogs.id, type: inventoryLogs.type, delta: inventoryLogs.qtyChange,
          stock: inventoryLogs.qtyAfter, date: inventoryLogs.createdAt, unit: inventoryLogs.unit,
        }).from(inventoryLogs).where(eq(inventoryLogs.productId, id))
        .orderBy(desc(inventoryLogs.createdAt), desc(inventoryLogs.id)).limit(5)
      : undefined;
    return NextResponse.json({ inventoryStatus, recentMovements }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Product inventory GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handleStockAdjustment(request, { productId: (await params).id });
}
