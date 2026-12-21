import { type NextRequest, NextResponse } from 'next/server';
import { AuthError, requireAuth, requireCustomerAuth } from '@/lib/auth';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
import { WHATSAPP_STAFF_ROLES } from '@/lib/auth/staff-roles';
import { getServerPusher } from '@/lib/pusher/server';
import { logger } from '@/lib/logger';

const staffRoles = ['ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER'] as const;
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: NextRequest) {
  if (!isTrustedMutationOrigin(request)) return NextResponse.json({ error: 'Sorğu qəbul edilmədi' }, { status: 403, headers });
  try {
    const body = request.headers.get('content-type')?.startsWith('application/json')
      ? await request.json().catch(() => null)
      : Object.fromEntries(await request.formData().catch(() => new FormData()));
    const socket = body?.socket_id;
    const channel = body?.channel_name;
    if (typeof socket !== 'string' || !/^\d{1,20}\.\d{1,20}$/.test(socket) || typeof channel !== 'string') {
      return NextResponse.json({ error: 'Bağlantı məlumatı düzgün deyil' }, { status: 400, headers });
    }

    if (channel === 'private-admin-whatsapp') {
      await requireAuth(request, [...WHATSAPP_STAFF_ROLES]);
    } else if (channel.startsWith('private-user-')) {
      let user;
      try {
        ({ user } = await requireCustomerAuth(request));
      } catch (error) {
        if (!(error instanceof AuthError)) throw error;
        ({ user } = await requireAuth(request, [...staffRoles]));
      }
      if (channel !== `private-user-${user.id}`) {
        return NextResponse.json({ error: 'Bu kanala giriş yoxdur' }, { status: 403, headers });
      }
    } else {
      return NextResponse.json({ error: 'Bu kanala giriş yoxdur' }, { status: 403, headers });
    }

    const pusher = getServerPusher();
    if (!pusher) return NextResponse.json({ error: 'Canlı bağlantı konfiqurasiya edilməyib' }, { status: 503, headers });
    return NextResponse.json(pusher.authorizeChannel(socket, channel), { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('[Pusher Auth] Error:', error);
    return NextResponse.json({ error: 'Kanal təsdiqlənmədi' }, { status: 500, headers });
  }
}
