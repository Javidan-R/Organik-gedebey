// src/app/api/admin/chat/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { chatSessions, chatMessages } from '@/lib/db/schema';
import { eq, desc, count } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';

const sessionStatuses = z.enum(['active', 'closed', 'all']).default('active');

// GET - Get all chat sessions for admin
export async function GET(request: NextRequest) {
  try {
    // Admin autentifikasiyası (auth uğursuz olduqda AuthError atır)
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const { searchParams } = new URL(request.url);
    const status = sessionStatuses.safeParse(searchParams.get('status') ?? 'active');
    if (!status.success) {
      return NextResponse.json({ error: 'Söhbət statusu düzgün deyil' }, { status: 400, headers: { 'Cache-Control': 'private, no-store' } });
    }
    const { limit, offset } = parsePaginationParams(searchParams);
    const statusFilter = status.data === 'all' ? undefined : eq(chatSessions.status, status.data);

    const sessions = await db
      .select({
        id: chatSessions.id,
        sessionId: chatSessions.sessionId,
        userId: chatSessions.userId,
        customerName: chatSessions.customerName,
        customerEmail: chatSessions.customerEmail,
        customerPhone: chatSessions.customerPhone,
        status: chatSessions.status,
        assignedTo: chatSessions.assignedTo,
        lastMessageAt: chatSessions.lastMessageAt,
        createdAt: chatSessions.createdAt,
        messageCount: count(chatMessages.id),
      })
      .from(chatSessions)
      .leftJoin(chatMessages, eq(chatSessions.sessionId, chatMessages.sessionId))
      .where(statusFilter)
      .groupBy(chatSessions.id)
      .orderBy(desc(chatSessions.lastMessageAt))
      .limit(limit)
      .offset(offset);

    return NextResponse.json({ sessions }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    logger.error('[Admin Chat API] GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch sessions' },
      { status: 500 }
    );
  }
}