// src/app/admin/users/[id]/page.tsx
// Admin user details and edit page

'use client';

import { CustomerLoyaltyPanel } from '@/components/admin/users/CustomerLoyaltyPanel';
import { UserSecurityHistory } from '@/components/auth/UserSecurityHistory';
import { canManageAccount } from '@/lib/auth/staff-roles';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '@/lib/fetch-admin';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Shield,
  Save,
  AlertCircle,
  MapPin,
  ShoppingBag,
  Calendar,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { fulfillmentSummary, isPickupOrder, orderDate, orderStatusLabel, type OrderOverview } from '@/lib/commerce/order-view';
import { usePermissions } from '@/hooks/usePermissions';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { assignableRoles, ROLE_LABELS } from '@/lib/auth/staff-roles';
import { Input } from '@/components/atoms/input';
import { Button } from '@/components/atoms/button';

type User = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isBlocked: boolean;
  avatarUrl: string | null;
  totalOrders: number;
  loyaltyPoints: number;
  createdAt: string;
  lastLoginAt: string | null;
  addresses: (import('@/types/api').Address & { apartment?: string | null })[];
  introductoryOffer?: { remaining: number; limit: number; percent: number };
  recentOrders: OrderOverview[];
  _count: {
    orders: number;
    notifications: number;
  };
};

