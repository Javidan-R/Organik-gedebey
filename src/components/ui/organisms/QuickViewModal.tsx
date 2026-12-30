// src/components/shop/QuickViewModal.tsx
'use client';

import { Product } from "@/lib/store";
import { formatCurrency } from "@/utils/product";
import { AnimatePresence, motion } from "@/lib/motion";
import {
  X, MapPin, CheckCircle2, ShoppingCart, Zap,
  Share2, MessageCircle, Send,
  Mail, Copy,
} from "lucide-react";
import { useEffect, useId, useRef, useState, useCallback } from "react";
import Image from "@/components/StorefrontImage";
import { variantLabels } from "@/lib/commerce/variant-labels";
import toast from "react-hot-toast";

// ═══════════════════════════════════════════════════════════════════
// Safe Facebook/Twitter/LinkedIn icons (lucide-də yoxdur)
// ═══════════════════════════════════════════════════════════════════
const FacebookIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);
const TwitterIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);
const LinkedinIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z" />
  </svg>
);

type QuickViewProps = {
  onClose: () => void;
  product: Product;
  imgUrl: string;
  discount: number;
  displayPrice: number;
  basePrice: number;
  currency: string;
  qty: number;
  maxQuantity: number;
  canAdd?: boolean;
  isOut: boolean;
  addingToCart: boolean;
  addedToCart: boolean;
  selectedVariantIdx: number;
  setSelectedVariantIdx: (i: number) => void;
  handleQtyChange: (delta: number) => void;
  handleAddToCart: () => void;
  handleBuyNow?: () => void;
  buyNowPhase?: 'idle' | 'adding';
};

const SHARE_OPTIONS = [
  { label: 'Paylaş', icon: Share2, platform: 'native', color: 'text-emerald-600' },
  { label: 'WhatsApp', icon: MessageCircle, platform: 'whatsapp', color: 'text-[#25D366]' },
  { label: 'Telegram', icon: Send, platform: 'telegram', color: 'text-[#0088cc]' },
  { label: 'Facebook', icon: FacebookIcon, platform: 'facebook', color: 'text-[#1877f2]' },
  { label: 'X', icon: TwitterIcon, platform: 'twitter', color: 'text-black' },
  { label: 'LinkedIn', icon: LinkedinIcon, platform: 'linkedin', color: 'text-[#0A66C2]' },
  { label: 'Email', icon: Mail, platform: 'email', color: 'text-slate-600' },
  { label: 'Kopyala', icon: Copy, platform: 'copy', color: 'text-slate-600' },
];

