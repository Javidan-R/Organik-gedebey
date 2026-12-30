export const STAFF_LOGIN_ROLES = ['SUPERADMIN', 'ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER', 'COURIER'] as const;
export const WHATSAPP_STAFF_ROLES = ['SUPERADMIN', 'ADMIN', 'MANAGER', 'SELLER'] as const;
export const ACCOUNT_ROLES = ['CUSTOMER', 'COURIER', 'WAREHOUSE_STAFF', 'SELLER', 'MANAGER', 'ADMIN', 'SUPERADMIN'] as const;

export const ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: 'Sahib', ADMIN: 'Menecer (köhnə rol)', SELLER: 'Kassir', MANAGER: 'Menecer',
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

export const COURIER_HOME = '/admin/deliveries';
const courierPages = ['/admin/deliveries', '/admin/orders'];

export function courierCanOpen(path: string) {
  return courierPages.some(page => path === page || path.startsWith(page + '/'));
}

export function canAssignStaffRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === 'SUPERADMIN') return ['MANAGER', 'SELLER', 'COURIER', 'CUSTOMER'].includes(targetRole);
  if (actorRole === 'ADMIN' || actorRole === 'MANAGER') return ['SELLER', 'COURIER'].includes(targetRole);
  return false;
}

export function canManageAccount(actorRole: string, targetRole: string): boolean {
  if (actorRole === 'SUPERADMIN') return ACCOUNT_ROLES.some(role => role === targetRole && role !== 'SUPERADMIN');
  return canAssignStaffRole(actorRole, targetRole) || (targetRole === 'CUSTOMER' && ['ADMIN', 'MANAGER'].includes(actorRole));
}

export function assignableRoles(actorRole: string) {
  return ACCOUNT_ROLES.filter(role => canAssignStaffRole(actorRole, role));
}
