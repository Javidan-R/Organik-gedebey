import type { Permission } from '@/lib/auth/permissions';
import { hasPermission } from '@/lib/auth/permissions';

/** Admin səhifə → tələb olunan permission.
    Backend hər API-də ayrıca yoxlayır; bu map yalnız naviqasiya/səviyyə
    qorumasıdır (dəqiq enforce API-lərdədir). */
const PAGE_PERMISSIONS: ReadonlyArray<readonly [prefix: string, permission: Permission]> = [
  ['/admin/users/new', 'users:manage'],
  ['/admin/users/roles', 'users:read'],
  ['/admin/users', 'users:read'],
  ['/admin/deliveries', 'delivery:read'],
  ['/admin/orders', 'orders:read'],
  ['/admin/returns', 'orders:read'],
  ['/admin/sales/new', 'orders:create'],
  ['/admin/products', 'products:read'],
  ['/admin/categories', 'categories:read'],
  ['/admin/baskets', 'baskets:read'],
  ['/admin/basket-config', 'baskets:config'],
  ['/admin/inventory/intake', 'inventory:intake'],
  ['/admin/inventory/spoilage', 'inventory:spoilage'],
  ['/admin/inventory', 'inventory:read'],
  ['/admin/finance', 'finance:read'],
  ['/admin/expenses', 'finance:expenses'],
  ['/admin/summary', 'finance:daily-summary'],
  ['/admin/retail', 'finance:read'],
  ['/admin/forecast', 'analytics:read'],
  ['/admin/whatsapp', 'whatsapp:read'],
  ['/admin/chat', 'chat:read'],
  ['/admin/settings', 'settings:read'],
  ['/admin/notifications', 'notifications:read'],
  ['/admin/performance', 'analytics:read'],
];

/** Səhifə üçün tələb olunan permission — yoxdursa null (açıq səhifə). */
export function permissionForAdminPath(pathname: string): Permission | null {
  const match = PAGE_PERMISSIONS.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return match?.[1] ?? null;
}

/** requirePermissionPage — server/client page guard.
    İcazə yoxdursa null qaytarır (səhifə render edilməməlidir);
    icazə varsa true. Backend API-lər yenə də ayrıca enforce edir. */
export function requirePermissionPage(
  dbRole: string | null | undefined,
  pathname: string,
): boolean {
  const permission = permissionForAdminPath(pathname);
  if (pathname === '/admin') return hasPermission(dbRole, 'dashboard:read');
  if (pathname === '/admin/orders' || pathname.startsWith('/admin/orders/')) return hasPermission(dbRole, 'orders:read') || hasPermission(dbRole, 'orders:read:assigned');
  if (!permission) return true;
  return hasPermission(dbRole, permission);
}
