// src/app/api/admin/inventory/route.ts
import { receiptDetails } from '@/lib/commerce/replenishment';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { inventoryLogs, productVariants } from '@/lib/db/schema';
import { eq, desc, and, gte, lt, sql, type SQL } from 'drizzle-orm';
import { isBusinessDate, businessDayRange } from '@/lib/commerce/reporting';
import { requireCsrf } from '@/lib/csrf';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';

const createInventoryLogSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  type: z.enum(['PURCHASE', 'SALE', 'RETURN', 'ADJUSTMENT', 'SPOILAGE', 'TRANSFER']),
  qtyChange: z.number().int().min(-1_000_000).max(1_000_000).refine(value => value !== 0),
  notes: z.string().trim().max(500).optional(),
  costPerUnit: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).optional(),
});

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SUPERADMIN']);

    const { searchParams } = new URL(request.url);
    
    const { limit, offset, page } = parsePaginationParams(searchParams);
    const type = searchParams.get('type');
    const productId = searchParams.get('productId');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');

    const conditions: SQL[] = [];

    if (type) {
      const value = inventoryLogs.type.enumValues.find(option => option === type);
      if (!value) return NextResponse.json({ error: 'Filtr dəyəri düzgün deyil' }, { status: 400 });
      conditions.push(eq(inventoryLogs.type, value));
    }

    if (productId) {
      if (!z.uuid().safeParse(productId).success) {
        return NextResponse.json({ error: 'Məhsul ID-si düzgün deyil' }, { status: 400 });
      }
      conditions.push(eq(inventoryLogs.productId, productId));
    }

    if (dateFrom && !isBusinessDate(dateFrom)) {
      return NextResponse.json({ error: 'Başlanğıc tarix düzgün deyil (YYYY-MM-DD)' }, { status: 400 });
    }
    if (dateTo && !isBusinessDate(dateTo)) {
      return NextResponse.json({ error: 'Son tarix düzgün deyil (YYYY-MM-DD)' }, { status: 400 });
    }
    if (dateFrom) conditions.push(gte(inventoryLogs.createdAt, businessDayRange(dateFrom).start));
    if (dateTo) conditions.push(lt(inventoryLogs.createdAt, businessDayRange(dateTo).end));

    const logsData = await db.query.inventoryLogs.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      with: {
        product: {
          columns: {
            id: true,
            name: true,
            slug: true,
          },
        },
        variant: {
          columns: {
            id: true,
            name: true,
            sku: true,
          },
        },
        createdBy: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [desc(inventoryLogs.createdAt)],
      limit,
      offset,
    });

    const totalResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(inventoryLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    const count = Number(totalResult[0]?.count ?? 0);

    return NextResponse.json({
      logs: logsData.map(row => {
        const receipt = receiptDetails(row.refType, row.notes);
        return receipt ? { ...row, notes: receipt.note, previousPrice: receipt.previousPrice, salePrice: receipt.salePrice } : row;
      }),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Inventory GET error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SUPERADMIN']);

    await requireCsrf(request);
    const body = await request.json().catch(() => null);
    const validatedData = createInventoryLogSchema.parse(body);

    if (validatedData.type === 'SPOILAGE' && !validatedData.notes) {
      return NextResponse.json({ error: 'Xarab olma səbəbini yazın.' }, { status: 400 });
    }

    // Daxilolma müsbət, satış və xarab olma mənfi olmalıdır.
    if (validatedData.type === 'PURCHASE' || validatedData.type === 'RETURN' || validatedData.type === 'TRANSFER') {
      if (validatedData.qtyChange <= 0) {
        return NextResponse.json({ error: 'Bu əməliyyat üçün miqdar müsbət olmalıdır' }, { status: 400 });
      }
    } else if (validatedData.type === 'SPOILAGE' || validatedData.type === 'SALE' || validatedData.type === 'ADJUSTMENT') {
      if (validatedData.qtyChange >= 0 && validatedData.type !== 'ADJUSTMENT') {
        return NextResponse.json({ error: 'Bu əməliyyat üçün miqdar mənfi olmalıdır' }, { status: 400 });
      }
    }

    if (!validatedData.variantId) {
      return NextResponse.json({ error: 'Stok hərəkəti üçün variant seçilməlidir' }, { status: 400 });
    }

    const newLog = await db.transaction(async (tx) => {
      const [variant] = await tx
        .select({ stock: productVariants.stock })
        .from(productVariants)
        .where(and(eq(productVariants.id, validatedData.variantId!), eq(productVariants.productId, validatedData.productId)))
        .limit(1)
        .for('update');

      if (!variant) {
        throw Object.assign(new Error('Variant tapılmadı'), { status: 404 });
      }

      const qtyBefore = variant.stock;
      const qtyAfter = qtyBefore + validatedData.qtyChange;

      if (qtyAfter < 0) {
        throw Object.assign(new Error('Stok mənfi ola bilməz'), { status: 400 });
      }

      const totalCents = validatedData.costPerUnit
        ? Math.round(Number(validatedData.costPerUnit) * 100) * Math.abs(validatedData.qtyChange)
        : null;
      if (qtyAfter > 2_147_483_647 || (totalCents !== null && totalCents > 9_999_999_999)) {
        throw Object.assign(new Error('Stok və ya məbləğ həddi aşıldı.'), { status: 400 });
      }

      const [log] = await tx
        .insert(inventoryLogs)
        .values({
          productId: validatedData.productId,
          variantId: validatedData.variantId,
          type: validatedData.type,
          qtyChange: validatedData.qtyChange,
          qtyBefore,
          qtyAfter,
          costPerUnit: validatedData.costPerUnit,
          totalCost: totalCents === null ? null : (totalCents / 100).toFixed(2),
          notes: validatedData.notes,
          createdBy: user.id,
          createdAt: new Date(),
        })
        .returning();

      await tx
        .update(productVariants)
        .set({ stock: qtyAfter, updatedAt: new Date() })
        .where(and(eq(productVariants.id, validatedData.variantId!), eq(productVariants.productId, validatedData.productId)));

      return log;
    });

    return NextResponse.json({ log: newLog }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    const status = (error as { status?: number })?.status;
    if (status === 400 || status === 404) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Xəta' }, { status });
    }
    logger.error('Inventory POST error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}