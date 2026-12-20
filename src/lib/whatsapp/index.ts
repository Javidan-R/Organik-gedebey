// lib/whatsapp/index.ts
// ────────────────────────────────────────────────────────────────────────────
// SERVER-ONLY WhatsApp göndərmə xidməti.
// Bu fayl YALNIZ server komponentlərində / API route-larda import edilməlidir!
// Client komponentlərdə whatsappLink lazımdırsa → '@/lib/whatsapp-link'
// ────────────────────────────────────────────────────────────────────────────

import { Twilio } from 'twilio'
import { db } from '@/lib/db'
import { whatsappMessages } from '@/lib/db/schema'
import { logger } from '@/lib/logger'

// Client-safe helper-ləri re-export edirik ki, mövcud import-lar pozulmasın.
// XƏBƏRDARLIQ: bu faylı client-də import etmək bundle-a twilio+db salacaq.
export {
  whatsappLink,
  storeWhatsappLink,
  orderInquiryLink,
  productInquiryLink,
  STORE_WHATSAPP_NUMBER,
  DEFAULT_WHATSAPP_GREETING,
} from '@/lib/whatsapp-link'

// ─── Twilio client (lazy init) ─────────────────────────────────────────────
// Lazy init: env dəyişənləri build zamanı yoxdursa, crash olmasın.
let _client: Twilio | null = null

function getClient(): Twilio {
  if (_client) return _client
  const sid = process.env.TWILIO_ACCOUNT_SID
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!sid || !token) {
    throw new Error(
      '[whatsapp] TWILIO_ACCOUNT_SID və TWILIO_AUTH_TOKEN env dəyişənləri tələb olunur'
    )
  }
  _client = new Twilio(sid, token)
  return _client
}

function getFromNumber(): string {
  const n = process.env.TWILIO_WHATSAPP_NUMBER
  if (!n) {
    throw new Error('[whatsapp] TWILIO_WHATSAPP_NUMBER env dəyişəni tələb olunur')
  }
  return n
}

// ─── Telefon nömrəsi normalizasiyası ───────────────────────────────────────
/**
 * Nömrəni E.164 formatına gətirir.
 * Azərbaycan üçün default ölkə kodu: +994.
 */
export function normalizePhone(input: string, defaultCountry = '994'): string {
  if (!input) return ''
  let digits = input.replace(/\D/g, '')

  // 0 ilə başlayırsa (yerli format) — ölkə kodu əlavə et
  if (digits.startsWith('0')) digits = defaultCountry + digits.slice(1)

  // Ölkə kodu yoxdursa — əlavə et
  if (!digits.startsWith(defaultCountry) && digits.length <= 10) {
    digits = defaultCountry + digits
  }

  return `+${digits}`
}

// ─── Rate limiting (sadə in-memory, single-instance) ───────────────────────
// Multi-instance deploy üçün Redis-ə keçirin.
const rateMap = new Map<string, { count: number; resetAt: number }>()
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 10 // dəqiqədə 10 mesaj

function checkRateLimit(key: string): void {
  const now = Date.now()
  const entry = rateMap.get(key)

  if (!entry || now > entry.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return
  }

  if (entry.count >= RATE_MAX) {
    const waitSec = Math.ceil((entry.resetAt - now) / 1000)
    throw new Error(
      `[whatsapp] Rate limit aşıldı. ${waitSec} saniyə sonra yenidən cəhd edin.`
    )
  }

  entry.count++
}

// ─── Əsas göndərmə funksiyası ──────────────────────────────────────────────
export type SendWhatsAppOptions = {
  to: string
  message: string
  orderId?: string
  /** DB-yə log yazılsın? Default: true */
  logToDb?: boolean
  /** Yenidən cəhd sayı (şəbəkə xətası üçün). Default: 2 */
  maxRetries?: number
}

