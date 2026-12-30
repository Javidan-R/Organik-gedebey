'use client';

import { BadgeCheck, CheckCircle2, Eye, Gift, Leaf, LockKeyhole, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { useApp } from '@/lib/store';
import { defaultIntroOffer } from '@/lib/commerce/delivery';
import { deliveryProgress } from '@/lib/commerce/rules';
import { useStorefrontActivity } from '@/components/activity/StorefrontActivity';
import type { BasketPriceQuote } from './CartSummary';

export function CartBenefits({ total, savings, quote, isAuthenticated }: {
  total: number;
  savings: number;
  quote?: BasketPriceQuote;
  isAuthenticated: boolean;
}) {
  const campaign = useApp(state => state.storefrontConfig.introOffer) ?? defaultIntroOffer;
  const offer = quote?.introOffer;
  const hasCampaign = isAuthenticated ? Boolean(offer && offer.remaining > 0) : campaign.enabled;
  const discountPercent = offer?.percent ?? campaign.discountPercent;
  const orderLimit = offer?.limit ?? campaign.orderLimit;
  const freeThreshold = useApp(state => state.storefrontConfig.freeShippingThreshold);
  const { remaining: freeRemaining, percent: freePercent, eligible: freeEligible } = deliveryProgress(total, freeThreshold);

  return (
    <section className="cart-benefits" aria-label="Sifariş üstünlükləri">
      <div className="cart-benefit-row cart-delivery-benefit">
        <Truck size={21} aria-hidden="true" />
        <div className="cart-benefit-copy">
          <strong>Gün ərzində pulsuz çatdırılma</strong>
          <p>Konkret saat pəncərəsi seçilsə, çatdırılma haqqı hesablanır.</p>
          {/* Temu/Trendyol tərzi "hədəfə doğru" progress — səbəti böyütməyə sövq edir */}
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className={freeEligible ? 'text-emerald-700' : 'text-emerald-900'}>
                {freeEligible
                  ? 'Pulsuz çatdırılma aktivdir'
                  : `Pulsuz çatdırılmaya ${freeRemaining.toFixed(2)} ₼ qaldı`}
              </span>
              <span className="text-slate-500">{Math.min(100, Math.round(freePercent))}%</span>
            </div>
            <div
              className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-emerald-950/10"
              role="progressbar"
              aria-valuenow={Math.round(freePercent)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Pulsuz çatdırılma irəliləyişi"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-out ${freeEligible ? 'bg-emerald-500' : 'bg-gradient-to-r from-emerald-600 to-emerald-400'}`}
                style={{ width: `${Math.max(4, Math.min(100, freePercent))}%` }}
              />
            </div>
          </div>
        </div>
        {freeEligible && <CheckCircle2 size={20} className="shrink-0 text-emerald-600" aria-hidden="true" />}
      </div>
      {hasCampaign && (
        <div className="cart-benefit-row">
          <Gift size={20} aria-hidden="true" />
          <div className="cart-benefit-copy">
            <strong>{discountPercent > 0 ? `İlk ${orderLimit} sifarişə ${discountPercent}% endirim` : 'Yeni müştərilərə çatdırılma üstünlüyü'}</strong>
            <p>{isAuthenticated && offer ? `${offer.remaining} sifariş üçün təklif qalır` : 'Hesabınıza daxil olun və endirimi görün'}</p>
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
