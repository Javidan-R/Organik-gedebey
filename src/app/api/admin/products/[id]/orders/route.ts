// src/app/api/admin/products/[id]/orders/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError } from '@/lib/auth'
import { db } from '@/lib/db'
import { orderItems, orders, productVariants } from '@/lib/db/schema'
import { eq, desc, and, sql, gte, lt } from 'drizzle-orm'
import { logger } from '@/lib/logger';
import { businessDayRange, isBusinessDate } from '@/lib/commerce/reporting';


export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN'])
 
    const { id } = await params
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50))
    const status = searchParams.get('status')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    if ((dateFrom && !isBusinessDate(dateFrom)) || (dateTo && !isBusinessDate(dateTo))) {
      return NextResponse.json({ error: 'Tarix aralığı düzgün deyil' }, { status: 400 })
    }

    // ✅ Bütün şərtləri bir massivə yığırıq
    const conditions = [eq(orderItems.productId, id)]

    if (status) {
      const value = orders.status.enumValues.find(option => option === status);
      if (!value) return NextResponse.json({ error: 'Filtr dəyəri düzgün deyil' }, { status: 400 });
      conditions.push(eq(orders.status, value));
    }

    if (dateFrom) {
      conditions.push(gte(orders.createdAt, businessDayRange(dateFrom).start))
    }

    if (dateTo) {
      conditions.push(lt(orders.createdAt, businessDayRange(dateTo).end))
    }

    const whereClause = and(...conditions)
    const offset = (page - 1) * limit

    const [formattedRelations, [totalResult]] = await Promise.all([
      db.select({
        productId: orderItems.productId,
        orderId: orderItems.orderId,
        orderNumber: orders.orderNumber,
        orderDate: orders.createdAt,
        quantity: orderItems.qty,
        priceAtPurchase: orderItems.priceAtOrder,
        variantId: orderItems.variantId,
        variantName: productVariants.name,
        customerName: orders.customerName,
        customerEmail: orders.customerEmail,
        orderStatus: orders.status,
      })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .where(whereClause)
        .orderBy(desc(orders.createdAt), desc(orderItems.id))
        .limit(limit)
        .offset(offset),
      db.select({ count: sql<number>`count(*)` })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(whereClause),
    ]);
    const count = Number(totalResult?.count ?? 0);

    return NextResponse.json({
      relations: formattedRelations,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Product orders GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}