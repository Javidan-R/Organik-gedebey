import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { checkRateLimitByTier, getRateLimitTier, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { isValidUUID } from '@/lib/validation';
import { ACCOUNT_ROLES } from '@/lib/auth/staff-roles';
import { changeUserRole, ForbiddenError } from '@/lib/services/userService';
import { logger } from '@/lib/logger';

const roleChangeSchema = z.object({
  role: z.enum(ACCOUNT_ROLES),
  reason: z.string().trim().min(3, 'Səbəb ən azı 3 simvol olmalıdır').max(500),
});

/** PATCH /api/admin/users/[id]/role — yalnız rol dəyişikliyi.
    Bütün qaydalar `changeUserRole` service-ində: OWNER toxunulmaz,
    səbəb məcburi, audit + session invalidate. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireCsrf(request);
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const ipAddress = getClientIp(request);
    const tier = getRateLimitTier(session.user.role);
    const rateLimitResult = checkRateLimitByTier('admin:user:role', `${session.user.id}:${ipAddress}`, tier);
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec);
      return NextResponse.json(body, { status, headers });
    }

    const { id } = await params;
    if (!isValidUUID(id)) return NextResponse.json({ error: 'İstifadəçi ID düzgün deyil' }, { status: 400 });

    const parsed = roleChangeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Validasiya xətası' }, { status: 400 });
    }

    const user = await changeUserRole({
      actor: session.user,
      targetId: id,
      newRole: parsed.data.role,
      reason: parsed.data.reason,
      ipAddress,
      userAgent: request.headers.get('user-agent') ?? undefined,
    });

    return NextResponse.json({ user, message: 'Rol uğurla dəyişdirildi' });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    const status = (error as { status?: number }).status;
    if (status === 404 || status === 409) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Xəta' }, { status });
    }
    logger.error('Role change error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
