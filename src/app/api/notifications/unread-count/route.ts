// src/app/api/notifications/unread-count/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireCustomerAuth, AuthError } from '@/lib/auth';
import { NotificationService } from '@/lib/services/notificationService';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    const { user } = request.nextUrl.searchParams.get("scope") === "customer"
      ? await requireCustomerAuth(request)
      : await requireAuth(request, [
      'ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER',
    ]);

    const count = await NotificationService.getUnreadCount(user.id);

    return NextResponse.json(
      { count },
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
    logger.error('[Notifications API] Unread count error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}