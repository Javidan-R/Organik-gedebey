import { INTRO_DISCOUNT_PERCENT, INTRO_ORDER_LIMIT, defaultIntroOffer, type IntroOfferSettings } from '@/lib/commerce/delivery';
import { FREE_DELIVERY_THRESHOLD } from '@/lib/commerce/rules';

export const freeDeliveryPromotion = `${FREE_DELIVERY_THRESHOLD} ₼-dən yuxarı sifarişlərə pulsuz çatdırılma`;
export const introductoryPromotion = `İlk ${INTRO_ORDER_LIMIT} sifarişinizə ${INTRO_DISCOUNT_PERCENT}% endirim`;

/* Admin "Kampaniyalar" konfiqurasiyasından canlı promo mətnləri.
   headerBanners əl ilə təyin olunmayıbsa hero/kampaniya zonaları
   bu siyahını göstərir. */
export function campaignPromotions(intro: IntroOfferSettings = defaultIntroOffer): string[] {
  const texts = [freeDeliveryPromotion];
  if (intro.enabled) {
    texts.push(`İlk ${intro.orderLimit} sifarişinizə ${intro.discountPercent}% endirim`);
    if (intro.freeDeliveryMin > 0) {
      texts.push(`İlk sifarişlərə ${intro.freeDeliveryMin} ₼-dən yuxarıda pulsuz çatdırılma`);
    }
  }
  return texts;
}

export function refreshLegacyPromotion(text: string): string {
  const normalized = text.trim().replace(/^[🎁🚀]\s*/u, '').replace(/!+$/, '').trim().toLocaleLowerCase('az');
  if (normalized === '50 azn-dən yuxarı sifarişə pulsuz çatdırılma') return freeDeliveryPromotion;
  if (normalized === 'ilk 3 sifarişə 10% endirim' || normalized === 'ilk sifarişə 10% endirim') return introductoryPromotion;
  return text;
}
