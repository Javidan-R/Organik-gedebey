
// --- Əsas Vurğulayıcı (Orta Marja & Top Satışlar) ---

import { Percent, Zap } from "lucide-react";
import { memo } from "react";

export const AdvancedHighlights = memo(({ margin, topSellers, loading, failed, onRetry, periodControl }: { margin: number; topSellers: { id: string; name: string; qty: number; revenue: number }[]; loading?: boolean; failed?: boolean; onRetry?: () => void; periodControl?: React.ReactNode }) => {
    const isGoodMargin = margin >= 20; 
    const marginColor = isGoodMargin ? 'text-emerald-800' : 'text-amber-800';
    const marginBg = isGoodMargin ? 'bg-emerald-100' : 'bg-amber-100';

    return (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-5">
            
            {/* 1. Ümumi Marja Performansı */}
            <div className={`flex flex-col justify-between rounded-xl border border-dashed p-4 shadow-sm transition-all duration-300 ${marginBg} border-slate-300 col-span-1`}>
                <div className="flex items-center gap-3">
                    <Percent className="h-6 w-6 opacity-70" />
                    <span className="text-sm font-bold uppercase tracking-wider text-slate-700">
                        Ümumi Marja Faizi
                    </span>
                </div>
                <span className={`mt-3 text-4xl font-extrabold ${marginColor}`}>
                    {margin.toFixed(1)}%
                </span>
                <p className="text-xs text-slate-600 mt-2">
                    Orta satış qiymətindən maya dəyəri çıxıldıqda qalan faiz.
                </p>
            </div>

            {/* 2. Top Satışlar Siyahısı */}
            <div className="rounded-ui-sm border border-ui-line bg-ui-surface p-4 shadow-ui min-w-0 lg:col-span-2">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="mb-3 text-sm font-bold uppercase text-blue-700 flex items-center gap-2">
                    <Zap className="h-4 w-4 text-blue-500" />
                    Top 5 Ən Çox Satılan Məhsul
                </h3>{periodControl}</div>
                <p className="mb-3 text-xs text-ui-muted">Yalnız təhvil verilmiş onlayn sifarişlər üzrə</p>
                <ul className="space-y-2">
                    {loading && <li role="status" className="text-sm text-ui-muted">Satışlar yüklənir…</li>}
                    {failed && <li role="alert" className="text-sm text-ui-muted">Satışlar yüklənmədi. <button type="button" className="min-h-11 font-semibold text-ui-brand" onClick={onRetry}>Yenidən cəhd et</button></li>}
                    {!loading && !failed && topSellers.slice(0, 5).map((item, index) => (
                      <li key={item.id} className="space-y-1 rounded-ui-sm bg-ui-tint p-2">
                        <div className="flex min-w-0 items-center justify-between gap-2 text-sm">
                          <span className="min-w-0 break-words font-medium text-ui-ink">{index + 1}. {item.name}</span>
                          <span className="shrink-0 font-semibold tabular-nums text-ui-brand">{item.qty} paket</span>
                        </div>
                        <progress value={item.qty} max={topSellers[0]?.qty || 1} className="h-1.5 w-full accent-ui-brand" aria-label={`${item.name} satış sayı`} />
                        <p className="text-right text-xs text-ui-muted">{item.revenue.toFixed(2)} ₼</p>
                      </li>
                    ))}
                    {!loading && !failed && topSellers.length === 0 && <li className="text-ui-muted text-sm">Bu dövrdə təhvil verilmiş məhsul sifarişi yoxdur.</li>}
                </ul>
            </div>
        </div>
    );
});
AdvancedHighlights.displayName = 'AdvancedHighlights';
