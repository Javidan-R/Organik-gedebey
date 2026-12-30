/** @jest-environment node */
import {
  PERMISSIONS, ROLE_PERMISSIONS, DB_ROLE_PROFILES, hasPermission, profileForRole,
} from '../permissions';
import { canAssignRole, canManageUser } from '../rbac';
import { courierCanOpen, sellerCanOpen } from '../staff-roles';
import { permissionsForAdminPath, requirePermissionPage } from '../page-permissions';

describe('RBAC permission catalog', () => {
  it('defines unique resource:action permissions', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    for (const p of PERMISSIONS) expect(p).toMatch(/^[a-z-]+:[a-z-]+(:[a-z-]+)?$/);
  });

  it('OWNER profile grants everything', () => {
    expect(hasPermission('SUPERADMIN', 'users:manage')).toBe(true);
    expect(hasPermission('SUPERADMIN', 'audit:read')).toBe(true);
  });

  it('CASHIER (SELLER) can read products/inventory but not write', () => {
    expect(hasPermission('SELLER', 'products:read')).toBe(true);
    expect(hasPermission('SELLER', 'inventory:read')).toBe(true);
    expect(hasPermission('SELLER', 'products:write')).toBe(false);
    expect(hasPermission('SELLER', 'inventory:intake')).toBe(false);
    expect(hasPermission('SELLER', 'users:manage')).toBe(false);
  });

  it('DELIVERY (COURIER) only gets assigned-order permissions', () => {
    expect(hasPermission('COURIER', 'delivery:read')).toBe(true);
    expect(hasPermission('COURIER', 'delivery:update-status')).toBe(true);
    expect(hasPermission('COURIER', 'orders:read:assigned')).toBe(true);
    expect(hasPermission('COURIER', 'orders:read')).toBe(false);
    expect(hasPermission('COURIER', 'customers:write')).toBe(false);
    expect(hasPermission('COURIER', 'finance:read')).toBe(false);
  });

  it('maps every DB role to a profile', () => {
    for (const role of Object.keys(DB_ROLE_PROFILES)) {
      expect(profileForRole(role)).not.toBeNull();
    }
    expect(profileForRole('CUSTOMER')).toBeNull();
    expect(hasPermission('CUSTOMER', 'orders:read')).toBe(false);
  });
});

describe('canAssignRole', () => {
  it('SUPERADMIN can assign operational roles but never another SUPERADMIN', () => {
    expect(canAssignRole('SUPERADMIN', 'COURIER')).toBe(true);
    expect(canAssignRole('SUPERADMIN', 'SELLER')).toBe(true);
    expect(canAssignRole('SUPERADMIN', 'SUPERADMIN')).toBe(false);
  });

  it('MANAGER/ADMIN can only assign cashier/delivery-level roles', () => {
    for (const actor of ['ADMIN', 'MANAGER']) {
      expect(canAssignRole(actor, 'SELLER')).toBe(true);
      expect(canAssignRole(actor, 'COURIER')).toBe(true);
      expect(canAssignRole(actor, 'WAREHOUSE_STAFF')).toBe(false);
      expect(canAssignRole(actor, 'ADMIN')).toBe(false);
      expect(canAssignRole(actor, 'SUPERADMIN')).toBe(false);
    }
  });

  it('cashier/delivery cannot assign any role', () => {
    expect(canAssignRole('SELLER', 'COURIER')).toBe(false);
    expect(canAssignRole('COURIER', 'SELLER')).toBe(false);
  });
});

describe('canManageUser', () => {
  it('SUPERADMIN is untouchable', () => {
    expect(canManageUser('ADMIN', 'SUPERADMIN')).toBe(false);
    expect(canManageUser('SUPERADMIN', 'SUPERADMIN')).toBe(false);
  });

  it('lower roles cannot manage higher or equal roles', () => {
    expect(canManageUser('MANAGER', 'SELLER')).toBe(true);
    expect(canManageUser('MANAGER', 'MANAGER')).toBe(false);
    expect(canManageUser('SELLER', 'COURIER')).toBe(false);
    expect(canManageUser('COURIER', 'SELLER')).toBe(false);
  });
});

describe('courier/seller page guards', () => {
  it('courier can only open deliveries and orders', () => {
    expect(courierCanOpen('/admin/deliveries')).toBe(true);
    expect(courierCanOpen('/admin/orders/123')).toBe(true);
    expect(courierCanOpen('/admin/users')).toBe(false);
    expect(courierCanOpen('/admin/products')).toBe(false);
    expect(courierCanOpen('/admin/settings')).toBe(false);
  });

  it('seller stays on POS and whatsapp inbox', () => {
    expect(sellerCanOpen('/admin/sales/new')).toBe(true);
    expect(sellerCanOpen('/admin/deliveries')).toBe(false);
  });
});

