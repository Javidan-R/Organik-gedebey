/* RBAC permission catalog — "resource:action" formatında.
   Dördür rol profili: OWNER, MANAGER, CASHIER, DELIVERY.
   DB-dəki mövcud rollar (SUPERADMIN, ADMIN, MANAGER, SELLER, COURIER,
   WAREHOUSE_STAFF) bu profillərə map olunur — aşağıda ROLE_PROFILES. */

export const PERMISSIONS = [
  // Dashboard & analytics
  'dashboard:read',
  'analytics:read',
  // Sifarişlər
  'orders:read',
  'orders:read:assigned',
  'orders:create',
  'orders:update-status',
  'orders:update-status:delivery',
  'orders:cancel',
  'orders:refund',
  'orders:assign-courier',
  'orders:read-notes',
  // Çatdırılma
  'delivery:read',
  'delivery:update-status',
  'delivery:note',
  // Məhsullar & kataloq
  'products:read',
  'products:write',
  'products:archive',
  'categories:read',
  'categories:write',
  // Stok & anbar
  'inventory:read',
  'inventory:write',
  'inventory:intake',
  'inventory:spoilage',
  // Səbətlər
  'baskets:read',
  'baskets:write',
  'baskets:config',
  // Kampaniyalar & endirim
  'coupons:read',
  'coupons:write',
  'promotions:write',
  // Müştərilər & istifadəçilər
  'customers:read',
  'customers:write',
  'users:read',
  'users:manage',
  'users:assign-role',
  // Maliyyə
  'finance:read',
  'finance:write',
  'finance:expenses',
  'finance:daily-summary',
  // Əlaqə & dəstək
  'whatsapp:read',
  'whatsapp:write',
  'chat:read',
  'chat:write',
  'notifications:read',
  'notifications:write',
  // Sistem
  'settings:read',
  'settings:write',
  'audit:read',
  'reports:export',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type RbacRole = 'OWNER' | 'MANAGER' | 'CASHIER' | 'DELIVERY';


export const ROLE_PERMISSIONS: Record<RbacRole, readonly Permission[] | '*'> = {
  OWNER: '*',
  MANAGER: [
    'dashboard:read', 'analytics:read',
    'orders:read', 'orders:create', 'orders:update-status', 'orders:update-status:delivery',
    'orders:cancel', 'orders:assign-courier', 'orders:read-notes',
    'delivery:read', 'delivery:update-status', 'delivery:note',
    'products:read', 'products:write', 'products:archive',
    'categories:read', 'categories:write',
    'inventory:read', 'inventory:write', 'inventory:intake', 'inventory:spoilage',
    'baskets:read', 'baskets:write', 'baskets:config',
    'coupons:read', 'coupons:write', 'promotions:write',
    'customers:read', 'customers:write',
    'users:read', 'users:manage', 'users:assign-role',
    'finance:read', 'finance:expenses', 'finance:daily-summary',
    'whatsapp:read', 'whatsapp:write', 'chat:read', 'chat:write',
    'notifications:read', 'notifications:write',
    'settings:read', 'reports:export',
  ],
  CASHIER: [
    'dashboard:read',
    'orders:read', 'orders:create', 'orders:update-status',
    'products:read', 'categories:read',
    'inventory:read',
    'baskets:read',
    'customers:read',
    'whatsapp:read', 'whatsapp:write', 'chat:read', 'chat:write',
    'notifications:read',
    'finance:read', 'finance:daily-summary',
  ],
  DELIVERY: [
    'dashboard:read', 'orders:read:assigned', 'orders:update-status:delivery',
    'delivery:read', 'delivery:update-status', 'delivery:note',
    'customers:read',
  ],
};

/* DB rolları → RBAC profilləri.
   Mövcud enum dəyişmir; UI və permission-lar profillə işləyir. */
export const DB_ROLE_PROFILES: Record<string, RbacRole> = {
  SUPERADMIN: 'OWNER',
  ADMIN: 'MANAGER',
  MANAGER: 'MANAGER',
  WAREHOUSE_STAFF: 'MANAGER',
  SELLER: 'CASHIER',
  COURIER: 'DELIVERY',
};

export function profileForRole(dbRole: string | null | undefined): RbacRole | null {
  return dbRole ? DB_ROLE_PROFILES[dbRole] ?? null : null;
}

const WAREHOUSE_PERMISSIONS: readonly Permission[] = [
  'dashboard:read', 'products:read', 'categories:read', 'inventory:read',
  'inventory:write', 'inventory:intake', 'inventory:spoilage', 'notifications:read',
];

export function hasPermission(dbRole: string | null | undefined, permission: Permission | '*'): boolean {
  if (dbRole === 'WAREHOUSE_STAFF') return permission !== '*' && WAREHOUSE_PERMISSIONS.includes(permission);
  const profile = profileForRole(dbRole);
  if (!profile) return false;
  const granted = ROLE_PERMISSIONS[profile];
  if (granted === '*') return true;
  return permission !== '*' && granted.includes(permission);
}

export const ROLE_DESCRIPTIONS: Record<RbacRole, string> = {
  OWNER: 'Sahib — tam səlahiyyət, istifadəçi idarəetməsi, rol təyini və sistem ayarları.',
  MANAGER: 'Menecer — satışı, sifarişləri, məhsul/stok, maliyyə və dəstək axınlarını idarə edir.',
  CASHIER: 'Kassir — POS satışı, səbət, sifariş yaratma və müştəri/qəbul əməliyyatları.',
  DELIVERY: 'Kuryer — yalnız ona təyin olunmuş çatdırılmaları görür və statusunu yeniləyir.',
};
