// src/app/(storefront)/cart/page.tsx
'use client';
import { checkoutCartIdentity, checkoutDigest, clearCheckoutAttempt, markCheckoutSubmitted, readPendingCheckout, resolveCheckoutAttempt, type CheckoutAttempt } from '@/lib/commerce/checkout-attempt';
import { type OrderOverview } from '@/lib/commerce/order-view';

import { useApp, useHasHydrated} from '@/lib/store';
import { configuredMinimumOrder } from '@/lib/commerce/rules';
import { useAuth } from '@/lib/auth-store';
import { AnimatePresence } from '@/lib/motion';
import toast from 'react-hot-toast';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { checkoutPriceSchema, type CheckoutPrice } from '@/lib/commerce/delivery';
import type { PlaceOrderPayload } from '@/components/ui/molecules/HowItWorksModal';
import { useCartAvailability } from '@/hooks/useCartAvailability';
import { productOffer } from '@/lib/commerce/product-offer';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useBasketStore } from '@/stores/basketStore';
import { resolveImageUrl } from '@/utils/product';
import './cart.css';
import {
  MinimumOrderNotice,
  BasketItemCard,
  OrderReceiptView,
  EmptyCartView,
  type CartLineItem,
} from '@/components/storefront/cart/CartWidgets';
import { CartSummary } from '@/components/storefront/cart/CartSummary';
import { CartHeader } from '@/components/storefront/cart/CartHeader';
import { MobileCartSheet } from '@/components/storefront/cart/MobileCartSheet';
import { CartUpsell } from '@/components/storefront/cart/CartUpsell';
import { CartBenefits, CartTrustPanel } from '@/components/storefront/cart/CartBenefits';
import { CartSkeleton } from '@/components/storefront/cart/CartSkeleton';
import { CartShareButton } from '@/components/storefront/cart/CartShareButton';

const HowItWorksModal = dynamic(
  () =>
    import('@/components/ui/molecules/HowItWorksModal').then((mod) => ({
      default: mod.HowItWorksModal,
    })),
  { ssr: false }
);

