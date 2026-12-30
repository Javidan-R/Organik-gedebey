import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { courierOrder } from '@/lib/commerce/customer-order';
import { PICKUP_ADDRESS_MARKERS } from '@/lib/commerce/order-view';
import { pickupMatchesSchedule } from '@/lib/commerce/pickup-schedule';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { orderAttentionConditions } from '@/lib/db/order-attention';
import { orderDateBoundary, validOrderDateInterval } from '@/lib/commerce/admin-orders';
import { customerOrder } from '@/lib/commerce/customer-order';
import { matchesCheckoutIntent } from '@/lib/commerce/checkout-intent';
import { calendarDay, isScheduledPickup, pickupDayRange, pickupTimeForSlot } from '@/lib/commerce/pickup';
// src/app/api/orders/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { db, type DB } from '@/lib/db';
import {
  orders,
  orderItems,
  notifications,
  users,
  pickupSlots,
  baskets,
  basketVariants,
  basketProducts,
  basketTemplates,
  settings,
  addresses,
  bonusTransactions,
} from '@/lib/db/schema';
import { count, eq, and, desc, isNull, isNotNull, notLike, notInArray, gte, lt, lte, sql, like, inArray, or, ilike, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { MAX_CART_LINES, MAX_LINE_QUANTITY, configuredFreeDeliveryThreshold, configuredMinimumOrder, moneyCents, assertStock, lineTotal, CUSTOM_SIZES, customExtrasPrice, ORDER_TRANSITIONS } from '@/lib/commerce/rules';
import { checkoutPrice, checkoutPriceSchema, defaultDeliveryPolicy, defaultIntroOffer, deliveryAddressSchema, deliveryPolicySchema, formatDeliveryAddress, isTimedDelivery, introductoryOffer, introOfferSchema, type CheckoutPrice, type DeliveryAddress } from '@/lib/commerce/delivery';
import { groupBy } from '@/lib/utils/groupBy';
import { loadVariantResolver } from '@/lib/utils/variant-utils';
import { fromDisplayStatus } from '@/lib/utils/order-utils';

import { sendRealtimeNotification } from '@/lib/pusher/server';
import { AuthError, optionalAuth, requireCustomerAuth } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';
import { checkoutAddressFields } from '@/lib/account/addresses';
import { visibleBaskets } from '@/lib/data/baskets';

// ═══════════════════════════════════════════════════════════════════════════
// 🔧 YARDIMÇI FUNKSİYALAR
// ═══════════════════════════════════════════════════════════════════════════

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function isCustomId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith('custom-');
}

/**
 * Boş string "" → null
 * PostgreSQL time/timestamp sütunları "" qəbul etmir
 */
function safeValue<T>(val: T | null | undefined | ''): T | null {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  return val as T;
}

/**
 * Təhlükəsiz Date çevirmə
 * Boş/yanlış string → null
 */
function safeDate(val: string | Date | null | undefined): Date | null {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val !== 'string' || val.trim() === '') return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

// ═══════════════════════════════════════════════════════════════════════════
// 📋 GET: Sifarişləri yüklə
// ═══════════════════════════════════════════════════════════════════════════

