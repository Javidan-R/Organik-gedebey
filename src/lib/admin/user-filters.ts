import { and, eq, ilike, or, sql } from 'drizzle-orm';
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
  // Telefon axtarışı: "+994 50 123 45 67", "0501234567", "501234567" ham
  // şəkildə fərqli yazıla bilər — nömrənin yalnız rəqəmlərini çıxarıb
  // normallaşdırılmış phone sütununda axtarırıq.
  const digits = search.replace(/\D/g, '');
  const phoneDigitsMatch = digits.length >= 3
    ? or(
        ilike(sql`regexp_replace(coalesce(${users.phone}, ''), '[^0-9]', '', 'g')`, `%${digits}%`),
        digits.length > 9
          ? ilike(sql`regexp_replace(coalesce(${users.phone}, ''), '[^0-9]', '', 'g')`, `%${digits.slice(-9)}%`)
          : undefined,
      )
    : undefined;
  const where = and(
    role && role !== 'all' ? eq(users.role, role) : undefined,
    search ? or(ilike(users.email, pattern), ilike(users.firstName, pattern), ilike(users.lastName, pattern), ilike(users.phone, pattern), phoneDigitsMatch) : undefined,
    status === 'blocked' ? eq(users.isBlocked, true) : undefined,
    status === 'active' || status === 'inactive'
      ? and(eq(users.isBlocked, false), eq(users.isActive, status === 'active')) : undefined,
    active !== null ? eq(users.isActive, active === 'true') : undefined,
  );
  return { where };
}
