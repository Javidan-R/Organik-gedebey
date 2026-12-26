'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, Clock3, Eye, Gift, Leaf, LockKeyhole, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { useApp } from '@/lib/store';
import { calendarDay } from '@/lib/commerce/pickup';
import { defaultIntroOffer } from '@/lib/commerce/delivery';
import { configuredFreeDeliveryThreshold, moneyCents } from '@/lib/commerce/rules';
import { useStorefrontActivity } from '@/components/activity/StorefrontActivity';
import type { BasketPriceQuote } from './CartSummary';

function OrderCutoff() {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const today = new Date(`${calendarDay(new Date(now))}T18:00:00+04:00`).getTime();
  const nextDay = now >= today;
  const remaining = Math.max(0, Math.ceil((today + (nextDay ? 86_400_000 : 0) - now) / 1000));
  const time = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60]
    .map(value => String(value).padStart(2, '0')).join(':');

  return (
    <div className="cart-benefit-row cart-cutoff">
      <Clock3 size={20} aria-hidden="true" />
      <div className="cart-benefit-copy">
        <strong>{nextDay ? 'Növbəti təhvil planı' : 'Sifarişinizi vaxtında verin'}</strong>
        <p>{nextDay ? 'Sabah 18:00-a qədər növbəti plan üçün' : 'Bu gün 18:00-a qədər sifariş, sabah üçün təhvil planı'}</p>
      </div>
      <time className="cart-cutoff-clock" aria-label="Növbəti sifariş qəbul həddinə qalan vaxt">{time}</time>
    </div>
  );
}

export function CartBenefits({ total, savings, quote, isAuthenticated }: {
  total: number;
  savings: number;
  quote?: BasketPriceQuote;
  isAuthenticated: boolean;
}) {
  const campaign = useApp(state => state.storefrontConfig.introOffer) ?? defaultIntroOffer;
  const threshold = configuredFreeDeliveryThreshold(useApp(state => state.storefrontConfig.freeShippingThreshold));
  const subtotal = quote?.subtotal ?? moneyCents(total);
  const offer = quote?.introOffer;
  const target = offer && offer.remaining > 0
    ? Math.min(moneyCents(threshold) + 1, moneyCents(offer.freeDeliveryMin))
    : moneyCents(threshold) + 1;
  const remaining = Math.max(0, target - subtotal);
  const progress = target > 0 ? Math.min(100, subtotal / target * 100) : 100;
  const hasCampaign = isAuthenticated ? Boolean(offer && offer.remaining > 0) : campaign.enabled;
  const discountPercent = offer?.percent ?? campaign.discountPercent;
  const orderLimit = offer?.limit ?? campaign.orderLimit;

  return (
    <section className="cart-benefits" aria-label="Sifariş üstünlükləri">
      <OrderCutoff />
      <div className="cart-benefit-row cart-delivery-benefit">
        <Truck size={21} aria-hidden="true" />
        <div className="cart-benefit-copy">
          <strong>{remaining === 0 ? 'Pulsuz çatdırılma aktivdir' : 'Pulsuz çatdırılmaya yaxınlaşın'}</strong>
          <p>{remaining === 0 ? 'Səbətiniz məbləğ şərtini ödəyir.' : `Daha ${(remaining / 100).toFixed(2)} ₼ məhsul əlavə edin.`}</p>
          <progress className="cart-delivery-meter" value={progress} max={100} aria-label="Pulsuz çatdırılma həddinə irəliləyiş" />
        </div>
      </div>
      {hasCampaign && (
        <div className="cart-benefit-row">
          <Gift size={20} aria-hidden="true" />
          <div className="cart-benefit-copy">
            <strong>{discountPercent > 0 ? `İlk ${orderLimit} sifarişə ${discountPercent}% endirim` : 'Yeni müştərilərə çatdırılma üstünlüyü'}</strong>
            <p>{isAuthenticated && offer ? `${offer.remaining} sifariş üçün təklif qalır` : 'Hesabınıza daxil olun · pulsuz çatdırılma şərtlərini yoxlayın'}</p>
          </div>
        </div>
      )}
      {savings > 0 && (
        <div className="cart-benefit-row cart-savings-benefit">
          <BadgeCheck size={20} aria-hidden="true" />
          <div className="cart-benefit-copy">
            <strong>Məhsul endirimləri</strong>
            <p>Endirimlərdən qazandığınız məbləğ</p>
          </div>
          <strong className="cart-savings-value">{savings.toFixed(2)} ₼</strong>
        </div>
      )}
    </section>
  );
}

const trustItems = [
  { icon: ShieldCheck, title: 'Təhlükəsiz', description: 'Təhlükəsiz sifariş' },
  { icon: Truck, title: 'Çatdırılma', description: 'Təhvil üsulunu seçin' },
  { icon: Leaf, title: 'Kənd nemətləri', description: 'Yaylaq məhsulları' },
  { icon: LockKeyhole, title: 'Məxfilik', description: 'Məlumatlarınız qorunur' },
] as const;

export function CartTrustPanel() {
  const badges = useApp(state => state.storefrontConfig.trustBadges);
  const { data, isError } = useStorefrontActivity('cart');
  const activity = !isError && data?.scope === 'cart' ? data : undefined;

  return (
    <section className="cart-trust-panel" aria-label="Yaylaq alış-veriş üstünlükləri">
      <div className="cart-trust-grid">
        {trustItems.map(({ icon: Icon, title, description }) => (
          <div key={title} className="cart-trust-item">
            <Icon size={19} aria-hidden="true" />
            <div><strong>{title}</strong><p>{description}</p></div>
          </div>
        ))}
      </div>
      <div className="cart-trust-guarantee">
        <BadgeCheck size={23} aria-hidden="true" />
        <div><strong>Keyfiyyət zəmanəti</strong><p>Keyfiyyətdən razı qalmasanız, pulunuzu qaytarırıq.</p></div>
      </div>
      {badges?.length > 0 && (
        <details className="cart-trust-details">
          <summary>Yaylaq üstünlükləri</summary>
          <ul>{badges.map((badge, index) => <li key={`${badge.title}-${index}`}><strong>{badge.title}</strong><span>{badge.description}</span></li>)}</ul>
        </details>
      )}
      {activity && (
        <div className="cart-activity-row" aria-label="Mağaza fəaliyyəti">
          <span><Eye size={16} aria-hidden="true" /> {activity.activeSessions} aktiv ziyarətçi sessiyası</span>
          <span><ShoppingBag size={16} aria-hidden="true" /> Son 24 saatda {activity.confirmedOrders24h} təsdiqlənmiş sifariş</span>
        </div>
      )}
    </section>
  );
}