export async function GET(request: NextRequest) {
  try {
    const auth = await optionalAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Giriş tələb olunur' }, { status: 401 });
    const isAdmin = ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(auth.user.role);
    const isCourier = auth.user.role === 'COURIER';
    if (isAdmin || isCourier) await assertManagedPermission(auth.user.role, isCourier ? 'orders:read:assigned' : 'orders:read');
    const userId = auth.user.id;

    const { searchParams } = new URL(request.url);

    const summaryOnly = searchParams.get('view') === 'summary';
    const { limit, page, offset: requestedOffset } = parsePaginationParams(searchParams);
    const statusParam = searchParams.get('status');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    const pickupStatusParam = searchParams.get('pickupStatus');
    const pickupDateFrom = searchParams.get('pickupDateFrom');
    const pickupDateTo = searchParams.get('pickupDateTo');

    let dbStatus: typeof orders.$inferSelect.status | undefined;
    if (statusParam && statusParam !== 'all') {
      dbStatus = fromDisplayStatus(statusParam) as typeof orders.$inferSelect.status;
    }

    const conditions: SQL[] = [];
    if (dbStatus && !Object.hasOwn(ORDER_TRANSITIONS, dbStatus)) {
      return NextResponse.json({ error: 'Status düzgün deyil' }, { status: 400 });
    }
    if (!validOrderDateInterval(dateFrom, dateTo) || !validOrderDateInterval(pickupDateFrom, pickupDateTo)) {
      return NextResponse.json({ error: 'Tarix aralığı düzgün deyil' }, { status: 400 });
    }
    const customerId = searchParams.get('userId');
    if (customerId && auth.user?.role && ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(auth.user.role)) {
      if (!isUuid(customerId)) return NextResponse.json({ error: 'Müştəri identifikatoru düzgün deyil' }, { status: 400 });
      conditions.push(eq(orders.userId, customerId));
    }
    const fulfillment = searchParams.get('fulfillment');
    if (fulfillment && !['all', 'pickup', 'delivery', 'pos'].includes(fulfillment)) {
      return NextResponse.json({ error: 'Təhvil üsulu düzgün deyil' }, { status: 400 });
    }
    if (fulfillment === 'pickup') conditions.push(or(isNotNull(orders.pickupDate), isNotNull(orders.pickupSlotId), inArray(orders.deliveryAddressText, [...PICKUP_ADDRESS_MARKERS]))!);
    if (fulfillment === 'delivery') conditions.push(and(isNull(orders.pickupDate), isNull(orders.pickupSlotId), notInArray(orders.deliveryAddressText, [...PICKUP_ADDRESS_MARKERS]), notLike(orders.orderNumber, 'POS-%'))!);
    if (fulfillment === 'pos') conditions.push(like(orders.orderNumber, 'POS-%'));
    const search = searchParams.get('search')?.trim();
    if (search && search.length > 100) return NextResponse.json({ error: 'Axtarış mətni çox uzundur' }, { status: 400 });
    if (search) {
      const term = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(or(ilike(orders.orderNumber, term), ilike(orders.customerName, term), ilike(orders.customerPhone, term))!);
    }
    const payment = searchParams.get('paymentStatus');
    if (payment && payment !== 'all') {
      if (!['UNPAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment)) return NextResponse.json({ error: 'Ödəniş statusu düzgün deyil' }, { status: 400 });
      conditions.push(eq(orders.paymentStatus, payment as typeof orders.$inferSelect.paymentStatus));
    }

    const attention = searchParams.get('attention');
    if (attention && attention !== 'all') {
      if (!isAdmin || !['stale', 'unassigned', 'unpaid'].includes(attention)) {
        return NextResponse.json({ error: 'İş növbəsi filtri düzgün deyil' }, { status: 400 });
      }
      conditions.push(orderAttentionConditions()[attention as 'stale' | 'unassigned' | 'unpaid']);
    }

    if (dateFrom) conditions.push(gte(orders.createdAt, orderDateBoundary(dateFrom)));
    if (dateTo) conditions.push(lt(orders.createdAt, orderDateBoundary(dateTo, true)));

    if (pickupStatusParam && pickupStatusParam !== 'all') {
      const pickup = z.enum(['PENDING', 'PREPARING', 'READY', 'COLLECTED', 'EXPIRED', 'CANCELLED']).safeParse(pickupStatusParam);
      if (!pickup.success) return NextResponse.json({ error: 'Götürmə statusu düzgün deyil' }, { status: 400 });
      conditions.push(eq(orders.pickupStatus, pickup.data));
    }
    if (pickupDateFrom) conditions.push(gte(orders.pickupDate, orderDateBoundary(pickupDateFrom)));
    if (pickupDateTo) conditions.push(lt(orders.pickupDate, orderDateBoundary(pickupDateTo, true)));

    if (!isAdmin) conditions.push(isCourier ? eq(orders.courierId, userId) : eq(orders.userId, userId));

    const stageScope = and(...conditions);
    const whereClause = and(stageScope, dbStatus ? eq(orders.status, dbStatus) : undefined);
    const offset = searchParams.has('offset') ? requestedOffset : (page - 1) * limit;

    const compact = isAdmin && summaryOnly;
    const [ordersData, countResult, grouped] = await Promise.all([
      db.query.orders.findMany({
        where: whereClause,
        with: compact ? undefined : {
          // Kuryer üçün müştərinin e-poçtu görünmür — yalnız ad soyad
          user: { columns: isCourier
            ? { id: true, firstName: true, lastName: true }
            : { id: true, firstName: true, lastName: true, email: true } },
          items: summaryOnly ? { columns: { id: true } } : { with: { product: true, variant: true } },
          pickupSlot: true,
        },
        orderBy: [desc(orders.createdAt), desc(orders.id)],
        limit,
        offset,
      }),
      isAdmin ? [] : db.select({ count: sql<number>`count(*)` }).from(orders).where(whereClause),
      isAdmin ? db.select({ status: orders.status, count: sql<number>`count(*)`,
        revenue: sql<string>`coalesce(sum(case when ${orders.paymentStatus} = 'PAID' then ${orders.total}::numeric else 0 end), 0)` })
        .from(orders).where(stageScope).groupBy(orders.status) : [],
    ]);
    const selectedGroups = grouped.filter(row => !dbStatus || row.status === dbStatus);
    const count = isAdmin ? selectedGroups.reduce((total, row) => total + Number(row.count), 0)
      : Number(countResult[0]?.count ?? 0);
    const statistics: Record<string, number | string> = { total: count, pending: 0, confirmed: 0, processing: 0, ready: 0, shipped: 0, delivered: 0, cancelled: 0, refunded: 0, totalRevenue: '0.00' };
    if (isAdmin) {
      let revenue = 0;
      const keys: Record<string, string> = { PENDING: 'pending', CONFIRMED: 'confirmed', PREPARING: 'processing', READY_FOR_DELIVERY: 'ready', OUT_FOR_DELIVERY: 'shipped', DELIVERED: 'delivered', CANCELLED: 'cancelled', REFUNDED: 'refunded' };
      for (const row of selectedGroups) {
        const key = keys[row.status];
        if (key) statistics[key] = Number(statistics[key]) + Number(row.count);
        revenue += Number(row.revenue);
      }
      statistics.totalRevenue = revenue.toFixed(2);
    }

    const summaryCounts = compact && ordersData.length ? await db.select({ id: orderItems.orderId, total: sql<number>`count(*)` }).from(orderItems)
      .where(inArray(orderItems.orderId, ordersData.map(order => order.id))).groupBy(orderItems.orderId) : [];
    const itemCounts = new Map(summaryCounts.map(row => [row.id, Number(row.total)]));
    return NextResponse.json({
      orders: isAdmin ? compact ? ordersData.map(order => ({ ...order, _count: { items: itemCounts.get(order.id) ?? 0 } })) : ordersData
        // Kuryer: yalnız təyin olunmuş sifarişlər + müştəri e-poçtu gizlidir
        : ordersData.map(order => isCourier
          ? courierOrder(order)
          : customerOrder(order)),
      ...(isAdmin ? { statistics, stageCounts: grouped.map(row => ({ status: row.status, count: Number(row.count) })) } : {}),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    logger.error('Orders GET error:', { error });
    return NextResponse.json(
      { error: 'Sifarişlər yüklənərkən xəta' },
      { status: 500 }
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// 🔷 ZOD SCHEMAS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Flexible UUID — "custom-..." və "default" dəstəklənir
 */
const flexibleUuidSchema = z
  .string()
  .nullable()
  .optional()
  .refine(
    (val) => {
      if (!val) return true;
      if (val === 'default') return true;
      if (isUuid(val)) return true;
      if (isCustomId(val)) return true;
      return false;
    },
    { message: 'Format: UUID, "custom-..." və ya null olmalıdır' }
  );

/**
 * Product item
 */
const productItemSchema = z.object({
  type: z.literal('product'),
  id: z.string().uuid().optional(),
  productId: z.string().uuid(),
  variantId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .or(z.literal('default'))
    .default('default'),
  productName: z.string(),
  variantName: z.string().nullable().optional(),
  qty: z.number().positive().int().max(100),
  unit: z.string().nullable().optional(),
  priceAtOrder: z.string().optional(),
  costAtOrder: z.string().nullable().optional(),
  subtotal: z.string().optional(),
  createdAt: z.string().optional(),
});

/**
 * Basket item
 */
const basketItemSchema = z.object({
  type: z.literal('basket'),
  id: z.string().uuid().optional(),
  basketId: flexibleUuidSchema,
  basketVariantId: flexibleUuidSchema,
  basketName: z.string().min(1, 'Səbət adı boş ola bilməz'),
  basketVariantName: z.string().nullable().optional(),
  qty: z.number().positive().int().max(100),
  unit: z.string().nullable().optional(),
  priceAtOrder: z.string().optional(),
  costAtOrder: z.string().nullable().optional(),
  subtotal: z.string().optional(),
  contents: z.array(z.string()).optional(),
  extras: z.array(z.string()).optional(),
  customConfig: z.object({
    kind: z.literal('table').optional(),
    templateId: z.string().uuid().optional(),
    tableName: z.string().trim().min(1).max(255).optional(),
    basketSize: z.enum(['small', 'medium', 'large', 'family']),
    theme: z.enum(['classic', 'rustic', 'premium', 'eco']).default('classic'),
    gifts: z.array(z.string()).max(6).default([]),
    deliverySpeed: z.enum(['standard', 'express', 'sameday']).default('standard'),
    products: z.array(z.object({ productId: z.string().uuid(), variantId: z.string().uuid(), quantity: z.number().int().min(1).max(100) })).min(1).max(30),
  }).optional(),
  createdAt: z.string().optional(),
});

const orderItemSchema = z.discriminatedUnion('type', [
  productItemSchema,
  basketItemSchema,
]);

/**
 * Order yaratmaq üçün TƏK schema
 * BÜTÜN yoxlamalar .superRefine() içində
 */
const checkoutItems = z.array(orderItemSchema).min(1, 'Ən azı 1 məhsul olmalıdır').max(MAX_CART_LINES);

const createOrderSchema = z
  .object({
    id: z.string().uuid().optional(),
    deliveryAddress: deliveryAddressSchema.optional(),
    expectedPrice: checkoutPriceSchema.optional(),
    whatsappHandoff: z.boolean().optional(),
    useBonus: z.boolean().optional(),
    orderNumber: z.string().optional(),
    userId: z.string().uuid().nullable().optional(),
    customerName: z.string().trim().min(2, 'Ad ən azı 2 simvol olmalıdır'),
    customerEmail: z.string().email().nullable().optional(),
    customerPhone: z.string().trim().min(9, 'Telefon ən azı 9 simvol olmalıdır').max(20).regex(/^\+?[0-9 ()-]+$/, 'Telefon nömrəsi düzgün deyil'),
    deliveryAddressId: z.string().uuid().nullable().optional(),
    saveAddress: z.boolean().optional(),
    subtotal: z.string().optional(),
    discountAmount: z.string().optional(),
    deliveryFee: z.string().optional(),
    total: z.string().optional(),
    couponCode: z.string().nullable().optional(),
    couponDiscount: z.string().optional(),
    status: z
      .enum([
        'PENDING',
        'CONFIRMED',
        'PREPARING',
        'READY_FOR_DELIVERY',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
        'REFUNDED',
      ])
      .optional(),
    paymentStatus: z
      .enum(['UNPAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'])
      .optional(),
    paymentMethod: z.enum(['CASH_ON_DELIVERY', 'CARD', 'BANK_TRANSFER']),
    deliveryDate: z.string().nullable().optional(),
    deliveryTimeSlot: z.string().nullable().optional(),
    courierId: z.string().uuid().nullable().optional(),
    trackingNumber: z.string().nullable().optional(),
    estimatedDelivery: z.string().nullable().optional(),
    actualDelivery: z.string().nullable().optional(),
    customerNotes: z.string().nullable().optional(),
    adminNotes: z.string().nullable().optional(),
    cancellationReason: z.string().nullable().optional(),
    rating: z.number().nullable().optional(),
    confirmedAt: z.string().nullable().optional(),
    preparingAt: z.string().nullable().optional(),
    readyAt: z.string().nullable().optional(),
    outForDeliveryAt: z.string().nullable().optional(),
    deliveredAt: z.string().nullable().optional(),
    cancelledAt: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
    pickupDate: z.string().nullable().optional(),
    pickupTime: z.string().nullable().optional(),
    pickupTimeSlot: z.string().nullable().optional(),
    pickupSlotId: z.string().uuid().nullable().optional(),
    items: checkoutItems,
    note: z.string().nullable().optional(),
    deliveryMethod: z.enum(['pickup', 'delivery']).default('delivery'),
  })
  .superRefine((data, ctx) => {
    if (data.deliveryDate?.trim() && !Number.isFinite(new Date(data.deliveryDate).getTime())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['deliveryDate'], message: 'Çatdırılma tarixi düzgün deyil' });
    }
    if (data.deliveryMethod === 'delivery' && data.deliveryTimeSlot && /^\d{1,2}:\d{2}/.test(data.deliveryTimeSlot) && !isTimedDelivery(data.deliveryTimeSlot)) {
      ctx.addIssue({ code: 'custom', path: ['deliveryTimeSlot'], message: 'Çatdırılma saatı düzgün deyil' });
    }
    if (data.deliveryMethod === 'delivery' && isTimedDelivery(data.deliveryTimeSlot)) {
      if (!data.deliveryDate || !Number.isFinite(Date.parse(data.deliveryDate))) {
        ctx.addIssue({ code: 'custom', path: ['deliveryDate'], message: 'Saatlı çatdırılma üçün tarix seçin' });
      } else {
        const now = new Date();
        const day = calendarDay(new Date(data.deliveryDate));
        const start = new Date(`${day}T${data.deliveryTimeSlot!.slice(0, 5)}:00+04:00`);
        if (start <= now) ctx.addIssue({ code: 'custom', path: ['deliveryTimeSlot'], message: 'Seçilmiş çatdırılma vaxtı keçib' });
      }
    }
    // ═══════════════════════════════════════════════════════════════
    // 1. Delivery üçün ünvan yoxlaması
    // ═══════════════════════════════════════════════════════════════
    if (data.deliveryMethod === 'delivery' && !data.deliveryAddress) {
      ctx.addIssue({ code: 'custom', path: ['deliveryAddress'], message: 'Çatdırılma ünvanını tam daxil edin' });
    }

    // ═══════════════════════════════════════════════════════════════
    // 2. Pickup üçün tarix + vaxt yoxlaması
    // ═══════════════════════════════════════════════════════════════
    if (data.deliveryMethod === 'pickup') {
      const pickupDate = (data.pickupDate || '').trim();
      const pickupTime = (data.pickupTime || '').trim();
      const pickupTimeSlot = (data.pickupTimeSlot || '').trim();

      if (!pickupDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pickupDate'],
          message: 'Özü götürmə tarixi seçilməlidir',
        });
      }

      if (!pickupTime && !pickupTimeSlot) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pickupTimeSlot'],
          message: 'Özü götürmə vaxtı seçilməlidir',
        });
      }
    }
  });

