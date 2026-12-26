import { NextRequest, NextResponse } from 'next/server';
import { db, type Transaction } from '@/lib/db';
import { carts, cartItems, products, productVariants, productImages } from '@/lib/db/schema';
import { eq, and, sql, inArray, asc, desc, count } from 'drizzle-orm';
import { z } from 'zod';
import { requireCustomerAuth, AuthError } from '@/lib/auth';
import { loadVariantResolver } from '@/lib/utils/variant-utils';
import { CommerceError } from '@/lib/commerce/errors';
import { finalPrice, isDiscountActive } from '@/lib/calc';
import { MAX_LINE_QUANTITY, MAX_CART_LINES } from '@/lib/commerce/rules';
import { logger } from '@/lib/logger';

const privateHeaders = { 'Cache-Control': 'private, no-store' };
const quantity = z.number().int().min(1).max(MAX_LINE_QUANTITY);
const addSchema = z.object({
  productId: z.string().uuid().optional(), variantId: z.string().uuid().optional(),
  customName: z.string().trim().min(2).max(255).optional(),
  customPrice: z.number().min(0).max(10000).optional(),
  quantity: quantity.default(1), note: z.string().max(500).optional(),
}).refine(v => v.productId ? !v.customName && v.customPrice === undefined : Boolean(v.customName) && !v.variantId,
  'Kataloq məhsulu və fərdi məhsul məlumatlarını ayrı göndərin');