export const QuickViewModal: React.FC<QuickViewProps> = ({
  onClose,
  product,
  imgUrl,
  discount,
  displayPrice,
  basePrice,
  currency,
  qty,
  maxQuantity,
  canAdd = true,
  isOut,
  addingToCart,
  addedToCart,
  selectedVariantIdx,
  setSelectedVariantIdx,
  handleQtyChange,
  handleAddToCart,
  handleBuyNow,
  buyNowPhase = 'idle',
}) => {
  const [showShareMenu, setShowShareMenu] = useState(false);
  const shareRef = useRef<HTMLDivElement>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    closeButtonRef.current?.focus({ preventScroll: true });
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  const handleShare = useCallback(async (platform: string) => {
    const productUrl = typeof window !== 'undefined'
      ? `${window.location.origin}/products/${product.slug}`
      : '';
    const text = `🌿 *${product.name}*\n💰 ${formatCurrency(displayPrice, currency)}\n📍 Yaylaq\n\n🛒 ${productUrl}`;
    try {
      if (platform === 'native') await navigator.share({ title: product.name, text, url: productUrl });
      else if (platform === 'whatsapp') window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      else if (platform === 'telegram') window.open(`https://t.me/share/url?url=${encodeURIComponent(productUrl)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      else if (platform === 'facebook') window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(productUrl)}`, '_blank', 'noopener,noreferrer');
      else if (platform === 'twitter') window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(productUrl)}`, '_blank', 'noopener,noreferrer');
      else if (platform === 'linkedin') window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(productUrl)}`, '_blank', 'noopener,noreferrer');
      else if (platform === 'email') window.location.href = `mailto:?subject=${encodeURIComponent(product.name)}&body=${encodeURIComponent(text)}`;
      else if (platform === 'copy') {
        await navigator.clipboard.writeText(productUrl);
        toast.success('Link kopyalandı! 📋');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        toast.error('Paylaşmaq mümkün olmadı.');
      }
    }
    setShowShareMenu(false);
  }, [product, displayPrice, currency]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        if (showShareMenu) setShowShareMenu(false);
        else onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
        else if (!shareRef.current?.contains(event.target as Node)) setShowShareMenu(false);
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none overflow-hidden rounded-t-3xl bg-store-surface p-0 text-store-ink shadow-2xl backdrop:bg-black/60 sm:inset-0 sm:m-auto sm:max-w-lg sm:rounded-3xl"
    >
      <div className="max-h-[90dvh] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 duration-300">
        {/* HEADER IMAGE */}
        <div className="relative h-48 sm:h-56 bg-slate-50 shrink-0 rounded-t-2xl sm:rounded-t-3xl">
          <Image
            src={imgUrl}
            alt={product.name}
            fill
            quality={82}
            loading="eager"
            sizes="(max-width: 640px) 100vw, 512px"
            className="rounded-t-2xl object-contain p-3 sm:p-4"
          />

          {discount > 0 && (
            <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-red-500 text-white text-[10px] sm:text-xs font-black px-2 py-1 rounded-full shadow">
              -{discount}%
            </div>
          )}

          <div className="absolute top-2 right-2 sm:top-3 sm:right-3 flex gap-1.5 sm:gap-2 z-30" ref={shareRef}>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              aria-label="Paylaş"
              aria-expanded={showShareMenu}
              onClick={() => setShowShareMenu(value => !value)}
              className="flex items-center gap-1 rounded-xl bg-white/90 backdrop-blur-md border border-white/50 px-2 py-1.5 sm:px-2.5 sm:py-2 text-[10px] sm:text-xs font-semibold text-slate-700 hover:bg-white transition-all shadow-lg min-h-11 min-w-11 justify-center"
            >
              <Share2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-600" />
              <span className="hidden sm:inline">Paylaş</span>
            </motion.button>

            <button
              type="button"
              onClick={onClose}
              className="h-11 w-11 rounded-full bg-white shadow-md flex items-center justify-center hover:scale-105 transition"
              ref={closeButtonRef}
              aria-label="Bağla"
            >
              <X className="w-4 h-4" />
            </button>

            <AnimatePresence>
              {showShareMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute right-0 top-full mt-2 w-44 sm:w-52 rounded-ui bg-ui-surface p-1.5 shadow-2xl border border-ui-line z-50"
                >
                  {SHARE_OPTIONS.filter(opt => opt.platform !== "native" || typeof navigator.share === "function").map((opt) => (
                    <button
                      key={opt.platform}
                      type="button"
                      onClick={() => void handleShare(opt.platform)}
                      className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition ${opt.color}`}
                    >
                      <opt.icon className="h-4 w-4" /> {opt.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* CONTENT */}
        <div className="p-4 sm:p-5 space-y-3 sm:space-y-4">
          <div>
            <h3 id={titleId} className="text-base sm:text-lg font-black text-slate-800 leading-tight">
              {product.name}
            </h3>
            {product.originRegion && (
              <p className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1 mt-1">
                <MapPin className="w-3 h-3" /> {product.originRegion}
              </p>
            )}
          </div>

          {product.description && (
            <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed line-clamp-3">
              {product.description}
            </p>
          )}

          {(product.variants?.length ?? 0) > 1 && (
            <div className="space-y-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-700">
                Variant seç:
              </p>
              <div className="flex gap-1.5 sm:gap-2 flex-wrap">
                {variantLabels(product.variants ?? []).map((label, i) => {
                  const v = product.variants![i];
                  return (
                    <motion.button
                      key={v.id || i}
                      type="button"
                      aria-pressed={i === selectedVariantIdx}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setSelectedVariantIdx(i)}
                      className={`relative min-h-11 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border transition-all flex items-center gap-1 max-w-full ${
                        i === selectedVariantIdx
                          ? "border-emerald-500 bg-emerald-100 text-emerald-800 shadow-sm"
                          : "border-slate-200 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50"
                      }`}
                    >
                      {i === selectedVariantIdx && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full" />
                      )}
                      <span className="truncate">{label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between pt-3 border-t border-slate-100 gap-3">
            <div className="min-w-0">
              <span className="text-base sm:text-xl font-black text-slate-900 whitespace-nowrap">
                {formatCurrency(displayPrice, currency)}
              </span>
              {discount > 0 && (
                <span className="text-[10px] sm:text-xs line-through text-slate-400 ml-1.5 whitespace-nowrap">
                  {formatCurrency(basePrice, currency)}
                </span>
              )}
            </div>

            {!isOut ? (
              <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <div className="flex items-center justify-between gap-0.5 rounded-full bg-slate-100 px-1 py-0.5 sm:gap-1 sm:py-1 sm:px-1">
                  <button
                    type="button"
                    disabled={qty <= 1}
                    onClick={() => handleQtyChange(-1)}
                    className="w-11 h-11 disabled:opacity-40 rounded-full bg-ui-surface shadow-ui flex items-center justify-center text-slate-700 font-bold text-sm"
                    aria-label="Azalt"
                  >
                    −
                  </button>
                  <span aria-live="polite" className="min-w-[1.25rem] sm:min-w-[1.5rem] text-center text-xs sm:text-sm font-bold">
                    {qty}
                  </span>
                  <button
                    type="button"
                    disabled={qty >= maxQuantity}
                    onClick={() => handleQtyChange(1)}
                    className="w-11 h-11 disabled:opacity-40 rounded-full bg-ui-surface shadow-ui flex items-center justify-center text-slate-700 font-bold text-sm"
                    aria-label="Artır"
                  >
                    +
                  </button>
                </div>

                <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-2 sm:flex sm:flex-1">
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={handleAddToCart}
                    disabled={addingToCart || !canAdd}
                    className="px-3 sm:px-4 py-2.5 storefront-buy-button text-[11px] sm:text-xs font-bold shadow-lg flex items-center justify-center gap-1.5 sm:gap-2 disabled:opacity-60 min-h-11"
                  >
                    {addingToCart ? (
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 0.8 }}
                        className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full"
                      />
                    ) : addedToCart ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Əlavə olundu</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{canAdd ? "Səbətə əlavə et" : "Stok səbətdədir"}</span>
                      </>
                    )}
                  </motion.button>
                  {handleBuyNow && (
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="button"
                      onClick={handleBuyNow}
                      disabled={buyNowPhase === 'adding' || addingToCart}
                      className="px-3 sm:px-4 py-2.5 rounded-full bg-[#c05f1e] hover:bg-[#a84f16] text-white text-[11px] sm:text-xs font-bold shadow-lg flex items-center justify-center gap-1.5 sm:gap-2 disabled:opacity-60 min-h-11 transition-colors"
                    >
                      {buyNowPhase === 'adding' ? (
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ repeat: Infinity, duration: 0.8 }}
                          className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full"
                        />
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 fill-current" />
                          <span>İndi al</span>
                        </>
                      )}
                    </motion.button>
                  )}
                </div>
              </div>
            ) : <span className="text-sm font-medium text-slate-600">Stok yoxdur</span>}
          </div>
        </div>
      </div>
    </dialog>
  );
};
