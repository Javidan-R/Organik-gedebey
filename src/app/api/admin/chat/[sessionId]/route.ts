import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthError, requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { chatMessages, chatSessions } from '@/lib/db/schema';
import { logger } from '@/lib/logger';

type Context = { params: Promise<{ sessionId: string }> };
const roles = ['ADMIN', 'SUPERADMIN', 'MANAGER'];
const headers = { 'Cache-Control': 'private, no-store' };

function response(body: object, status = 200) {
  return NextResponse.json(body, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof AuthError) return response({ error: error.message }, error.status);
  if (error instanceof z.ZodError) return response({ error: 'Söhbət məlumatları düzgün deyil' }, 400);
  logger.error('[Admin chat] Request failed', { error });
  return response({ error: 'Dəstək söhbəti hazırda əlçatan deyil' }, 503);
}

export async function GET(request: NextRequest, context: Context) {
  try {
    await requireAuth(request, roles);
    const sessionId = z.uuidv4().parse((await context.params).sessionId);
    const [session] = await db.select().from(chatSessions).where(eq(chatSessions.sessionId, sessionId));
    if (!session) return response({ error: 'Söhbət tapılmadı' }, 404);
    const messages = await db.select().from(chatMessages).where(eq(chatMessages.sessionId, sessionId))
      .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id)).limit(100);
    const unread = messages.filter(message => message.isCustomer && !message.isRead);
    if (unread.length) {
      const now = new Date();
      await db.update(chatMessages)
        .set({ isRead: true, readAt: now })
        .where(and(
          eq(chatMessages.sessionId, sessionId),
          eq(chatMessages.isCustomer, true),
          eq(chatMessages.isRead, false),
        ));
      for (const message of unread) { message.isRead = true; message.readAt = now; }
    }
    return response({ session, messages: messages.reverse() });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const { user } = await requireAuth(request, roles);
    await requireCsrf(request);
    const sessionId = z.uuidv4().parse((await context.params).sessionId);
    const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(await request.json().catch(() => null));
    const result = await db.transaction(async tx => {
      const [session] = await tx.select().from(chatSessions).where(eq(chatSessions.sessionId, sessionId)).for('update');
      if (!session) return null;
      if (session.status !== 'active') return { closed: true } as const;
      const now = new Date();
      const [message] = await tx.insert(chatMessages).values({
        sessionId, userId: user.id, text, isCustomer: false, isAdmin: true, createdAt: now,
      }).returning();
      await tx.update(chatSessions).set({ lastMessageAt: now, assignedTo: user.id }).where(eq(chatSessions.id, session.id));
      return { message };
    });
    if (!result) return response({ error: 'Söhbət tapılmadı' }, 404);
    if ('closed' in result) return response({ error: 'Söhbət bağlanıb' }, 409);
    return response({ message: result.message }, 201);
  } catch (error) { return failure(error); }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const { user } = await requireAuth(request, roles);
    await requireCsrf(request);
    const sessionId = z.uuidv4().parse((await context.params).sessionId);
    const { status } = z.object({ status: z.enum(['active', 'closed']) }).parse(await request.json().catch(() => null));
    const [session] = await db.update(chatSessions).set({ status, closedAt: status === 'closed' ? new Date() : null, assignedTo: user.id })
      .where(eq(chatSessions.sessionId, sessionId)).returning();
    return session ? response({ session }) : response({ error: 'Söhbət tapılmadı' }, 404);
  } catch (error) { return failure(error); }
}
