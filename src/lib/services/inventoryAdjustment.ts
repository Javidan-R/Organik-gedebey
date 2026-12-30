import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { inventoryLogs, products, productVariants } from '@/lib/db/schema';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { visibleProducts } from '@/lib/db/product-visibility';
import { packMeasure, packsFromMeasuredQuantity, saleUnitSnapshot } from '@/lib/commerce/stock-measure';
import { receiptDetails, replenishedUnitCost } from '@/lib/commerce/replenishment';
import { logger } from '@/lib/logger';

const PRICE_ROLES = ['ADMIN', 'SUPERADMIN', 'MANAGER'];
const adjustStockSchema = z.object({
  expectedPrice: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).optional(),
  salePrice: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).optional(),
  operationId: z.uuid().optional(),
  unitCost: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).optional(),
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  /* Mal qəbulunda yeni variant (yeni ölçü/çeşid) birbaşa yaradıla bilər —
     variantId verilmədikdə newVariant mütləqdir. */
  newVariant: z.object({
    name: z.string().trim().min(1, 'Variant adı tələb olunur').max(120),
    unit: z.string().trim().min(1).max(50).optional(),
    basePrice: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/, 'Qiymət düzgün deyil').optional(),
    minStock: z.number().int().min(0).max(1000000).optional(),
    weight: z.string().regex(/^\d{1,6}(?:\.\d{1,3})?$/).refine(value => Number(value) > 0).optional(),
    batchNumber: z.string().trim().max(100).optional(),
    expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Son istifadə tarixi YYYY-MM-DD formatında olmalıdır').optional(),
    producedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'İstehsal tarixi YYYY-MM-DD formatında olmalıdır').optional(),
  }).optional(),
  measuredQuantity: z.string().regex(/^\d+(?:[.,]\d{1,3})?$/).optional(),
  delta: z.number().int().min(-1000000).max(1000000).refine(v => v !== 0, 'Delta sıfır ola bilməz'),
  notes: z.string().trim().max(500).optional(),
  /* Partiya məlumatları — həm mövcud, həm yeni variant üçün (yalnız qəbul). */
  batchNumber: z.string().trim().max(100).optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Son istifadə tarixi YYYY-MM-DD formatında olmalıdır').optional(),
  producedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'İstehsal tarixi YYYY-MM-DD formatında olmalıdır').optional(),
  type: z.enum(['ADJUSTMENT', 'PURCHASE', 'SPOILAGE']).default('ADJUSTMENT'),
}).refine(input => input.type === 'PURCHASE' || (!input.batchNumber && !input.expiresAt && !input.producedAt), {
  message: 'Partiya məlumatları yalnız mal qəbulunda qeyd olunur.', path: ['batchNumber'],
}).refine(input => Boolean(input.variantId) !== Boolean(input.newVariant), { message: 'Variant seçin və ya yeni variant yaradın.', path: ['variantId'] })
  .refine(input => input.type !== 'PURCHASE' || input.variantId || input.newVariant?.basePrice || input.salePrice, {
    message: 'Yeni variant üçün baza satış qiyməti tələb olunur.', path: ['newVariant'],
  })
  .refine(input => !input.newVariant || input.type === 'PURCHASE', {
    message: 'Yeni variant yalnız mal qəbulunda yaradıla bilər.', path: ['newVariant'],
  })
  .refine(input => input.type === 'ADJUSTMENT' || (
  input.type === 'PURCHASE' ? input.delta > 0 : input.delta < 0 && Boolean(input.notes)
), { message: 'Mal qəbulu üçün artım, xarab olma üçün azalma və səbəb tələb olunur.' });

