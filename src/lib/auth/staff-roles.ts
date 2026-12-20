export const STAFF_LOGIN_ROLES = ['SUPERADMIN', 'ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER'] as const;
export const WHATSAPP_STAFF_ROLES = ['SUPERADMIN', 'ADMIN', 'MANAGER', 'SELLER'] as const;
export const ACCOUNT_ROLES = ['CUSTOMER', 'COURIER', 'WAREHOUSE_STAFF', 'SELLER', 'MANAGER', 'ADMIN', 'SUPERADMIN'] as const;

export const ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: 'Super admin', ADMIN: 'Admin', SELLER: 'Satıcı', MANAGER: 'Menecer',
  WAREHOUSE_STAFF: 'Anbar əməkdaşı', COURIER: 'Kuryer', CUSTOMER: 'Müştəri',
};

export const ROLE_LEVELS: Record<string, number> = {
  CUSTOMER: 0, COURIER: 10, WAREHOUSE_STAFF: 20, SELLER: 25, MANAGER: 30, ADMIN: 40, SUPERADMIN: 50,
};

export const SELLER_HOME = '/admin/sales/new';
const sellerPages = [SELLER_HOME, '/admin/whatsapp/inbox'];

export function sellerCanOpen(path: string) {
  return sellerPages.includes(path);
}

export function assignableRoles(actorRole: string) {
  if (actorRole !== 'SUPERADMIN' && actorRole !== 'ADMIN') return [];
  return ACCOUNT_ROLES.filter(role => ROLE_LEVELS[role] < ROLE_LEVELS[actorRole]);
}
