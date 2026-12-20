// src/app/admin/errors/page.tsx
// Admin error monitoring dashboard - Full control and error handling

'use client';

import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle, Info, X,
  RefreshCw,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Download,
  Eye,
  Trash2,
  AlertCircle,
  Bug,
  Server,
  Database,
  ShieldAlert,
  Activity,
  ChevronDown,
  Calendar,
  User,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import Link from 'next/link';
import { adminFetch } from '@/lib/fetch-admin';
import toast from 'react-hot-toast';
import { csvCell, downloadBlob } from '@/lib/utils/download';

type ErrorLog = {
  id: number;
  level: 'ERROR' | 'WARNING' | 'INFO' | 'DEBUG';
  message: string;
  context: string;
  userId: string | null;
  userEmail: string | null;
  userRole: string | null;
  path: string;
  method: string;
  statusCode: number | null;
  timestamp: string;
  resolved: boolean;
  resolvedAt: string | null;
  resolvedBy: string | null;
  stackTrace: string | null;
};

type ErrorStatistics = {
  total: number;
  errors: number;
  warnings: number;
  info: number;
  debug: number;
  resolved: number;
  unresolved: number;
  critical: number;
  last24h: number;
  last7d: number;
  last30d: number;
};

const emptyStatistics: ErrorStatistics = {
    total: 0,
    errors: 0,
    warnings: 0,
    info: 0,
    debug: 0,
    resolved: 0,
    unresolved: 0,
    critical: 0,
    last24h: 0,
    last7d: 0,
    last30d: 0,
};

