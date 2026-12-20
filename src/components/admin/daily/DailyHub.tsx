'use client';

// /admin/summary/daily — "Gün" (faktiki uzlaşdırma) + "Dövr" (premium analitika) hub-ı.
import { useEffect, useState } from 'react';
import DailyReport from './DailyReport';
import DailyAnalytics from './DailyAnalytics';
import { bakuToday } from '@/lib/operations/contracts';
import '@/components/admin/operations/operations.css';

type HubTab = 'day' | 'period';

export default function DailyHub() {
  const [tab, setTab] = useState<HubTab>('day');
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('tab');
      if (t === 'period' || t === 'day') setTab(t);
      setMounted(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const switchTab = (next: HubTab) => {
    setTab(next);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', next);
    window.history.replaceState(null, '', `${window.location.pathname}?${params}`);
  };
  const today = bakuToday();
  const monthStart = today.slice(0, 7) + '-01';
  return <div className="ops-workspace">
    <div className="ops-daily-tabs" role="tablist" aria-label="Gündəlik hesabat bölmələri" style={{ marginBottom: 4 }}>
      <button type="button" role="tab" aria-selected={tab === 'day'} onClick={() => switchTab('day')}>Gün</button>
      <button type="button" role="tab" aria-selected={tab === 'period'} onClick={() => switchTab('period')}>Dövr analitikası</button>
    </div>
    {mounted && (tab === 'day'
      ? <DailyReport />
      : <DailyAnalytics initialFrom={monthStart} initialTo={today} />)}
  </div>;
}
