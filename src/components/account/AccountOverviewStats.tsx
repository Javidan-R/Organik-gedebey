'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Clock3, Gift, PackageCheck, RefreshCw, ShoppingBag, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-store';
import { requestJson } from '@/lib/api/client';
import { analyticsMoney, type AccountAnalyticsResponse } from '@/lib/analytics/contracts';

export function AccountOverviewStats() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('all');
  const query = useQuery({ queryKey: ['account-analytics', user?.id, period], enabled: !!user?.id,
    queryFn: ({ signal }) => requestJson<AccountAnalyticsResponse>(`/api/account/analytics?period=${period}`, { signal, cache: 'no-store' }), staleTime: 30_000, retry: false });
  const stats = query.data?.analytics;
  const cards = [
    { icon: ShoppingBag, label: 'Sifarişlər', value: stats?.totalOrders, href: '/account/orders', detail: 'Bütün sifariş vəziyyətləri' },
    { icon: PackageCheck, label: 'Təhvil alınan', value: stats?.deliveredOrders, href: '/account/orders', detail: 'Tamamlanmış sifarişlər' },
    { icon: Wallet, label: 'Tamamlanmış alış-veriş', value: stats ? analyticsMoney(stats.totalSpent) : undefined, href: '/account/orders', detail: 'Ləğv və geri qaytarma daxil deyil' },
    { icon: Gift, label: 'Sadiqlik xalı', value: stats?.loyaltyPoints, href: '/account/loyalty', detail: 'Hesabınızdakı cari balans' },
  ];
  return <section className="account-insights" aria-labelledby="account-insights-title">
    <div className="account-insights-toolbar"><div><span className="account-eyebrow">SİFARİŞLƏRİNİZİN XÜLASƏSİ</span><h2 id="account-insights-title">Alış-verişiniz bir baxışda</h2></div><div><label className="sr-only" htmlFor="account-period">Hesab statistikası dövrü</label><select id="account-period" value={period} onChange={event => setPeriod(event.target.value)}><option value="all">Bütün dövr</option><option value="month">Son 30 gün</option><option value="year">Son 365 gün</option></select><button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Hesab statistikasını yenilə"><RefreshCw size={16} className={query.isFetching ? 'animate-spin' : ''}/></button></div></div>
    {query.isError && <div role="alert" className="account-alert error">Statistika yenilənmədi. Son rəqəmləri göstərmək mümkün deyil.<button onClick={() => void query.refetch()}>Yenidən cəhd et</button></div>}
    <div className="account-insight-grid" aria-busy={query.isFetching}>{cards.map(({ icon: Icon, label, value, href, detail }) => <Link key={label} href={href}><div><span><Icon size={19}/></span><ArrowUpRight size={15}/></div><strong>{query.isError ? '—' : value ?? '…'}</strong><b>{label}</b><small>{detail}</small></Link>)}</div>
    {stats && !query.isError && <div className="account-insight-footnote"><span><Clock3 size={14}/>{stats.activeOrders} davam edən sifariş · {stats.cancelledOrders} ləğv / geri qaytarma</span><small>{query.data && new Date(query.data.measuredAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'short', timeStyle: 'short' })} · Bakı vaxtı</small></div>}
  </section>;
}
