import { NextRequest, NextResponse } from 'next/server';
import { and, desc, ilike, inArray, isNotNull, or } from 'drizzle-orm';
import { AuthError, requireAuth } from '@/lib/auth';
import { WHATSAPP_STAFF_ROLES } from '@/lib/auth/staff-roles';
import { db } from '@/lib/db';
import { orderOverviewColumns } from '@/lib/db/order-overview';
import { orderItems, orders } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, [...WHATSAPP_STAFF_ROLES]);
    const { searchParams } = new URL(request.url);
    const { page, limit } = parsePaginationParams(searchParams);
    const search = searchParams.get('search')?.trim().slice(0, 80);
    const pattern = search ? `%${search.replace(/[\\%_]/g, '\\$&')}%` : undefined;

    const rows = await db.select({
      ...orderOverviewColumns,
      customerName: orders.customerName,
      customerPhone: orders.customerPhone,
      customerNotes: orders.customerNotes,
      whatsappHandoffAt: orders.whatsappHandoffAt,
    }).from(orders).where(and(
      isNotNull(orders.whatsappHandoffAt),
      pattern ? or(ilike(orders.orderNumber, pattern), ilike(orders.customerName, pattern), ilike(orders.customerPhone, pattern)) : undefined,
    )).orderBy(desc(orders.whatsappHandoffAt), desc(orders.id)).limit(limit + 1).offset((page - 1) * limit);

    const ordersOnPage = rows.slice(0, limit);
    const items = ordersOnPage.length ? await db.select({
      id: orderItems.id,
      orderId: orderItems.orderId,
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      qty: orderItems.qty,
      priceAtOrder: orderItems.priceAtOrder,
      subtotal: orderItems.subtotal,
    }).from(orderItems).where(inArray(orderItems.orderId, ordersOnPage.map(order => order.id)))
      .orderBy(orderItems.createdAt, orderItems.id) : [];
    const itemsByOrder = new Map<string, typeof items>();
    for (const item of items) {
      const group = itemsByOrder.get(item.orderId);
      if (group) group.push(item);
      else itemsByOrder.set(item.orderId, [item]);
    }

    return NextResponse.json({
      orders: ordersOnPage.map(order => ({ ...order, items: itemsByOrder.get(order.id) ?? [] })),
      hasMore: rows.length > limit,
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('WhatsApp orders GET error', { error });
    return NextResponse.json({ error: 'WhatsApp sifarişləri yüklənmədi' }, { status: 503, headers });
  }
}
