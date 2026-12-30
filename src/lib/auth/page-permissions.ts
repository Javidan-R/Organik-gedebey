import type { Permission } from '@/lib/auth/permissions';
import { hasPermission } from '@/lib/auth/permissions';
import { SELLER_HOME, COURIER_HOME } from '@/lib/auth/staff-roles';

/** Admin səhifə → tələb olunan permission(lərdən İSTƏNİLƏN BİRİ).
    Backend hər API-də ayrıca yoxlayır; bu map yalnız naviqasiya/səviyyə
    qorumasıdır (dəqiq enforce API-lərdədir).
    QEYD: sıralama vacibdir — daha spesifik prefikslər (/admin/orders/new)
    ümumi prefikslərdən (/admin/orders) ƏVVƏL gəlməlidir. */
const PAGE_PERMISSIONS: ReadonlyArray<readonly [prefix: string, permissions: readonly Permission[]]> = [
  // İstifadəçi & rol idarəetməsi — əvvəl spesifik (new/roles), sonra ümumi
  ['/admin/users/new', ['users:manage']],
  ['/admin/users/roles', ['users:read']],
  ['/admin/users', ['users:read']],
  // Çatdırılma
  ['/admin/deliveries', ['delivery:read']],
  // Sifarişlər — əvvəl "new" (yaratma), sonra ümumi oxu
  ['/admin/orders/new', ['orders:create']],
  ['/admin/orders', ['orders:read', 'orders:read:assigned']],
  ['/admin/returns', ['orders:read']],
  ['/admin/sales/new', ['orders:create']],
  ['/admin/fresh-today', ['products:read', 'orders:read']],
  ['/admin/store-order', ['orders:read']],
  // Kataloq & stok
  ['/admin/products', ['products:read']],
  ['/admin/categories', ['categories:read']],
  ['/admin/baskets', ['baskets:read']],
  ['/admin/basket-config', ['baskets:config']],
  ['/admin/inventory/intake', ['inventory:intake']],
  ['/admin/inventory/spoilage', ['inventory:spoilage']],
  ['/admin/inventory', ['inventory:read']],
  // Maliyyə & analitika
  ['/admin/finance', ['finance:read']],
  ['/admin/expenses', ['finance:expenses']],
  ['/admin/summary', ['finance:daily-summary']],
  ['/admin/retail', ['finance:read']],
  ['/admin/forecast', ['analytics:read']],
  ['/admin/analytics', ['analytics:read']],
  ['/admin/performance', ['analytics:read']],
  // Əlaqə & sistem
  ['/admin/whatsapp', ['whatsapp:read']],
  ['/admin/chat', ['chat:read']],
  ['/admin/loyalty', ['customers:read']],
  ['/admin/settings', ['settings:read']],
  ['/admin/about-us', ['settings:read']],
  ['/admin/notifications', ['notifications:read']],
  ['/admin/errors', ['audit:read']],
  ['/admin/workspace', ['dashboard:read']],
];

/** Səhifə üçün tələb olunan permission-lar — yoxdursa null (açıq səhifə). */
export function permissionsForAdminPath(pathname: string): readonly Permission[] | null {
  const match = PAGE_PERMISSIONS.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return match?.[1] ?? null;
}

/** Birinci (əsas) permission — naviqasiya filtrliyi üçün.
    Çoxlu permissionlu səhifələrdə (məs. /admin/orders) ilk element qaytarılır;
    kuryer hallarını çağıran tərəf ayrıca idarə edir. */
export function permissionForAdminPath(pathname: string): Permission | null {
  return permissionsForAdminPath(pathname)?.[0] ?? null;
}

/** requirePermissionPage — server/client page guard.
    İcazə yoxdursa false qaytarır (səhifə render edilməməlidir);
    icazə varsa true. Backend API-lər yenə də ayrıca enforce edir. */
export function requirePermissionPage(
  dbRole: string | null | undefined,
  pathname: string,
): boolean {
  const permissions = permissionsForAdminPath(pathname);
  if (!permissions) return true;
  return permissions.some(permission => hasPermission(dbRole, permission));
}

/** Rolun defolt giriş səhifəsi — icazəsiz URL-lər bura yönləndirilir. */
export function adminRoleHome(dbRole: string | null | undefined): string {
  if (dbRole === 'SELLER') return SELLER_HOME;
  if (dbRole === 'COURIER') return COURIER_HOME;
  return '/admin/dashboard';
}
