import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { productDetailsSchema } from '@/lib/validations/productDetails';
import { cleanProductOrigin } from '@/lib/commerce/regions';
import { catalogStockChange, writeCatalogStockChanges } from '@/lib/services/catalogStockJournal';
import { CommerceError } from '@/lib/commerce/errors';
import { assertVariantVersion } from '@/lib/commerce/variant-edit-plan';
import { productUpdateError } from '@/lib/commerce/product-validation';
// src/app/api/admin/products/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { db } from '@/lib/db';
import { products, productVariants, productImages, productTags, orderItems, orders, basketProducts, cartItems, inventoryLogs, financePurchases, financeBatches, freshCampaigns, categories, wishlist } from '@/lib/db/schema';
import { eq, inArray, and, not, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';
import { formatProductWithRelations } from '@/lib/utils/productFormatter';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function protectedVariantIds(database: Pick<typeof db, 'selectDistinct'>, ids: string[]) {
  if (ids.length === 0) return [];

  const references = await Promise.all([
    database.selectDistinct({ id: orderItems.variantId }).from(orderItems).where(inArray(orderItems.variantId, ids)),
    database.selectDistinct({ id: basketProducts.productVariantId }).from(basketProducts).where(inArray(basketProducts.productVariantId, ids)),
    database.selectDistinct({ id: cartItems.variantId }).from(cartItems).where(inArray(cartItems.variantId, ids)),
    database.selectDistinct({ id: inventoryLogs.variantId }).from(inventoryLogs).where(inArray(inventoryLogs.variantId, ids)),
    database.selectDistinct({ id: financePurchases.variantId }).from(financePurchases).where(inArray(financePurchases.variantId, ids)),
    database.selectDistinct({ id: financeBatches.variantId }).from(financeBatches).where(inArray(financeBatches.variantId, ids)),
    database.selectDistinct({ id: freshCampaigns.variantId }).from(freshCampaigns).where(inArray(freshCampaigns.variantId, ids)),
  ]);
  return [...new Set(references.flat().flatMap(({ id }) => id ? [id] : []))];
}

function isValidUuid(id: unknown): id is string {
  return typeof id === 'string' && UUID_REGEX.test(id);
}

function hasDatabaseErrorCode(error: unknown, code: string): boolean {
  const failure = error as { code?: unknown; cause?: { code?: unknown } } | null;
  return failure?.code === code || failure?.cause?.code === code;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\wşəğüçıö\s-]/gi, '')
    .trim()
    .replace(/\s+/g, '-');
}

