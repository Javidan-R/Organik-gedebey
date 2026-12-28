// src/app/admin/products/[id]/page.tsx
// Expert-level product detail page with comprehensive information

'use client';

import { use, useState } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { adminFetch, HttpError } from '@/lib/fetch-admin';
import { formatAzeriMoney } from '@/lib/format-money';
import type { Product as CatalogProduct } from '@/types/products';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Edit,
  Package,
  TrendingUp,
  Box,
  Calendar,
  Tag,
  Image as ImageIcon,
  DollarSign,
  Layers,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShoppingCart,
  Users,
  Star,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import ProductEditModal from '@/components/admin/products/ProductEditModal';

type ProductStats = { soldCount: number; orderCount: number; basketCount: number; cartCount: number; wishlistCount: number };
type Product = CatalogProduct & {
  categoryName?: string | null; categorySlug?: string | null; isActive?: boolean; sku?: string; viewCount?: number;
  stats?: ProductStats;
  _count?: { variants: number; orders: number };
};

type Analytics = { period: number; totalOrders: number; totalQuantitySold: number; totalRevenue: string; averageRating: number; approvedReviews: number };
type Movement = { id: string; type: string; delta: number; stock: number; date: string; unit: string | null };

const movementName: Record<string, string> = {
  SALE: 'Satış', RETURN: 'Qaytarma', ADJUSTMENT: 'Düzəliş',
  PURCHASE: 'Mal qəbulu', SPOILAGE: 'Çıxarılma', TRANSFER: 'Köçürmə',
};

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id: productId } = use(params);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const endpoint = `/api/admin/products/${encodeURIComponent(productId)}`;
  const detail = useQuery({
    queryKey: ['admin', 'products', productId],
    queryFn: ({ signal }) => adminFetch<{ product: Product }>(endpoint, { signal }),
    retry: false,
  });
  const sales = useQuery({
    queryKey: ['admin', 'products', productId, 'analytics'],
    queryFn: ({ signal }) => adminFetch<{ analytics: Analytics }>(`${endpoint}/analytics?includeRank=0`, { signal }),
    retry: false,
  });
  const history = useQuery({
    queryKey: ['admin', 'products', productId, 'inventory'],
    queryFn: ({ signal }) => adminFetch<{ recentMovements?: Movement[] }>(`${endpoint}/inventory?history=1`, { signal }),
    retry: false,
  });
  const product = detail.data?.product;
  const analytics = sales.data?.analytics;
  const movements = history.data?.recentMovements ?? [];

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('az-AZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStockStatus = (stock: number, minStock?: number) => {
    const min = minStock ?? 10;
    if (stock === 0) return { label: 'Stokda yoxdur', color: 'bg-red-100 text-red-700', icon: XCircle };
    if (stock <= min) return { label: 'Az stok', color: 'bg-orange-100 text-orange-700', icon: AlertTriangle };
    return { label: 'Stokda var', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle2 };
  };

  if (detail.isPending) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex items-center justify-center h-64">
        <p role="alert" className="text-slate-600">
          {detail.error instanceof HttpError && detail.error.status === 404 ? 'Məhsul tapılmadı' : 'Məhsul yüklənmədi.'}
          {' '}<button type="button" className="underline" onClick={() => void detail.refetch()}>Yenidən yoxla</button>
        </p>
      </div>
    );
  }

  const stockStatus = getStockStatus(product.stock ?? 0, product.minStock);
  const StockIcon = stockStatus.icon;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Button variant="ghost" size="sm" iconOnly onClick={() => router.back()}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-slate-900 sm:text-2xl">{product.name}</h1>
            <p className="truncate text-xs text-slate-600 sm:text-sm">{product.slug}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Edit className="w-4 h-4" />}
            onClick={() => setEditModalOpen(true)}
          >
            Redaktə Et
          </Button>
        </div>
      </div>

      {/* Key Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <DollarSign className="w-5 h-5 text-emerald-500" />
            <p className="text-xs text-slate-600">Qiymət</p>
          </div>
          <p className="text-2xl font-bold text-slate-900">{(product.price ?? product.basePrice ?? 0).toFixed(2)} AZN</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <Box className="w-5 h-5 text-blue-500" />
            <p className="text-xs text-slate-600">Stok</p>
          </div>
          <p className="text-2xl font-bold text-slate-900">{product.stock ?? 0}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            <p className="text-xs text-slate-600">Satılıb</p>
          </div>
          <p className="text-2xl font-bold text-slate-900">{product.stats?.soldCount ?? product.soldCount ?? 0}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <div className="flex items-center gap-2 mb-2">
            <ShoppingCart className="w-5 h-5 text-purple-500" />
            <p className="text-xs text-slate-600">Sifariş</p>
          </div>
          <p className="text-2xl font-bold text-slate-900">{product.stats?.orderCount ?? product._count?.orders ?? 0}</p>
        </div>
      </div>

      {/* Product Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Images & Variants */}
        <div className="lg:col-span-2 space-y-6">
          {/* Images */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <ImageIcon className="w-5 h-5" />
              Şəkillər
            </h2>
            {(product.images ?? []).length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {(product.images ?? []).map((image) => (
                  <div key={image.id} className="aspect-square bg-slate-100 rounded-lg overflow-hidden relative">
                    <Image
                      src={image.url}
                      alt={image.alt || product.name}
                      fill
                      sizes="(max-width: 768px) 50vw, 33vw"
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500">
                <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p>Şəkil yoxdur</p>
              </div>
            )}
          </div>

          {/* Variants */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Layers className="w-5 h-5" />
              Variantlar ({(product.variants ?? []).length})
            </h2>
            <div className="space-y-3">
              {(product.variants ?? []).map((variant) => (
                <div key={variant.id} className="border border-ui-line rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {variant.isDefault && (
                        <span className="px-2 py-1 bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-full">
                          Default
                        </span>
                      )}
                      <span className="font-medium text-slate-900">{variant.name}</span>
                    </div>
                    <span className="font-bold text-slate-900">{(variant.price ?? 0).toFixed(2)} AZN</span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-slate-600">
                    <span>Stok: {variant.stock}</span>
                    <span>Vahid: {variant.unit || 'ədəd'}</span>
                    <span>Sinif: {variant.grade || 'A'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Description */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">Təsvir</h2>
            <div className="space-y-4">
              {product.shortDescription && (
                <div>
                  <h3 className="text-sm font-medium text-slate-700 mb-1">Qısa Təsvir</h3>
                  <p className="text-slate-600">{product.shortDescription}</p>
                </div>
              )}
              {product.description && (
                <div>
                  <h3 className="text-sm font-medium text-slate-700 mb-1">Tam Təsvir</h3>
                  <p className="text-slate-600 whitespace-pre-wrap">{product.description}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column - Info & Settings */}
        <div className="space-y-6">
          {/* Status */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">Status</h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Vəziyyət</span>
                <div className="flex items-center gap-2">
                  <StockIcon className="w-4 h-4" />
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${stockStatus.color}`}>
                    {stockStatus.label}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Aktiv</span>
                <span className={`w-2 h-2 rounded-full ${product.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Arxivlənmiş</span>
                <span className="text-sm text-slate-900">{product.archived ? 'Bəli' : 'Xeyr'}</span>
              </div>
            </div>
          </div>

          {/* Commerce linkage — orders / baskets / cart / wishlist */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <ShoppingCart className="w-5 h-5" />
              Satış inteqrasiyası
            </h2>
            {product.stats ? (
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Satılan ədəd</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{product.stats.soldCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Sifariş sayı</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{product.stats.orderCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Səbət tərkibi</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{product.stats.basketCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Aktiv səbətlərdə</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{product.stats.cartCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Favorilər</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{product.stats.wishlistCount}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button variant="secondary" size="sm" onClick={() => router.push('/admin/orders')}>
                    Sifarişlərdə bax
                  </Button>
                  {product.slug && (
                    <Button variant="ghost" size="sm" onClick={() => window.open(`/products/${product.slug}`, '_blank', 'noopener')}>
                      Vitrində aç
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Statistika yüklənir…</p>
            )}
          </div>

          {/* Categories & Tags */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Tag className="w-5 h-5" />
              Təsnifat
            </h2>
            <div className="space-y-3">
              <div>
                <span className="text-sm text-slate-600 block mb-1">Kateqoriya</span>
                {product.categoryName ? (
                  product.categorySlug ? (
                    <a
                      href={`/categories/${product.categorySlug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-emerald-700 underline-offset-2 hover:underline"
                    >
                      {product.categoryName}
                    </a>
                  ) : (
                    <span className="text-sm font-medium text-slate-900">{product.categoryName}</span>
                  )
                ) : (
                  <span className="text-sm font-medium text-slate-900">-</span>
                )}
              </div>
              {(product.tags ?? []).length > 0 && (
                <div>
                  <span className="text-sm text-slate-600 block mb-1">Etiketlər</span>
                  <div className="flex flex-wrap gap-2">
                    {(product.tags ?? []).map((tag) => (
                      <span key={tag} className="px-2 py-1 bg-slate-100 text-slate-700 text-xs rounded-full">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Product Attributes */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Package className="w-5 h-5" />
              Məhsul Xüsusiyyətləri
            </h2>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">SKU</span>
                <span className="font-medium text-slate-900">{product.sku || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Vahid</span>
                <span className="font-medium text-slate-900">{product.unit || 'ədəd'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Sinif</span>
                <span className="font-medium text-slate-900">{product.grade || 'A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Min Stok</span>
                <span className="font-medium text-slate-900">{product.minStock || 10}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Mənşə</span>
                <span className="font-medium text-slate-900">{product.originRegion || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Təchizatçı</span>
                <span className="font-medium text-slate-900">{product.supplier || '-'}</span>
              </div>
              {product.shelfLifeDays && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Saxlama Müddəti</span>
                  <span className="font-medium text-slate-900">{product.shelfLifeDays} gün</span>
                </div>
              )}
            </div>
          </div>

          {/* Quality Badges */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">Keyfiyyət Təsdiqləri</h2>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 ${product.isOrganic ? 'text-emerald-500' : 'text-slate-300'}`} />
                <span className="text-sm text-slate-600">Organik</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 ${product.isGlutenFree ? 'text-emerald-500' : 'text-slate-300'}`} />
                <span className="text-sm text-slate-600">Gluten-free</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 ${product.isVegan ? 'text-emerald-500' : 'text-slate-300'}`} />
                <span className="text-sm text-slate-600">Vegan</span>
              </div>
              <div className="flex items-center gap-2">
                <Star className={`w-4 h-4 ${product.isFeatured ? 'text-yellow-500' : 'text-slate-300'}`} />
                <span className="text-sm text-slate-600">Tövsiyə Olunan</span>
              </div>
              <div className="flex items-center gap-2">
                <TrendingUp className={`w-4 h-4 ${product.isNewArrival ? 'text-blue-500' : 'text-slate-300'}`} />
                <span className="text-sm text-slate-600">Yeni Məhsul</span>
              </div>
            </div>
          </div>

          {/* Timestamps */}
          <div className="bg-ui-surface rounded-ui-sm p-6 border border-ui-line shadow-ui">
            <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              Tarixçə
            </h2>
            <div className="space-y-3 text-sm">
              <div>
                <span className="text-slate-600 block mb-1">Yaradıldı</span>
                <span className="font-medium text-slate-900">{formatDate(product.createdAt)}</span>
              </div>
              <div>
                <span className="text-slate-600 block mb-1">Yeniləndi</span>
                <span className="font-medium text-slate-900">{formatDate(product.updatedAt ?? product.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui" aria-label="Məhsul satışları">
          <h2 className="mb-3 text-lg font-semibold">Satış nəticələri</h2>
          {sales.isPending && <p role="status" className="text-sm text-ui-muted">Yüklənir…</p>}
          {sales.isError && <p role="alert" className="text-sm">Satış hesabatı yüklənmədi. <button type="button" className="underline" onClick={() => void sales.refetch()}>Yenidən yoxla</button></p>}
          {analytics && <>
            <p className="mb-3 text-sm text-ui-muted">Son {analytics.period} gündə ödənilmiş və təhvil verilmiş sifarişlər</p>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div><dt>Sifariş</dt><dd className="mt-1 text-lg font-semibold">{analytics.totalOrders}</dd></div>
              <div><dt>Satılıb</dt><dd className="mt-1 text-lg font-semibold">{analytics.totalQuantitySold}</dd></div>
              <div><dt>Məhsul üzrə məbləğ</dt><dd className="mt-1 text-lg font-semibold">{formatAzeriMoney(Number(analytics.totalRevenue))}</dd></div>
            </dl>
          </>}
        </section>
        <section className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui" aria-label="Son stok hərəkətləri">
          <h2 className="mb-3 text-lg font-semibold">Son stok hərəkətləri</h2>
          {history.isPending && <p role="status" className="text-sm text-ui-muted">Yüklənir…</p>}
          {history.isError && <p role="alert" className="text-sm">Tarixçə yüklənmədi. <button type="button" className="underline" onClick={() => void history.refetch()}>Yenidən yoxla</button></p>}
          {history.isSuccess && movements.length === 0 && <p className="text-sm text-ui-muted">Stok hərəkəti qeydə alınmayıb.</p>}
          <ul className="divide-y divide-ui-line">
            {movements.map(row => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div><p className="font-medium">{movementName[row.type] ?? row.type}</p><time dateTime={row.date} className="text-xs text-ui-muted">{formatDate(row.date)}</time></div>
                <div className="text-right tabular-nums"><strong>{row.delta > 0 ? '+' : ''}{row.delta} {row.unit ?? 'ədəd'}</strong><p className="text-xs text-ui-muted">Qalıq {row.stock}</p></div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Edit Modal */}
      <ProductEditModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        initial={product}
      />
    </div>
  );
}
