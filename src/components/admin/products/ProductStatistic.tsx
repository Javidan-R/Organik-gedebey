'use client';
import { AdvancedHighlights } from "@/components/admin/molecules/AdvancedHighlights";
import { StatBox } from "@/components/admin/molecules/StatBox";
import { LOW_STOCK_THRESHOLD } from "@/helpers";
import type { Product } from "@/types/products";
import { 
  BarChart2, 
  Layers, 
  Wallet, 
  TrendingUp, 
  BadgeDollarSign, 
  MinusCircle, 
  Package,
  XSquare,

  AlertTriangle,     // Əlavə edirik
} from "lucide-react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/fetch-admin";
import { ANALYTICS_PERIODS, type AnalyticsPeriod } from "@/lib/analytics/contracts";

const EMPTY_PRODUCTS: Product[] = [];
export function ProductStatistic ({ products: loadedProducts, loading = false, failed = false }: { products?: Product[]; loading?: boolean; failed?: boolean })  {
  const products = loadedProducts ?? EMPTY_PRODUCTS;
  const available = loadedProducts !== undefined;
  const [period, setPeriod] = useState<AnalyticsPeriod>('30d');
  const sales = useQuery({
    queryKey: ['admin-analytics', 'product-sales', period],
    queryFn: ({ signal }) => adminFetch<{ products: { id: string; name: string; qty: number; revenue: number }[] }>(`/api/admin/products/top-sales?period=${period}`, { signal }),
    enabled: available,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  
  // GLOBAL ANALYTICS - Bütün hesablama məntiqi buradadır
  const globalStats = useMemo(() => {
    const activeProducts = products.filter(p => !p.archived);
    const allVariants = activeProducts.flatMap(p => (p.variants ?? []).map(v => ({ ...v, productName: p.name, minStock: v.minStock ?? p.minStock ?? LOW_STOCK_THRESHOLD })));

    const stock = allVariants.reduce((s, v) => s + (v.stock ?? 0), 0);

    const cost = allVariants.reduce(
      (s, v) =>
        s +
        (v.stock ?? 0) *
          ((v.costPrice ?? 0) + (v.arrivalCost ?? 0)),
      0,
    );

    const revenue = allVariants.reduce(
      (s, v) => s + (v.stock ?? 0) * (v.price ?? 0),
      0,
    );

    const profit = revenue - cost;
    const avgCost = stock === 0 ? 0 : cost / stock;
    const avgPrice = stock === 0 ? 0 : revenue / stock;
    const margin = avgPrice === 0 ? 0 : ((avgPrice - avgCost) / avgPrice) * 100;

    const totalReviewScore = activeProducts.flatMap(p => p.reviews || []).reduce((sum, r) => sum + (r.rating || 0), 0);
    const totalReviewCount = activeProducts.flatMap(p => p.reviews || []).length;
    const avgRating = totalReviewCount === 0 ? 0 : totalReviewScore / totalReviewCount;

    const lowStockCount = allVariants.filter(
      (v) => (v.stock ?? 0) <= v.minStock && (v.stock ?? 0) > 0,
    ).length;

    const zeroStockCount = allVariants.filter(
      (v) => (v.stock ?? 0) === 0,
    ).length;

    /* Kritik aclıq siyahısı: tükənmiş variantlar ən üstdə, sonra minimuma
       ən yaxın olanlar. Hər sətir min həddi və vahidi göstərir ki,
       "az qalana" həqiqətən də dolum tələb edir. */
    const criticalStockDetails = allVariants
      .filter(v => (v.stock ?? 0) <= v.minStock)
      .map(v => ({
        id: v.id,
        name: `${v.productName} — ${v.name}`,
        stock: v.stock ?? 0,
        minStock: v.minStock,
        unit: v.unit ?? 'ədəd',
      }))
      .sort((a, b) => (a.stock === 0 ? 0 : 1) - (b.stock === 0 ? 0 : 1) || a.stock - b.stock || b.minStock - a.minStock);

    return {
      totalProducts: activeProducts.length,
      stock,
      cost,
      revenue,
      profit,
      avgCost,
      avgPrice,
      margin,
      avgRating,
      lowStockCount,
      zeroStockCount,
      criticalStockDetails,
    };
  }, [products]);


  const profitColor = globalStats.profit >= 0 ? 'emerald' : 'red';

  return (
        <section className="rounded-ui border border-ui-line bg-ui-surface p-3 shadow-ui sm:p-6">
          <h2 className="mb-6 flex items-center gap-3 text-2xl font-extrabold text-slate-900 border-b border-slate-100 pb-3">
            <BarChart2 className="h-6 w-6 text-emerald-600" />
            Məhsul analitikası
          </h2>
          
          {!available && <p role="status" className="mb-3 rounded-ui-sm bg-ui-tint p-3 text-sm text-ui-muted">{failed ? 'Məhsul məlumatları müvəqqəti əlçatmazdır. Göstəricilər bağlantı bərpa olunanda yenilənəcək.' : 'Maliyyə göstəriciləri yüklənir…'}</p>}
          {available && failed && <p role="status" className="mb-3 text-xs text-ui-muted">Son uğurlu yükləmənin göstəriciləri göstərilir.</p>}
          {/* FİNANSAL PERFORMANS */}
          <h3 className="mb-4 text-lg font-bold text-slate-800">1. Maliyyə Metrikaları (Potensial)</h3>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatBox
              label="Potensial mənfəət"
              value={available ? globalStats.profit : '—'}
              icon={<BadgeDollarSign className="h-5 w-5" />}
              color={profitColor}
              isCurrency
              helperText="Potensial satış dəyəri çıxılsın maya dəyəri."
            />
            <StatBox
              label="Ümumi Satış Dəyəri"
              value={available ? globalStats.revenue : '—'}
              icon={<TrendingUp className="h-5 w-5" />}
              color="blue"
              isCurrency
              helperText="Satış qiymətinə əsaslanan potensial gəlir."
            />
            <StatBox
              label="Ümumi maya dəyəri"
              value={available ? globalStats.cost : '—'}
              icon={<Wallet className="h-5 w-5" />}
              color="amber"
              isCurrency
              helperText="Stok üzrə maya və əlavə alış xərcləri."
            />
             <StatBox
              label="Aktiv Məhsul Sayı"
              value={available ? `${globalStats.totalProducts} ədəd` : '—'}
              icon={<Package className="h-5 w-5" />}
              color="slate"
              helperText={available ? `Cəmi ${products.length} məhsul qeydiyyatdadır.` : 'Məhsullar yüklənir.'}
            />
          </div>

          <div className="my-8 h-1 bg-slate-100" />

          {/* İNVENTAR VƏ KEYFİYYƏT */}
          <h3 className="mb-4 text-lg font-bold text-slate-800">2. İnventar Sağlamlığı & Keyfiyyət</h3>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatBox
              label="Ümumi Stok Vahidi"
              value={available ? `${globalStats.stock} vahid` : '—'}
              icon={<Layers className="h-5 w-5" />}
              color="emerald"
              helperText="Bütün variantlar üzrə cəmi stok sayı."
            />
            <StatBox
              label="Kritik Stok Varianı"
              value={available ? `${globalStats.lowStockCount} variant` : '—'}
              icon={<MinusCircle className="h-5 w-5" />}
              color={globalStats.lowStockCount > 0 ? 'amber' : 'blue'}
              helperText="Variantın minimum stok həddinə çatanlar."
            />
            <StatBox
              label="Stokda Olmayan Varian"
              value={available ? `${globalStats.zeroStockCount} variant` : '—'}
              icon={<XSquare className="h-5 w-5" />}
              color={globalStats.zeroStockCount > 0 ? 'red' : 'blue'}
              helperText="Təcili sifariş tələb edən variantlar."
            />
            
          </div>
          
          {/* ƏSAS VURĞULAYICILAR */}
          {available && <AdvancedHighlights
            margin={globalStats.margin} 
            topSellers={sales.data?.products ?? []}
            loading={sales.isPending || loading}
            failed={sales.isError}
            onRetry={() => void sales.refetch()}
            periodControl={<select aria-label="Satış dövrü" value={period} onChange={event => setPeriod(event.target.value as AnalyticsPeriod)} className="min-h-11 rounded-ui-sm border border-ui-line bg-ui-surface px-2 text-sm">{ANALYTICS_PERIODS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>}
          />}

          {/* KRİTİK STOK: tükənmiş + minimuma çatan variantlar — dolumi ilə */}
          {globalStats.criticalStockDetails.length > 0 && (
            <div className="mt-6 rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-orange-50 p-4 shadow-inner">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-black text-red-700">
                    <AlertTriangle className="h-4 w-4" />
                    KRİTİK HƏYƏCAN: DOLDURULMALI / AZ QALAN STOKLAR
                  </h4>
                  <Link href="/admin/inventory/intake" className="rounded-lg bg-red-700 px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-red-800">
                    Mal qəbuluna keç →
                  </Link>
                </div>
                <p className="mb-3 text-[11px] font-medium text-red-800/70">
                  {globalStats.zeroStockCount > 0 && <span className="mr-2 rounded-full bg-red-700 px-2 py-0.5 text-white">{globalStats.zeroStockCount} tükənib</span>}
                  {globalStats.lowStockCount > 0 && <span className="rounded-full bg-amber-600 px-2 py-0.5 text-white">{globalStats.lowStockCount} minimuma çatıb</span>}
                  {' '}— prioritet tükənmiş variantlardadır.
                </p>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {globalStats.criticalStockDetails.slice(0, 12).map((item) => (
                        <li key={item.id} className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium ${item.stock === 0 ? 'bg-red-100/80 text-red-900' : 'bg-white/70 text-red-800'}`}>
                            <span className="min-w-0 truncate">{item.name}</span>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${item.stock === 0 ? 'bg-red-700 text-white' : 'bg-amber-500/90 text-white'}`}>
                              {item.stock === 0 ? 'TÜKƏNİB' : `${item.stock} ${item.unit} · min ${item.minStock}`}
                            </span>
                        </li>
                    ))}
                </ul>
                {globalStats.criticalStockDetails.length > 12 && (
                  <p className="mt-2 text-[11px] font-semibold text-red-700">
                    +{globalStats.criticalStockDetails.length - 12} variant daha — tam siyahı üçün{' '}
                    <Link href="/admin/inventory" className="underline">Anbar səhifəsinə</Link> keçin.
                  </p>
                )}
            </div>
          )}

        </section>
  )
}