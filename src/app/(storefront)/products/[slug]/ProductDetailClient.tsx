// src/app/(storefront)/products/[slug]/ProductDetailClient.tsx
'use client';

import { showCartAddition } from '@/lib/commerce/cart-feedback';
import { useOfferQuantity } from '@/hooks/useOfferQuantity';
import { useAuth } from '@/lib/auth-store';
import { useAccountWishlist } from '@/hooks/useAccountWishlist';
import './product-editorial.css';
import { variantLabels } from '@/lib/commerce/variant-labels';
import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '@/lib/store';
import {
  getFirstImageUrl,
  formatCurrency,
} from '@/utils/product';
import { useVariantSelection } from '@/hooks/useVariantSelection';

import { finalPrice, isDiscountActive } from '@/lib/calc';
import { motion, AnimatePresence } from '@/lib/motion';
import {
  Leaf,
  Minus,
  Share2,
  MapPin,
  Clock,
  Star,
  Plus,
  Ban,
  Check,
  ArrowLeft,
  Award,
  Package,
  ChevronRight,
  X,
  BadgePercent,
  Heart,
  ShoppingBag,
  MessageCircle,
  Mail,
  Copy,
  CheckCircle2,
  AlertCircle,
  Info,
  Crown,
  Calendar,
  TimerOff,
  Send,
  Tag,
  Layers,
  Image as ImageIcon,
  Percent,
  TrendingUp,
  Lightbulb,
  BookOpen,
  X as Twitter,
  Globe,
} from 'lucide-react';
import Link from 'next/link';
import type { Variant } from '@/types/products';
import type { getProductBySlug } from '@/lib/data/products';

type DetailProduct = NonNullable<Awaited<ReturnType<typeof getProductBySlug>>>;
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { FlashDealCountdown } from '@/components/storefront/FlashDealCountdown';
import { Button } from '@/components/atoms/button';
import { MediaGallery, type MediaItem } from '@/components/ui/MediaGallery';

// ─── Helper: ümumi stok hesabla ──────────────────────────────────
function getTotalStock(product: DetailProduct): number {
  if (product.stock !== undefined && product.stock !== null) {
    return product.stock;
  }
  if (product.variants && Array.isArray(product.variants)) {
    return product.variants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
  }
  return 0;
}

// ─── Helper: məhsulu stock ilə zənginləşdir ──────────────────────
function enrichProductWithStock(product: DetailProduct) {
  return {
    ...product,
    stock: getTotalStock(product),
  };
}

// ─── Audio Engine ──────────────────────────────────────────────
const playOrganicSynth = (type: 'drop' | 'click' | 'success' | 'breeze') => {
  try {
    const AudioContextClass = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    if (type === 'drop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    } else if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } else if (type === 'success') {
      [523, 659, 784].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t = ctx.currentTime + i * 0.1;
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.start(t);
        osc.stop(t + 0.21);
      });
    } else if (type === 'breeze') {
      const bufferSize = ctx.sampleRate * 0.2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1000;
      filter.Q.value = 1.5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    }
  } catch {}
};