// ═══════════════════════════════════════════════════════════════════
// 🛒 MAIN CART PAGE
// ═══════════════════════════════════════════════════════════════════
export default function CartPage() {
  const checkoutAttempt = useRef<CheckoutAttempt | null>(null);
  const orderInFlight = useRef(false);
  const hasHydrated = useHasHydrated();
  const cart = useApp(state => state.cart);
  const products = useApp(state => state.products);
  const removeCartItem = useApp(state => state.removeCartItem);
  const updateCartItemQty = useApp(state => state.updateCartItemQty);
  const productPriceNow = useApp(state => state.productPriceNow);
  const clearCart = useApp(state => state.clearCart);
  const minOrderCfg = useApp(state => state.storefrontConfig.minimumOrderAmount);
  const { isAuthenticated, user, hasHydrated: sessionReady, fetchMe } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  const basketItems = useBasketStore((state) => state.items);
  const removeBasketItem = useBasketStore((state) => state.removeItem);
  const updateBasketQty = useBasketStore((state) => state.updateQuantity);
  const clearBasketItems = useBasketStore((state) => state.clearItems);

  const availability = useCartAvailability(hasHydrated && (cart.length > 0 || basketItems.length > 0));
  const unavailable = availability.missingProductIds.length > 0 || availability.missingBasketIds.length > 0 ||
    cart.some(item => {
      const product = availability.data?.products.find(p => p.id === item.productId);
      if (!product) return true;
      const offer = productOffer(product, item.variantId && item.variantId !== 'default' ? item.variantId : undefined);
      return !offer.available || item.qty > offer.stock;
    }) || basketItems.some(item => item.quantity > item.stock || item.stock <= 0);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [receipt, setReceipt] = useState<OrderOverview>();
  const [recoveredOrder, setRecoveredOrder] = useState<OrderOverview>();
  const cartIdentity = useMemo(() => checkoutCartIdentity(cart, basketItems), [cart, basketItems]);

  useEffect(() => {
    if (!hasHydrated || !sessionReady || !isAuthenticated || !user?.id) return;
    const account = user.id;
    let pending;
    try { pending = readPendingCheckout(account); } catch { return; }
    if (!pending) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/orders/${encodeURIComponent(pending.id)}`, { credentials: 'include', signal: controller.signal, cache: 'no-store' });
        if (!response.ok) return;
        const result = await response.json() as { order?: OrderOverview };
        const digest = await checkoutDigest(cartIdentity);
        if (controller.signal.aborted || !result.order || result.order.id !== pending.id) return;
        clearCheckoutAttempt(account, pending.id);
        if (digest && digest === pending.cartDigest &&
          checkoutCartIdentity(useApp.getState().cart, useBasketStore.getState().items) === cartIdentity) {
          setReceipt(result.order);
          clearCart();
          clearBasketItems();
        } else {
          // The customer may have added new products after the submitted order.
          setRecoveredOrder(result.order);
        }
      } catch { /* A retry can still reuse the existing order ID. */ }
    })();
    return () => controller.abort();
  }, [hasHydrated, sessionReady, isAuthenticated, user?.id, cartIdentity, clearCart, clearBasketItems]);

  const productCartTotal = useMemo(
    () =>
      cart.reduce((sum, c) => {
        const p = products.find((x) => x.id === c.productId);
        const v =
          p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
        if (!p || !v) return sum;
        return sum + productPriceNow(p, v) * c.qty;
      }, 0),
    [cart, products, productPriceNow]
  );

  const basketTotal = useMemo(
    () => basketItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [basketItems]
  );

  const total = productCartTotal + basketTotal;

  // Admin ayarları: minimum sifariş + pulsuz çatdırılma həddi
  const minOrderAmount = configuredMinimumOrder(minOrderCfg);
  const belowMinimum = minOrderAmount > 0 && total < minOrderAmount;

  const totalSavings = useMemo(() => {
    let saved = 0;
    cart.forEach((c) => {
      const p = products.find((x) => x.id === c.productId);
      const v =
        p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
      if (!p || !v) return;
      const basePrice = v.price
        ? Number(v.price)
        : p.basePrice
        ? Number(p.basePrice)
        : productPriceNow(p, v);
      const currentPrice = productPriceNow(p, v);
      if (basePrice > currentPrice) {
        saved += (basePrice - currentPrice) * c.qty;
      }
    });
    basketItems.forEach((bi) => {
      if (bi.originalPrice && bi.originalPrice > bi.price) {
        saved += (bi.originalPrice - bi.price) * bi.quantity;
      }
    });
    return saved;
  }, [cart, products, productPriceNow, basketItems]);

  const wantsCheckout = hasHydrated && sessionReady && searchParams.get('openCheckout') === '1';
  const [checkoutLinkHandled, setCheckoutLinkHandled] = useState(false);
  if (checkoutLinkHandled !== wantsCheckout) {
    setCheckoutLinkHandled(wantsCheckout);
    if (wantsCheckout && isAuthenticated) setShowCheckoutModal(true);
  }

  useEffect(() => {
    if (!wantsCheckout) return;
    if (!isAuthenticated) {
      router.replace(`/signup?callbackUrl=${encodeURIComponent('/cart?openCheckout=1')}`);
      return;
    }
    const newParams = new URLSearchParams(searchParams.toString());
    newParams.delete('openCheckout');
    router.replace(newParams.size ? `${pathname}?${newParams}` : pathname, { scroll: false });
  }, [wantsCheckout, searchParams, isAuthenticated, pathname, router]);

  const productCartItems = useMemo(() => {
    if (!hasHydrated) return [];
    return cart
      .map((c) => {
        const p = products.find((x) => x.id === c.productId);
        const v =
          p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
        if (!p || !v) return {
          id: `${c.productId}_${c.variantId || 'default'}`, type: 'product' as const,
          name: p?.name ?? (availability.isPending ? 'Məhsul yüklənir…' : 'Məhsul artıq satışda deyil'), qty: c.qty, price: 0, originalPrice: 0,
          variant: availability.isPending ? undefined : 'Satışda deyil', image: '/placeholder.jpg', stock: 0,
          productId: c.productId, variantId: c.variantId ?? 'default',
        };
        const price = productPriceNow(p, v);
        const originalPrice = v.price
          ? Number(v.price)
          : p.basePrice
          ? Number(p.basePrice)
          : price;
        return {
          id: `${c.productId}_${c.variantId || 'default'}`,
          type: 'product' as const,
          name: p.name,
          qty: c.qty,
          price,
          originalPrice,
          variant: v.isDefault ? undefined : v.name,
          image: resolveImageUrl(p.images?.[0] || p.image, '/placeholder.jpg'),
          stock: v.stock ?? 0,
          unit: v.unit ?? p.unit,
          weight: v.weight,
          productId: c.productId,
          variantId: v.id ?? 'default',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [hasHydrated, cart, products, productPriceNow, availability.isPending]);

  const basketCartItems = useMemo(
    () =>
      basketItems.map((item) => ({
        id: item.cartItemId,
        type: 'basket' as const,
        name: item.basketName,
        variant: ({ econom: 'Ekonom', standard: 'Standart', premium: 'Premium' } as Record<string, string>)[item.variantName] ?? item.variantName,
        qty: item.quantity,
        price: item.price,
        image: resolveImageUrl(item.image, '/placeholder.jpg'),
        stock: item.stock,
        unit: "səbət",
        basketId: item.basketId,
        variantId: item.variantId,
        contents: item.contents,
        extras: item.extras,
        contentCount: item.contentCount,
        customConfig: item.customConfig,
        originalPrice: item.originalPrice,
        discountPercent: item.discountPercent,
      })),
    [basketItems]
  );

  const allItems: CartLineItem[] = [...productCartItems, ...basketCartItems];
  const itemCount = allItems.reduce((sum, i) => sum + i.qty, 0);
  const cartProductIds = useMemo(() => cart.map((c) => c.productId), [cart]);
  const cartBasketIds = useMemo(() => basketItems.map(item => item.basketId), [basketItems]);

  const checkoutItems = useMemo(() => {
    // ─── Product items ────────────────────────────────────────
    const productOrderItems = cart.flatMap((c) => {
      const p = products.find((x) => x.id === c.productId);
      if (!p) return [];
      const v =
        p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
      if (!v) return [];
      const variantId: string = v?.id ?? 'default';
      return {
        type: 'product' as const,
        productId: c.productId,
        variantId,
        productName: p.name,
        variantName: v.name,
        qty: c.qty,
        unit: null,
      };
    });

    // ─── Basket items ────────────────────────────────────────
    const basketOrderItems = basketItems.map((bi) => {
      const isCustomBasket =
        bi.basketId?.startsWith('custom-') ||
        bi.variantId?.startsWith('custom-');

      return {
        type: 'basket' as const,
        basketId: isCustomBasket ? null : bi.basketId,
        basketVariantId: isCustomBasket ? null : bi.variantId || null,
        basketName: bi.basketName,
        basketVariantName: bi.variantName,
        qty: bi.quantity,
        unit: 'səbət',
        contents: bi.contents || [],
        extras: bi.extras || [],
        customConfig: isCustomBasket ? bi.customConfig : undefined,
      };
    });
    return [...productOrderItems, ...basketOrderItems];
  }, [cart, products, basketItems]);
  const checkoutItemsReady = checkoutItems.length > 0 && checkoutItems.length === cart.length + basketItems.length;
  const basketQuote = useQuery({
    queryKey: ['basket-price', user?.id, checkoutItems],
    enabled: isAuthenticated && Boolean(user?.id) && availability.isSuccess && !unavailable && checkoutItemsReady,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/orders?quote=basket', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: checkoutItems }), signal,
      });
      if (!response.ok) throw new Error('Endirim hesablanmadı');
      return response.json() as Promise<{
        subtotal: number;
        discount: number;
        introOffer?: { remaining: number; limit: number; percent: number; freeDeliveryMin: number };
      }>;
    },
    staleTime: 15_000,
    retry: false,
  });
  const basketPrice = basketQuote.data;

  const handleOpenCheckout = useCallback(() => {
    if (!isAuthenticated) {
      router.push(
        `/signup?callbackUrl=${encodeURIComponent('/cart?openCheckout=1')}`
      );
    } else {
      setShowCheckoutModal(true);
    }
  }, [isAuthenticated, router]);

  const handlePlaceOrder = useCallback(
    async (customerInfo: PlaceOrderPayload, expectedPrice?: CheckoutPrice): Promise<CheckoutPrice | undefined> => {
      if (!expectedPrice && (!availability.isSuccess || availability.isFetching)) {
        throw new Error('Qiymət və stok yoxlamasının tamamlanmasını gözləyin');
      }
      if (!expectedPrice && unavailable) {
        throw new Error('Satışda olmayan və ya stokdan artıq məhsulları səbətdə düzəldin');
      }
      if (!checkoutItemsReady) throw new Error('Səbətdəki məhsullar yüklənmədi');
      const customerFullName =
        `${customerInfo.firstName || ''} ${customerInfo.lastName || ''}`.trim();

      const customerPhone = customerInfo.phone?.trim();
      if (!customerPhone || customerPhone.length < 9) {
        toast.error('Düzgün telefon nömrəsi daxil edin');
        throw new Error('Telefon nömrəsi etibarsızdır');
      }

      // ─── Order data ──────────────────────────────────────────
      const orderData = {
        customerName: customerFullName || 'Anonim Müştəri',
        customerPhone,
        deliveryAddress: customerInfo.deliveryAddress,
        deliveryAddressId: customerInfo.deliveryAddressId ?? null,
        saveAddress: customerInfo.saveAddress === true,
        paymentMethod: customerInfo.paymentMethod ?? 'CASH_ON_DELIVERY',
        useBonus: customerInfo.useBonus === true,
        customerNotes: customerInfo.note || null,
        items: checkoutItems,
        deliveryMethod: customerInfo.deliveryMethod,
        pickupDate: customerInfo.pickupDate,
        pickupTime: customerInfo.pickupTime,
        pickupTimeSlot: customerInfo.pickupTimeSlot,
        pickupSlotId: customerInfo.pickupSlotId,
        deliveryDate: customerInfo.deliveryDate,
        deliveryTimeSlot: customerInfo.deliveryTimeSlot,
      };

      if (orderInFlight.current) {
        throw new Error('Sifariş artıq göndərilir — xahiş edirik gözləyin');
      }
      orderInFlight.current = true;
      try {
        const fingerprint = JSON.stringify(orderData);
        const account = user?.id ?? '';
        checkoutAttempt.current = await resolveCheckoutAttempt(account, fingerprint, checkoutAttempt.current);
        if (expectedPrice && account) await markCheckoutSubmitted(account, checkoutAttempt.current, cartIdentity);

        // 30s timeout — asılı qalan sorğu sonsuza qədər "göndərilir" vəziyyətində qalmır
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30_000);
        let response: Response;
        try {
          response = await fetch(expectedPrice ? '/api/orders' : '/api/orders?quote=1', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...orderData, id: checkoutAttempt.current!.id, expectedPrice }),
            credentials: 'include',
            signal: controller.signal,
          });
        } catch (fetchError) {
          if (fetchError instanceof DOMException && fetchError.name === 'AbortError') {
            throw new Error('Sorğu vaxtı aşdı. İnternet bağlantısını yoxlayıb yenidən cəhd edin — sifariş idempotentdir, dublikat yaranmayacaq.');
          }
          throw new Error('Şəbəkə xətası — serverə qoşulmaq mümkün olmadı. Yenidən cəhd edin.');
        } finally {
          clearTimeout(timeoutId);
        }

        // Non-JSON cavablar (500 HTML, proxy xətası) təhlükəsiz idarə olunur
        const data = await response.json().catch(() => null);
        if (!data || typeof data !== 'object') {
          throw new Error(`Serverdən gözlənilməz cavab (HTTP ${response.status}). Yenidən cəhd edin.`);
        }
        if (data.price && (response.ok || response.status === 409)) {
          // A price review response did not create a new order.
          if (expectedPrice && checkoutAttempt.current) clearCheckoutAttempt(account, checkoutAttempt.current.id);
          if (!response.ok) toast.error(data.error);
          return checkoutPriceSchema.parse(data.price);
        }
        if (!response.ok) {
          throw new Error(
            (Array.isArray(data.details)
              ? data.details.map((issue: { message?: string }) => issue?.message).filter(Boolean).join(', ')
              : '')
            || data.error
            || 'Sifariş yaradıla bilmədi'
          );
        }
        const createdOrder = data.order;
        if (!createdOrder) throw new Error('Sifariş qeydə alına bilmədi.');

        if (checkoutAttempt.current) clearCheckoutAttempt(account, checkoutAttempt.current.id);
        checkoutAttempt.current = null;
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['basket-price'] });
        queryClient.invalidateQueries({ queryKey: ['account-orders'] });
        queryClient.invalidateQueries({ queryKey: ['account-addresses'] });
        queryClient.invalidateQueries({ queryKey: ['account-analytics'] });
        queryClient.invalidateQueries({ queryKey: ['account-loyalty'] });
        queryClient.invalidateQueries({ queryKey: ['account-bonus'] });
        window.dispatchEvent(new Event('orders-updated'));

        void fetchMe();
        setReceipt(createdOrder);
        clearCart();
        clearBasketItems();
        setShowCheckoutModal(false);
        return undefined;
      } finally {
        orderInFlight.current = false;
      }
    },
    [
      checkoutItems,
      checkoutItemsReady,
      fetchMe,
      clearCart,
      clearBasketItems,
      queryClient,
      availability.isSuccess,
      availability.isFetching,
      unavailable,
      user?.id,
      cartIdentity,
    ]
  );

  if (receipt) {
    return <OrderReceiptView receipt={receipt} />;
  }

  if (!hasHydrated) {
    return <CartSkeleton />;
  }

  if (!cart.length && !basketItems.length) {
    return <EmptyCartView />;
  }

  return (
    <main className="cart-page bg-store-canvas">
      {recoveredOrder && <div role="status" className="mx-auto my-3 max-w-store rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
        Əvvəlki {recoveredOrder.orderNumber} sifarişi qeydə alınıb. <a className="font-semibold underline" href={`/account/orders#${recoveredOrder.id}`}>Sifarişə bax</a>
      </div>}

      {/* HEADER */}
      <CartHeader
        itemCount={itemCount}
        total={total}
        share={<CartShareButton items={allItems} total={total} compact />}
        onClear={() => {
          clearCart();
          clearBasketItems();
          toast.success('Səbət təmizləndi', { icon: '🧹' });
        }}
      />

      {/* CONTENT */}
      <div className="cart-container">
        {(availability.isError || unavailable || availability.isFetching) && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-ui border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{availability.isFetching ? 'Qiymət və stok yoxlanılır…' : availability.isError
              ? 'Cari qiymət və stoku yoxlamaq mümkün olmadı.'
              : 'Bəzi seçimlər stokda deyil və ya miqdarı qalıqdan çoxdur. Səbətdəki miqdarı dəyişin və ya həmin seçimi çıxarın.'}</span>
            {availability.isError && (
              <button type="button" onClick={() => void availability.refetch()} className="font-semibold underline">Yenidən yoxla</button>
            )}
          </div>
        )}
        {minOrderAmount > 0 && (
          <MinimumOrderNotice subtotal={total} amount={minOrderAmount} message={minOrderCfg?.message} />
        )}
        <CartBenefits total={total} savings={totalSavings} quote={basketPrice} isAuthenticated={isAuthenticated} />

        <div className="cart-layout">
          <section className="cart-items" aria-labelledby="cart-items-heading">
            <div className="cart-section-heading">
              <h2 id="cart-items-heading">Seçdiyiniz məhsullar</h2>
              <span>{itemCount} ədəd</span>
            </div>
            <AnimatePresence>
              {allItems.map((item) => (
                <BasketItemCard
                  key={item.id}
                  item={item}
                  onDecrease={() => {
                    if (item.type === 'product') {
                      updateCartItemQty(
                        item.productId!,
                        item.variantId,
                        item.qty - 1
                      );
                    } else {
                      updateBasketQty(
                        item.basketId!,
                        item.variantId,
                        item.qty - 1
                      );
                    }
                  }}
                  onIncrease={() => {
                    if (item.type === 'product') {
                      updateCartItemQty(
                        item.productId!,
                        item.variantId,
                        item.qty + 1
                      );
                    } else {
                      updateBasketQty(
                        item.basketId!,
                        item.variantId,
                        item.qty + 1
                      );
                    }
                  }}
                  onRemove={() => {
                    if (item.type === 'product') {
                      removeCartItem(item.productId!, item.variantId);
                    } else {
                      removeBasketItem(item.basketId!, item.variantId);
                    }
                  }}
                />
              ))}
            </AnimatePresence>

          </section>

          <CartSummary
            items={allItems}
            total={total}
            totalSavings={totalSavings}
            isAuthenticated={isAuthenticated}
            quote={basketPrice}
            quoteFetching={basketQuote.isFetching}
            quoteError={basketQuote.isError}
            onRetryQuote={() => void basketQuote.refetch()}
            belowMinimum={belowMinimum}
            checkoutDisabled={!availability.isSuccess || availability.isFetching || unavailable || !checkoutItemsReady}
            minOrderAmount={minOrderAmount}
            onCheckout={handleOpenCheckout}
          />
        </div>

        <CartUpsell products={products} inCartIds={cartProductIds} inBasketIds={cartBasketIds} />

        <CartTrustPanel />
      </div>

      <MobileCartSheet
        items={allItems}
        total={total}
        totalSavings={totalSavings}
        itemCount={itemCount}
        quote={basketPrice}
        isAuthenticated={isAuthenticated}
        quoteFetching={basketQuote.isFetching}
        quoteError={basketQuote.isError}
        onRetryQuote={() => void basketQuote.refetch()}
        belowMinimum={belowMinimum}
        checkoutDisabled={!availability.isSuccess || availability.isFetching || unavailable || !checkoutItemsReady}
        minOrderAmount={minOrderAmount}
        onCheckout={handleOpenCheckout}
      />

      <AnimatePresence>
        {showCheckoutModal && (
          <HowItWorksModal
            open={showCheckoutModal}
            onClose={() => setShowCheckoutModal(false)}
            onPlaceOrder={handlePlaceOrder}
            cartItems={allItems}
            cartTotal={total}
            basketPrice={basketPrice}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
