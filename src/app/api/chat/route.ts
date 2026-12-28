import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { AuthError, optionalAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { chatMessages, chatSessions, notifications, users } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { sendRealtimeNotification } from '@/lib/pusher/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const headers = { 'Cache-Control': 'private, no-store' };
const sessionKey = z.uuidv4();
const messageInput = z.object({
  sessionId: sessionKey,
  id: z.uuidv4().optional(),
  text: z.string().trim().min(1).max(2000),
});
function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers });
}

export async function GET(request: NextRequest) {
  try {
    const { user } = await optionalAuth(request);
    const input = sessionKey.safeParse(request.nextUrl.searchParams.get('sessionId'));
    if (!input.success) return reply({ error: 'Söhbət identifikatoru düzgün deyil' }, 400);
    const sessionId = input.data;
    const [session] = await db.select({ userId: chatSessions.userId }).from(chatSessions).where(eq(chatSessions.sessionId, sessionId));
    if (!session) return reply({ messages: [] });
    if (session.userId && session.userId !== user?.id) return reply({ error: 'Söhbət tapılmadı' }, 404);
    const messages = await db.select({ id: chatMessages.id, text: chatMessages.text, isCustomer: chatMessages.isCustomer, createdAt: chatMessages.createdAt })
      .from(chatMessages).where(eq(chatMessages.sessionId, sessionId))
      .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id)).limit(50);
    return reply({ messages: messages.reverse() });
  } catch (error) {
    if (error instanceof AuthError) return reply({ error: error.message }, error.status);
    logger.error('[Chat API] History failed', { error });
    return reply({ error: 'Söhbət hazırda yüklənmir' }, 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await optionalAuth(request);
    const input = messageInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return reply({ error: 'Mesajı və söhbət identifikatorunu yoxlayın' }, 400);
    if (!checkRateLimit('storefront-chat', user?.id ?? getClientIp(request), 30, 60_000).allowed) {
      return reply({ error: 'Mesaj göndərmək üçün bir az gözləyin' }, 429);
    }
    const { id, sessionId, text } = input.data;
    const result = await db.transaction(async tx => {
      await tx.insert(chatSessions).values({
        sessionId, userId: user?.id, customerName: user?.name, customerEmail: user?.email,
      }).onConflictDoNothing({ target: chatSessions.sessionId });
      const [session] = await tx.select().from(chatSessions).where(eq(chatSessions.sessionId, sessionId)).for('update');
      if (session.userId && session.userId !== user?.id) return { error: 'Söhbət tapılmadı', status: 404 };
      if (id) {
        const [existing] = await tx.select().from(chatMessages).where(eq(chatMessages.id, id));
        if (existing) return existing.sessionId === sessionId && existing.isCustomer && existing.text === text
          ? { message: existing, status: 200 } : { error: 'Mesaj sorğusu dəyişib', status: 409 };
      }
      const now = new Date();
      const [message] = await tx.insert(chatMessages).values({
        id, sessionId, userId: user?.id, text, isCustomer: true, isAdmin: false, createdAt: now,
      }).onConflictDoNothing({ target: chatMessages.id }).returning();
      if (!message) return { error: 'Mesaj sorğusu dəyişib', status: 409 };
      await tx.update(chatSessions).set({ lastMessageAt: now, status: 'active', closedAt: null }).where(eq(chatSessions.id, session.id));

      if (!session.lastMessageAt || session.status === 'closed') {
        const staff = await tx.select({ id: users.id }).from(users).where(and(
          eq(users.isActive, true), eq(users.isBlocked, false),
          inArray(users.role, ['ADMIN', 'SUPERADMIN', 'MANAGER']),
        ));
        if (staff.length) {
          const staffNotices = await tx.insert(notifications).values(staff.map(member => ({
            userId: member.id, type: 'SYSTEM', title: 'Yeni dəstək mesajı',
            message: 'Mağazanın dəstək bölməsində cavab gözləyən mesaj var.',
            refType: 'MESSAGE', refId: session.id, channel: 'APP',
          }))).returning({ userId: notifications.userId, type: notifications.type, title: notifications.title, message: notifications.message, refId: notifications.refId, refType: notifications.refType });
          staffNotices.forEach(notice => void sendRealtimeNotification(notice.userId, {
            type: notice.type, title: notice.title, message: notice.message,
            refId: notice.refId ?? undefined, refType: notice.refType ?? undefined,
          }));
        }
      }
      return { message, status: 201 };
    });
    return 'message' in result ? reply({ message: result.message }, result.status) : reply({ error: result.error }, result.status);
  } catch (error) {
    if (error instanceof AuthError) return reply({ error: error.message }, error.status);
    logger.error('[Chat API] Send failed', { error });
    return reply({ error: 'Mesaj hazırda göndərilmir. Yenidən cəhd edin.' }, 503);
  }
}
