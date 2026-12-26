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

    // Stok Deffisiti Simulyasiyası
    const lowStockDetails = allVariants
      .filter(v => (v.stock ?? 0) <= v.minStock && (v.stock ?? 0) > 0)
      .map(v => ({ id: v.id, name: `${v.productName} (${v.name})`, stock: v.stock || 0 }));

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
      lowStockDetails: lowStockDetails, // Detallı stok siyahısı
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

          {/* ƏLAVƏ İNVENTAR FİÇERİ: Kritik Stok Detalları */}
          {globalStats.lowStockDetails.length > 0 && (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 shadow-inner">
                <h4 className="mb-3 text-sm font-bold text-red-700 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    KRİTİK HƏYƏCAN: Təcili Doldurulmalı Stoklar
                </h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                    {globalStats.lowStockDetails.map((item) => (
                        <li key={item.id} className="flex justify-between font-medium text-red-800">
                            <span>{item.name}</span>
                            <span className="font-extrabold">{item.stock} vahid</span>
                        </li>
                    ))}
                </ul>
            </div>
          )}

        </section>
  )
}