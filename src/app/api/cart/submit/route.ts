// src/app/api/cart/submit/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { carts, cartItems, users, notifications } from '@/lib/db/schema';
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import { requireCustomerAuth, AuthError } from '@/lib/auth';
import { loadVariantResolver } from '@/lib/utils/variant-utils';
import { lineTotal, MAX_LINE_QUANTITY, MAX_CART_LINES } from '@/lib/commerce/rules';
import { CommerceError } from '@/lib/commerce/errors';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';
import { sendRealtimeNotification } from '@/lib/pusher/server';

const itemSchema = z.object({
  productId: z.string().uuid().optional(),
  variantId: z.string().uuid().optional(),
  isCustom: z.boolean().default(false),
  customName: z.string().trim()
    .min(2, 'Xüsusi məhsul adı ən az 2 simvol olmalıdır')
    .max(100, 'Xüsusi məhsul adı 100 simvoldan çox ola bilməz')
    .optional(),
  estimatedPrice: z.number()
    .min(0, 'Qiymət mənfi ola bilməz')
    .max(10000, 'Qiymət çox yüksəkdir')
    .optional(),
  note: z.string()
    .max(500, 'Qeyd 500 simvoldan çox ola bilməz')
    .optional(),
  quantity: z.number()
    .int('Miqdar tam ədəd olmalıdır')
    .min(1, 'Miqdar ən az 1 olmalıdır')
    .max(100, 'Miqdar 100-dən çox ola bilməz')
    .default(1),
}).refine(
  (v) => (v.isCustom ? !!v.customName : !!v.productId),
  { message: 'Kataloq məhsulu üçün productId, xüsusi məhsul üçün customName tələb olunur' }
);

const submitSchema = z.object({
  customerPhone: z.string().trim().max(20)
    .transform(value => value.replace(/[\s()-]/g, ''))
    .pipe(z.string().regex(/^\+?[0-9]{9,15}$/, 'Telefon nömrəsi düzgün formatda deyil')),
  customerNote: z.string()
    .max(1000, 'Qeyd 1000 simvoldan çox ola bilməz')
    .optional(),
  items: z.array(itemSchema)
    .min(1, 'Ən azı bir məhsul əlavə edin')
    .max(MAX_CART_LINES, 'Bir sifarişdə 50-dən çox məhsul ola bilməz'),
}).transform((data) => {
  // Sanitize input data
  return {
    ...data,
    customerNote: data.customerNote?.trim() || null,
    items: data.items.map(item => ({
      ...item,
      customName: item.customName?.trim() || null,
      note: item.note?.trim() || null,
    })),
  };
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit('cart:submit', ip, 10, 60 * 1000); // 10 requests per minute
  if (!limit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayda sorğu. 1 dəqiqə sonra yenidən cəhd edin.',
      limit.retryAfterSec
    );
    return NextResponse.json(body, { status, headers });
  }

  try {
    const { user: { id: userId } } = await requireCustomerAuth(request);
    const body = await request.json().catch(() => null);
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validasiya xətası', details: parsed.error.issues },
        { status: 400 }
      );
    }
    const data = parsed.data; // This includes the sanitized data from transform

    const result = await db.transaction(async (tx) => {
      const resolve = await loadVariantResolver(data.items.flatMap(item =>
        !item.isCustom && item.productId ? [item.productId] : [],
      ), tx);
      const lines: Array<{ item: typeof data.items[number]; variant: ReturnType<typeof resolve> | null }> = [];
      const catalogLines = new Map<string, typeof lines[number]>();
      for (const item of data.items) {
        if (item.isCustom || !item.productId) {
          lines.push({ item, variant: null });
          continue;
        }
        let variant: ReturnType<typeof resolve>;
        try {
          variant = resolve(item.productId, item.variantId);
        } catch {
          throw new CommerceError('Seçilmiş məhsul və ya variant kataloqda mövcud deyil', 400);
        }
        const existing = catalogLines.get(variant.variantId);
        if (!existing) {
          const line = { item: { ...item }, variant };
          catalogLines.set(variant.variantId, line);
          lines.push(line);
          continue;
        }
        if (existing.item.note !== item.note) throw new CommerceError('Eyni məhsul variantı üçün qeydləri birləşdirin', 400);
        const quantity = existing.item.quantity + item.quantity;
        if (quantity > MAX_LINE_QUANTITY) throw new CommerceError('Məhsulun cəmi miqdarı 100-dən çox ola bilməz', 400);
        existing.item.quantity = quantity;
      }
      const totalCents = lines.reduce((sum, { item, variant }) =>
        sum + lineTotal(variant?.price ?? item.estimatedPrice ?? 0, item.quantity), 0);
      if (totalCents > 5_000_000) throw new CommerceError('Ümumi məbləğ 50,000 AZN-dən çox ola bilməz', 400);
      const totalEstimated = totalCents / 100;
      const [cart] = await tx
        .insert(carts)
        .values({
          userId,
          status: 'submitted',
          customerPhone: data.customerPhone,
          customerNote: data.customerNote ?? null,
          isCustom: true,
          customNote: `Təxmini məbləğ: ${totalEstimated.toFixed(2)} AZN`,
          updatedAt: new Date(),
        })
        .returning();

      await tx.insert(cartItems).values(
        lines.map(({ item, variant }) => ({
          cartId: cart.id,
          productId: item.isCustom ? null : item.productId ?? null,
          variantId: variant?.variantId ?? null,
          isCustomItem: item.isCustom,
          customName: item.isCustom ? item.customName : null,
          customPrice: item.isCustom && item.estimatedPrice != null ? String(item.estimatedPrice) : null,
          quantity: item.quantity,
          note: item.note ?? null,
        }))
      );

      return { cart, totalEstimated };
    });

    // ✅ Adminlərə bildiriş (best-effort — notifications sxeminə uyğunlaşdırıldı)
    try {
      const admins = await db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.role, ['ADMIN', 'SUPERADMIN', 'MANAGER']));

      if (admins.length > 0) {
        const notices = await db.insert(notifications).values(
          admins.map((a): typeof notifications.$inferInsert => ({
            userId: a.id,
            type: 'SYSTEM',
            title: 'Yeni Səbət Sorğusu',
            message: `Yeni "Öz Səbətini Qur" sorğusu — təxmini ${result.totalEstimated.toFixed(2)} ₼`,
            refType: 'basket',
            refId: result.cart.id,
            channel: 'APP',
            isRead: false,
            createdAt: new Date(),
          }))
        ).returning({ userId: notifications.userId, type: notifications.type, title: notifications.title, message: notifications.message, refId: notifications.refId, refType: notifications.refType });
        await Promise.allSettled(notices.map(notice => sendRealtimeNotification(notice.userId, {
          type: notice.type, title: notice.title, message: notice.message,
          refId: notice.refId ?? undefined, refType: notice.refType ?? undefined,
        })));
      }
    } catch (notifyError) {
      // Bildiriş sxemi fərqli ola bilər — əsas axını bloklamırıq, sadəcə loglayırıq.
      logger.warn('[cart/submit] Bildiriş yaradıla bilmədi:', notifyError);
    }

    return NextResponse.json({ cart: result.cart }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError || error instanceof CommerceError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Cart submit error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}