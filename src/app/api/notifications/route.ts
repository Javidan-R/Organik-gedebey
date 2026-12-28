// src/app/api/notifications/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireCustomerAuth, AuthError } from '@/lib/auth';
import { NotificationService } from '@/lib/services/notificationService';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    const started = performance.now();
    const { user } = request.nextUrl.searchParams.get("scope") === "customer"
      ? await requireCustomerAuth(request)
      : await requireAuth(request, [
      'ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER',
    ]);

    const searchParams = request.nextUrl.searchParams;
    const requested = Number(searchParams.get('limit') ?? 50);
    const limit = Number.isFinite(requested) ? Math.min(100, Math.max(1, Math.trunc(requested))) : 50;

    const authenticated = performance.now();
    const notifications = await NotificationService.getForUser(user.id, limit);
    const queried = performance.now();

    return NextResponse.json(
      { notifications },
      {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0',
          'Server-Timing': `auth;dur=${(authenticated - started).toFixed(1)}, notifications;dur=${(queried - authenticated).toFixed(1)}`,
        },
      }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[Notifications API] GET error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}