function failure(error: unknown) {
  if (error instanceof CommerceError || error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof z.ZodError || error instanceof SyntaxError) return NextResponse.json({ error: 'Validasiya xətası' }, { status: 400 });
  if (error instanceof Error && error.message.includes('tapılmadı')) return NextResponse.json({ error: error.message }, { status: 400 });
  logger.error('[cart] Request failed', { error });
  return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
}
async function lockCart(tx: Transaction, userId: string, create: boolean) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'cart:' + userId}))`);
  const [cart] = await tx.select().from(carts).where(and(eq(carts.userId, userId), eq(carts.status, 'active'))).orderBy(desc(carts.updatedAt), asc(carts.id)).limit(1);
  if (cart || !create) return cart;
  const [created] = await tx.insert(carts).values({ userId, status: 'active' }).returning();
  return created;
}

export async function GET(request: NextRequest) {
  try {
    const { user: { id: userId } } = await requireCustomerAuth(request);
    const [cart] = await db.select().from(carts).where(and(eq(carts.userId, userId), eq(carts.status, 'active'))).orderBy(desc(carts.updatedAt), asc(carts.id)).limit(1);
    if (!cart) return NextResponse.json({ cart: null, items: [], total: 0, itemCount: 0 }, { headers: privateHeaders });
    const rows = await db.select().from(cartItems).where(eq(cartItems.cartId, cart.id)).orderBy(asc(cartItems.createdAt), asc(cartItems.id));
    const ids = [...new Set(rows.flatMap(i => i.productId ? [i.productId] : []))];
    const variantIds = [...new Set(rows.flatMap(i => i.variantId ? [i.variantId] : []))];
    const [catalog, variants, images] = await Promise.all([
      ids.length ? db.select({ id: products.id, slug: products.slug, name: products.name, basePrice: products.basePrice, archived: products.archived, discountType: products.discountType, discountValue: products.discountValue, discountStart: products.discountStart, discountEnd: products.discountEnd }).from(products).where(inArray(products.id, ids)) : [],
      variantIds.length ? db.select({ id: productVariants.id, productId: productVariants.productId, name: productVariants.name, stock: productVariants.stock, basePrice: productVariants.basePrice, unit: productVariants.unit }).from(productVariants).where(inArray(productVariants.id, variantIds)) : [],
      ids.length ? db.selectDistinctOn([productImages.productId], {
        productId: productImages.productId, url: productImages.url,
      }).from(productImages).where(inArray(productImages.productId, ids))
        .orderBy(asc(productImages.productId), asc(productImages.displayOrder), asc(productImages.createdAt), asc(productImages.id)) : [],
    ]);
    const imageByProduct = new Map(images.map(image => [image.productId, image.url]));
    const productById = new Map(catalog.map(product => [product.id, product]));
    const variantById = new Map(variants.map(variant => [variant.id, variant]));
    const pricedAt = new Date();
    const items = rows.map(item => {
      const product = item.productId ? productById.get(item.productId) : undefined;
      const selected = item.variantId ? variantById.get(item.variantId) : undefined;
      const variant = selected?.productId === item.productId ? selected : undefined;
      const available = item.isCustomItem ? item.isAvailable : Boolean(product && !product.archived && variant && variant.stock >= (item.quantity ?? 1));
      const price = item.isCustomItem ? Number(item.adminPrice ?? item.customPrice ?? 0)
        : finalPrice(Number(variant?.basePrice ?? product?.basePrice ?? 0),
            product && isDiscountActive(product, pricedAt) ? product.discountType : null, Number(product?.discountValue ?? 0));
      return { ...item, product: product ?? null, variant: variant ?? null, name: product?.name ?? item.customName ?? '',
        price, image: item.productId ? imageByProduct.get(item.productId) ?? '' : '', quantity: item.quantity ?? 1, isAvailable: available };
    });
    const total = items.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0) / 100;
    return NextResponse.json({ cart: { ...cart, items }, items, total, itemCount: items.reduce((sum, i) => sum + i.quantity, 0) }, { headers: privateHeaders });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    const { user: { id: userId } } = await requireCustomerAuth(request);
    const data = addSchema.parse(await request.json());
    const item = await db.transaction(async tx => {
      const cart = await lockCart(tx, userId, true);
      if (!cart) throw new Error('Səbət yaradıla bilmədi');
      const resolved = data.productId
        ? (await loadVariantResolver([data.productId], tx))(data.productId, data.variantId) : null;
      if (!resolved) {
        const [existingCount] = await tx.select({ value: count() }).from(cartItems).where(eq(cartItems.cartId, cart.id));
        if ((existingCount?.value ?? 0) >= MAX_CART_LINES) throw new CommerceError('Səbətə ən çox 50 seçim əlavə etmək olar', 409);
        const [created] = await tx.insert(cartItems).values({ cartId: cart.id, customName: data.customName,
          customPrice: String(data.customPrice ?? 0), quantity: data.quantity, isCustomItem: true, note: data.note }).returning();
        return created;
      }
      const [existing] = await tx.select().from(cartItems).where(and(eq(cartItems.cartId, cart.id),
        eq(cartItems.productId, resolved.productId), eq(cartItems.variantId, resolved.variantId))).limit(1);
      const requested = (existing?.quantity ?? 0) + data.quantity;
      if (requested > MAX_LINE_QUANTITY || requested > resolved.stock) throw new CommerceError('Stok kifayət deyil', 409);
      if (existing) {
        const [updated] = await tx.update(cartItems).set({ quantity: requested, updatedAt: new Date() })
          .where(eq(cartItems.id, existing.id)).returning();
        return updated;
      }
      const [existingCount] = await tx.select({ value: count() }).from(cartItems).where(eq(cartItems.cartId, cart.id));
      if ((existingCount?.value ?? 0) >= MAX_CART_LINES) throw new CommerceError('Səbətə ən çox 50 seçim əlavə etmək olar', 409);
      const [created] = await tx.insert(cartItems).values({ cartId: cart.id, productId: resolved.productId,
        variantId: resolved.variantId, quantity: data.quantity, note: data.note }).returning();
      return created;
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) { return failure(error); }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user: { id: userId } } = await requireCustomerAuth(request);
    const itemId = z.string().uuid().parse(request.nextUrl.searchParams.get('itemId'));
    const data = z.object({ quantity }).parse(await request.json());
    const item = await db.transaction(async tx => {
      const cart = await lockCart(tx, userId, false);
      if (!cart) throw new CommerceError('Bənd tapılmadı', 404);
      const [existing] = await tx.select().from(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id))).limit(1);
      if (!existing) throw new CommerceError('Bənd tapılmadı', 404);
      if (existing.productId) {
        const variant = (await loadVariantResolver([existing.productId], tx))(existing.productId, existing.variantId);
        if (data.quantity > variant.stock) throw new CommerceError('Stok kifayət deyil', 409);
      }
      const [updated] = await tx.update(cartItems).set({ quantity: data.quantity, updatedAt: new Date() }).where(eq(cartItems.id, itemId)).returning();
      return updated;
    });
    return NextResponse.json({ item });
  } catch (error) { return failure(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user: { id: userId } } = await requireCustomerAuth(request);
    const itemId = request.nextUrl.searchParams.get('itemId');
    if (itemId) z.string().uuid().parse(itemId);
    await db.transaction(async tx => {
      const cart = await lockCart(tx, userId, false);
      if (!cart) return;
      await tx.delete(cartItems).where(itemId ? and(eq(cartItems.cartId, cart.id), eq(cartItems.id, itemId)) : eq(cartItems.cartId, cart.id));
    });
    return NextResponse.json({ success: true });
  } catch (error) { return failure(error); }
}
