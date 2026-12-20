// src/lib/whatsapp-link.ts
// ────────────────────────────────────────────────────────────────────────────
// Client-safe WhatsApp helpers.
// Bu fayl HEÇ BİR server-only asılılıq (twilio, db) import ETMİR.
// Client komponentlərində təhlükəsiz istifadə oluna bilər.
// ────────────────────────────────────────────────────────────────────────────

/** Standart mağaza nömrəsi — mərkəzi yerdə saxlanılır ki, dəyişdirmək asan olsun. */
export const STORE_WHATSAPP_NUMBER = '994773676021'

/** Standart salam mesajı. */
export const DEFAULT_WHATSAPP_GREETING =
  'Salam! Saytınızdan yazıram, köməyə ehtiyacım var.'

/**
 * `wa.me` linki qurur.
 *
 * @param phone   Beynəlxalq format, rəqəmlər, '+' olmadan. Məs. '994773676021'
 * @param message Mesaj (URL-encoded olunacaq)
 * @returns       `https://wa.me/...` formatlı link
 *
 * @example
 *   whatsappLink('994773676021', 'Salam')
 *   // → "https://wa.me/994773676021?text=Salam"
 */
export function whatsappLink(phone: string, message?: string): string {
  const digits = (phone || '').replace(/\D/g, '')
  if (!digits) {
    // Səhv nömrə halında belə istifadəçini itirməmək üçün fallback
    return 'https://wa.me/'
  }
  const base = `https://wa.me/${digits}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}

/**
 * Mağaza WhatsApp linki — hazır salam mesajı ilə.
 * Ən çox istifadə olunan hal üçün convenience wrapper.
 */
export function storeWhatsappLink(
  message: string = DEFAULT_WHATSAPP_GREETING
): string {
  return whatsappLink(STORE_WHATSAPP_NUMBER, message)
}

/**
 * Sifariş haqqında sorğu üçün WhatsApp linki.
 * Müştəri sifarişini tez soruşmaq istədikdə istifadə olunur.
 */
export function orderInquiryLink(
  orderNumber: string,
  customerName?: string
): string {
  const greeting = customerName
    ? `Salam! Mən ${customerName}. ${orderNumber} nömrəli sifarişim haqqında məlumat almaq istəyirəm.`
    : `Salam! ${orderNumber} nömrəli sifarişim haqqında məlumat almaq istəyirəm.`
  return storeWhatsappLink(greeting)
}

/**
 * Məhsul haqqında sorğu üçün WhatsApp linki.
 * Məhsul səhifəsində "WhatsApp ilə soruş" düyməsi üçün.
 */
export function productInquiryLink(
  productName: string,
  productUrl?: string
): string {
  const message = productUrl
    ? `Salam! "${productName}" məhsulu haqqında məlumat almaq istəyirəm.\n${productUrl}`
    : `Salam! "${productName}" məhsulu haqqında məlumat almaq istəyirəm.`
  return storeWhatsappLink(message)
}

export function whatsappPhone(value: string) {
  const digits = value.replace(/\D/g, '');
  const normalized = /^0\d{9}$/.test(digits) ? `994${digits.slice(1)}` : digits;
  return /^[1-9]\d{7,14}$/.test(normalized) ? `+${normalized}` : null;
}

