import { type NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
import { db } from '@/lib/db';
import { products, productImages, productVariants, wishlist } from '@/lib/db/schema';
import { visibleProducts } from '@/lib/db/product-visibility';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

const headers = { 'Cache-Control': 'private, no-store' };
const saveSchema = z.object({ productId: z.uuid(), variantId: z.uuid().optional() });
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers });
const fail = (error: unknown) => {
  if (error instanceof AuthError) return json({ error: error.message }, error.status);
  logger.error('Account wishlist failed', { error });
  return json({ error: 'Bəyəndiklərim yenilənmədi.' }, 503);
};

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const items = await db.query.wishlist.findMany({
      where: eq(wishlist.userId, user.id),
      columns: { id: true, variantId: true, productId: true, createdAt: true },
      orderBy: (item, { desc }) => [desc(item.createdAt)],
      with: {
        product: {
          columns: { name: true, slug: true, archived: true },
          with: { images: { columns: { url: true }, limit: 1, orderBy: [asc(productImages.displayOrder), asc(productImages.id)] } },
        },
      },
    });
    return json({ items });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  if (!isTrustedMutationOrigin(request)) return json({ error: 'Sorğu qəbul edilmədi.' }, 403);
  const { allowed, retryAfterSec } = checkRateLimit('account:wishlist', getClientIp(request), 20, 60_000);
  if (!allowed) {
    const response = rateLimitResponse('Çox sayda cəhd. Bir az sonra yenidən yoxlayın.', retryAfterSec);
    return NextResponse.json(response.body, { status: response.status, headers: { ...response.headers, ...headers } });
  }
  try {
    const { user } = await requireCustomerAuth(request);
    const parsed = saveSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Məhsul və variant düzgün göstərilməyib.' }, 400);
    const { productId, variantId } = parsed.data;
    const [product] = await db.select({ id: products.id }).from(products)
      .where(and(eq(products.id, productId), visibleProducts)).limit(1);
    if (!product) return json({ error: 'Məhsul tapılmadı.' }, 404);
    if (variantId) {
      const [variant] = await db.select({ id: productVariants.id }).from(productVariants)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId))).limit(1);
      if (!variant) return json({ error: 'Variant tapılmadı.' }, 404);
    }
    const [item] = await db.insert(wishlist).values({ userId: user.id, productId, variantId })
      .onConflictDoNothing({ target: [wishlist.userId, wishlist.productId] })
      .returning({ id: wishlist.id, productId: wishlist.productId, variantId: wishlist.variantId });
    return json({ success: true, item }, item ? 201 : 200);
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!isTrustedMutationOrigin(request)) return json({ error: 'Sorğu qəbul edilmədi.' }, 403);
  try {
    const { user } = await requireCustomerAuth(request);
    const parsed = z.uuid().safeParse(new URL(request.url).searchParams.get('productId'));
    if (!parsed.success) return json({ error: 'Məhsul düzgün göstərilməyib.' }, 400);
    await db.delete(wishlist).where(and(eq(wishlist.userId, user.id), eq(wishlist.productId, parsed.data)));
    return json({ success: true });
  } catch (error) {
    return fail(error);
  }
}
