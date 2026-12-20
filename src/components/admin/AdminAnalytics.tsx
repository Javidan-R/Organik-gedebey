'use client';

import { useState } from 'react';
import Link from 'next/link';
import OperationsWorkspace from './operations/OperationsWorkspace';
import { Activity, ArrowUpRight, CheckCircle2, Download, Eye, Package, RefreshCw, ShoppingBag, Users, Wallet } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { ANALYTICS_PERIODS, analyticsMoney, type AnalyticsPeriod, type DashboardAnalytics } from '@/lib/analytics/contracts';
import { useStorefrontActivity } from '@/components/activity/StorefrontActivity';
import { ORDER_LABELS } from '@/lib/commerce/rules';
import './analytics.css';

function LiveActivityPanel() {
  const [scope, setScope] = useState<'storefront' | 'baskets' | 'cart'>('storefront');
  const query = useStorefrontActivity(scope);
  return <section className="insights-live"><div><span className="insights-live-icon"><Activity size={22}/></span><div><span className="insights-kicker">ÖLÇÜLƏN CANLI AKTİVLİK</span><h2>Mağazanızda indi nə var?</h2><p>Aktivlik son 90 saniyə ərzində qeydə alınan brauzer sessiyalarına əsaslanır.</p></div></div><div className="insights-live-controls"><label htmlFor="activity-scope" className="sr-only">Aktivlik sahəsi</label><select id="activity-scope" value={scope} onChange={event => setScope(event.target.value as typeof scope)}><option value="storefront">Bütün mağaza</option><option value="baskets">Səbətlər bölməsi</option><option value="cart">Alış-veriş səbəti</option></select><button type="button" className="insights-live-refresh" aria-label="Canlı aktivliyi yenilə" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={16} className={query.isFetching ? 'animate-spin' : ''}/>Yenilə</button><div><span><Eye size={17}/><strong>{query.isError ? '—' : query.data?.activeSessions ?? '…'}</strong><small>aktiv sessiya</small></span><span><CheckCircle2 size={17}/><strong>{query.isError ? '—' : query.data?.confirmedOrders24h ?? '…'}</strong><small>24 saatda təsdiqlənmiş sifariş</small></span></div>{query.data && !query.isError && <small className="insights-live-time">Son ölçmə: {new Date(query.data.measuredAt).toLocaleTimeString('az-AZ', { timeZone: 'Asia/Baku' })} · Bakı vaxtı</small>}{query.isError && <p role="status">Aktivlik xidməti əlçatan deyil. Rəqəmlər təxmin edilmir.</p>}</div></section>;
}
export function AdminAnalytics() {
  return <OperationsWorkspace mode="analytics"><LiveActivityPanel/></OperationsWorkspace>;
}
