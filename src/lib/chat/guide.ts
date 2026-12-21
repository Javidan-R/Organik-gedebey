import { FREE_DELIVERY_THRESHOLD } from '../commerce/rules';
export type GuideAnswer = { text: string; link?: { label: string; href: string } };
/** Local guide answers work even when the support inbox is temporarily unavailable. */
export function guideAnswer(input: string): GuideAnswer {
  const text = input.trim().toLocaleLowerCase('az');
  if (/çatdır|catdir|delivery|kargo/.test(text)) return { text: `Məhsul cəmi ${FREE_DELIVERY_THRESHOLD} ₼-dən çox olduqda çatdırılma pulsuzdur. Digər sifarişlər üçün çatdırılma haqqı səbətdə hesablanır. Mağazadan götürmə pulsuzdur. Uyğun vaxtı sifarişi tamamlayarkən seçin.`, link: { label: 'Səbətimə bax', href: '/cart' } };
  if (/sifariş|sifaris|order|status/.test(text)) return { text: 'Sifarişinizin cari statusunu şəxsi hesabınızda izləyə bilərsiniz. Bu avtomatik bələdçi sifarişinizi və şəxsi məlumatlarınızı oxumur.', link: { label: 'Sifarişlərim', href: '/account/orders' } };
  if (/səbət|sebet|hədiyyə|sovqat/.test(text)) return { text: 'Hazır kənd səbətlərinə baxa və ya öz süfrənizi məhsulları seçərək hazırlaya bilərsiniz. Əlavələrin qiyməti səbətinizdə ayrıca nəzərə alınır.', link: { label: 'Öz səbətimi qurum', href: '/baskets/build' } };
  if (/qiymət|qiymet|endirim|kampaniya/.test(text)) return { text: 'Cari qiymətlər və aktiv endirimlər kataloqda görünür. Yekun qiymət və stok sifariş zamanı yenidən yoxlanılır.', link: { label: 'Fürsətlərə bax', href: '/products?sale=1' } };
  if (/məhsul|mehsul|bal|pendir|kataloq/.test(text)) return { text: 'Bal, kənd pendiri və digər doğma dadları kataloqdan seçə bilərsiniz. Hər məhsulun variantı, qiyməti və mövcud stoku öz kartında göstərilir.', link: { label: 'Dağ məhsullarını kəşf et', href: '/products' } };
  if (/kart|ödəniş|odenis|payment/.test(text)) return { text: 'Sifarişi tamamlayarkən göstərilən ödəniş üsulunu seçin. Kart nömrəsini və digər həssas məlumatları söhbətə yazmayın.' };
  if (/salam|hello/.test(text)) return { text: 'Salam, Yaylaq-a xoş gəldiniz! Nə seçək, süfrənizi necə quraq? Məhsul, çatdırılma və sifariş haqqında yol göstərə bilərəm.' };
  return { text: 'Sualınızı komandamıza göndərməyə çalışıram. Mən avtomatik bələdçiyəm; fərdi kömək üçün WhatsApp keçidindən də istifadə edə bilərsiniz.' };
}
