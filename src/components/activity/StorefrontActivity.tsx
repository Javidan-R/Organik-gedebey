'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, ShoppingBag } from 'lucide-react';
import { requestJson } from '@/lib/api/client';
import { HEARTBEAT_MS, activityScope, activityQueryKey, validActivityPath, type ActivityScope, type ActivitySummary } from '@/lib/activity/contracts';

export function StorefrontActivityTracker() {
  const pathname = usePathname();
  const client = useQueryClient();
  useEffect(() => {
    if (!validActivityPath(pathname)) return;
    const controller = new AbortController();
    let running = false;
    const heartbeat = async () => {
      if (document.visibilityState !== 'visible' || running) return;
      running = true;
      try {
        const summary = await requestJson<ActivitySummary>('/api/storefront/activity', { method: 'POST', body: { path: pathname }, signal: controller.signal });
        client.setQueryData(activityQueryKey(activityScope(pathname), pathname), summary);
        void client.invalidateQueries({ queryKey: activityQueryKey(activityScope(pathname)), exact: true });
      } catch { /* No manufactured fallback counts when tracking is unavailable. */ }
      finally { running = false; }
    };
    void heartbeat();
    const interval = setInterval(heartbeat, HEARTBEAT_MS);
    document.addEventListener('visibilitychange', heartbeat);
    return () => { controller.abort(); clearInterval(interval); document.removeEventListener('visibilitychange', heartbeat); };
  }, [pathname, client]);
  return null;
}
export function useStorefrontActivity(scope: ActivityScope = 'storefront', path?: string) {
  return useQuery({ queryKey: activityQueryKey(scope, path), queryFn: ({ signal }) => requestJson<ActivitySummary>(`/api/storefront/activity?scope=${scope}${path ? `&path=${encodeURIComponent(path)}` : ''}`, { signal }), staleTime: 15_000, refetchInterval: 30_000, refetchIntervalInBackground: false, retry: false });
}
export function RealActivityBadge({ scope = 'storefront', kind = 'viewers', path }: { scope?: ActivityScope; kind?: 'viewers' | 'orders'; path?: string }) {
  const { data, isError } = useStorefrontActivity(scope, path);
  if (!data || isError || data.scope !== scope || (path && data.path !== path)) return null;
  const orders = kind === 'orders';
  const count = orders ? data.confirmedOrders24h : data.activeSessions;
  if (!count) return null;
  return <span data-activity-scope={scope} data-activity-kind={kind} data-measured-at={data.measuredAt} title={orders ? 'Bazadakı təsdiqlənmiş sifarişlər. Ləğv və geri qaytarılmış sifarişlər daxil deyil.' : `Son ${data.activeWindowSeconds} saniyədə aktiv olmuş unikal brauzer sessiyaları. Bir brauzerin bir neçə açıq pəncərəsi bir dəfə sayılır.`} className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">{orders ? <ShoppingBag size={16}/> : <Eye size={16}/>}<span>{orders ? `Son 24 saatda ${path ? 'bu seçim üçün ' : ''}${count} təsdiqlənmiş sifariş` : `${path ? 'Bu səhifədə ' : ''}${count} aktiv ziyarətçi sessiyası`}</span></span>;
}
