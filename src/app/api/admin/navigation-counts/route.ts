// src/app/api/admin/navigation-counts/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { orders, productVariants, users, whatsappMessages } from '@/lib/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { hasPermission } from '@/lib/auth/permissions';
import { loadRolePolicy } from '@/lib/auth/role-policy-server';
import { policyAllows } from '@/lib/auth/role-policy';
import { logger } from '@/lib/logger';

/**
 * Helper: run a counting query safely; return 0 on any error.
 */
async function safeCount(promise: Promise<number>): Promise<number> {
  try {
    return await promise;
  } catch (error) {
    logger.warn('[nav-counts] Query failed, returning 0:', error);
    return 0;
  }
}

export async function GET(request: NextRequest) {
  try {
    // Auth – only admin roles
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'COURIER', 'SELLER']);
    const policy = user.role === 'SUPERADMIN' ? null : await loadRolePolicy();
    const allowOrders = hasPermission(user.role, 'orders:read') && (!policy || policyAllows(user.role, 'orders:read', policy));
    const allowStock = hasPermission(user.role, 'inventory:read') && (!policy || policyAllows(user.role, 'inventory:read', policy));

    // Pending orders
    const pendingOrders = allowOrders ? safeCount(
      db
        .select({ count: sql<number>`count(*)` })
        .from(orders)
        .where(eq(orders.status, 'PENDING'))
        .then(r => Number(r[0]?.count ?? 0))
    ) : Promise.resolve(0);

    // Low‑stock products (distinct products that have any variant with stock ≤ 5)
    const lowStockProducts = allowStock ? safeCount(
      db
        .select({ count: sql<number>`count(distinct ${productVariants.productId})` })
        .from(productVariants)
        .where(sql`${productVariants.stock} <= 5`)
        .then(r => Number(r[0]?.count ?? 0))
    ) : Promise.resolve(0);

    // Unread WhatsApp messages – if the table/column doesn't exist, returns 0
    const unreadMessages = hasPermission(user.role, 'whatsapp:read') ? safeCount(
      (async () => {
        try {
          const result = await db
            .select({ count: sql<number>`count(*)` })
            .from(whatsappMessages)
            .where(and(
              eq(whatsappMessages.direction, 'INBOUND'),
              eq(whatsappMessages.status, 'DELIVERED'),
            ));
          return Number(result[0]?.count ?? 0);
        } catch {
          return 0; // table or column doesn't exist
        }
      })()
    ) : Promise.resolve(0);

    // Active chat sessions
    const activeChatSessions = hasPermission(user.role, 'chat:read') ? safeCount(
      (async () => {
        try {
          const { chatSessions } = await import('@/lib/db/schema');
          const result = await db
            .select({ count: sql<number>`count(*)` })
            .from(chatSessions)
            .where(sql`${chatSessions.status} = 'active'`);
          return Number(result[0]?.count ?? 0);
        } catch {
          return 0; // table or column doesn't exist
        }
      })()
    ) : Promise.resolve(0);

    // Active users
    const activeUsers = hasPermission(user.role, 'users:read') ? safeCount(
      db
        .select({ count: sql<number>`count(*)` })
        .from(users)
        .where(and(eq(users.isActive, true), eq(users.isBlocked, false)))
        .then(r => Number(r[0]?.count ?? 0))
    ) : Promise.resolve(0);

    // Resolve all counts in parallel
    const [
      pendingOrdersCount,
      lowStockProductsCount,
      unreadMessagesCount,
      activeChatSessionsCount,
      activeUsersCount,
    ] = await Promise.all([pendingOrders, lowStockProducts, unreadMessages, activeChatSessions, activeUsers]);

    const response = NextResponse.json({
      pendingOrders: pendingOrdersCount,
      lowStockProducts: lowStockProductsCount,
      unreadMessages: unreadMessagesCount,
      activeChatSessions: activeChatSessionsCount,
      activeUsers: activeUsersCount,
    });

    // Cache for 30 seconds, revalidate in background
    response.headers.set(
      'Cache-Control',
      'private, no-store'
    );

    return response;
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    logger.error('[nav-counts] GET error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}