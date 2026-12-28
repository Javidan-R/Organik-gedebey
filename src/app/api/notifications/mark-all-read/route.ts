// src/app/api/notifications/mark-all-read/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireCustomerAuth, AuthError } from '@/lib/auth';
import { NotificationService } from '@/lib/services/notificationService';
import { logger } from '@/lib/logger';

export async function POST(request: NextRequest) {
  try {
    const { user } = request.nextUrl.searchParams.get("scope") === "customer"
      ? await requireCustomerAuth(request)
      : await requireAuth(request, [
      'ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER',
    ]);

    const updated = await NotificationService.markAllAsRead(user.id);

    return NextResponse.json(
      { success: true, count: updated.length },
      {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      } 
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[Notifications API] Mark all read error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}