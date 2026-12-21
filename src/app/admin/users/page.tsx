// src/app/admin/users/page.tsx
// Professional admin users management page with CRUD operations

'use client';

import { ACCOUNT_ROLES, ROLE_LABELS, assignableRoles } from '@/lib/auth/staff-roles';
import { adminFetch, adminRequest } from '@/lib/fetch-admin';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounce } from '@/hooks/useDebounce';
import { downloadBlob } from '@/lib/utils/download';
import { useRouter } from 'next/navigation';
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Shield,
  ShieldAlert,
  UserCheck,
  UserX,
  Download,
  RefreshCw,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Input } from '@/components/atoms/input';
import { Button } from '@/components/atoms/button';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';

type User = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  role: string;
  isActive: boolean;
  isBlocked: boolean;
  avatarUrl: string | null;
  totalOrders: number;
  loyaltyPoints: number;
  createdAt: string;
  _count: {
    orders: number;
    notifications: number;
  };
};

type Statistics = {
  total: number;
  active: number;
  blocked: number;
};

export default function UsersPage() {
  const router = useRouter();
  const { user: adminUser } = useAdminAuth();
  
  const client = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const search = useDebounce(searchQuery.trim(), 250);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [requestedPage, setPage] = useState(1);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const filters = new URLSearchParams({ search, role: roleFilter, status: statusFilter });
  const params = new URLSearchParams(filters);
  params.set('page', String(requestedPage));
  params.set('limit', '50');

  const list = useQuery({
    queryKey: ['admin', 'users', params.toString()],
    queryFn: ({ signal }) => adminFetch<{
      users: User[];
      statistics: Statistics;
      pagination: { page: number; totalPages: number };
    }>(`/api/admin/users?${params}`, { signal, cache: 'no-store' }),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const users = list.data?.users ?? [];
  const statistics = list.data?.statistics;
  const page = list.data?.pagination.page ?? requestedPage;
  const totalPages = list.data?.pagination.totalPages ?? 1;
  const mutation = useMutation({
    mutationFn: (action: { user: User; type: 'delete' | 'block' }) => action.type === 'delete'
      ? adminFetch(`/api/admin/users?${new URLSearchParams({ id: action.user.id })}`, { method: 'DELETE' })
      : adminFetch(`/api/admin/users/${action.user.id}/block`, { method: 'POST', body: { isBlocked: !action.user.isBlocked } }),
    onSuccess: async (_, action) => {
      if (action.type === 'delete') setUserToDelete(null);
      await client.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
  const exportUsers = useMutation({
    mutationFn: async () => {
      filters.set('format', 'csv');
      const response = await adminRequest(`/api/admin/users/export?${filters}`, { cache: 'no-store' });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'İstifadəçiləri ixrac etmək mümkün olmadı');
      }
      downloadBlob(await response.blob(), 'istifadeciler.csv');
    },
  });
  const pullToRefresh = usePullToRefresh(() => { void list.refetch(); });
  const error = mutation.error ?? exportUsers.error ?? list.error;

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

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('az-AZ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  if (list.isPending) {
    return (
      <div className="flex items-center justify-center h-64" role="status" aria-label="İstifadəçilər yüklənir">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="admin-page-enter space-y-6">
      {pullToRefresh.element}
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">İstifadəçilər</h1>
          <p className="text-slate-600 mt-1 text-sm">Bütün istifadəçiləri idarə edin</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={() => exportUsers.mutate()}
            disabled={exportUsers.isPending}
          >
            CSV ixrac et
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => router.push('/admin/users/new')}
            disabled={assignableRoles(adminUser?.role ?? '').length === 0}
          >
            Yeni İstifadəçi
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
          <span>{error.message}</span>
          {list.isError && <Button size="sm" variant="secondary" onClick={() => void list.refetch()}>Təkrar yoxla</Button>}
        </div>
      )}

      <section className="grid gap-3 md:grid-cols-3" aria-label="İşçi rolları">
        {[
          { role: 'SUPERADMIN', description: 'Admin hesablarını və aşağı rolları idarə edir.' },
          { role: 'ADMIN', description: 'Sifariş, kataloq, ayarlar və aşağı rollu hesabları idarə edir.' },
          { role: 'SELLER', description: 'Mağaza satışı qeyd edir, WhatsApp sifarişlərini görür və mesajlara cavab verir.' },
        ].map(({ role, description }) => (
          <button type="button" aria-pressed={roleFilter === role} key={role} onClick={() => { setRoleFilter(role); setPage(1); }}
            className="rounded-ui border border-ui-line bg-ui-surface p-4 text-left aria-pressed:border-emerald-800 aria-pressed:bg-emerald-50">
            <strong className="text-emerald-950">{ROLE_LABELS[role]}</strong>
            <span className="mt-1 block text-sm text-slate-600">{description}</span>
          </button>
        ))}
      </section>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-ui-surface rounded-ui p-6 border border-ui-line shadow-ui">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-600">Cəmi</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{statistics?.total ?? '—'}</p>
            </div>
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
              <UserCheck className="w-6 h-6 text-slate-600" />
            </div>
          </div>
        </div>
        <div className="bg-ui-surface rounded-ui p-6 border border-ui-line shadow-ui">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-600">Aktiv</p>
              <p className="text-3xl font-bold text-emerald-600 mt-1">{statistics?.active ?? '—'}</p>
            </div>
            <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center">
              <Shield className="w-6 h-6 text-emerald-600" />
            </div>
          </div>
        </div>
        <div className="bg-ui-surface rounded-ui p-6 border border-ui-line shadow-ui">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-600">Bloklanmış</p>
              <p className="text-3xl font-bold text-red-600 mt-1">{statistics?.blocked ?? '—'}</p>
            </div>
            <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-ui-surface rounded-ui p-4 border border-ui-line shadow-ui">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1">
            <Input
              placeholder="İstifadəçi axtar..."
              value={searchQuery}
              onChange={value => { setSearchQuery(value); setPage(1); }}
              aria-label="İstifadəçi axtar"
              icon={<Search className="w-5 h-5" />}
              iconPosition="left"
            />
          </div>
          <div className="flex gap-3">
            <select
              value={roleFilter}
              onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
              aria-label="Rol"
              className="px-4 py-2.5 rounded-ui-sm border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Rollar</option>
              {ACCOUNT_ROLES.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              aria-label="Status"
              className="px-4 py-2.5 rounded-ui-sm border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Statuslar</option>
              <option value="active">Aktiv</option>
              <option value="inactive">Qeyri-aktiv</option>
              <option value="blocked">Bloklanmış</option>
            </select>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className={`w-4 h-4 ${list.isFetching ? 'animate-spin' : ''}`} />}
              onClick={() => void list.refetch()}
              disabled={list.isFetching}
            >
              Yenilə
            </Button>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-ui-surface rounded-ui border border-ui-line shadow-ui overflow-hidden">
        <div className="admin-table-wrap overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-ui-tint border-b border-ui-line">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  İstifadəçi
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Rol
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Sifarişlər
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Qeydiyyat
                </th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Əməliyyatlar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-emerald-400 to-teal-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                        {[user.firstName, user.lastName].map(name => name?.[0] ?? '').join('') || user.email[0]}
                      </div>
                      <div>
                        <p className="font-medium text-slate-900">
                          {user.firstName} {user.lastName}
                        </p>
                        <p className="text-sm text-slate-600">{user.email}</p>
                        {user.phone && (
                          <p className="text-xs text-slate-500">{user.phone}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getRoleBadgeColor(user.role)}`}>
                      {ROLE_LABELS[user.role] ?? user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {user.isBlocked ? (
                      <span className="flex items-center gap-1.5 text-red-600 text-sm font-medium">
                        <UserX className="w-4 h-4" />
                        Bloklanmış
                      </span>
                    ) : user.isActive ? (
                      <span className="flex items-center gap-1.5 text-emerald-600 text-sm font-medium">
                        <UserCheck className="w-4 h-4" />
                        Aktiv
                      </span>
                    ) : <span className="text-sm text-slate-600">Qeyri-aktiv</span>}
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-slate-900 font-medium">{user._count.orders}</p>
                    <p className="text-xs text-slate-500">{user.loyaltyPoints} xal</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-slate-600">{formatDate(user.createdAt)}</p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label="İstifadəçiyə bax"
                        onClick={() => router.push(`/admin/users/${user.id}`)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={user.isBlocked ? "Bloku aç" : "Blokla"}
                        onClick={() => mutation.mutate({ user, type: 'block' })}
                        disabled={mutation.isPending || list.isPlaceholderData || user.id === adminUser?.id || !assignableRoles(adminUser?.role ?? '').some(role => role === user.role)}
                      >
                        {user.isBlocked ? (
                          <UserCheck className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <UserX className="w-4 h-4 text-red-600" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label="İstifadəçini sil"
                        onClick={() => { mutation.reset(); setUserToDelete(user); }}
                        disabled={mutation.isPending || list.isPlaceholderData || user.id === adminUser?.id || !assignableRoles(adminUser?.role ?? '').some(role => role === user.role)}
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!list.isError && !list.isPlaceholderData && users.length === 0 && (
          <div className="p-12 text-center">
            <UserCheck className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-600">İstifadəçi tapılmadı</p>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between">
            <p className="text-sm text-slate-600">
              Səhifə {page} / {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={list.isPlaceholderData || page === 1}
              >
                Əvvəlki
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={list.isPlaceholderData || page === totalPages}
              >
                Növbəti
              </Button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog open={userToDelete !== null} mode="danger" title="Hesabı deaktiv et"
        description={userToDelete ? `${userToDelete.email} hesabı deaktiv və bloklanmış vəziyyətə keçiriləcək.` : ''}
        confirmLabel="Hesabı deaktiv et" pending={mutation.isPending} error={mutation.error?.message}
        onClose={() => { mutation.reset(); setUserToDelete(null); }}
        onConfirm={() => { if (userToDelete) mutation.mutate({ user: userToDelete, type: 'delete' }); }} />

    </div>
  );
}