async function readAdminProduct(id: string) {
  const nonCancelled = sql`${orders.status} not in ('CANCELLED', 'REFUNDED')`;
  const [[product], variants, images, tags, [category], [soldRow], [orderRow], [basketRow], [cartRow], [wishRow]] = await Promise.all([
    db.select().from(products).where(eq(products.id, id)).limit(1),
    db.select().from(productVariants).where(eq(productVariants.productId, id)),
    db.select().from(productImages).where(eq(productImages.productId, id)),
    db.select().from(productTags).where(eq(productTags.productId, id)),
    db.select({ name: categories.name, slug: categories.slug })
      .from(products).innerJoin(categories, eq(categories.id, products.categoryId))
      .where(eq(products.id, id)).limit(1),
    db.select({ sold: sql<number>`coalesce(sum(${orderItems.qty}), 0)::int` })
      .from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(eq(orderItems.productId, id), nonCancelled)),
    db.select({ count: sql<number>`count(distinct ${orderItems.orderId})::int` })
      .from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(eq(orderItems.productId, id), nonCancelled)),
    db.select({ count: sql<number>`count(*)::int` }).from(basketProducts)
      .where(eq(basketProducts.productId, id)),
    db.select({ count: sql<number>`count(*)::int` }).from(cartItems)
      .where(eq(cartItems.productId, id)),
    db.select({ count: sql<number>`count(*)::int` }).from(wishlist)
      .where(eq(wishlist.productId, id)),
  ]);
  if (!product) return null;
  const formatted = formatProductWithRelations({ ...product, variants, images, tags });
  return {
    ...formatted,
    categoryName: category?.name ?? null,
    categorySlug: category?.slug ?? null,
    stats: {
      soldCount: Number(soldRow?.sold ?? 0),
      orderCount: Number(orderRow?.count ?? 0),
      basketCount: Number(basketRow?.count ?? 0),
      cartCount: Number(cartRow?.count ?? 0),
      wishlistCount: Number(wishRow?.count ?? 0),
    },
    protectedVariantIds: await protectedVariantIds(db, variants.map(variant => variant.id)),
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const { id } = await params;

    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Formatı düzgün olmayan ID' }, { status: 400 });
    }

    const product = await readAdminProduct(id);
    if (!product) return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 });
    return NextResponse.json({ product }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Product GET error:', { error });
    return NextResponse.json({ error: 'Server daxili xətası' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let productId = '';
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'products:write');
    await requireCsrf(request);
    const resolvedParams = await params;
    productId = resolvedParams.id;

    if (!isValidUuid(productId)) {
      return NextResponse.json({ error: 'Etibarsız Məhsul ID-si' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Formatı düzgün olmayan JSON payload' }, { status: 400 });
    }

    if (body.video != null && (typeof body.video !== 'string' || body.video.length > 2048 || !URL.canParse(body.video) || new URL(body.video).protocol !== 'https:')) {
      return NextResponse.json({ error: 'Video üçün düzgün HTTPS ünvanı tələb olunur' }, { status: 400 });
    }
    const details = productDetailsSchema.safeParse(body);
    if (!details.success) return NextResponse.json({ error: details.error.issues[0].message }, { status: 400 });
    const origin: unknown = body.originRegion;
    const normalizedOrigin = typeof origin === 'string' ? cleanProductOrigin(origin) : null;
    if (origin != null && (typeof origin !== 'string' || (normalizedOrigin?.length ?? 0) > 100)) {
      return NextResponse.json({ error: 'Mənşə mətni ən çox 100 simvol olmalıdır.' }, { status: 400 });
    }

    // 1. Mövcud məhsulun yoxlanılması
    const [existingProduct] = await db
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!existingProduct) {
      return NextResponse.json({ error: 'Yenilənəcək məhsul tapılmadı' }, { status: 404 });
    }

    const validationError = productUpdateError({ ...existingProduct, ...body });
    if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });
    const {
      name,
      slug: rawSlug,
      description,
      shortDescription,
      categoryId,
      basePrice,
      price,
      costPrice,
      unit,
      grade,
      minStock,
      originRegion,
      supplier,
      shelfLifeDays,
      storageConditions,
      isOrganic,
      isGlutenFree,
      isVegan,
      archived,
      isFeatured,
      isNewArrival,
      discountType,
      discountValue,
      discountStart,
      discountEnd,
      metaTitle,
      metaDescription,
      metaKeywords,
      variants,
      images,
      tags,
      arrivedAt,
      freshLabel,
      isHot,
      upcomingTime,
      flashDealStart,
      flashDealEnd,
    } = { ...existingProduct, ...body, basePrice: body.basePrice ?? body.price ?? existingProduct.basePrice };

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Məhsulun adı məcburidir' }, { status: 400 });
    }

    // 2. Unikal Slug Yoxlanışı (Başqa məhsulla toqquşmanı önləyir)
    let candidateSlug = (rawSlug?.trim() || slugify(name)) || `product-${productId.slice(0, 6)}`;
    const [slugConflict] = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, candidateSlug), not(eq(products.id, productId))))
      .limit(1);

    if (slugConflict) {
      candidateSlug = `${candidateSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    // 3. Qiymət və Rəqəm Normallaşdırmaları
    const parsedBase = Number(basePrice ?? price ?? 0);
    const parsedCost = Number(costPrice ?? 0);
    const finalBasePrice = isNaN(parsedBase) || parsedBase < 0 ? '0.00' : parsedBase.toFixed(2);
    const finalCostPrice = isNaN(parsedCost) || parsedCost < 0 ? '0.00' : parsedCost.toFixed(2);

    const safeDate = (d: unknown): Date | null => {
      if (!d || (typeof d !== "string" && typeof d !== "number")) return null;
      const parsed = new Date(d);
      return isNaN(parsed.getTime()) ? null : parsed;
    };

    const validGrades = ['A', 'B', 'C', 'UNSORTED'];
    const safeGrade = grade && validGrades.includes(String(grade).toUpperCase())
      ? (String(grade).toUpperCase() as 'A' | 'B' | 'C' | 'UNSORTED')
      : 'A';

    const validDiscounts = ['PERCENTAGE', 'FIXED'];
    const normalizedDiscountType = discountType ? String(discountType).toUpperCase() : null;
    const safeDiscountType = normalizedDiscountType && validDiscounts.includes(normalizedDiscountType)
      ? (normalizedDiscountType as 'PERCENTAGE' | 'FIXED')
      : null;

    // 4. Atomik Tranzaksiya
    await db.transaction(async (tx) => {
      const [locked] = await tx.select({ updatedAt: products.updatedAt }).from(products).where(eq(products.id, productId)).for('update');
      if (!locked) throw new CommerceError('Yenilənəcək məhsul tapılmadı', 404);
      const expectedVersion = typeof body.updatedAt === 'string' ? new Date(body.updatedAt).getTime() : existingProduct.updatedAt.getTime();
      if (locked.updatedAt.getTime() !== expectedVersion) {
        throw new CommerceError('Məhsul dəyişib. Redaktəni bağlayıb yenidən açın.', 409);
      }
      // ─── A. PRODUCTS UPDATE ──────────────────────────────────────
      await tx
        .update(products)
        .set({
          name: name.trim(),
          slug: candidateSlug,
          description: description?.trim() || null,
          shortDescription: shortDescription?.trim() || null,
          video: body.video === undefined ? existingProduct.video : body.video,
          ...details.data,
          categoryId: isValidUuid(categoryId) ? categoryId : null,
          basePrice: finalBasePrice,
          costPrice: finalCostPrice,
          discountType: safeDiscountType,
          discountValue: safeDiscountType && discountValue ? Math.max(0, Number(discountValue)).toFixed(2) : null,
          discountStart: safeDiscountType ? safeDate(discountStart) : null,
          discountEnd: safeDiscountType ? safeDate(discountEnd) : null,
          unit: unit || 'ədəd',
          grade: safeGrade,
          minStock: Math.max(0, Number(minStock ?? 10)),
          originRegion: originRegion === undefined ? existingProduct.originRegion : normalizedOrigin,
          supplier: supplier?.trim() || null,
          shelfLifeDays: shelfLifeDays ? Math.max(0, parseInt(String(shelfLifeDays), 10)) : null,
          storageConditions: storageConditions?.trim() || null,
          isOrganic: Boolean(isOrganic),
          isGlutenFree: Boolean(isGlutenFree),
          isVegan: Boolean(isVegan),
          archived: Boolean(archived),
          isFeatured: Boolean(isFeatured),
          isNewArrival: Boolean(isNewArrival),
          // "Bu Gün Gələnlər" marketinq sahələri — yalnız göndəriləndə yenilənir
          arrivedAt: arrivedAt === undefined ? existingProduct.arrivedAt : safeDate(arrivedAt),
          freshLabel: freshLabel === undefined ? existingProduct.freshLabel : (typeof freshLabel === 'string' ? freshLabel.trim().slice(0, 60) || null : null),
          isHot: isHot === undefined ? existingProduct.isHot : Boolean(isHot),
          upcomingTime: upcomingTime === undefined ? existingProduct.upcomingTime : (typeof upcomingTime === 'string' ? upcomingTime.trim().slice(0, 60) || null : null),
          flashDealStart: flashDealStart === undefined ? existingProduct.flashDealStart : safeDate(flashDealStart),
          flashDealEnd: flashDealEnd === undefined ? existingProduct.flashDealEnd : safeDate(flashDealEnd),
          metaTitle: metaTitle?.trim() || null,
          metaDescription: metaDescription?.trim() || null,
          metaKeywords: Array.isArray(metaKeywords) ? metaKeywords.filter(Boolean).map(String) : null,
          updatedAt: new Date(),
        })
        .where(eq(products.id, productId));

      // ─── B. VARIANTS UPSERT & FK SAFE RETENTION ─────────────────
      if (Array.isArray(variants) && variants.length > 0) {
        const existingVariants = await tx
          .select().from(productVariants).where(eq(productVariants.productId, productId)).for('update');

        const claimedIds = variants.flatMap((v: { id?: unknown }) => isValidUuid(v.id) ? [v.id] : []);
        const claimed = claimedIds.length ? await tx.select().from(productVariants).where(inArray(productVariants.id, claimedIds)) : [];
        if (claimed.some(row => row.productId !== productId)) throw new CommerceError('Variant başqa məhsula aiddir');
        const existingSet = new Set(existingVariants.map((v) => v.id));
        const incomingIds = new Set<string>();
        const stockChanges: ReturnType<typeof catalogStockChange>[] = [];

        for (let idx = 0; idx < variants.length; idx++) {
          const v = variants[idx];
          const vId = isValidUuid(v.id) ? v.id : crypto.randomUUID();
          incomingIds.add(vId);

          const previous = existingVariants.find(row => row.id === vId);
          if (previous) assertVariantVersion(previous, v);
          const vPriceNum = Number(v.price ?? v.basePrice ?? previous?.basePrice ?? parsedBase);
          const vCostNum = Number(v.costPrice ?? parsedCost);
          const vArrivalNum = Number(v.arrivalCost ?? 0);
          const vGrade = v.grade && validGrades.includes(String(v.grade).toUpperCase())
            ? (String(v.grade).toUpperCase() as 'A' | 'B' | 'C' | 'UNSORTED')
            : safeGrade;

          // Hər variant üçün toqquşmayan unikal SKU təminatı
          const cleanSku = v.sku === undefined ? previous?.sku ?? null : v.sku.trim() || null;

          const variantRow = {
            productId,
            name: (v.name || `Çeşid ${idx + 1}`).trim(),
            sku: cleanSku,
            basePrice: isNaN(vPriceNum) || vPriceNum < 0 ? finalBasePrice : vPriceNum.toFixed(2),
            costPrice: v.costPrice === undefined && previous ? previous.costPrice : vCostNum.toFixed(2),
            arrivalCost: v.arrivalCost === undefined && previous ? previous.arrivalCost : vArrivalNum.toFixed(2),
            stock: v.stock === undefined ? previous?.stock ?? 0 : Number(v.stock),
            minStock: Number(v.minStock ?? previous?.minStock ?? 10),
            unit: v.unit ?? previous?.unit ?? unit ?? 'ədəd',
            grade: v.grade === undefined && previous ? previous.grade : vGrade,
            batchDate: v.batchDate === undefined ? previous?.batchDate ?? null : safeDate(v.batchDate),
            batchNumber: v.batchNumber === undefined ? previous?.batchNumber ?? null : v.batchNumber?.trim() || null,
            expiryDate: v.expiryDate === undefined ? previous?.expiryDate ?? null : safeDate(v.expiryDate),
            weight: v.weight === undefined ? previous?.weight ?? null : v.weight != null ? String(v.weight) : null,
            dimensions: v.dimensions === undefined ? previous?.dimensions ?? null : v.dimensions?.trim() || null,
            isDefault: variants.some((entry: { isDefault?: boolean }) => entry.isDefault) ? Boolean(v.isDefault)
              : existingVariants.some(row => row.isDefault && variants.some((entry: { id?: string }) => entry.id === row.id)) ? Boolean(previous?.isDefault) : idx === 0,
            updatedAt: new Date(),
          };

          if (previous && previous.stock !== variantRow.stock && !v.updatedAt) {
            throw new CommerceError('Stoku dəyişmək üçün variantın son versiyasını yükləyin.', 409);
          }
          stockChanges.push(catalogStockChange(productId, previous?.stock ?? 0, {
            id: vId, stock: variantRow.stock, unit: variantRow.unit,
          }, user.id));

          if (existingSet.has(vId)) {
            await tx
              .update(productVariants)
              .set(variantRow)
              .where(eq(productVariants.id, vId));
          } else {
            await tx.insert(productVariants).values({
              id: vId,
              ...variantRow,
              createdAt: new Date(),
            });
          }
        }

        // Silinən variantlar üçün xarici açar (sifariş) qorunması
        const toDelete = [...existingSet].filter((x) => !incomingIds.has(x));
        if (toDelete.length > 0) {
          if ((await protectedVariantIds(tx, toDelete)).length) {
            throw new CommerceError('Bu variantla bağlı uçot qeydləri var. Redaktəni yenidən açın və satışı dayandırmaq üçün stokunu sıfırlayın.', 409);
          }
          await tx.delete(productVariants).where(inArray(productVariants.id, toDelete));
        }
        await writeCatalogStockChanges(tx, stockChanges);
      }

      if (Array.isArray(variants)) {
        const [primary] = await tx.select().from(productVariants).where(and(eq(productVariants.productId, productId), eq(productVariants.isDefault, true))).limit(1);
        if (primary) await tx.update(products).set({ basePrice: primary.basePrice, costPrice: primary.costPrice }).where(eq(products.id, productId));
      }

      // ─── C. PRODUCT IMAGES REFRESH ─────────────────────────────
      if (Array.isArray(images)) {
        await tx.delete(productImages).where(eq(productImages.productId, productId));

        const imageRows = images
          .map((img: unknown, idx: number) => {
            const image = img !== null && typeof img === "object"
              ? img as { url?: unknown; id?: unknown; altText?: unknown; alt?: unknown }
              : undefined;
            const url = typeof img === "string" ? img : image?.url;
            const imgUrl = typeof url === "string" ? url.trim() : "";
            const alt = image?.altText || image?.alt;
            if (!imgUrl) return null;
            return {
              id: isValidUuid(image?.id) ? image.id : crypto.randomUUID(),
              productId,
              url: imgUrl,
              altText: (typeof alt === "string" ? alt : name).trim(),
              displayOrder: idx,
              createdAt: new Date(),
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null);

        if (imageRows.length > 0) {
          await tx.insert(productImages).values(imageRows);
        }
      }

      // ─── D. PRODUCT TAGS REFRESH (onConflictDoNothing ilə) ──────
      if (Array.isArray(tags)) {
        await tx.delete(productTags).where(eq(productTags.productId, productId));

        const uniqueTags = Array.from(new Set(tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)));
        if (uniqueTags.length > 0) {
          const tagRows = uniqueTags.map((tag) => ({
            id: crypto.randomUUID(),
            productId,
            tag,
            createdAt: new Date(),
          }));

          await tx
            .insert(productTags)
            .values(tagRows)
            .onConflictDoNothing({ target: [productTags.productId, productTags.tag] });
        }
      }
    });

    revalidateTag('home-catalog', { expire: 0 });
    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json({ success: true, product: await readAdminProduct(productId) });
  } catch (error) {
    if (hasDatabaseErrorCode(error, '23505')) return NextResponse.json({ error: 'SKU və ya slug artıq istifadə olunur. Unikal dəyər daxil edin.' }, { status: 409 });
    if (error instanceof CommerceError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('PATCH /api/admin/products/[id] failure:', {
      productId,
      error,
    });

    return NextResponse.json(
      {
        error: 'Məhsul yenilənmədi',
        details: process.env.NODE_ENV === 'development' && error instanceof Error ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await assertManagedPermission(user.role, 'products:archive');
    await requireCsrf(request);
    const { id } = await params;

    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Formatı düzgün olmayan ID' }, { status: 400 });
    }

    await db.transaction(async tx => {
      const [product] = await tx.select({ id: products.id }).from(products).where(eq(products.id, id)).for('update');
      if (!product) throw new CommerceError('Məhsul tapılmadı', 404);
      const [movements, orders, compositions, carts, purchases, batches, campaigns] = await Promise.all([
        tx.select({ id: inventoryLogs.id }).from(inventoryLogs).where(eq(inventoryLogs.productId, id)).limit(1),
        tx.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.productId, id)).limit(1),
        tx.select({ id: basketProducts.id }).from(basketProducts).where(eq(basketProducts.productId, id)).limit(1),
        tx.select({ id: cartItems.id }).from(cartItems).where(eq(cartItems.productId, id)).limit(1),
        tx.select({ id: financePurchases.id }).from(financePurchases).where(eq(financePurchases.productId, id)).limit(1),
        tx.select({ id: financeBatches.id }).from(financeBatches).where(eq(financeBatches.productId, id)).limit(1),
        tx.select({ id: freshCampaigns.id }).from(freshCampaigns).where(eq(freshCampaigns.productId, id)).limit(1),
      ]);
      if ([movements, orders, compositions, carts, purchases, batches, campaigns].some(rows => rows.length)) {
        throw new CommerceError('Məhsulun uçot tarixçəsi və ya aktiv əlaqələri var. Arxivləmə əməliyyatından istifadə edin.', 409);
      }
      await tx.delete(products).where(eq(products.id, id));
    });

    revalidateTag('home-catalog', { expire: 0 });

    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json({ success: true, message: 'Məhsul uğurla silindi' });
  } catch (error) {
    if (hasDatabaseErrorCode(error, '23503')) return NextResponse.json({ error: 'Məhsul başqa qeyddə istifadə olunur. Məhsulu arxivləyin.' }, { status: 409 });
    if (error instanceof CommerceError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('DELETE /api/admin/products/[id] error:', { error });
    return NextResponse.json(
      { error: 'Məhsul silinərkən xəta baş verdi' },
      { status: 500 }
    );
  }
}