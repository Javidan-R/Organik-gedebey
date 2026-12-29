import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { orders, whatsappMessages } from '@/lib/db/schema';
import { desc, eq, and, sql, isNotNull } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { whatsappPhone } from '@/lib/whatsapp-link';
import { z } from 'zod';
import { WHATSAPP_STAFF_ROLES } from '@/lib/auth/staff-roles';
import { parsePaginationParams } from '@/lib/validation';

const headers = { 'Cache-Control': 'private, no-store' };
const phoneSchema = z.string().trim().regex(/^\+[1-9]\d{7,14}$/);

export async function GET(req: NextRequest) {
  try {
    await requireAuth(req, [...WHATSAPP_STAFF_ROLES]);
    const { searchParams } = new URL(req.url);
    const { limit, offset } = parsePaginationParams(searchParams);
    
    const status = searchParams.get('status');
    const phone = searchParams.get('phone');
    const MESSAGE_STATUSES = ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'] as const;

    /* view=conversations: telefon üzrə aqreqat — son mesaj, oxunmamış
       sayı və preview. Səhifələmə söhbətlər üzrə aparılır; əks halda
       son 100 mesaj bir neçə söhbəti bölür və siyahı natamam olur. */
    if (searchParams.get('view') === 'conversations') {
      const page = z.coerce.number().int().min(1).max(1000).safeParse(searchParams.get('page') ?? '1');
      if (!page.success) return NextResponse.json({ error: 'Səhifə nömrəsi düzgün deyil' }, { status: 400 });
      const convoPageSize = 30;
      const convoConditions = [
        phone ? eq(whatsappMessages.phone, phone) : undefined,
        status ? (MESSAGE_STATUSES as readonly string[]).includes(status)
          ? eq(whatsappMessages.status, status as (typeof MESSAGE_STATUSES)[number])
          : undefined : undefined,
      ].filter((c): c is NonNullable<typeof c> => Boolean(c));
      const [summary] = await db.select({
        count: sql<number>`count(distinct ${whatsappMessages.phone})::int`,
      }).from(whatsappMessages).where(convoConditions.length ? and(...convoConditions) : undefined);
      const conversations = await db.execute(sql`
        SELECT phone,
          max(created_at) AS "lastMessage",
          count(*) FILTER (WHERE direction = 'INBOUND' AND status = 'DELIVERED')::int AS "unreadCount",
          (array_agg(content ORDER BY created_at DESC, id DESC) FILTER (WHERE content IS NOT NULL))[1] AS preview
        FROM whatsapp_messages
        ${convoConditions.length ? sql`WHERE ${sql.join(convoConditions.map(c => sql`${c}`), sql` AND `)}` : sql``}
        GROUP BY phone
        ORDER BY max(created_at) DESC, phone
        LIMIT ${convoPageSize} OFFSET ${(page.data - 1) * convoPageSize}
      `);
      return NextResponse.json({
        conversations: conversations.map(row => ({
          phone: row.phone as string,
          lastMessage: row.lastMessage,
          unreadCount: Number(row.unreadCount ?? 0),
          preview: (row.preview as string | null) ?? null,
        })),
        pagination: {
          page: page.data,
          total: Number(summary?.count ?? 0),
          totalPages: Math.ceil(Number(summary?.count ?? 0) / convoPageSize),
          hasMore: page.data * convoPageSize < Number(summary?.count ?? 0),
        },
      }, { headers });
    }

    // Build query conditions
    const conditions = [];
    if (status) {
      if (!(MESSAGE_STATUSES as readonly string[]).includes(status)) {
        return NextResponse.json({ error: 'Status düzgün deyil' }, { status: 400 });
      }
      conditions.push(eq(whatsappMessages.status, status));
    }
    if (phone) {
      conditions.push(eq(whatsappMessages.phone, phone));
    }

    // Fetch messages with pagination
    const messages = await db
      .select()
      .from(whatsappMessages)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(whatsappMessages.createdAt), desc(whatsappMessages.id))
      .limit(limit)
      .offset(offset);

    // Get total count for pagination
    const totalCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(whatsappMessages)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    // Group by phone number for conversation view
    const conversations = messages.reduce((acc, msg) => {
      if (!acc[msg.phone]) {
        acc[msg.phone] = {
          phone: msg.phone,
          messages: [],
          lastMessage: msg.createdAt,
          unreadCount: 0,
        };
      }
      acc[msg.phone].messages.push(msg);
      if (msg.direction === 'INBOUND' && msg.status === 'DELIVERED') {
        acc[msg.phone].unreadCount++;
      }
      return acc;
    }, Object.create(null) as Record<string, { phone: string; messages: typeof messages; lastMessage: Date; unreadCount: number }>);

    return NextResponse.json({
      conversations: Object.values(conversations),
      pagination: {
        total: Number(totalCount[0]?.count ?? 0),
        limit,
        offset,
        hasMore: offset + limit < Number(totalCount[0]?.count ?? 0),
      },
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[WhatsApp Inbox] Error:', { error });
    return NextResponse.json(
      { error: 'Mesajlar yüklənə bilmədi' },
      { status: 500 }
    );
  }
}

// Send a message via WhatsApp
export async function POST(req: NextRequest) {
  try {
    await requireAuth(req, [...WHATSAPP_STAFF_ROLES]);
    await requireCsrf(req);
    const { phone, message, mediaUrl, orderId } = z.object({
      phone: phoneSchema,
      message: z.string().trim().min(1).max(1600),
      mediaUrl: z.url({ protocol: /^https$/ }).optional(),
      orderId: z.uuid().optional(),
    }).parse(await req.json());
    if (orderId) {
      const [order] = await db.select({ phone: orders.customerPhone }).from(orders)
        .where(and(eq(orders.id, orderId), isNotNull(orders.whatsappHandoffAt))).limit(1);
      if (!order || whatsappPhone(order.phone) !== phone) {
        return NextResponse.json({ error: 'Telefon nömrəsi WhatsApp sifarişinə uyğun gəlmir' }, { status: 400 });
      }
    }

    // Store outbound message
    const [newMessage] = await db.insert(whatsappMessages).values({
      phone,
      direction: 'OUTBOUND',
      messageType: mediaUrl ? 'image' : 'text',
      content: message,
      mediaUrl,
      status: 'QUEUED',
      orderId: orderId || null,
    }).returning();

    // Send actual message via Twilio
    try {
      const sent = await sendWhatsAppMessage(phone, message, mediaUrl);

      // Update status to sent
      await db
        .update(whatsappMessages)
        .set({ status: sent.status, messageSid: sent.sid })
        .where(eq(whatsappMessages.id, newMessage.id));

      return NextResponse.json({ success: true, message: { ...newMessage, status: sent.status, messageSid: sent.sid } });
    } catch (sendError) {
      // Update status to failed
      await db
        .update(whatsappMessages)
        .set({ status: 'FAILED' })
        .where(eq(whatsappMessages.id, newMessage.id));

      throw sendError;
    }
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Telefon və mesajı düzgün daxil edin' }, { status: 400 });
    logger.error('[WhatsApp Send] Error:', { error });
    return NextResponse.json(
      { error: 'Mesaj göndərilə bilmədi' },
      { status: 500 }
    );
  }
}

// Mark messages as read
export async function PATCH(req: NextRequest) {
  try {
    await requireAuth(req, [...WHATSAPP_STAFF_ROLES]);
    await requireCsrf(req);
    const parsed = z.object({ phone: phoneSchema }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Telefon nömrəsi düzgün deyil' }, { status: 400 });
    }
    const { phone } = parsed.data;

    /* Yalnız "çatdırılıb" (yəni oxunmamış) inbound mesajlar READ olur —
       FAILED/QUEUED kimi statuslar pozulmur. */
    await db
      .update(whatsappMessages)
      .set({ status: 'READ' })
      .where(and(eq(whatsappMessages.phone, phone), eq(whatsappMessages.direction, 'INBOUND'), eq(whatsappMessages.status, 'DELIVERED')));

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[WhatsApp Mark Read] Error:', { error });
    return NextResponse.json(
      { error: 'Mesajlar oxunulmuş olaraq qeyd edilə bilmədi' },
      { status: 500 }
    );
  }
}

// Delete a conversation or message
export async function DELETE(req: NextRequest) {
  try {
    await requireAuth(req, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await requireCsrf(req);
    const parsed = z.object({
      id: z.uuid().optional(),
      phone: phoneSchema.optional(),
    }).safeParse(await req.json().catch(() => null));
    if (!parsed.success || (!parsed.data.id && !parsed.data.phone)) {
      return NextResponse.json({ error: 'Düzgün ID və ya telefon nömrəsi tələb olunur' }, { status: 400 });
    }
    const { id, phone } = parsed.data;

    if (id) {
      // Delete single message
      await db.delete(whatsappMessages).where(eq(whatsappMessages.id, id));
    } else if (phone) {
      // Delete entire conversation
      await db.delete(whatsappMessages).where(eq(whatsappMessages.phone, phone));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[WhatsApp Delete] Error:', { error });
    return NextResponse.json(
      { error: 'Mesaj silinə bilmədi' },
      { status: 500 }
    );
  }
}

