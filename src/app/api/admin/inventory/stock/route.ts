import { assertManagedPermission } from '@/lib/auth/role-policy-server';
// src/app/api/admin/inventory/stock/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { packMeasure } from '@/lib/commerce/stock-measure';
import { receiptDetails } from '@/lib/commerce/replenishment';
import { db } from '@/lib/db';
import { productVariants, inventoryLogs, products } from '@/lib/db/schema';
import { eq, and, asc, desc, gte, lt, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { handleStockAdjustment } from '@/lib/services/inventoryAdjustment';
import { z } from 'zod';
import { businessDayRange, isBusinessDate } from '@/lib/commerce/reporting';
import { visibleProducts } from '@/lib/db/product-visibility';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SUPERADMIN']);
    await assertManagedPermission(user.role, 'inventory:read');
    if (request.nextUrl.searchParams.get('view') === 'catalog') {
      const rows = await db.query.products.findMany({
        where: visibleProducts,
        columns: { id: true, name: true },
        with: { variants: { columns: { id: true, name: true, stock: true, basePrice: true, costPrice: true, unit: true, sku: true, weight: true }, orderBy: [desc(productVariants.isDefault), asc(productVariants.createdAt), asc(productVariants.id)] } },
        orderBy: [asc(products.name), asc(products.id)],
      });
      return NextResponse.json(rows.map(row => ({
        productId: row.id, productName: row.name, variants: row.variants,
      })), { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const type = z.enum(['PURCHASE', 'SPOILAGE']).safeParse(request.nextUrl.searchParams.get('type'));
    if (!type.success) return NextResponse.json({ error: 'Əməliyyat növü yanlışdır.' }, { status: 400 });
    const date = request.nextUrl.searchParams.get('date');
    if (date !== null && !isBusinessDate(date)) return NextResponse.json({ error: 'Tarix yanlışdır.' }, { status: 400 });
    const range = date ? businessDayRange(date) : null;
    const paginated = request.nextUrl.searchParams.get('view') === 'history';
    const page = z.coerce.number().int().min(1).max(1000).safeParse(request.nextUrl.searchParams.get('page') ?? '1');
    if (!page.success) return NextResponse.json({ error: 'Səhifə nömrəsi düzgün deyil.' }, { status: 400 });
    const limit = paginated ? 30 : 100;
    const conditions = and(eq(inventoryLogs.type, type.data), range ? gte(inventoryLogs.createdAt, range.start) : undefined,
      range ? lt(inventoryLogs.createdAt, range.end) : undefined);
    const list = db.select({
      id: inventoryLogs.id, productId: inventoryLogs.productId, variantId: inventoryLogs.variantId,
      productName: products.name, variantName: productVariants.name, unit: inventoryLogs.unit,
      quantity: inventoryLogs.qtyChange, before: inventoryLogs.qtyBefore, after: inventoryLogs.qtyAfter,
      notes: inventoryLogs.notes, createdAt: inventoryLogs.createdAt,
      unitCost: inventoryLogs.costPerUnit, totalCost: inventoryLogs.totalCost,
      refType: inventoryLogs.refType,
    }).from(inventoryLogs)
      .leftJoin(products, eq(products.id, inventoryLogs.productId))
      .leftJoin(productVariants, eq(productVariants.id, inventoryLogs.variantId))
      .where(conditions)
      .orderBy(desc(inventoryLogs.createdAt), desc(inventoryLogs.id)).limit(limit).offset((page.data - 1) * limit);
    const [rows, aggregate, groupedUnits] = await Promise.all([
      list,
      paginated ? db.select({
        count: sql<number>`count(*)`.mapWith(Number),
        totalIn: sql<number>`coalesce(sum(${inventoryLogs.qtyChange}) filter (where ${inventoryLogs.qtyChange} > 0), 0)`.mapWith(Number),
        totalOut: sql<number>`0 - coalesce(sum(${inventoryLogs.qtyChange}) filter (where ${inventoryLogs.qtyChange} < 0), 0)`.mapWith(Number),
        costSum: sql<string>`coalesce(sum(${inventoryLogs.totalCost}), 0)`.mapWith(String),
      }).from(inventoryLogs).where(conditions) : [],
      paginated ? db.select({
        unit: inventoryLogs.unit, variantName: productVariants.name,
        incoming: sql<number>`coalesce(sum(${inventoryLogs.qtyChange}) filter (where ${inventoryLogs.qtyChange} > 0), 0)`.mapWith(Number),
        outgoing: sql<number>`0 - coalesce(sum(${inventoryLogs.qtyChange}) filter (where ${inventoryLogs.qtyChange} < 0), 0)`.mapWith(Number),
      }).from(inventoryLogs).leftJoin(productVariants, eq(productVariants.id, inventoryLogs.variantId))
        .where(conditions).groupBy(inventoryLogs.unit, productVariants.name) : [],
    ]);
    const items = rows.map(({ refType, notes, ...row }) => {
      const receipt = receiptDetails(refType, notes);
      return { ...row, notes: receipt?.note ?? notes, previousPrice: receipt?.previousPrice ?? null, salePrice: receipt?.salePrice ?? null };
    });
    const unitTotals = new Map<string, { unit: string; incoming: number; outgoing: number }>();
    for (const row of groupedUnits) {
      const measure = packMeasure({ name: row.variantName, unit: row.unit });
      const unit = measure?.unit ?? row.unit ?? 'ədəd';
      const multiplier = measure?.amountMilli ?? 1000;
      const total = unitTotals.get(unit) ?? { unit, incoming: 0, outgoing: 0 };
      total.incoming += row.incoming * multiplier;
      total.outgoing += row.outgoing * multiplier;
      unitTotals.set(unit, total);
    }
    const summary = {
      ...(aggregate[0] ?? { count: 0, totalIn: 0, totalOut: 0, costSum: '0' }),
      units: [...unitTotals.values()].map(row => ({ ...row, incoming: row.incoming / 1000, outgoing: row.outgoing / 1000 })),
    };
    return NextResponse.json(paginated ? {
      items, summary,
      pagination: { page: page.data, totalPages: Math.ceil(summary.count / limit) },
    } : items, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[inventory/stock] GET error:', error);
    return NextResponse.json({ error: 'Stok tarixçəsi yüklənmədi.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return handleStockAdjustment(request);
}