// ─── Resolved Items ───
type ResolvedProductItem = {
  type: 'product';
  id?: string;
  productId: string;
  variantId: string;
  productName: string;
  variantName: string | null;
  qty: number;
  unit: string | null;
  price: number;
  costPrice?: number;
  stock: number;
  costAtOrder?: string | null;
  createdAt?: string;
};

type ResolvedBasketItem = {
  type: 'basket';
  id?: string;
  basketId: string | null;
  basketVariantId: string | null;
  basketName: string;
  basketVariantName: string | null;
  qty: number;
  unit: string;
  price: number;
  stock?: number;
  contents: string[];
  extras: string[];
  costAtOrder?: string | null;
  createdAt?: string;
};

type ResolvedOrderItem = ResolvedProductItem | ResolvedBasketItem;

// ═══════════════════════════════════════════════════════════════════════════
// 🔧 ITEM RESOLVE YARDIMÇILARI
// ═══════════════════════════════════════════════════════════════════════════

function resolveProductItem(
  item: z.infer<typeof productItemSchema>,
  resolveVariant: Awaited<ReturnType<typeof loadVariantResolver>>,
): ResolvedProductItem {
  const resolved = resolveVariant(item.productId, item.variantId);
  return {
    type: 'product',
    id: item.id,
    productId: resolved.productId,
    variantId: resolved.variantId,
    productName: resolved.productName,
    variantName: resolved.variantName,
    qty: item.qty,
    unit: resolved.unit || item.unit || null,
    price: resolved.price,
    costPrice: resolved.costPrice,
    stock: resolved.stock,
    costAtOrder: item.costAtOrder,
    createdAt: item.createdAt,
  };
}

