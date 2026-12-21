import { FREE_DELIVERY_THRESHOLD } from '@/lib/commerce/rules';

export const HOME_MARKET_FAQ = [
  ['Süfrə seçimlərindəki məhsulları dəyişə bilərəm?', 'Bəli. “Süfrəni hazırla” bölməsində istəmədiyiniz məhsulun işarəsini götürün. Cəm məbləğ seçimlərinizə uyğun yenilənir. Daha çox seçim üçün tam kataloqa baxa bilərsiniz.'],
  ['Pulsuz çatdırılma hansı məbləğdən başlayır?', `${FREE_DELIVERY_THRESHOLD} ₼ üzəri məbləğli sifarişlər üçün standart çatdırılma pulsuzdur. Yekun çatdırılma məlumatlarını sifarişi tamamlayarkən görə bilərsiniz.`],
  ['Hədiyyə səbətini necə hazırlaya bilərəm?', '“Hədiyyəmi özüm hazırlayım” keçidi ilə səbət qurucusunu açın. Məhsulları və mövcud hədiyyə seçimlərini seçərək səbətinizi tamamlayın. Hazır səbətlər bölməsindən də seçim edə bilərsiniz.'],
] as const;
