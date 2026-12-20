import { and, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { ACCOUNT_ROLES } from '@/lib/auth/staff-roles';
import { users } from '@/lib/db/schema';

const userFilters = z.object({
  role: z.union([z.enum(ACCOUNT_ROLES), z.literal('all'), z.literal('')]),
  status: z.enum(['all', 'active', 'blocked', 'inactive']),
  search: z.string().trim().max(200),
});

export function parseAdminUserFilters(params: URLSearchParams) {
  const active = params.get('isActive');
  const parsed = userFilters.safeParse({
    role: params.get('role') ?? 'all',
    status: params.get('status') ?? 'all',
    search: params.get('search') ?? '',
  });
  if (!parsed.success || (active !== null && active !== 'true' && active !== 'false')) return null;

  const { search, role, status } = parsed.data;
  const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  const where = and(
    role && role !== 'all' ? eq(users.role, role) : undefined,
    search ? or(ilike(users.email, pattern), ilike(users.firstName, pattern), ilike(users.lastName, pattern), ilike(users.phone, pattern)) : undefined,
    status === 'blocked' ? eq(users.isBlocked, true) : undefined,
    status === 'active' || status === 'inactive'
      ? and(eq(users.isBlocked, false), eq(users.isActive, status === 'active')) : undefined,
    active !== null ? eq(users.isActive, active === 'true') : undefined,
  );
  return { where };
}