export default function UserDetailPage() {
  const router = useRouter();
  const { user: staff } = useAdminAuth();
  const { can } = usePermissions();
  const params = useParams();
  const userId = params.id as string;
  
  const client = useQueryClient();
  const userQuery = useQuery({
    queryKey: ['admin', 'users', 'detail', userId],
    queryFn: async ({ signal }) => (await adminFetch<{ user: User }>(`/api/admin/users/${userId}`, { signal })).user,
    retry: false,
  });
  const { data: user, isPending: loading } = userQuery;
  const refreshUsers = () => client.invalidateQueries({ queryKey: ['admin', 'users'] });
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [editData, setEditData] = useState({
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    role: 'CUSTOMER',
    isActive: true,
  });
  const [roleReason, setRoleReason] = useState('');
  const roleChanged = !!user && user.role !== editData.role;

  const handleSave = async () => {
    setIsSaving(true);
    setError('');

    if (roleChanged && roleReason.trim().length < 3) {
      setError('Rol dəyişikliyi üçün səbəb yazın (ən azı 3 simvol)');
      setIsSaving(false);
      return;
    }

    try {
      await adminFetch(`/api/admin/users/${userId}`, { method: 'PUT', body: { ...editData, role: user?.role === editData.role ? undefined : editData.role, ...(roleChanged ? { reason: roleReason.trim() } : {}) } });
      await refreshUsers();
      setIsEditing(false);
      setRoleReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xəta baş verdi');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!user || isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      await adminFetch(`/api/admin/users/${userId}/block`, {
        method: 'POST',
        body: { isBlocked: !user.isBlocked },
      });
      await refreshUsers();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Status yenilənərkən xəta baş verdi');
    } finally {
      setIsSaving(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      CUSTOMER: 'bg-blue-100 text-blue-700',
      COURIER: 'bg-purple-100 text-purple-700',
      WAREHOUSE_STAFF: 'bg-orange-100 text-orange-700',
      SELLER: 'bg-amber-100 text-amber-800',
      MANAGER: 'bg-teal-100 text-teal-700',
      ADMIN: 'bg-emerald-100 text-emerald-700',
      SUPERADMIN: 'bg-red-100 text-red-700',
    };
    return colors[role] || 'bg-slate-100 text-slate-700';
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('az-AZ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-4" />
        <p role="alert" className="text-slate-600">{userQuery.error instanceof HttpError && userQuery.error.status === 404
          ? 'İstifadəçi tapılmadı' : userQuery.error?.message || 'İstifadəçi yüklənmədi'}</p>
        <Button className="mt-3" variant="secondary" onClick={() => void userQuery.refetch()}>Yenilə</Button>
      </div>
    );
  }

  const canManage = can('users:manage') && canManageAccount(staff?.role ?? '', user.role);
  const canEdit = canManage;
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/admin/users" aria-label="İstifadəçi siyahısına qayıt" className="rounded-lg p-2 hover:bg-slate-100">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {user.firstName} {user.lastName}
            </h1>
            <p className="text-slate-600">{user.email}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant={isEditing ? 'secondary' : 'primary'}
            disabled={!canEdit}
            onClick={() => {
              if (!isEditing) {
                setEditData({
                  email: user.email,
                  firstName: user.firstName ?? '',
                  lastName: user.lastName ?? '',
                  phone: user.phone || '',
                  role: user.role,
                  isActive: user.isActive,
                });
              }
              setIsEditing(!isEditing);
            }}
          >
            {isEditing ? 'Ləğv et' : 'Düzəlt'}
          </Button>
          {isEditing && (
            <Button
              variant="primary"
              leftIcon={<Save className="w-4 h-4" />}
              onClick={handleSave}
              loading={isSaving}
              loadingText="Yenilənir..."
            >
              Yadda saxla
            </Button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - User Info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Profile Card */}
          <div className="bg-ui-surface rounded-ui shadow-lg shadow-slate-200/50 p-6 border border-ui-line">
            <div className="flex items-start gap-4 mb-6">
              <div className="w-16 h-16 bg-gradient-to-br from-emerald-400 to-teal-600 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-lg">
                {user.firstName?.[0]}{user.lastName?.[0]}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-xl font-bold text-slate-900">
                    {user.firstName} {user.lastName}
                  </h2>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getRoleBadgeColor(user.role)}`}>
                    {ROLE_LABELS[user.role] ?? user.role}
                  </span>
                </div>
                <p className="text-slate-600">{user.email}</p>
                {user.phone && <p className="text-slate-500 text-sm">{user.phone}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                {user.isBlocked ? (
                  <span className="flex items-center gap-1.5 text-red-600 text-sm font-medium">
                    <XCircle className="w-4 h-4" />
                    Bloklanmış
                  </span>
                ) : user.isActive ? (
                  <span className="flex items-center gap-1.5 text-emerald-600 text-sm font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    Aktiv
                  </span>
                ) : <span className="text-sm text-slate-600">Qeyri-aktiv</span>}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleToggleBlock}
                    disabled={!canManage || isSaving}
                >
                  {user.isBlocked ? 'Bloku aç' : 'Blokla'}
                </Button>
              </div>
            </div>

            {isEditing ? (
              <div className="space-y-4 border-t border-slate-100 pt-6">
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Ad"
                    value={editData.firstName}
                    onChange={(value) => setEditData({ ...editData, firstName: value })}
                    icon={<User className="w-5 h-5" />}
                    iconPosition="left"
                  />
                  <Input
                    label="Soyad"
                    value={editData.lastName}
                    onChange={(value) => setEditData({ ...editData, lastName: value })}
                    icon={<User className="w-5 h-5" />}
                    iconPosition="left"
                  />
                </div>
                <Input
                  label="Email"
                  value={editData.email}
                  onChange={(value) => setEditData({ ...editData, email: value })}
                  icon={<Mail className="w-5 h-5" />}
                  iconPosition="left"
                />
                <Input
                  label="Telefon"
                  value={editData.phone}
                  onChange={(value) => setEditData({ ...editData, phone: value })}
                  icon={<Phone className="w-5 h-5" />}
                  iconPosition="left"
                />
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Rol</label>
                  <select
                    disabled={!canManage || !can('users:assign-role')}
                    value={editData.role}
                    onChange={(e) => setEditData({ ...editData, role: e.target.value })}
                    className="w-full px-4 py-3 rounded-ui-sm border-2 border-slate-300 bg-ui-surface text-ui-ink focus:outline-none focus:border-emerald-500"
                  >
                    {[...new Set([user.role, ...(staff?.id === user.id ? [] : assignableRoles(staff?.role ?? ''))])].map(role =>
                      <option key={role} value={role}>{ROLE_LABELS[role] ?? role}</option>)}
                  </select>
                </div>
                {roleChanged && (
                  <div>
                    <label htmlFor="role-reason" className="mb-2 block text-sm font-semibold text-slate-700">
                      Rol dəyişikliyi səbəbi <span className="text-red-600">*</span>
                    </label>
                    <Input
                      id="role-reason"
                      value={roleReason}
                      onChange={(value) => setRoleReason(value)}
                      placeholder="məs. Yeni kuryer işə qəbul edildi"
                      maxLength={500}
                    />
                    <p className="mt-1 text-xs text-slate-500">Səbəb audit jurnalına yazılır və geri qaytarıla bilməz.</p>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={editData.isActive}
                    onChange={(e) => setEditData({ ...editData, isActive: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                  />
                  <label htmlFor="isActive" className="text-sm text-slate-700">
                    Aktiv hesab
                  </label>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-slate-100 pt-6">
                <div className="bg-ui-tint rounded-ui-sm p-4">
                  <div className="flex items-center gap-2 text-slate-600 mb-2">
                    <ShoppingBag className="w-4 h-4" />
                    <span className="text-sm font-medium">Sifarişlər</span>
                  </div>
                  <p className="text-2xl font-bold text-slate-900">{user._count.orders}</p>
                </div>
                <div className="bg-ui-tint rounded-ui-sm p-4">
                  <div className="flex items-center gap-2 text-slate-600 mb-2">
                    <Shield className="w-4 h-4" />
                    <span className="text-sm font-medium">Xallar</span>
                  </div>
                  <p className="text-2xl font-bold text-emerald-600">{user.loyaltyPoints}</p>
                </div>
                <div className="bg-ui-tint rounded-ui-sm p-4">
                  <div className="flex items-center gap-2 text-slate-600 mb-2">
                    <MapPin className="w-4 h-4" />
                    <span className="text-sm font-medium">Ünvanlar</span>
                  </div>
                  <p className="text-2xl font-bold text-slate-900">{user.addresses?.length || 0}</p>
                </div>
                <div className="bg-ui-tint rounded-ui-sm p-4">
                  <div className="flex items-center gap-2 text-slate-600 mb-2">
                    <Calendar className="w-4 h-4" />
                    <span className="text-sm font-medium">Qeydiyyat</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {formatDate(user.createdAt)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Addresses */}
          {user.addresses && user.addresses.length > 0 && (
            <div className="bg-ui-surface rounded-ui shadow-lg shadow-slate-200/50 p-6 border border-ui-line">
              <h3 className="text-lg font-bold text-slate-900 mb-4">Ünvanlar</h3>
              <div className="space-y-3">
                {user.addresses.map(address => (
                  <div key={address.id} className="p-4 bg-ui-tint rounded-ui-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{address.fullName}</p>
                        <p className="text-sm text-slate-600">{address.phone}</p>
                        <p className="text-sm text-slate-600 mt-1">
                          {address.city}, {address.street}
                          {address.apartment && `, mənzil ${address.apartment}`}
                        </p>
                      </div>
                      {address.isDefault && (
                        <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-medium">
                          Default
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column - Activity */}
        <div className="space-y-6">
          {/* Account Status */}
          <div className="bg-ui-surface rounded-ui shadow-lg shadow-slate-200/50 p-6 border border-ui-line">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Hesab Statusu</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Status</span>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                  user.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                }`}>
                  {user.isActive ? 'Aktiv' : 'Deaktiv'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Blok</span>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                  user.isBlocked ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {user.isBlocked ? 'Bloklanmış' : 'Bloklanmayıb'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Son Giriş</span>
                <span className="text-sm text-slate-900">{formatDate(user.lastLoginAt)}</span>
              </div>
            </div>
          </div>

          <section className="rounded-ui border border-ui-line bg-ui-surface p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900"><ShoppingBag size={18} /> Son sifarişlər</h3>
            {user.role === 'CUSTOMER' && user.introductoryOffer && (
              <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                {user.introductoryOffer.percent}% endirim üçün qalan sifariş sayı · {user.introductoryOffer.remaining} / {user.introductoryOffer.limit}
              </p>
            )}
            {user.recentOrders?.length ? <ul className="mt-3 divide-y divide-slate-100">
              {user.recentOrders.map(order => {
                const fulfillment = fulfillmentSummary(order);
                return (
                  <li className="py-3" key={order.id}>
                    <Link href={`/admin/orders/${order.id}`} className="flex justify-between gap-2 font-semibold text-emerald-900 hover:underline"><span>{order.orderNumber}</span><span>{analyticsMoney(order.total)}</span></Link>
                    <p className="mt-1 text-xs text-slate-600">{orderDate(order.createdAt)} · {orderStatusLabel(order.status, isPickupOrder(order))}</p>
                    <p className="text-xs text-slate-600">{fulfillment.label}{fulfillment.detail ? ` · ${fulfillment.detail}` : ''}</p>
                    {Number(order.discountAmount) > 0 && <p className="text-xs text-emerald-800">−{analyticsMoney(order.discountAmount ?? 0)} endirim</p>}
                  </li>
                );
              })}
            </ul> : <p className="mt-3 text-sm text-slate-600">Bu hesabda sifariş yoxdur.</p>}
            <Link href={`/admin/orders?userId=${user.id}`} className="mt-3 inline-block text-sm font-semibold text-emerald-800 underline">Bütün sifarişlərə bax</Link>
          </section>

          {user.role === 'CUSTOMER' && canManage && <CustomerLoyaltyPanel userId={user.id} />}
          {(canManage || staff?.id === user.id) && <UserSecurityHistory userId={user.id} />}
          {canManage && <section className="rounded-ui border border-ui-line bg-ui-surface p-6">
            <h3 className="mb-4 text-lg font-bold text-slate-900">Hesab əməliyyatları</h3>
            <Button variant="danger" fullWidth onClick={async () => {
              if (!window.confirm('Bu hesabı deaktiv etmək istəyirsiniz?')) return;
              try {
                await adminFetch(`/api/admin/users/${user.id}`, { method: 'DELETE' });
                await refreshUsers();
                router.push('/admin/users');
              } catch (error) {
                setError(error instanceof Error ? error.message : 'Hesab deaktiv edilmədi');
              }
            }}>Hesabı deaktiv et</Button>
          </section>}

        </div>
      </div>
    </div>
  );
}