export default function AdminErrorsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [selectedError, setSelectedError] = useState<ErrorLog | null>(null);
  const [showResolveModal, setShowResolveModal] = useState(false);
  const deferredSearch = useDeferredValue(searchQuery);
  const params = new URLSearchParams({
    search: deferredSearch,
    level: levelFilter,
    status: statusFilter,
    timeRange: timeFilter,
    limit: '100',
  });
  const logs = useQuery({
    queryKey: ['admin', 'error-logs', params.toString()],
    queryFn: ({ signal }) => adminFetch<{ errors: ErrorLog[]; statistics: ErrorStatistics }>(
      `/api/admin/errors?${params}`, { signal, cache: 'no-store' },
    ),
    staleTime: 15_000,
    retry: false,
  });
  const errors = logs.data?.errors ?? [];
  const statistics = logs.data?.statistics ?? emptyStatistics;
  const loading = logs.isPending;
  const isRefreshing = logs.isFetching;
  const handleRefresh = () => void logs.refetch();

  function exportVisibleLogs() {
    const rows = [
      ['Nömrə', 'Səviyyə', 'Vaxt', 'Marşrut', 'Metod', 'Mesaj', 'Həll edilib'],
      ...errors.map(item => [item.id, item.level, item.timestamp, item.path, item.method, item.message, item.resolved ? 'Bəli' : 'Xeyr']),
    ];
    const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    downloadBlob(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'yaylaq-xeta-jurnali.csv');
  }

  const handleResolve = async (errorId: number) => {
    try {
      await adminFetch(`/api/admin/errors/${errorId}/resolve`, { method: 'PATCH' });
      toast.success('Qeyd həll olundu');

      await logs.refetch();
      setShowResolveModal(false);
      setSelectedError(null);
    } catch (error) {
      console.error('Error resolving error:', error);
      toast.error(error instanceof Error ? error.message : 'Qeyd yenilənmədi');
    }
  };

  const handleDelete = async (errorId: number) => {
    if (!confirm('Bu error log-u silmək istədiyinizə əminsiniz?')) return;

    try {
      await adminFetch(`/api/admin/errors/${errorId}`, { method: 'DELETE' });
      toast.success('Qeyd silindi');

      await logs.refetch();
    } catch (error) {
      console.error('Error deleting error log:', error);
      toast.error(error instanceof Error ? error.message : 'Qeyd silinmədi');
    }
  };

  const getLevelIcon = (level: string) => {
    const icons: Record<string, any> = {
      ERROR: <AlertTriangle className="w-5 h-5" />,
      WARNING: <AlertCircle className="w-5 h-5" />,
      INFO: <Info className="w-5 h-5" />,
      DEBUG: <Bug className="w-5 h-5" />,
    };
    return icons[level] || <AlertTriangle className="w-5 h-5" />;
  };

  const getLevelColor = (level: string) => {
    const colors: Record<string, string> = {
      ERROR: 'bg-red-100 text-red-700 border-red-200',
      WARNING: 'bg-orange-100 text-orange-700 border-orange-200',
      INFO: 'bg-blue-100 text-blue-700 border-blue-200',
      DEBUG: 'bg-slate-100 text-slate-700 border-slate-200',
    };
    return colors[level] || 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const getLevelBg = (level: string) => {
    const colors: Record<string, string> = {
      ERROR: 'bg-red-500',
      WARNING: 'bg-orange-500',
      INFO: 'bg-blue-500',
      DEBUG: 'bg-slate-500',
    };
    return colors[level] || 'bg-slate-500';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('az-AZ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const timeAgo = (dateString: string) => {
    const now = new Date();
    const date = new Date(dateString);
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'İndi';
    if (diffMins < 60) return `${diffMins} dəq əvvəl`;
    if (diffHours < 24) return `${diffHours} saat əvvəl`;
    if (diffDays === 1) return 'Dünən';
    if (diffDays < 7) return `${diffDays} gün əvvəl`;
    return date.toLocaleDateString('az-AZ', { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Xəta İzləmə</h1>
          <p className="text-slate-600 mt-1">Sistem xətalarını izləyin və həll edin</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={exportVisibleLogs}
            disabled={!errors.length}
          >
            Görünən qeydləri yüklə
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />}
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            Yenilə
          </Button>
        </div>
      </div>

      {logs.isError && (
        <p role="alert" className="rounded-ui border border-ui-line bg-ui-surface p-4 text-sm">
          {logs.error instanceof Error ? logs.error.message : 'Jurnal yüklənmədi'}
        </p>
      )}

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-5 h-5 text-slate-400" />
            <p className="text-xs text-slate-600">Cəmi</p>
          </div>
          <p className="text-2xl font-bold text-slate-900">{statistics.total}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            <p className="text-xs text-slate-600">Xətalar</p>
          </div>
          <p className="text-2xl font-bold text-red-600">{statistics.errors}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="w-5 h-5 text-orange-500" />
            <p className="text-xs text-slate-600">Xəbərdarlar</p>
          </div>
          <p className="text-2xl font-bold text-orange-600">{statistics.warnings}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            <p className="text-xs text-slate-600">Həll edildi</p>
          </div>
          <p className="text-2xl font-bold text-emerald-600">{statistics.resolved}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <XCircle className="w-5 h-5 text-slate-400" />
            <p className="text-xs text-slate-600">Həll edilmədi</p>
          </div>
          <p className="text-2xl font-bold text-slate-600">{statistics.unresolved}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center angle gap-2 mb-2">
            <ShieldAlert className="w-5 h-5 text-purple-500" />
            <p className="text-xs text-slate-600">Kritik</p>
          </div>
          <p className="text-2xl font-bold text-purple-600">{statistics.critical}</p>
        </div>
      </div>

      {/* Time Statistics */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Son 24 saat</p>
          <p className="text-xl font-bold text-slate-900">{statistics.last24h}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Son 7 gün</p>
          <p className="text-xl font-bold text-slate-900">{statistics.last7d}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Son 30 gün</p>
          <p className="text-xl font-bold text-slate-900">{statistics.last30d}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Xəta axtar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-ui-ink focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex gap-3">
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Səviyyələr</option>
              <option value="ERROR">Xəta</option>
              <option value="WARNING">Xəbərdar</option>
              <option value="INFO">Məlumat</option>
              <option value="DEBUG">Debug</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Statuslar</option>
              <option value="unresolved">Həll edilmədi</option>
              <option value="resolved">Həll edildi</option>
            </select>
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Tarixlər</option>
              <option value="1h">Son 1 saat</option>
              <option value="24h">Son 24 saat</option>
              <option value="7d">Son 7 gün</option>
              <option value="30d">Son 30 gün</option>
            </select>
          </div>
        </div>
      </div>

      {/* Error Logs Table */}
      <div className="bg-ui-surface rounded-ui-sm border border-ui-line shadow-ui overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-ui-tint border-b border-ui-line">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Səviyyə
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Mesaj
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  İstifadəçi
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Yol
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Tarix
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase">
                  Əməliyyatlar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {errors.map((error) => {
                const LevelIcon = getLevelIcon(error.level);
                return (
                  <tr
                    key={error.id}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => setSelectedError(error)}
                  >
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border ${getLevelColor(error.level)}`}>
                        <LevelIcon />
                        {error.level}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-slate-900 font-medium truncate max-w-xs">{error.message}</p>
                      {error.context && (
                        <p className="text-xs text-slate-500 truncate max-w-xs">{error.context}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-sm text-slate-900">{error.userEmail || 'Anonim'}</p>
                        {error.userRole && (
                          <p className="text-xs text-slate-500">{error.userRole}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-xs text-slate-500">{error.method} {error.path}</p>
                        {error.statusCode && (
                          <span className="text-xs text-slate-400">({error.statusCode})</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {error.resolved ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Həll edildi
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs font-semibold">
                          <XCircle className="w-3 h-3" />
                          Həll edilmədi
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-slate-600">{timeAgo(error.timestamp)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedError(error);
                          }}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        {!error.resolved && (
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedError(error);
                              setShowResolveModal(true);
                            }}
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(error.id);
                          }}
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {logs.isSuccess && errors.length === 0 && (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-300 mx-auto mb-4" />
            <p className="text-slate-600">Xəta yoxdur</p>
          </div>
        )}
      </div>

      {/* Error Detail Modal */}
      {selectedError && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-ui-surface rounded-ui p-6 max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getLevelBg(selectedError.level)}`}>
                  {getLevelIcon(selectedError.level)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{selectedError.level}</h3>
                  <p className="text-sm text-slate-500">{formatDate(selectedError.timestamp)}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedError(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-700 mb-2">Mesaj</p>
                <p className="text-slate-900 bg-slate-50 p-3 rounded-lg">{selectedError.message}</p>
              </div>

              {selectedError.context && (
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">Kontekst</p>
                  <p className="text-slate-900 bg-slate-50 p-3 rounded-lg">{selectedError.context}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">İstifadəçi</p>
                  <p className="text-slate-900 bg-slate-50 p-3 rounded-lg">
                    {selectedError.userEmail || 'Anonim'}
                  </p>
                  {selectedError.userRole && (
                    <p className="text-xs text-slate-500 mt-1">{selectedError.userRole}</p>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">Yol</p>
                  <p className="text-slate-900 bg-slate-50 p-3 rounded-lg">
                    {selectedError.method} {selectedError.path}
                  </p>
                  {selectedError.statusCode && (
                    <p className="text-xs text-slate-500 mt-1">Status: {selectedError.statusCode}</p>
                  )}
                </div>
              </div>

              {selectedError.stackTrace && (
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">Stack Trace</p>
                  <pre className="text-xs text-slate-900 bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto">
                    {selectedError.stackTrace}
                  </pre>
                </div>
              )}

              <div className="flex gap-3 pt-4 border-t border-slate-100">
                {!selectedError.resolved && (
                  <Button
                    variant="primary"
                    onClick={() => {
                      handleResolve(selectedError.id);
                      setSelectedError(null);
                    }}
                  >
                    Həll et
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => setSelectedError(null)}
                >
                  Bağla
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Confirmation Modal */}
      {showResolveModal && selectedError && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-ui-surface rounded-ui p-6 max-w-md w-full shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Xətanı həll etmək istədiyinizə əminsiniz?</h3>
            </div>
            <p className="text-slate-600 mb-6">
              Bu xəta həll edildi kimi qeyd olunacaq.
            </p>
            <div className="flex gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  setShowResolveModal(false);
                  setSelectedError(null);
                }}
                fullWidth
              >
                Ləğv et
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  handleResolve(selectedError.id);
                }}
                fullWidth
              >
                Həll et
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