export async function handleStockAdjustment(
  request: NextRequest,
  legacy?: { productId: string },
) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SUPERADMIN']);
    await requireCsrf(request);

    const raw = await request.json().catch(() => null);
    const body = legacy && raw && typeof raw === 'object' && !Array.isArray(raw)
      ? { ...raw, productId: legacy.productId, delta: raw.qtyChange,
          unitCost: typeof raw.costPerUnit === 'number' ? String(raw.costPerUnit) : raw.costPerUnit }
      : raw;
    const { operationId, unitCost, salePrice, expectedPrice, productId, variantId, newVariant, measuredQuantity, delta, notes, type, batchNumber, expiresAt, producedAt } = adjustStockSchema.parse(body);
    await assertManagedPermission(user.role, type === 'PURCHASE' ? 'inventory:intake' : type === 'SPOILAGE' ? 'inventory:spoilage' : 'inventory:write');
    /* Partiya sahələri: newVariant içindəki dəyərlər top-level-i üstləyir. */
    const batch = {
      batchNumber: batchNumber ?? newVariant?.batchNumber ?? null,
      expiresAt: expiresAt ?? newVariant?.expiresAt ?? null,
      producedAt: producedAt ?? newVariant?.producedAt ?? null,
    };

    if (salePrice !== undefined && (type !== 'PURCHASE' || !PRICE_ROLES.includes(user.role))) {
      return NextResponse.json({ error: 'Satış qiymətini dəyişmək üçün səlahiyyətli mal qəbulu tələb olunur.' }, { status: 403 });
    }
    if (newVariant && !PRICE_ROLES.includes(user.role)) return NextResponse.json({ error: "Yeni variant yaratmaq üçün məhsul idarəetmə səlahiyyəti lazımdır." }, { status: 403 });
    if (salePrice !== undefined && variantId && expectedPrice === undefined) {
      return NextResponse.json({ error: 'Qiyməti yeniləmək üçün cari baza qiymətini göndərin.' }, { status: 400 });
    }
    const requestedPrice = salePrice === undefined ? null : Number(salePrice).toFixed(2);

    const result = await db.transaction(async (tx) => {
      if (operationId) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${operationId}, 0))`);
        const [previous] = await tx.select().from(inventoryLogs).where(eq(inventoryLogs.id, operationId));
        if (previous) {
          const recorded = receiptDetails(previous.refType, previous.notes);
          const generatedNote = `Manual stok dəyişikliyi (${delta > 0 ? '+' : ''}${delta})`;
          const previousNote = recorded?.note ?? (previous.notes === generatedNote ? '' : previous.notes ?? '');
          /* newVariant ilə yaradılan variantın id-si yalnız log-da saxlanılır —
             təkrar sorğuda variantId göndərilmir, ona görə bu halda variant
             uyğunluğunu yoxlamırıq (productId/yoxlama qalanları nəzərə alınır). */
          if (previous.createdBy !== user.id || (variantId !== undefined && previous.variantId !== variantId) || previous.productId !== productId ||
              previous.qtyChange !== delta || previous.type !== type ||
              previousNote !== (notes ?? '') || (type === 'PURCHASE' &&
                (previous.costPerUnit == null ? unitCost !== undefined : unitCost === undefined || Number(previous.costPerUnit) !== Number(unitCost)))) return { error: 'Əməliyyat identifikatoru artıq istifadə olunub.' } as const;
          if ((recorded?.salePrice ?? null) !== requestedPrice) {
            return { error: 'Əməliyyat identifikatoru artıq istifadə olunub.' } as const;
          }
          const variant = legacy
            ? await tx.query.productVariants.findFirst({ where: and(eq(productVariants.id, variantId!), eq(productVariants.productId, productId)) })
            : undefined;
          return { newStock: previous.qtyAfter, log: previous, variant };
        }
      }
      const [product] = await tx.select({ cost: products.costPrice, basePrice: products.basePrice }).from(products)
        .where(and(eq(products.id, productId), visibleProducts)).for('update');
      if (!product) throw new Error('Məhsul tapılmadı və ya arxivdədir');

      /* Yeni variant: mal qəbulu zamanı məhsula yeni ölçü/çeşid əlavə olunur.
         Stok 0 ilə yaradılır, sonra aşağıdakı axın qəbul olunan miqdarı yazır. */
      let targetVariantId = variantId ?? null;
      if (!targetVariantId && newVariant) {
        const newPrice = newVariant.basePrice ?? salePrice ?? product.basePrice;
        if (newPrice == null) throw new Error('Yeni variant üçün satış qiyməti tələb olunur');
        const existingVariants = await tx.query.productVariants.findMany({ where: eq(productVariants.productId, productId) });
        const duplicate = existingVariants.some(item =>
          item.name.trim().toLocaleLowerCase('az') === newVariant.name.trim().toLocaleLowerCase('az') &&
          (item.unit ?? 'ədəd') === (newVariant.unit ?? 'ədəd') &&
          Number(item.weight ?? 0) === Number(newVariant.weight ?? 0) &&
          (item.batchNumber ?? null) === batch.batchNumber,
        );
        if (duplicate) throw new Error('Bu variant artıq mövcuddur. Qəbul üçün mövcud variantı seçin.');
        const existingDefault = existingVariants.find(item => item.isDefault);
        const [created] = await tx.insert(productVariants).values({
          productId,
          name: newVariant.name,
          basePrice: Number(newPrice).toFixed(2),
          costPrice: unitCost ?? null,
          stock: 0,
          minStock: newVariant.minStock ?? 10,
          weight: newVariant.weight ?? null,
          unit: newVariant.unit ?? 'ədəd',
          batchNumber: batch.batchNumber,
          batchDate: batch.producedAt ? new Date(`${batch.producedAt}T00:00:00`) : null,
          expiryDate: batch.expiresAt ? new Date(`${batch.expiresAt}T23:59:59`) : null,
          isDefault: !existingDefault,
        }).returning({ id: productVariants.id });
        targetVariantId = created.id;
        if (!existingDefault) await tx.update(products).set({ basePrice: Number(newPrice).toFixed(2), updatedAt: new Date() }).where(eq(products.id, productId));
      }
      if (!targetVariantId) throw new Error('Variant seçin və ya yeni variant yaradın');

      const [variant] = await tx
        .select({ stock: productVariants.stock, productId: productVariants.productId, unit: productVariants.unit, name: productVariants.name, weight: productVariants.weight, cost: productVariants.costPrice, price: productVariants.basePrice, isDefault: productVariants.isDefault })
        .from(productVariants)
        .where(and(eq(productVariants.id, targetVariantId), eq(productVariants.productId, productId)))
        .limit(1).for('update');

      if (!variant) {
        throw new Error('Variant tapılmadı');
      }
      if (measuredQuantity !== undefined) {
        const measure = packMeasure(variant);
        if (!measure || packsFromMeasuredQuantity(measuredQuantity, measure) !== Math.abs(delta)) {
          throw new Error('Miqdar variantın satış ölçüsünə tam uyğun deyil');
        }
      }


      if (requestedPrice !== null && expectedPrice !== undefined && Number(expectedPrice) !== Number(variant.price)) {
        return { error: 'Satış qiyməti dəyişib. Cari qiyməti yeniləyib yenidən yoxlayın.' } as const;
      }
      const oldStock = variant.stock;
      const newStock = oldStock + delta;

      if (newStock > 2_147_483_647) return { error: 'Stok həddi aşıldı.' } as const;
      if (newStock < 0) {
        throw new Error('Stok mənfi ola bilməz');
      }

      const knownCost = type === 'PURCHASE' ? unitCost : type === 'SPOILAGE' ? variant.cost ?? product.cost : null;
      const unitCents = knownCost == null ? null : Math.round(Number(knownCost) * 100);
      const totalCents = unitCents === null ? null : unitCents * Math.abs(delta);
      if (totalCents !== null && (totalCents < 0 || totalCents > 9_999_999_999)) {
        return { error: 'Stok hərəkətinin maya məbləği həddi aşır.' } as const;
      }
      const updatedCost = type === 'PURCHASE' && unitCost !== undefined
        ? replenishedUnitCost(oldStock, variant.cost, delta, unitCost) : variant.cost;
      // 2. Stoku yenilə
      /* Partiya məlumatları yalnız qəbulda və yalnız göndərilən sahələr
         üçün yenilənir — boş buraxılanlar mövcud dəyəəri silmir. */
      const batchPatch = type === 'PURCHASE' ? {
        ...(batch.batchNumber !== null ? { batchNumber: batch.batchNumber } : {}),
        ...(batch.producedAt !== null ? { batchDate: new Date(`${batch.producedAt}T00:00:00`) } : {}),
        ...(batch.expiresAt !== null ? { expiryDate: new Date(`${batch.expiresAt}T23:59:59`) } : {}),
      } : {};
      const [updatedVariant] = await tx
        .update(productVariants)
        .set({ stock: newStock, costPrice: updatedCost, ...(requestedPrice === null ? {} : { basePrice: requestedPrice }), ...batchPatch, updatedAt: new Date() })
        .where(eq(productVariants.id, targetVariantId)).returning();

      if (variant.isDefault && type === 'PURCHASE' && (unitCost !== undefined || requestedPrice !== null)) {
        await tx.update(products).set({
          ...(unitCost !== undefined ? { costPrice: updatedCost } : {}),
          ...(requestedPrice !== null ? { basePrice: requestedPrice } : {}),
          updatedAt: new Date(),
        }).where(eq(products.id, productId));
      }

      // 3. Inventory log yaz
      const [log] = await tx
        .insert(inventoryLogs)
        .values({
          ...(operationId ? { id: operationId } : {}),
          productId: variant.productId,
          variantId: targetVariantId,
          type,
          qtyChange: delta,
          qtyBefore: oldStock,
          qtyAfter: newStock,
          unit: saleUnitSnapshot(variant),
          costPerUnit: unitCents === null ? null : (unitCents / 100).toFixed(2),
          totalCost: totalCents === null ? null : (totalCents / 100).toFixed(2),
          refType: requestedPrice === null ? 'MANUAL' : 'MANUAL_RECEIPT_PRICE',
          refId: null,
          notes: requestedPrice !== null ? JSON.stringify({ note: notes ?? '', previousPrice: variant.price, salePrice: requestedPrice, previousCost: variant.cost, newCost: updatedCost }) : notes || `Manual stok dəyişikliyi (${delta > 0 ? '+' : ''}${delta})`,
          createdBy: user.id,
          createdAt: new Date(),
        })
        .returning();

      return { newStock, log, variant: updatedVariant };
    });

    if ('error' in result) return NextResponse.json({ error: result.error }, { status: 409 });
    revalidateTag('home-catalog', { expire: 0 });
    revalidateTag('catalog', { expire: 0 });
    if (legacy) return NextResponse.json({ variant: result.variant, newStock: result.newStock, logId: result.log.id });
    return NextResponse.json({
      success: true,
      newStock: result.newStock,
      logId: result.log.id,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    if (error instanceof Error && ['Variant tapılmadı', 'Məhsul tapılmadı və ya arxivdədir'].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message.includes('Stok mənfi ola bilməz')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    logger.error('[inventory/stock] POST error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