type BasketCompositionRow = {
  basketVariantId: string | null;
  quantity: string;
  productVariant: { costPrice: string | null } | { costPrice: string | null }[] | null;
};

function resolveBasketItem(
  item: z.infer<typeof basketItemSchema>,
  basket: typeof baskets.$inferSelect | undefined,
  variants: (typeof basketVariants.$inferSelect)[],
  compositionRows: BasketCompositionRow[],
): ResolvedBasketItem {
  if (!isUuid(item.basketId)) {
    throw new Error('Fərdi səbətin qiyməti serverdə müəyyən edilə bilmədi; səbət sorğusu göndərin');
  }
  if (!basket) throw new Error('Səbət tapılmadı');
  if (item.basketVariantId && item.basketVariantId !== 'default' && !isUuid(item.basketVariantId)) throw new Error('Səbət variantı düzgün deyil');
  const variant = basketOffer({ ...basket, variants }, isUuid(item.basketVariantId) ? item.basketVariantId! : undefined).variant;
  if (!variant) throw new Error('Səbət variantı tapılmadı');
  if ((variant.stock ?? 0) < item.qty) throw new Error('Səbət üçün stok kifayət deyil');
  const price = Number(variant.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error('Səbətin qiyməti müəyyən edilə bilmədi');
  const validBasketId = basket.id;
  const validBasketVariantId = variant.id;

  // Maya dəyəri: variant-səviyyəli tərkib sətirləri üstünlük tutur;
  // yoxdursa səbət-ümumi (basketVariantId=null) sətirlər istifadə olunur.
  const scoped = compositionRows.filter(row => row.basketVariantId === validBasketVariantId);
  const generic = compositionRows.filter(row => row.basketVariantId === null);
  const applicable = scoped.length ? scoped : generic;
  let compositionCost: number | null = null;
  if (applicable.length) {
    let cents = 0;
    let hasCost = false;
    for (const row of applicable) {
      const variant = Array.isArray(row.productVariant) ? row.productVariant[0] : row.productVariant;
      const cost = variant?.costPrice;
      if (cost != null) {
        hasCost = true;
        cents += Math.round(Number(row.quantity) * Number(cost) * 100);
      }
    }
    if (hasCost) compositionCost = cents / 100;
  }

  return {
    type: 'basket',
    id: item.id,
    basketId: validBasketId,
    basketVariantId: validBasketVariantId,
    basketName: basket.name,
    basketVariantName: variant.variant,
    qty: item.qty,
    unit: item.unit || 'səbət',
    price,
    stock: variant.stock ?? 0,
    contents: item.contents || [],
    extras: item.extras || [],
    costAtOrder: compositionCost != null ? compositionCost.toFixed(2) : null,
    createdAt: item.createdAt,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 🔧 PICKUP SLOT RESOLVE
// ═══════════════════════════════════════════════════════════════════════════

async function resolvePickupSlot(
  data: z.infer<typeof createOrderSchema>
): Promise<{
  pickupSlotId: string | null;
  pickupDate: Date | null;
  pickupTime: string | null;
  pickupTimeSlot: string | null;
}> {
  // Delivery → pickup yoxdur
  if (data.deliveryMethod !== 'pickup') {
    return {
      pickupSlotId: null,
      pickupDate: null,
      pickupTime: null,
      pickupTimeSlot: null,
    };
  }

  // Pickup → tarix mütləq
  if (!data.pickupDate || data.pickupDate.trim() === '') {
    throw new Error('Özü götürmə tarixi seçilməlidir');
  }

  const day = data.pickupDate.slice(0, 10);
  const range = pickupDayRange(day);
  const requestedTime = data.pickupTime?.trim() || null;
  const candidates = data.pickupSlotId
    ? [await db.query.pickupSlots.findFirst({ where: eq(pickupSlots.id, data.pickupSlotId) })].filter(Boolean)
    : await db.query.pickupSlots.findMany({ where: and(gte(pickupSlots.date, range.start), lte(pickupSlots.date, range.end)), orderBy: [pickupSlots.startTime] });
  let slot: (typeof candidates)[number] | undefined;
  let pickupTime: string | null = null;
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (!await pickupMatchesSchedule(db, candidate)) throw new Error('Götürmə vaxtı artıq dəyişdirilib');
      const time = requestedTime ?? (isScheduledPickup(candidate) ? null : data.pickupTimeSlot?.split('-')[0]?.trim());
      pickupTime = pickupTimeForSlot(candidate, day, time);
      slot = candidate;
      break;
    }
    catch (error) { if (data.pickupSlotId) throw error; }
  }
  if (!slot || !pickupTime) throw new Error('Bu tarixdə və vaxtda yer qalmayıb');
  const pickupSlotId = slot.id;
  const pickupDate = slot.date;
  const pickupTimeSlot = `${slot.startTime.slice(0, 5)}-${slot.endTime.slice(0, 5)}`;

  return { pickupSlotId, pickupDate, pickupTime, pickupTimeSlot };
}

// ═══════════════════════════════════════════════════════════════════════════
// 🎯 POST: Yeni sifariş yarat
// ═══════════════════════════════════════════════════════════════════════════

async function resolveCheckoutItems(items: z.infer<typeof checkoutItems>, database: Pick<DB, 'query'> = db) {
  const productIds = items.flatMap(item => item.type === 'product'
    ? [item.productId]
    : item.customConfig?.products.map(product => product.productId) ?? []);
  const basketIds = [...new Set(items.flatMap(item =>
    item.type === 'basket' && !item.customConfig && isUuid(item.basketId) ? [item.basketId] : [],
  ))];
  const templateIds = [...new Set(items.flatMap(item =>
    item.type === 'basket' && item.customConfig?.kind === 'table' && item.customConfig.templateId
      ? [item.customConfig.templateId] : [],
  ))];
  const [resolveVariant, basketRows, variants, templates, compositions] = await Promise.all([
    loadVariantResolver(productIds, database),
    basketIds.length ? database.query.baskets.findMany({
      where: and(inArray(baskets.id, basketIds), visibleBaskets),
    }) : [],
    basketIds.length ? database.query.basketVariants.findMany({
      where: inArray(basketVariants.basketId, basketIds),
      orderBy: [basketVariants.createdAt, basketVariants.id],
    }) : [],
    templateIds.length ? database.query.basketTemplates.findMany({
      where: and(inArray(basketTemplates.id, templateIds), eq(basketTemplates.isActive, true), eq(basketTemplates.isPublic, true)),
    }) : [],
    basketIds.length ? database.query.basketProducts.findMany({
      where: inArray(basketProducts.basketId, basketIds),
      with: { productVariant: { columns: { costPrice: true } } },
    }) : [],
  ]);
  const basketById = new Map(basketRows.map(basket => [basket.id, basket]));
  const variantsByBasket = groupBy(variants, variant => variant.basketId);
  const templateById = new Map(templates.map(template => [template.id, template]));
  const compositionByBasket = groupBy(compositions, row => row.basketId);
  const resolvedItems: ResolvedOrderItem[] = [];

  for (const item of items) {
    if (item.type === 'product') {
      resolvedItems.push(resolveProductItem(item, resolveVariant));
    } else if (item.type === 'basket' && item.customConfig) {
      const config = item.customConfig;
      const size = CUSTOM_SIZES[config.basketSize];
      if (config.products.length > size.maxProducts) throw new Error('Səbət limiti düzgün deyil');
      const isTable = config.kind === 'table';
      if (isTable && (config.gifts.length || config.deliverySpeed !== 'standard')) throw new Error('Süfrə dəstinin əlavələri düzgün deyil');
      if (isTable && config.templateId) {
        const template = templateById.get(config.templateId);
        const composition = template?.config as { placement?: string; products?: Array<{ productId: string; productVariantId?: string | null; quantity: string }> } | undefined;
        if (!template || composition?.placement !== 'home-table') throw new Error('Bu süfrə artıq dəyişdirilib və ya mövcud deyil. Seçiminizi yeniləyin.');
        const seen = new Set<string>();
        for (const selected of config.products) {
          const allowed = composition.products?.find(p => p.productId === selected.productId && (!p.productVariantId || p.productVariantId === selected.variantId));
          const key = `${selected.productId}:${selected.variantId}`;
          if (!allowed || Number(allowed.quantity) !== selected.quantity || seen.has(key)) throw new Error('Süfrənin tərkibi artıq dəyişdirilib. Seçiminizi yeniləyin.');
          seen.add(key);
        }
      }
      const extrasPrice = isTable ? 0 : customExtrasPrice(config.basketSize, config.gifts, config.deliverySpeed);
      for (const selected of config.products) {
        const qty = selected.quantity * item.qty;
        if (qty > MAX_LINE_QUANTITY) throw new RangeError('Fərdi səbətdə məhsulun ümumi miqdarı 100 ədədi keçə bilməz');
        lineTotal(0, qty);
        resolvedItems.push(resolveProductItem({ type: 'product', productId: selected.productId,
          variantId: selected.variantId, productName: '', qty }, resolveVariant));
      }
      // Products retain their variant IDs so confirmation/cancellation updates their stock.
      resolvedItems.push({ type: 'basket', basketId: null, basketVariantId: null,
        basketName: isTable ? `Süfrə dəsti: ${config.tableName || 'Kənd süfrəsi'}` : `Fərdi səbət: ${config.basketSize} / ${config.theme}`,
        basketVariantName: isTable ? `Süfrə; ${config.templateId || 'selection'}` : `Qablaşdırma; ${[...config.gifts].sort().join(', ')}; ${config.deliverySpeed}`,
        qty: item.qty, unit: 'səbət', price: extrasPrice, contents: [], extras: config.gifts });
    } else if (item.type === 'basket') {
      const basketId = item.basketId ?? '';
      resolvedItems.push(resolveBasketItem(
        item,
        basketById.get(basketId),
        variantsByBasket.get(basketId) ?? [],
        compositionByBasket.get(basketId) ?? [],
      ));
    }
  }

  assertStock(resolvedItems.flatMap(item => {
    if (item.type === 'product') return [{ key: `product:${item.variantId}`, quantity: item.qty, stock: item.stock }];
    if (item.basketVariantId) return [{ key: `basket:${item.basketVariantId}`, quantity: item.qty, stock: item.stock ?? 0 }];
    return [];
  }));
  return resolvedItems;
}

async function priceOrder(database: Pick<DB, 'select'>, userId: string, subtotal: number, address?: DeliveryAddress, enforceMinimum = false, useBonus = false, deliveryWindow?: string) {
  const [[history], configRows] = await Promise.all([
    database.select({ value: count() }).from(orders).where(and(eq(orders.userId, userId), eq(orders.status, 'DELIVERED'))),
    database.select({ key: settings.key, value: settings.value }).from(settings).where(
      inArray(settings.key, ['deliveryPolicy', 'introOffer', 'freeShippingThreshold', 'minimumOrderAmount']),
    ),
  ]);
  const config = new Map(configRows.map(row => [row.key, row.value]));
  /* Kampaniya admin paneldən tam konfiqurasiya olunur; minimum
     çatdırılma məbləği introOffer.freeDeliveryMin-ə tabedir. */
  const intro = introOfferSchema.safeParse(config.get('introOffer'));
  const introConfig = intro.success ? intro.data : defaultIntroOffer;
  const deliveredCount = history?.value ?? 0;
  const minimum = configuredMinimumOrder(config.get('minimumOrderAmount'));
  if (enforceMinimum && subtotal < moneyCents(minimum)) throw new RangeError(`Minimum sifariş məbləği ${minimum.toFixed(2)} ₼-dir`);
  const price = checkoutPrice(
    subtotal,
    deliveredCount,
    deliveryPolicySchema.parse(config.get('deliveryPolicy') ?? defaultDeliveryPolicy),
    address,
    new Date(),
    introConfig,
    configuredFreeDeliveryThreshold(config.get('freeShippingThreshold')),
    deliveryWindow,
  );
  /* Bonus: müştəri "istifadə et" seçibsə, balansdan yekun məbləğ qədər
     çıxılır (balansı aşmır). Balans birbaşa DB-dən oxunur — client-in
     göndərdiyi rəqəmə etibar edilmir. */
  if (useBonus && price.total > 0) {
    const [profile] = await database
      .select({ bonusBalance: users.bonusBalance })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const balance = Math.max(0, profile?.bonusBalance ?? 0);
    const bonus = Math.min(balance, price.total);
    if (bonus > 0) {
      price.bonus = bonus;
      price.total -= bonus;
    }
  }
  return { price, introConfig, deliveredCount };
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const authenticatedUserId = user.id;
    const authenticatedEmail = user.email;

    const quote = new URL(request.url).searchParams.get('quote');
    const body = await request.json().catch(() => null);
    if (body === null) return NextResponse.json({ error: 'Sorğu məlumatı düzgün deyil' }, { status: 400 });

    if (quote === 'basket') {
      const items = checkoutItems.parse(body?.items);
      const resolved = await resolveCheckoutItems(items);
      const subtotal = resolved.reduce((sum, item) => sum + lineTotal(item.price, item.qty), 0);
      const { price, introConfig, deliveredCount } = await priceOrder(db, authenticatedUserId, subtotal);
      const offer = introductoryOffer(deliveredCount, introConfig);
      return NextResponse.json({
        subtotal: price.subtotal,
        discount: price.discount,
        introOffer: { remaining: offer.remaining, limit: offer.limit, percent: offer.percent, freeDeliveryMin: introConfig.freeDeliveryMin },
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const quoteOnly = quote === '1';

    // ─── Zod validasiyası ────────────────────────────────────────────
    const parseResult = createOrderSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validasiya xətası',
          details: parseResult.error.issues,
        },
        { status: 400 }
      );
    }

    const validatedData = parseResult.data;
    // Checkout never accepts privileged state or ownership from the request.
    validatedData.userId = authenticatedUserId;
    validatedData.customerEmail = validatedData.customerEmail || authenticatedEmail;
    validatedData.status = 'PENDING';
    validatedData.paymentStatus = 'UNPAID';

    validatedData.orderNumber = undefined;
    validatedData.courierId = null;
    validatedData.adminNotes = null;
    validatedData.rating = null;
    for (const key of ['confirmedAt', 'preparingAt', 'readyAt', 'outForDeliveryAt', 'deliveredAt', 'cancelledAt', 'actualDelivery', 'createdAt', 'updatedAt'] as const) {
      validatedData[key] = undefined;
    }
    const isPickup = validatedData.deliveryMethod === 'pickup';

    const deliveryAddress = isPickup ? undefined : validatedData.deliveryAddress;
    /* Saxlanmış ünvan istinadı yalnız müştərinin öz ünvanı ola bilər —
       ünvan mətni yenə də deliveryAddress-dən yazılır, link yalnız
       hesab tarixçəsi/idarəetmə üçün saxlanılır. */
    let deliveryAddressId: string | null = null;
    if (!isPickup && validatedData.deliveryAddressId) {
      const saved = await db.query.addresses.findFirst({
        where: and(eq(addresses.id, validatedData.deliveryAddressId), eq(addresses.userId, authenticatedUserId)),
        columns: { id: true },
      });
      if (!saved) return NextResponse.json({ error: 'Seçilmiş ünvan tapılmadı' }, { status: 400 });
      deliveryAddressId = saved.id;
    }
    const deliveryAddressText = deliveryAddress ? formatDeliveryAddress(deliveryAddress) : 'Özü götürmə (Mağaza)';
    const address = deliveryAddress ? deliveryAddressText : 'Özü götürmə';

    // A valid retry must succeed even after its stock is sold, promotion expires or slot fills.
    if (validatedData.id) {
      const existing = await db.query.orders.findFirst({ where: eq(orders.id, validatedData.id), with: { items: true } });
      if (existing) {
        if (!matchesCheckoutIntent(existing, validatedData, authenticatedUserId, deliveryAddressText)) {
          return NextResponse.json({ error: 'Sifariş sorğusu artıq dəyişdirilib' }, { status: 409 });
        }
        return NextResponse.json({ message: 'Sifariş artıq yaradılıb', order: customerOrder(existing) }, { status: 201 });
      }
    }

    // ─── Pickup slot resolve ─────────────────────────────────────────
    let pickupData: Awaited<ReturnType<typeof resolvePickupSlot>>;
    try {
      pickupData = await resolvePickupSlot(validatedData);
    } catch (pickupError) {
      return NextResponse.json(
        {
          error:
            pickupError instanceof Error
              ? pickupError.message
              : 'Pickup xətası',
        },
        { status: 400 }
      );
    }

    const resolvedItems = await resolveCheckoutItems(validatedData.items);

    // ─── Hesablamalar ────────────────────────────────────────────────
    const subtotalCents = resolvedItems.reduce((sum, item) => sum + lineTotal(item.price, item.qty), 0);
    if (quoteOnly) {
      const { price } = await priceOrder(db, authenticatedUserId, subtotalCents, deliveryAddress, true, validatedData.useBonus === true, validatedData.deliveryTimeSlot ?? "Gün ərzində");
      return NextResponse.json({ price }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const orderNumber =
      validatedData.orderNumber ||
      `ORG-${Date.now().toString().slice(-8)}-${Math.random()
        .toString(36)
        .substring(2, 6)
        .toUpperCase()}`;

    // ═══════════════════════════════════════════════════════════════════
    // TRANSACTION
    // ═══════════════════════════════════════════════════════════════════
    let newNotices: (typeof notifications.$inferSelect)[] = [];
    let checkoutItemsSnapshot: ResolvedOrderItem[] = [];
    let updatedPrice: CheckoutPrice | undefined;
    const result = await db.transaction(async (tx) => {
      if (validatedData.id) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${validatedData.id}))`);
        const existing = await tx.query.orders.findFirst({ where: eq(orders.id, validatedData.id), with: { items: true } });
        if (existing) {
          if (!matchesCheckoutIntent(existing, validatedData, authenticatedUserId, deliveryAddressText)) {
            throw new Error('Sifariş sorğusu artıq dəyişdirilib');
          }
          return existing;
        }
      }
      // Serialize the promotion check across simultaneous orders from this account.
      await tx.execute(sql`select pg_advisory_xact_lock(1, hashtext(${authenticatedUserId}))`);
      const resolvedItems = await resolveCheckoutItems(validatedData.items, tx);
      const subtotalCents = resolvedItems.reduce((sum, item) => sum + lineTotal(item.price, item.qty), 0);
      const { price } = await priceOrder(tx, authenticatedUserId, subtotalCents, deliveryAddress, true, validatedData.useBonus === true, validatedData.deliveryTimeSlot ?? "Gün ərzində");
      checkoutItemsSnapshot = resolvedItems;
      const expected = validatedData.expectedPrice;
      if (expected && (price.subtotal !== expected.subtotal || price.discount !== expected.discount ||
          price.delivery !== expected.delivery || price.total !== expected.total ||
          (price.bonus ?? 0) !== (expected.bonus ?? 0))) {
        updatedPrice = price;
        return null;
      }

      // Revalidate the selected slot under a row lock: its schedule or availability
      // may have changed since the initial lookup outside this transaction.
      let pickupTimeSlot = pickupData.pickupTimeSlot;
      let pickupTime = pickupData.pickupTime;
      if (pickupData.pickupSlotId) {
        const [slot] = await tx
          .select()
          .from(pickupSlots)
          .where(eq(pickupSlots.id, pickupData.pickupSlotId))
          .limit(1)
          .for('update');

        if (!slot) {
          throw new Error('Pickup slot tapılmadı');
        }
        try {
          if (!pickupData.pickupDate || !pickupData.pickupTime) throw new Error('Missing pickup selection');
          if (!await pickupMatchesSchedule(tx, slot)) throw new Error('Schedule changed');
          const time = isScheduledPickup(slot) && !validatedData.pickupTime ? null : pickupData.pickupTime;
          pickupTime = pickupTimeForSlot(slot, calendarDay(pickupData.pickupDate), time);
        } catch {
          throw new Error('Götürmə vaxtı artıq dəyişdirilib, başqa vaxt seçin');
        }
        pickupTimeSlot = `${slot.startTime.slice(0, 5)}-${slot.endTime.slice(0, 5)}`;

        const reserved = await tx
          .update(pickupSlots)
          .set({
            booked: sql`booked + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(pickupSlots.id, pickupData.pickupSlotId),
              sql`booked < capacity`,
              eq(pickupSlots.status, 'AVAILABLE')
            )
          ).returning({ id: pickupSlots.id });
        if (!reserved.length) throw new Error('Bu pickup slot doludur');
      }

      // A delivery address belongs to the authenticated account and is committed with the order.
      let orderDeliveryAddressId = deliveryAddressId;
      if (deliveryAddress && validatedData.saveAddress !== false) {
        if (!orderDeliveryAddressId) {
          const fields = checkoutAddressFields(deliveryAddressText, validatedData.customerName, validatedData.customerPhone, deliveryAddress.city ?? 'Bakı');
          const existing = await tx.query.addresses.findFirst({
            where: and(eq(addresses.userId, authenticatedUserId), eq(addresses.street, fields.street), eq(addresses.notes, fields.notes)),
          });
          if (existing) {
            orderDeliveryAddressId = existing.id;
            await tx.update(addresses).set({ ...fields, updatedAt: new Date() }).where(and(eq(addresses.id, existing.id), eq(addresses.userId, authenticatedUserId)));
          } else {
            const [saved] = await tx.insert(addresses).values({ ...fields, userId: authenticatedUserId }).returning({ id: addresses.id });
            orderDeliveryAddressId = saved.id;
          }
        }
        if (orderDeliveryAddressId) {
          await tx.update(addresses).set({ isDefault: false, updatedAt: new Date() }).where(eq(addresses.userId, authenticatedUserId));
          await tx.update(addresses).set({ isDefault: true, updatedAt: new Date() }).where(and(eq(addresses.id, orderDeliveryAddressId), eq(addresses.userId, authenticatedUserId)));
          await tx.update(users).set({ defaultAddressId: orderDeliveryAddressId, updatedAt: new Date() }).where(eq(users.id, authenticatedUserId));
        }
      }

      // ─── ORDER insert ────────────────────────────────────────────
      const [newOrder] = await tx
        .insert(orders)
        .values({
          id: validatedData.id,
          orderNumber,
          userId: authenticatedUserId,
          customerName: validatedData.customerName,
          customerEmail: validatedData.customerEmail || authenticatedEmail,
          customerPhone: validatedData.customerPhone,
          deliveryAddressId: orderDeliveryAddressId,
          whatsappHandoffAt: validatedData.whatsappHandoff ? new Date() : null,
          deliveryAddressText,
          address,
          subtotal: (price.subtotal / 100).toFixed(2),
          discountAmount: (price.discount / 100).toFixed(2),
          deliveryFee: (price.delivery / 100).toFixed(2),
          total: (price.total / 100).toFixed(2),
          bonusAmount: ((price.bonus ?? 0) / 100).toFixed(2),
          couponCode: null,
          couponDiscount: '0.00',
          status: validatedData.status || 'PENDING',
          paymentStatus: validatedData.paymentStatus || 'UNPAID',
          paymentMethod: validatedData.paymentMethod,

          // Tarix/time sahələri — safeValue/safeDate ilə
          deliveryDate: safeDate(validatedData.deliveryDate),
          deliveryTimeSlot: safeValue(validatedData.deliveryTimeSlot),
          courierId: null,
          trackingNumber: null,
          estimatedDelivery: safeDate(validatedData.estimatedDelivery),
          actualDelivery: safeDate(validatedData.actualDelivery),

          customerNotes: safeValue(validatedData.customerNotes),
          adminNotes: safeValue(validatedData.adminNotes),
          cancellationReason: null,
          rating: validatedData.rating ?? null,

          confirmedAt: safeDate(validatedData.confirmedAt),
          preparingAt: safeDate(validatedData.preparingAt),
          readyAt: safeDate(validatedData.readyAt),
          outForDeliveryAt: safeDate(validatedData.outForDeliveryAt),
          deliveredAt: safeDate(validatedData.deliveredAt),
          cancelledAt: safeDate(validatedData.cancelledAt),

          // PICKUP sahələri — "" → null
          pickupDate: pickupData.pickupDate,
          pickupTime: safeValue(pickupTime),
          pickupTimeSlot: safeValue(pickupTimeSlot),
          pickupSlotId: safeValue(pickupData.pickupSlotId),
          estimatedReadyAt: pickupData.pickupDate
            ? new Date(`${calendarDay(pickupData.pickupDate)}T${pickupTime}:00+04:00`)
            : null,
          pickupStatus: isPickup ? 'PENDING' : null,

          createdAt: safeDate(validatedData.createdAt) ?? new Date(),
          updatedAt: safeDate(validatedData.updatedAt) ?? new Date(),
        })
        .returning();

      if (!newOrder) {
        throw new Error('Sifariş yaradıla bilmədi');
      }

      /* Bonus istifadəsi — atomik debet: balans yetərli olmalıdır.
         advisory lock (userId) artıq saxlanılıb, bu addım yalnız
         eyni istifadəçinin paralel sifarişlərini ardıcıllşdırır. */
      const bonusUsed = price.bonus ?? 0;
      if (bonusUsed > 0) {
        const [debited] = await tx
          .update(users)
          .set({ bonusBalance: sql`${users.bonusBalance} - ${bonusUsed}` })
          .where(and(eq(users.id, authenticatedUserId), gte(users.bonusBalance, bonusUsed)))
          .returning({ bonusBalance: users.bonusBalance });
        if (!debited) {
          throw new Error('Bonus balansı kifayət deyil və ya dəyişib — sifarişi yenidən yoxlayın');
        }
        await tx.insert(bonusTransactions).values({
          userId: authenticatedUserId,
          orderId: newOrder.id,
          kind: 'REDEEM',
          amount: -bonusUsed,
          balanceAfter: debited.bonusBalance,
          note: `Sifariş #${orderNumber} — bonus istifadə edildi`,
        });
      }

      // ─── ORDER ITEMS insert ──────────────────────────────────────
      const itemsToInsert = resolvedItems.map((item) => {
        if (item.type === 'product') {
          return {
            orderId: newOrder.id,
            productId: item.productId,
            variantId: item.variantId,
            productName: item.productName,
            variantName: safeValue(item.variantName),
            basketId: null,
            basketVariantId: null,
            basketName: null,
            basketVariantName: null,
            qty: item.qty,
            unit: safeValue(item.unit),
            priceAtOrder: item.price.toFixed(2),
            costAtOrder:
              (item.costPrice != null ? item.costPrice.toFixed(2) : null),
            subtotal: (lineTotal(item.price, item.qty) / 100).toFixed(2),
            createdAt: new Date(),
          };
        } else {
          return {
            orderId: newOrder.id,
            productId: null,
            variantId: null,
            productName: item.basketName,
            variantName: safeValue(item.basketVariantName),
            basketId: item.basketId,
            basketVariantId: item.basketVariantId,
            basketName: item.basketName,
            basketVariantName: safeValue(item.basketVariantName),
            qty: item.qty,
            unit: item.unit,
            priceAtOrder: item.price.toFixed(2),
            costAtOrder: item.costAtOrder ?? null,
            subtotal: (lineTotal(item.price, item.qty) / 100).toFixed(2),
            createdAt: new Date(),
          };
        }
      });

      if (itemsToInsert.length > 0) {
        await tx.insert(orderItems).values(itemsToInsert);
      }

      const adminUsers = await tx.select({ id: users.id }).from(users)
        .where(inArray(users.role, ['ADMIN', 'SUPERADMIN', 'MANAGER']));
      newNotices = await tx.insert(notifications).values([
        {
          userId: authenticatedUserId,
          type: 'ORDER_CREATED',
          title: `Sifariş #${newOrder.orderNumber} qəbul edildi`,
          message: `Sifariş məbləği: ${newOrder.total} AZN. Mağazanın təsdiqi gözlənilir.`,
          refType: 'ORDER', refId: newOrder.id, channel: 'APP',
        },
        ...adminUsers.map(admin => ({
          userId: admin.id,
          type: 'ORDER_CREATED' as const,
          title: `Yeni sifariş #${newOrder.orderNumber}`,
          message: `${newOrder.total} AZN · ${resolvedItems.length} məhsul sətri · Təsdiq gözlənilir`,
          refType: 'ORDER', refId: newOrder.id, channel: 'APP' as const,
        })),
      ]).returning();

      return newOrder;
    });

    if (!result) {
      return NextResponse.json({ error: 'Yekun məbləğ dəyişdi. Yeni məbləği yoxlayın.', price: updatedPrice }, { status: 409 });
    }

    // ═══════════════════════════════════════════════════════════════════
    // NOTIFICATIONS
    // ═══════════════════════════════════════════════════════════════════
    await Promise.allSettled(newNotices.map(notice => sendRealtimeNotification(notice.userId, {
      type: notice.type, title: notice.title, message: notice.message,
      refId: notice.refId ?? undefined, refType: notice.refType ?? undefined,
    })));

    // ─── Complete order (with relations) ─────────────────────────────
    const completeOrder = await db.query.orders.findFirst({
      where: eq(orders.id, result.id),
      with: {
        user: { columns: { id: true, firstName: true, lastName: true, email: true } },
        items: {
          with: {
            product: true,
            variant: true,
          },
        },
        pickupSlot: true,
      },
    });

    return NextResponse.json(
      { message: 'Sifariş uğurla yaradıldı', order: customerOrder(completeOrder ?? { ...result, items: checkoutItemsSnapshot }) },
      { status: 201 }
    );
  } catch (error) {
    if (request.signal?.aborted || (error instanceof Error && (error.name === 'AbortError' || error.message === 'aborted'))) {
      return new NextResponse(null, { status: 499 });
    }
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Order POST error:', { error });

    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validasiya xətası', details: error.issues },
        { status: 400 }
      );
    }

    if (error instanceof Error) {
      if (
        error.message.toLowerCase().includes('stok') ||
        error.message.includes('doludur') ||
        error.message.includes('yer qalmayıb') ||
        error.message.includes('artıq dəyişdirilib')
      ) {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }

      if (
        error.message.includes('tapılmadı') ||
        error.message.includes('müəyyən edilə bilmədi') ||
        error.message.includes('seçilməlidir') ||
        error.message.includes('düzgün deyil') ||
        error.message.includes('tam ədəd')
      ) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json({ error: 'Sifariş yaradıla bilmədi' }, { status: 500 });
    }

    return NextResponse.json(
      { error: 'Sifariş yaradılarkən xəta baş verdi' },
      { status: 500 }
    );
  }
}
