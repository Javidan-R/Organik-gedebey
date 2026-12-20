// src/app/api/admin/orders/custom/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { orders, orderItems } from '@/lib/db/schema';
import { desc, sql } from 'drizzle-orm';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { requireCsrf } from '@/lib/csrf';
import { lineTotal, MAX_ORDER_MINOR_UNITS } from '@/lib/commerce/rules';

const createCustomOrderSchema = z.object({
  customerName: z.string().trim().min(1).max(200),
  customerPhone: z.string().trim().min(1).max(20),
  deliveryMethod: z.enum(['pickup', 'delivery']),
  address: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    productName: z.string().trim().min(1).max(200),
    quantity: z.number().int().min(1).max(100),
    price: z.number().finite().min(0).max(99999999.99).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7, 'Qiymət qəpiklə göstərilməlidir'),
    note: z.string().trim().max(1000).optional(),
  })).min(1).max(50),
}).refine(data => data.deliveryMethod !== 'delivery' || (data.address?.length ?? 0) >= 5, {
  path: ['address'], message: 'Çatdırılma ünvanı ən azı 5 simvol olmalıdır',
});

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);

    const customOrders = await db
      .select()
      .from(orders)
      .where(sql`${orders.adminNotes} IS NOT NULL AND ${orders.adminNotes} LIKE '%CUSTOM ORDER%'`)
      .orderBy(desc(orders.createdAt));

    return NextResponse.json({ orders: customOrders });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Custom orders GET error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    await requireCsrf(request);

    const body = await request.json();
    const validated = createCustomOrderSchema.parse(body);

    const orderId = crypto.randomUUID();
    const orderNumber = `CUS-${orderId.slice(0, 8).toUpperCase()}`;
    const now = new Date();

    // Admin qeydlərinə xüsusi sifariş olduğunu yazırıq
    const adminNoteText = `CUSTOM ORDER - ${validated.customerName} | ${validated.items.map(i => `${i.productName} x${i.quantity}`).join(', ')}${validated.note ? ' | Qeyd: ' + validated.note : ''}`;

    const totalCents = validated.items.reduce((sum, item) => sum + lineTotal(item.price, item.quantity), 0);
    if (!Number.isSafeInteger(totalCents) || totalCents > MAX_ORDER_MINOR_UNITS) {
      return NextResponse.json({ error: 'Sifariş məbləği icazə verilən həddi aşır' }, { status: 400 });
    }
    const total = (totalCents / 100).toFixed(2);
    const newOrder = await db.transaction(async tx => {
      const [created] = await tx
      .insert(orders)
      .values({
        id: orderId,
        orderNumber: orderNumber,
        customerName: validated.customerName,
        customerPhone: validated.customerPhone,
        deliveryAddressText: validated.deliveryMethod === 'delivery' ? (validated.address || 'Ünvan qeyd edilməyib') : 'Özü götürmə',
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        paymentMethod: 'CASH_ON_DELIVERY',
        subtotal: total,
        total,
        deliveryFee: '0',
        discountAmount: '0',
        couponDiscount: '0',
        customerNotes: validated.note || null,
        adminNotes: adminNoteText,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

      if (!created) throw new Error('Sifariş yaradıla bilmədi');
      const orderItemsValues = validated.items.map((item) => ({
        orderId: created.id,
        productId: null,
        variantId: null,
        productName: item.productName,
        variantName: null,
        qty: item.quantity,
        priceAtOrder: item.price.toFixed(2),
        costAtOrder: '0',
        subtotal: (lineTotal(item.price, item.quantity) / 100).toFixed(2),
        unit: null,
        createdAt: now,
      }));

      await tx.insert(orderItems).values(orderItemsValues);
      return created;
    });

    return NextResponse.json({ order: newOrder }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    logger.error('Custom order POST error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