// ─── Toast ────────────────────────────────────────────────────────
function Toast({ message, type, onClose }: { message: string; type: 'success' | 'error' | 'info'; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-blue-600 text-white',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -50, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -30, scale: 0.95 }}
      className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-2xl px-6 py-3 shadow-2xl ${colors[type]}`}
    >
      <div className="flex items-center gap-3">
        {type === 'success' && <CheckCircle2 className="h-5 w-5" />}
        {type === 'error' && <AlertCircle className="h-5 w-5" />}
        {type === 'info' && <Info className="h-5 w-5" />}
        <span className="font-bold">{message}</span>
        <button onClick={onClose} className="ml-2 opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
}

// ─── Variant Selector ──────────────────────────────────────────
function VariantSelector({
  variants,
  selectedIndex,
  onSelect,
  discountType,
  discountValue,
  currency,
}: {
  variants: Variant[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  discountType?: string;
  discountValue?: number;
  currency: string;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-slate-700 flex items-center gap-2">
        <Package className="h-4 w-4 text-emerald-600" />
        Variant seçin:
      </p>
      <div className="flex flex-wrap gap-2">
        {variantLabels(variants).map((label, i) => {
          const v = variants[i];
          const validDiscountType = discountType;
          const varPrice = finalPrice(v.price, validDiscountType, discountValue);
          const isSelected = i === selectedIndex;
          const varStock = v.stock ?? 0;
          const isOut = varStock <= 0;
          const discount = v.price > varPrice ? Math.round(((v.price - varPrice) / v.price) * 100) : 0;

          return (
            <motion.button
              key={v.id}
              type="button"
              aria-pressed={isSelected}
              whileTap={{ scale: 0.95 }}
              onClick={() => !isOut && onSelect(i)}
              disabled={isOut}
              className={`relative rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-all ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-lg shadow-emerald-100'
                  : isOut
                  ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed opacity-60'
                  : 'border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="text-left">
                  <p className="font-bold">{label}</p>
                  <p className="text-xs font-normal text-slate-500">
                    {formatCurrency(varPrice, currency)}
                    {discount > 0 && (
                      <span className="ml-1.5 text-red-500 font-bold">-{discount}%</span>
                    )}
                  </p>
                </div>
                {isSelected && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="rounded-full bg-emerald-500 p-0.5"
                  >
                    <Check className="h-3 w-3 text-white" />
                  </motion.div>
                )}
                {isOut && (
                  <span className="text-[10px] font-bold text-red-500">(bitib)</span>
                )}
                {!isOut && varStock <= 5 && (
                  <span className="text-[10px] font-bold text-orange-500">son {varStock}</span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Stock Status ──────────────────────────────────────────────
function StockStatus({ stock }: { stock: number }) {
  if (stock <= 0) {
    return (
      <div className="flex items-center gap-2 rounded-full bg-red-100 px-4 py-2">
        <Ban className="h-4 w-4 text-red-600" />
        <span className="text-sm font-bold text-red-700">Stok yoxdur</span>
      </div>
    );
  }
  if (stock <= 5) {
    return (
      <div className="flex items-center gap-2 rounded-full bg-orange-100 px-4 py-2">
        <TimerOff className="h-4 w-4 text-orange-600" />
        <span className="text-sm font-bold text-orange-700">Son {stock} ədəd!</span>
      </div>
    );
  }
  if (stock <= 20) {
    return (
      <div className="flex items-center gap-2 rounded-full bg-yellow-100 px-4 py-2">
        <Clock className="h-4 w-4 text-yellow-700" />
        <span className="text-sm font-bold text-yellow-700">Məhdud sayda</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-2">
      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
      <span className="text-sm font-bold text-emerald-700">Stokda var</span>
    </div>
  );
}

// ─── Trust Badges ──────────────────────────────────────────────
// ─── Recently Viewed ──────────────────────────────────────────
function useRecentlyViewed() {
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('recently_viewed');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const add = useCallback((id: string) => {
    setRecent((prev) => {
      const filtered = prev.filter((p) => p !== id);
      const updated = [id, ...filtered].slice(0, 10);
      try {
        localStorage.setItem('recently_viewed', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  return { recent, add };
}

// ─── Helper: extract image URLs ──────────────────────────────
function extractImageUrls(images: readonly unknown[] | undefined): string[] {
  if (!images || !Array.isArray(images)) return [];
  return images
    .map((img) => {
      if (typeof img === 'string') return img;
      if (img && typeof img === 'object' && 'url' in img) {
        return img.url;
      }
      return null;
    })
    .filter((url): url is string => typeof url === 'string' && url.length > 0);
}

// ─── Marketing Badges ─────────────────────────────────────────
// ─── Tab Definitions ──────────────────────────────────────────
type DetailTab = 'main' | 'stock' | 'media' | 'tags' | 'discount' | 'benefits' | 'tips' | 'reviews';

const TAB_DEFS: { key: DetailTab; label: string; icon: React.ElementType }[] = [
  { key: 'main', label: 'Əsas', icon: Info },
  { key: 'stock', label: 'Stok / Variant', icon: Layers },
  { key: 'media', label: 'Media', icon: ImageIcon },
  { key: 'tags', label: 'Etiketlər', icon: Tag },
  { key: 'discount', label: 'Endirim', icon: Percent },
  { key: 'benefits', label: 'Faydalar', icon: Award },
  { key: 'tips', label: 'Məsləhətlər', icon: Lightbulb },
  { key: 'reviews', label: 'Rəylər', icon: Star },
];

// ─── Main Component ────────────────────────────────────────────────
export function ProductDetailClient({ initialProduct, initialVariantId }: { initialProduct: DetailProduct; initialVariantId?: string }) {
  const products = useApp(state => state.products);
  const addToCart = useApp(state => state.addToCart);
  const toggleFavorite = useApp(state => state.toggleFavorite);
  const favorites = useApp(state => state.favorites);
  const { user } = useAuth();
  const setProducts = useApp(state => state.upsertProducts);
  const storefrontConfig = useApp(state => state.storefrontConfig);
  const reviewsEnabled = storefrontConfig?.enableReviews !== false;
  const wishlistEnabled = storefrontConfig?.enableWishlist !== false;
  const shareCfg = storefrontConfig?.socialSharing;
  const shareEnabled = shareCfg?.enabled !== false;
  const sharePlatforms = shareCfg?.platforms;
  const recentlyCfg = storefrontConfig?.recentlyViewed;
  const recentlyEnabled = recentlyCfg?.enabled !== false;
  const recentlyMax = recentlyCfg?.maxItems ?? 4;
  const stockIndicatorCfg = storefrontConfig?.stockIndicator;
  const showStockStatus = stockIndicatorCfg?.enabled !== false;
  const vatOnPrices = storefrontConfig?.enableVatOnPrices === true;
  const vatRate = storefrontConfig?.vatRate ?? 0;

  const [added, setAdded] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>('main');

  const shareRef = useRef<HTMLDivElement>(null);
  const { add: addRecent } = useRecentlyViewed();

  // ── Use server data immediately, hydrate store in background ──────────────
  const product = useMemo(() => initialProduct ? enrichProductWithStock(initialProduct) : null, [initialProduct]);

  useEffect(() => {
    if (initialProduct) {
      const enrichedProduct = enrichProductWithStock(initialProduct);
      setProducts([enrichedProduct]);
    }
  }, [initialProduct, setProducts]);

  useEffect(() => {
    if (product?.id) addRecent(product.id);
  }, [product, addRecent]);

  const savedProducts = useAccountWishlist(wishlistEnabled ? user?.id : undefined);
  const liked = user
    ? savedProducts.items.some(item => item.productId === product?.id)
    : Boolean(product?.id && favorites.includes(product.id));

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) {
        setShowShareMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ── Media Items ──
  const mediaItems = useMemo<MediaItem[]>(() => {
    if (!product) return [];

    const imageUrl = getFirstImageUrl(product);
    const items: MediaItem[] = [];

    const imageUrls = [...new Set(extractImageUrls(product.images))].filter(url => !/placeholder/i.test(url));
    if (imageUrls.length > 0) {
      imageUrls.forEach((url, idx) => {
        items.push({
          id: `img-${idx}`,
          type: 'image',
          url,
          alt: product.name,
        });
      });
    } else if (imageUrl && !/placeholder/i.test(imageUrl)) {
      items.push({
        id: 'img-0',
        type: 'image',
        url: imageUrl,
        alt: product.name,
      });
    }

    if (product.video) {
      const videoUrl = product.video;
      const youtubeMatch = videoUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/);
      const vimeoMatch = videoUrl.match(/vimeo\.com\/(\d+)/);
      const videoItem: MediaItem = {
        id: 'video-0',
        type: 'video',
        url: videoUrl,
        alt: `${product.name} - video`,
        thumbnail: items[0]?.url,
        provider: youtubeMatch ? 'youtube' : vimeoMatch ? 'vimeo' : 'local',
        videoId: youtubeMatch?.[1] || vimeoMatch?.[1] || undefined,
      };
      items.push(videoItem);
    }

    return items;
  }, [product]);

  const variantSelection = useVariantSelection(product ?? { id: '', variants: [] }, initialVariantId);
  const selectedVariantIdx = variantSelection.selectedIndex;
  const setSelectedVariantIdx = variantSelection.selectIndex;
  const [qty, setQty] = useOfferQuantity(product?.id, variantSelection.selectedId, Math.min(100, variantSelection.offer.stock));

  // ── Early return ────────────────
  if (!product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-store-tint via-white to-amber-50/30 px-4">
        <div className="text-center max-w-md">
          <Package className="mx-auto h-20 w-20 text-slate-300" />
          <h2 className="mt-4 text-2xl font-black text-slate-700">Məhsul tapılmadı</h2>
          <p className="mt-2 text-sm text-slate-500">Axtardığınız məhsul hazırda mövcud deyil.</p>
          <Button variant="primary" className="mt-6 w-full sm:w-auto" asChild>
            <Link href="/products">
              <ArrowLeft className="h-5 w-5" /> Bütün məhsullar
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // ── Computed values ──
  const selectedVariant = variantSelection.offer.variant;
  const offer = variantSelection.offer;
  const basePrice = offer.basePrice;
  const price = offer.price;
  const stock = offer.stock;
  const isOut = !offer.available;
  const shelfLife = (product.variants as Variant[] | undefined)?.[selectedVariantIdx]?.shelfLifeDays ?? product.shelfLifeDays ?? 0;
  const facts = [
    ['Mənşə', product.originRegion],
    ['Ölçü vahidi', selectedVariant?.unit],
    ['Saxlama qaydası', Array.isArray(product.storageConditions) ? product.storageConditions.join(' · ') : product.storageConditions],
    ['Saxlama müddəti', shelfLife > 0 ? `${shelfLife} gün` : null],
  ].filter(([, value]) => Boolean(value));
  const discount = basePrice > 0 ? Math.round((1 - price / basePrice) * 100) : 0;
  const avgRating = product.reviews?.length
    ? product.reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / product.reviews.length
    : 0;

  // ── Callbacks ──
  const handleAddToCart = () => {
    if (isOut) return;
    const requested = Math.min(qty, stock, 100);
    const addedQuantity = addToCart(product.id, selectedVariant?.id, requested, product);
    showCartAddition(product.name, selectedVariant?.name, addedQuantity, requested, storefrontConfig.showAddToCartNotification !== false);
    if (!addedQuantity) return;
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  const handleToggleLike = async () => {
    try {
      if (user) {
        await savedProducts.change.mutateAsync({
          productId: product.id,
          variantId: selectedVariant?.id,
          saved: !liked,
        });
      } else {
        toggleFavorite(product.id);
      }
      playOrganicSynth('click');
      setToast({ message: liked ? 'Siyahıdan çıxarıldı' : 'Bəyəndiklərimə əlavə edildi', type: 'success' });
    } catch {
      setToast({ message: 'Siyahı yenilənmədi. Yenidən cəhd edin.', type: 'error' });
    }
  };

  const handleShare = async (platform: string) => {
    const url = window.location.href;
    const text = `🌿 *${product.name}*\n💰 ${formatCurrency(price)}\n\n📍 Yaylaq — Təzə kənd məhsulları\n\n🛒 ${url}`;

    try {
      if (platform === 'native') {
        await navigator.share({ title: product.name, text, url });
      } else if (platform === 'whatsapp') {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
      } else if (platform === 'telegram') {
        window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, '_blank');
      } else if (platform === 'twitter') {
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
      } else if (platform === 'facebook') {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`, '_blank');
      } else if (platform === 'email') {
        window.location.assign(`mailto:?subject=${encodeURIComponent(product.name)}&body=${encodeURIComponent(text)}`);
      } else if (platform === 'copy') {
        await navigator.clipboard?.writeText(`${text}\n\n${url}`);
        setToast({ message: 'Link kopyalandı! 📋', type: 'success' });
      }
      playOrganicSynth('click');
    } catch {}
    setShowShareMenu(false);
  };

  // ── Related products ──
  const relatedProducts = products.filter(p => p.id !== product.id && !p.archived && p.categoryId === product.categoryId).slice(0, 4);
  const recentlyViewedProducts = (() => {
    if (typeof window === 'undefined' || !recentlyEnabled) return [];
    try {
      const recentIds: string[] = JSON.parse(localStorage.getItem('recently_viewed') || '[]');
      return products.filter(p => recentIds.includes(p.id) && p.id !== product.id).slice(0, recentlyMax);
    } catch { return []; }
  })();

  const visibleTabs = TAB_DEFS.filter(tab => tab.key !== 'reviews' || reviewsEnabled);
  const currentTab: DetailTab = visibleTabs.some(tab => tab.key === activeTab) ? activeTab : 'main';

  // Sosial paylaşım — admin ayarlarından platform seçimi
  const SHARE_PLATFORM_MAP: Record<string, string> = {
    whatsapp: 'whatsapp', telegram: 'telegram', twitter: 'twitter', x: 'twitter', facebook: 'facebook',
  };
  const shareItems = [
    { label: 'Paylaş', icon: Share2, platform: 'native', color: 'text-emerald-600' },
    { label: 'WhatsApp', icon: MessageCircle, platform: 'whatsapp', color: 'text-[#25D366]' },
    { label: 'Telegram', icon: Send, platform: 'telegram', color: 'text-[#0088cc]' },
    { label: 'Facebook', icon: Globe, platform: 'facebook', color: 'text-[#1877F2]' },
    { label: 'X', icon: Twitter, platform: 'twitter', color: 'text-black' },
    { label: 'Email', icon: Mail, platform: 'email', color: 'text-slate-600' },
    { label: 'Linki kopyala', icon: Copy, platform: 'copy', color: 'text-slate-600' },
  ].filter(item => {
    const wanted = SHARE_PLATFORM_MAP[item.platform];
    if (!wanted) return true;
    return !sharePlatforms?.length || sharePlatforms.includes(wanted);
  });

  // ── Render Tab Content ────────────────────────────────────────
  const renderTabContent = () => {
    switch (currentTab) {
      case 'main':
        return (
          <div className="space-y-4">
            {product.description && (
              <div className="prose prose-sm max-w-none text-slate-600">
                <p className="text-sm whitespace-pre-wrap">{product.description}</p>
              </div>
            )}
            {product.shortDescription && (
              <div className="bg-ui-tint rounded-ui-sm p-4">
                <h4 className="text-sm font-bold text-slate-800 mb-1">Qısa məlumat</h4>
                <p className="text-sm text-slate-600">{product.shortDescription}</p>
              </div>
            )}
          </div>
        );
      case 'stock':
        return (
          <div className="space-y-4">
            <StockStatus stock={stock} />
            {(product.variants?.length ?? 0) > 1 && (
              <VariantSelector
                variants={product.variants!}
                selectedIndex={selectedVariantIdx}
                onSelect={(idx) => { setSelectedVariantIdx(idx); playOrganicSynth('click'); }}
                discountType={isDiscountActive(product) ? product.discountType ?? undefined : undefined}
                discountValue={product.discountValue}
                currency="AZN"
              />
            )}
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="bg-store-surface rounded-xl p-4 shadow-sm">
                <p className="text-xs text-slate-500">Ümumi stok</p>
                <p className="text-2xl font-black text-emerald-700">{getTotalStock(product)}</p>
              </div>
              <div className="bg-store-surface rounded-xl p-4 shadow-sm">
                <p className="text-xs text-slate-500">Min. stok səviyyəsi</p>
                <p className="text-2xl font-black text-slate-700">{product.minStock ?? 10}</p>
              </div>
              {product.shelfLifeDays && (
                <div className="bg-store-surface rounded-xl p-4 shadow-sm col-span-2">
                  <p className="text-xs text-slate-500">Raf ömrü</p>
                  <p className="text-lg font-bold text-slate-700">{product.shelfLifeDays} gün</p>
                </div>
              )}
            </div>
          </div>
        );
      case 'media':
        return (
          <div className="space-y-4">
            <MediaGallery
              items={mediaItems}
              aspectRatio="square"
              showThumbnails={mediaItems.length > 1}
              hideThumbnailsOnMobile={false}
              autoPlay={false}
              loop={false}
              allowZoom={true}
              allowFullscreen={true}
              className="yaylaq-product-gallery w-full"
              containerClassName="yaylaq-product-gallery-stage"
            />
            {mediaItems.length === 0 && (
              <p className="text-sm text-slate-500">Media yoxdur.</p>
            )}
          </div>
        );
      case 'tags':
        return (
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-800">Məhsul etiketləri</h4>
            <div className="flex flex-wrap gap-2">
              {product.tags?.length > 0 ? (
                product.tags.map((tag: string, i: number) => (
                  <span key={i} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    #{tag}
                  </span>
                ))
              ) : (
                <p className="text-sm text-slate-500">Heç bir etiket əlavə olunmayıb.</p>
              )}
            </div>
            <div className="mt-4">
              <h4 className="text-sm font-bold text-slate-800 mb-2">Status etiketləri</h4>
              <div className="flex flex-wrap gap-2">
                {product.isOrganic && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">Organik</span>}
                {product.isFeatured && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">Seçilmiş</span>}
                {product.isNewArrival && <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">Yeni</span>}
                {product.isSeasonal && <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">Mövsümi</span>}
              </div>
            </div>
          </div>
        );
      case 'discount':
        return (
          <div className="space-y-4">
            {discount > 0 ? (
              <div className="rounded-2xl bg-red-50 p-6">
                <div className="flex items-center gap-3">
                  <BadgePercent className="h-8 w-8 text-red-600" />
                  <div>
                    <p className="text-2xl font-black text-red-700">-{discount}% endirim</p>
                    <p className="text-sm text-slate-600">
                      {formatCurrency(basePrice)} → {formatCurrency(price)} ₼
                    </p>
                  </div>
                </div>
                {product.discountStart && (
                  <p className="mt-2 text-xs text-slate-500">
                    Başlanğıc: {new Date(product.discountStart).toLocaleDateString('az-AZ')}
                  </p>
                )}
                {product.discountEnd && (
                  <p className="text-xs text-slate-500">
                    Son: {new Date(product.discountEnd).toLocaleDateString('az-AZ')}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Hazırda heç bir endirim tətbiq edilməyib.</p>
            )}
          </div>
        );
      case 'benefits':
        return (
          <div className="space-y-3">
            {product.benefits?.length ? (
              product.benefits.map((b: string, i: number) => (
                <div key={i} className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <p className="text-sm text-slate-700">{b}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">Faydaları qeyd olunmayıb.</p>
            )}
          </div>
        );
      case 'tips':
        return (
          <div className="space-y-3">
            {product.usageTips?.length ? (
              product.usageTips.map((tip: string, i: number) => (
                <div key={i} className="flex items-start gap-2 rounded-xl bg-amber-50 p-3">
                  <Lightbulb className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-sm text-slate-700">{tip}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">İstifadə məsləhətləri yoxdur.</p>
            )}
            {(product.storageNotes?.length || product.storageConditions) && (
              <div className="mt-4 rounded-xl bg-blue-50 p-4">
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-600" /> Saxlama şəraiti
                </h4>
                <p className="mt-1 text-sm text-slate-600">{product.storageNotes?.length ? product.storageNotes.join(' · ') : product.storageConditions}</p>
              </div>
            )}
          </div>
        );
      case 'reviews':
        return (
          <div className="space-y-4">
            {product.reviews?.length ? (
              product.reviews.map((r, i) => (
                <div key={r.id ?? i} className="rounded-xl bg-store-surface p-4 shadow-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= r.rating ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-slate-500">{r.name}</span>
                  </div>
                  {r.text && <p className="text-sm text-slate-700">{r.text}</p>}
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">Hələ rəy yoxdur.</p>
            )}

          </div>
        );
      default:
        return null;
    }
  };

  return (
    <article className="yaylaq-product min-h-screen">
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </AnimatePresence>

      {/* Sticky Header */}
      <div className="yaylaq-product-toolbar">
        <div className="mx-auto max-w-7xl px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/products"
              className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-emerald-600 transition-colors"
            >
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              <span className="hidden xs:inline">Bütün məhsullar</span>
            </Link>
            <div className="flex items-center gap-1 sm:gap-2">
              {wishlistEnabled && (
              <button
                onClick={handleToggleLike}
                className="flex items-center gap-1 rounded-xl border border-ui-line px-2 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:border-emerald-300 transition-all"
                aria-label={liked ? 'Bəyəndiklərimdən çıxar' : 'Bəyəndiklərimə əlavə et'}
                aria-pressed={liked}
                disabled={Boolean(user) && (savedProducts.isPending || savedProducts.change.isPending)}
              >
                <Heart className={`h-4 w-4 sm:h-5 sm:w-5 ${liked ? 'fill-red-500 text-red-500' : 'text-slate-400'}`} />
                <span className="hidden sm:inline">{liked ? 'Saxlanıldı' : 'Saxla'}</span>
              </button>
              )}
              {shareEnabled && shareItems.length > 0 && (
              <div className="relative" ref={shareRef}>
                <button
                  onClick={() => setShowShareMenu(!showShareMenu)}
                  className="flex items-center gap-1 rounded-xl border border-ui-line px-2 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:border-emerald-300 transition-all"
                  aria-label="Paylaş"
                >
                  <Share2 className="h-4 w-4 sm:h-5 sm:w-5 text-slate-400" />
                  <span className="hidden sm:inline">Paylaş</span>
                </button>
                <AnimatePresence>
                  {showShareMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 top-full mt-2 w-52 rounded-2xl bg-store-surface p-2 shadow-2xl border border-ui-line z-50"
                    >
                      {shareItems.map((item) => (
                        <button
                          key={item.platform}
                          onClick={() => handleShare(item.platform)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition ${item.color}`}
                        >
                          <item.icon className="h-4 w-4" /> {item.label}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 py-4 sm:py-8">
        <div className="yaylaq-product-layout">
          {/* Left: Media Gallery */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
          >
            <MediaGallery
              items={mediaItems}
              aspectRatio="video"
              showThumbnails={mediaItems.length > 1}
              hideThumbnailsOnMobile={false}
              autoPlay={false}
              loop={false}
              allowZoom={true}
              allowFullscreen={true}
              className="yaylaq-product-gallery w-full"
              containerClassName="yaylaq-product-gallery-stage"
            />
          </motion.div>

          {/* Right: Product Info */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="yaylaq-product-info space-y-4 sm:space-y-6"
          >
            {/* Breadcrumbs */}
            <div className="hidden sm:flex items-center gap-1 text-xs text-slate-400">
              <Link href="/" className="hover:text-emerald-600">Ana səhifə</Link>
              <ChevronRight className="h-3 w-3" />
              <Link href="/products" className="hover:text-emerald-600">Məhsullar</Link>
              <ChevronRight className="h-3 w-3" />
              <span className="text-slate-600 font-medium truncate max-w-xs">{product.name}</span>
            </div>

            {/* Title & Badges */}
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-xs font-bold text-emerald-600">
                {product.originRegion && <><MapPin className="h-3.5 w-3.5" />{product.originRegion}</>}
                {product.isOrganic && (
                  <>
                    <span className="text-slate-300">•</span>
                    <Leaf className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> Orqanik
                  </>
                )}
                {product.isFeatured && (
                  <>
                    <span className="text-slate-300">•</span>
                    <Crown className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-500" /> Xüsusi
                  </>
                )}
                {product.isSeasonal && (
                  <>
                    <span className="text-slate-300">•</span>
                    <Calendar className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-orange-500" /> Mövsümi
                  </>
                )}
              </div>
              <h1 className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 leading-tight">
                {product.name}
              </h1>
              {product.shortDescription && (
                <p className="mt-1 text-xs sm:text-sm text-slate-500">{product.shortDescription}</p>
              )}

            </div>

            {/* Rating */}
            {reviewsEnabled && product.reviews && product.reviews.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                        s <= Math.round(avgRating)
                          ? 'fill-amber-400 text-amber-400'
                          : 'fill-slate-200 text-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-700">{avgRating.toFixed(1)}</span>
                <span className="text-xs sm:text-sm text-slate-400">({product.reviews.length} rəy)</span>
              </div>
            )}

            {product.variants?.length > 1 && (
              <VariantSelector variants={product.variants} selectedIndex={selectedVariantIdx} onSelect={setSelectedVariantIdx}
                discountType={isDiscountActive(product) ? product.discountType ?? undefined : undefined} discountValue={product.discountValue} currency="AZN" />
            )}
            {variantSelection.missing && <p role="status">Əvvəl seçilmiş variant mövcud deyil. Yeni variant seçin.</p>}
            {/* Price */}
            <motion.div
              initial={false}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2, type: 'spring' }}
              className="yaylaq-product-price flex items-baseline gap-3 flex-wrap"
            >
              <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-emerald-700">
                {offer.variant ? formatCurrency(price) : "—"}
              </span>
              {discount > 0 && (
                <>
                  <span className="text-sm sm:text-base text-slate-400 line-through">
                    {formatCurrency(basePrice)}
                  </span>
                  <span className="rounded-full bg-red-500 px-2 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-xs font-black text-white shadow-lg shadow-red-200">
                    -{discount}%
                  </span>
                </>
              )}
              {product.statusTags?.includes('flashDeal') && (
                <FlashDealCountdown end={product.flashDealEnd} start={product.flashDealStart} />
              )}
            </motion.div>
            {vatOnPrices && vatRate > 0 && (
              <p className="text-[11px] text-slate-400 -mt-1">ƏDV {Math.round(vatRate * 100)}% daxildir</p>
            )}

            {/* Stock & Delivery */}
            <div className="flex flex-wrap items-center gap-3">
              {showStockStatus && <StockStatus stock={stock} />}
              {product.soldCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Bu həftə {product.soldCount} dəfə satılıb
                </span>
              )}
              <Link href="/delivery" className="text-sm underline underline-offset-4">Çatdırılma və mağazadan təhvil</Link>
            </div>

            {/* Quantity & Cart */}
            <div className="yaylaq-buy-row flex flex-wrap items-center gap-2 pt-1">
              {!isOut && (
                <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1 self-start">
                  <button
                    aria-label="Sayı azalt" disabled={qty <= 1}
                    onClick={() => { setQty(Math.max(1, qty - 1)); playOrganicSynth('click'); }}
                    className="w-10 h-10 rounded-xl bg-store-surface text-slate-700 hover:bg-emerald-50 transition-colors flex items-center justify-center"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center font-bold text-slate-900">{qty}</span>
                  <button
                    aria-label="Sayı artır" disabled={qty >= Math.min(100, stock)}
                    onClick={() => { setQty(Math.min(100, stock, qty + 1)); playOrganicSynth('click'); }}
                    className="w-10 h-10 rounded-xl bg-store-surface text-slate-700 hover:bg-emerald-50 transition-colors flex items-center justify-center"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              )}
              <Button
                variant={isOut ? "secondary" : "primary"}
                onClick={handleAddToCart}
                disabled={isOut}
                className={`flex-1 min-w-[9rem] h-12 text-sm sm:text-base font-bold ${isOut ? "" : "storefront-buy-button"}`}
              >
                {isOut ? (
                  <>
                    <Ban className="h-5 w-5 mr-2" /> Stokda yoxdur
                  </>
                ) : added ? (
                  <>
                    <Check className="h-5 w-5 mr-2" /> Əlavə edildi
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-5 w-5 mr-2" /> Səbətə əlavə et
                  </>
                )}
              </Button>
            </div>

            {facts.length > 0 && <dl className="yaylaq-product-facts">
              {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>}
          </motion.div>
        </div>

        {/* Tab System */}
        <div className="mt-12">
          <div className="flex overflow-x-auto gap-1 border-b border-slate-200 pb-2 scrollbar-hide">
            {visibleTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  currentTab === tab.key
                    ? 'bg-store-surface text-emerald-700 border-b-2 border-emerald-600 -mb-[2px]'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </div>
          <div className="mt-6 bg-store-surface rounded-2xl p-6 shadow-sm">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {renderTabContent()}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="mt-16">
            <h2 className="text-2xl font-black text-slate-900 mb-6">Oxşar məhsullar</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((p, i) => (
                <RusticProductCard
                  key={p.id}
                  product={p}
                  currency="AZN"
                  addToCart={addToCart}
                  index={i}
                />
              ))}
            </div>
          </div>
        )}

        {/* Recently Viewed */}
        {recentlyViewedProducts.length > 0 && (
          <div className="mt-16">
            <h2 className="text-2xl font-black text-slate-900 mb-6">Son baxdıqlarınız</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {recentlyViewedProducts.map((p, i) => (
                <RusticProductCard
                  key={p.id}
                  product={p}
                  currency="AZN"
                  addToCart={addToCart}
                  index={i}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}