export async function sendWhatsAppMessage(
  options: SendWhatsAppOptions
): Promise<{ sid: string; status: string }> {
  const { to, message, orderId, logToDb = true, maxRetries = 2 } = options

  const formattedPhone = normalizePhone(to)
  if (!formattedPhone) {
    throw new Error('[whatsapp] Yanlış telefon nömrəsi')
  }

  checkRateLimit(formattedPhone)

  const from = getFromNumber()
  const client = getClient()

  let lastError: unknown = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await client.messages.create({
        body: message,
        from: `whatsapp:${from}`,
        to: `whatsapp:${formattedPhone}`,
      })

      if (logToDb) {
        try {
          await db.insert(whatsappMessages).values({
            phone: formattedPhone,
            direction: 'OUTBOUND',
            messageType: 'text',
            content: message,
            status: 'SENT',
            orderId: orderId ?? null,
          })
        } catch (dbError) {
          // DB yazısı uğursuz olsa da mesaj getdiyi üçün throw etmirik
          logger.error('[whatsapp] DB log failed (message sent anyway):', {
            dbError,
            sid: result.sid,
          })
        }
      }

      logger.info('[whatsapp] Message sent', {
        sid: result.sid,
        to: formattedPhone,
        orderId,
      })

      return { sid: result.sid, status: result.status }
    } catch (error) {
      lastError = error
      const isLastAttempt = attempt === maxRetries

      logger.warn('[whatsapp] Send attempt failed', {
        attempt: attempt + 1,
        maxRetries: maxRetries + 1,
        isLastAttempt,
        error: error instanceof Error ? error.message : String(error),
      })

      if (isLastAttempt) break

      // Exponential backoff: 1s, 2s, 4s...
      await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)))
    }
  }

  // Bütün cəhdlər uğursuz — DB-yə FAILED yaz
  if (logToDb) {
    try {
      await db.insert(whatsappMessages).values({
        phone: formattedPhone,
        direction: 'OUTBOUND',
        messageType: 'text',
        content: message,
        status: 'FAILED',
        orderId: orderId ?? null,
      })
    } catch {
      // ignore
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('[whatsapp] Göndərmə uğursuz oldu')
}

// ─── Biznes-odaklı mesaj şablonları ────────────────────────────────────────

/**
 * Sifariş təsdiqi — müştəriyə sifariş qəbul edildiyini bildirir.
 * Biznes dəyəri: müştəri məlumatlı olur → dəstək zəngləri azalır.
 */
export async function sendOrderWhatsApp(order: {
  orderNumber: string
  customerPhone: string
  customerName?: string
  total: string
  itemCount?: number
  id: string
  trackingUrl?: string
}): Promise<void> {
  const lines = [
    '🌿 *Yaylaq — Yaylaq*',
    '',
    '✅ Sifarişiniz qəbul edildi!',
    '',
    `📦 Sifariş: *${order.orderNumber}*`,
    order.customerName ? `👤 Müştəri: ${order.customerName}` : null,
    order.itemCount ? `🛒 Məhsul sayı: ${order.itemCount}` : null,
    `💰 Cəmi: *${order.total} AZN*`,
    '',
    '⏱ Tezliklə operatorumuz sizinlə əlaqə saxlayacaq.',
    '',
    order.trackingUrl ? `🔗 İzlə: ${order.trackingUrl}` : null,
    '',
    'Təşəkkür edirik! 🙏',
  ].filter(Boolean) as string[]

  await sendWhatsAppMessage({
    to: order.customerPhone,
    message: lines.join('\n'),
    orderId: order.id,
  })
}

/**
 * Çatdırılma statusu yenilənməsi.
 * Biznes dəyəri: müştəri "haradadır?" soruşmur → dəstək yükü azalır.
 */
export async function sendDeliveryUpdateWhatsApp(params: {
  phone: string
  orderNumber: string
  status: string
  orderId: string
  courierName?: string
  courierPhone?: string
  trackingUrl?: string
}): Promise<void> {
  const statusEmojis: Record<string, string> = {
    CONFIRMED: '✅',
    PREPARING: '👨‍🍳',
    READY: '📦',
    OUT_FOR_DELIVERY: '🚚',
    DELIVERED: '🎉',
    CANCELLED: '❌',
  }

  const statusTexts: Record<string, string> = {
    CONFIRMED: 'təsdiqləndi',
    PREPARING: 'hazırlanır',
    READY: 'hazırdır',
    OUT_FOR_DELIVERY: 'yoldadır',
    DELIVERED: 'çatdırıldı',
    CANCELLED: 'ləğv edildi',
  }

  const emoji = statusEmojis[params.status] || '📦'
  const statusText = statusTexts[params.status] || params.status

  const lines = [
    `${emoji} *Sifariş statusu yeniləndi*`,
    '',
    `📦 Sifariş: *${params.orderNumber}*`,
    `📍 Status: *${statusText}*`,
    params.courierName ? `🚚 Kuryer: ${params.courierName}` : null,
    params.courierPhone ? `📞 Əlaqə: ${params.courierPhone}` : null,
    params.trackingUrl ? `🔗 İzlə: ${params.trackingUrl}` : null,
    '',
    '🌿 Yaylaq — Yaylaq',
  ].filter(Boolean) as string[]

  await sendWhatsAppMessage({
    to: params.phone,
    message: lines.join('\n'),
    orderId: params.orderId,
  })
}

/**
 * Adminlərə yeni sifariş bildirişi.
 * Biznes dəyəri: admin sifarişi dərhal görür → emal vaxtı azalır.
 */
export async function sendNewOrderAlertToAdmin(params: {
  adminPhone: string
  orderNumber: string
  customerName: string
  total: string
  itemCount: number
  orderId: string
  adminUrl?: string
}): Promise<void> {
  const lines = [
    '🔔 *YENİ SİFARİŞ*',
    '',
    `📦 #${params.orderNumber}`,
    `👤 ${params.customerName}`,
    `🛒 ${params.itemCount} məhsul`,
    `💰 *${params.total} AZN*`,
    '',
    params.adminUrl ? `🔗 Panel: ${params.adminUrl}` : null,
  ].filter(Boolean) as string[]

  await sendWhatsAppMessage({
    to: params.adminPhone,
    message: lines.join('\n'),
    orderId: params.orderId,
  })
}