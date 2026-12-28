// src/app/api/admin/orders/export/route.ts
// Admin orders export (CSV/JSON) — respects the same filters as GET /api/orders.

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { and, desc, eq, gte, ilike, inArray, isNotNull, isNull, like, lt, notInArray, notLike, or, type SQL } from 'drizzle-orm';
import { fromDisplayStatus } from '@/lib/utils/order-utils';
import { orderAttentionConditions } from '@/lib/db/order-attention';
import { csvCell } from '@/lib/utils/download';
import { orderDateBoundary, validOrderDateInterval } from '@/lib/commerce/admin-orders';
import { ORDER_TRANSITIONS } from '@/lib/commerce/rules';
import { fulfillmentSummary, PICKUP_ADDRESS_MARKERS } from '@/lib/commerce/order-view';
import { logger } from '@/lib/logger';

const EXPORT_LIMIT = 5000;

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') === 'json' ? 'json' : 'csv';

    const conditions: SQL[] = [];

    const statusParam = searchParams.get('status');
    if (statusParam && statusParam !== 'all') {
      const dbStatus = fromDisplayStatus(statusParam) as typeof orders.$inferSelect.status;
      if (!Object.hasOwn(ORDER_TRANSITIONS, dbStatus)) {
        return NextResponse.json({ error: 'Status düzgün deyil' }, { status: 400 });
      }
      conditions.push(eq(orders.status, dbStatus));
    }

    const payment = searchParams.get('paymentStatus');
    if (payment && payment !== 'all') {
      if (!['UNPAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment)) {
        return NextResponse.json({ error: 'Ödəniş statusu düzgün deyil' }, { status: 400 });
      }
      conditions.push(eq(orders.paymentStatus, payment as typeof orders.$inferSelect.paymentStatus));
    }

    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    if (!validOrderDateInterval(dateFrom, dateTo)) return NextResponse.json({ error: 'Tarix aralığı düzgün deyil' }, { status: 400 });
    try {
      if (dateFrom) conditions.push(gte(orders.createdAt, orderDateBoundary(dateFrom)));
      if (dateTo) conditions.push(lt(orders.createdAt, orderDateBoundary(dateTo, true)));
    } catch {
      return NextResponse.json({ error: 'Tarix düzgün deyil' }, { status: 400 });
    }

    const customerId = searchParams.get('userId');
    if (customerId) {
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(customerId)) return NextResponse.json({ error: 'Müştəri identifikatoru düzgün deyil' }, { status: 400 });
      conditions.push(eq(orders.userId, customerId));
    }

    const fulfillment = searchParams.get('fulfillment');
    if (fulfillment && !['all', 'pickup', 'delivery', 'pos'].includes(fulfillment)) return NextResponse.json({ error: 'Təhvil üsulu düzgün deyil' }, { status: 400 });
    if (fulfillment === 'pickup') {
      conditions.push(or(isNotNull(orders.pickupDate), isNotNull(orders.pickupSlotId), inArray(orders.deliveryAddressText, [...PICKUP_ADDRESS_MARKERS]))!);
    } else if (fulfillment === 'delivery') {
      conditions.push(and(isNull(orders.pickupDate), isNull(orders.pickupSlotId), notInArray(orders.deliveryAddressText, [...PICKUP_ADDRESS_MARKERS]), notLike(orders.orderNumber, 'POS-%'))!);
    } else if (fulfillment === 'pos') {
      conditions.push(like(orders.orderNumber, 'POS-%'));
    }

    const attention = searchParams.get('attention');
    if (attention && attention !== 'all') {
      if (!['stale', 'unassigned', 'unpaid'].includes(attention)) return NextResponse.json({ error: 'İş növbəsi filtri düzgün deyil' }, { status: 400 });
      conditions.push(orderAttentionConditions()[attention as 'stale' | 'unassigned' | 'unpaid']);
    }
    const search = searchParams.get('search')?.trim();
    if (search && search.length > 100) return NextResponse.json({ error: 'Axtarış mətni çox uzundur' }, { status: 400 });
    if (search) {
      const term = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(or(
        ilike(orders.orderNumber, term),
        ilike(orders.customerName, term),
        ilike(orders.customerPhone, term),
      )!);
    }

    const rows = await db.query.orders.findMany({
      where: conditions.length ? and(...conditions) : undefined,
      with: { items: { columns: { id: true } } },
      orderBy: [desc(orders.createdAt), desc(orders.id)],
      limit: EXPORT_LIMIT,
    });

    if (format === 'json') {
      return NextResponse.json({ orders: rows }, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const header = [
      'Sifariş №', 'Müştəri', 'Telefon', 'E-poçt', 'Təhvil üsulu', 'Ünvan',
      'Status', 'Ödəniş', 'Ödəniş üsulu', 'Məhsul sayı', 'Ara cəm',
      'Endirim', 'Çatdırılma', 'Endirim kodu', 'Ümumi məbləğ', 'Valyuta', 'Tarix',
    ];
    const lines = rows.map((order) => [
      order.orderNumber,
      order.customerName,
      order.customerPhone,
      order.customerEmail,
      fulfillmentSummary({
        orderNumber: order.orderNumber,
        deliveryAddressText: order.deliveryAddressText,
        pickupDate: order.pickupDate?.toISOString() ?? null,
        pickupTimeSlot: order.pickupTimeSlot,
        pickupSlotId: order.pickupSlotId,
        pickupStatus: order.pickupStatus,
      }).label,
      order.deliveryAddressText,
      order.status,
      order.paymentStatus,
      order.paymentMethod,
      order.items?.length ?? 0,
      order.subtotal,
      order.discountAmount,
      order.deliveryFee,
      order.couponCode,
      order.total,
      'AZN',
      order.createdAt,
    ].map(value => csvCell(value instanceof Date ? value.toISOString() : value)).join(';'));

    const csv = '\uFEFF' + [header.map(csvCell).join(';'), ...lines].join('\r\n');

    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="yaylaq-sifarisler-${stamp}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Admin orders export error:', { error });
    return NextResponse.json({ error: 'Sifarişlər ixrac edilərkən xəta' }, { status: 500 });
  }
}
