/** @jest-environment node */
import {
  PERMISSIONS, ROLE_PERMISSIONS, DB_ROLE_PROFILES, hasPermission, profileForRole,
} from '../permissions';
import { canAssignRole, canManageUser } from '../rbac';
import { courierCanOpen, sellerCanOpen } from '../staff-roles';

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