describe('admin page permissions', () => {
  it('maps sensitive pages to permissions', () => {
    expect(permissionsForAdminPath('/admin/users')).toEqual(['users:read']);
    expect(permissionsForAdminPath('/admin/users/roles')).toEqual(['users:read']);
    expect(permissionsForAdminPath('/admin/users/123')).toEqual(['users:read']);
    expect(permissionsForAdminPath('/admin/deliveries')).toEqual(['delivery:read']);
    expect(permissionsForAdminPath('/admin/orders')).toEqual(['orders:read', 'orders:read:assigned']);
    expect(permissionsForAdminPath('/admin/finance')).toEqual(['finance:read']);
    expect(permissionsForAdminPath('/admin/inventory/intake')).toEqual(['inventory:intake']);
    expect(permissionsForAdminPath('/admin/dashboard')).toBeNull();
  });

  it('OWNER opens every mapped page', () => {
    for (const path of ['/admin/users', '/admin/deliveries', '/admin/finance', '/admin/inventory/intake']) {
      expect(requirePermissionPage('SUPERADMIN', path)).toBe(true);
    }
  });

  it('CASHIER cannot open users/inventory-write pages (finance:read var)', () => {
    expect(requirePermissionPage('SELLER', '/admin/users')).toBe(false);
    expect(requirePermissionPage('SELLER', '/admin/users/roles')).toBe(false);
    expect(requirePermissionPage('SELLER', '/admin/inventory/intake')).toBe(false);
    expect(requirePermissionPage('SELLER', '/admin/inventory/spoilage')).toBe(false);
    expect(requirePermissionPage('SELLER', '/admin/expenses')).toBe(false); // finance:expenses yoxdur
    // CASHIER-in finance:read icazəsi var — ümumi maliyyə oxunuşuna icazə verilir
    expect(requirePermissionPage('SELLER', '/admin/finance')).toBe(true);
    expect(requirePermissionPage('SELLER', '/admin/orders')).toBe(true);
    expect(requirePermissionPage('SELLER', '/admin/sales/new')).toBe(true);
  });

  it('DELIVERY can open deliveries but not users/finance', () => {
    expect(requirePermissionPage('COURIER', '/admin/deliveries')).toBe(true);
    expect(requirePermissionPage('COURIER', '/admin/users')).toBe(false);
    expect(requirePermissionPage('COURIER', '/admin/finance')).toBe(false);
    expect(requirePermissionPage('COURIER', '/admin/orders')).toBe(true); // orders:read:assigned ilə keçır
  });

  it('MANAGER opens operational pages but not users:manage-level restrictions beyond read', () => {
    expect(requirePermissionPage('MANAGER', '/admin/users')).toBe(true);   // users:read var
    expect(requirePermissionPage('MANAGER', '/admin/finance')).toBe(true); // finance:read var
    expect(requirePermissionPage('MANAGER', '/admin/inventory/intake')).toBe(true);
  });
});

describe('page policy by staff role', () => {
  const { requirePermissionPage, adminRoleHome } = require('../page-permissions') as typeof import('../page-permissions');
  it('owner can open all staff workspaces', () => {
    expect(requirePermissionPage('SUPERADMIN', '/admin/users/roles')).toBe(true);
    expect(requirePermissionPage('SUPERADMIN', '/admin/finance')).toBe(true);
    expect(requirePermissionPage('SUPERADMIN', '/admin/settings')).toBe(true);
  });
  it('manager has stock and sales but not audit-only pages', () => {
    expect(requirePermissionPage('MANAGER', '/admin/inventory/intake')).toBe(true);
    expect(requirePermissionPage('MANAGER', '/admin/orders')).toBe(true);
    expect(requirePermissionPage('MANAGER', '/admin/errors')).toBe(false);
  });
  it('cashier and courier have separate entry points', () => {
    expect(adminRoleHome('SELLER')).toBe('/admin/sales/new');
    expect(requirePermissionPage('SELLER', '/admin/users')).toBe(false);
    expect(adminRoleHome('COURIER')).toBe('/admin/deliveries');
    expect(requirePermissionPage('COURIER', '/admin/orders/new')).toBe(false);
    expect(requirePermissionPage('COURIER', '/admin/orders/123')).toBe(true);
  });
});

describe('dynamic role policy boundaries', () => {
  const { defaultRolePolicy, policyAllows, rolePolicySchema, policyRevision, policyChanges, upgradeRolePolicy } = require('../role-policy') as typeof import('../role-policy');
  it('never grants warehouse staff employee or finance access', () => {
    const policy = defaultRolePolicy();
    expect(policyAllows('WAREHOUSE_STAFF', 'inventory:intake', policy)).toBe(true);
    expect(policyAllows('WAREHOUSE_STAFF', 'users:manage', policy)).toBe(false);
    expect(policyAllows('WAREHOUSE_STAFF', 'reports:export', policy)).toBe(false);
  });
  it('owner remains privileged while cashier sales can be revoked', () => {
    const policy = defaultRolePolicy();
    policy.CASHIER = policy.CASHIER.filter(permission => permission !== 'orders:create');
    expect(policyAllows('SELLER', 'orders:create', policy)).toBe(false);
    expect(policyAllows('SUPERADMIN', 'orders:create', policy)).toBe(true);
  });
  it('rejects elevated courier permissions', () => {
    const policy = defaultRolePolicy();
    policy.DELIVERY.push('users:manage');
    expect(rolePolicySchema.safeParse(policy).success).toBe(false);
  });
  it('computes stable revisions and exact audit changes', () => {
    const before = defaultRolePolicy();
    const after = structuredClone(before);
    after.MANAGER.reverse();
    expect(policyRevision(before)).toBe(policyRevision(after));
    after.MANAGER = after.MANAGER.filter(permission => permission !== 'users:manage');
    expect(policyChanges(before, after)).toEqual([{ role: 'MANAGER', permission: 'users:manage', enabled: false }]);
    expect(policyRevision(before)).not.toBe(policyRevision(after));
  });
  it('retains revoked permissions when upgrading legacy policies', () => {
    const policy = defaultRolePolicy();
    policy.MANAGER = [];
    expect(upgradeRolePolicy(policy, 11).MANAGER).not.toContain('users:manage');
  });
});
