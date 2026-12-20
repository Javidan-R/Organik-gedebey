// app/api/whatsapp/webhook/route.ts
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { whatsappMessages } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { logger } from "@/lib/logger"
import { sendWhatsAppMessage } from "@/lib/whatsapp"
import { validTwilioSignature } from "@/lib/security/twilio-signature"

export async function POST(request: NextRequest) {
  try {
    if (!process.env.TWILIO_AUTH_TOKEN) return new Response('Webhook is not configured', { status: 503 })
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return new Response('Unsupported media type', { status: 415 })
    if (Number(request.headers.get('content-length') ?? 0) > 65_536) return new Response('Payload too large', { status: 413 })
    const body = await request.text()
    if (new TextEncoder().encode(body).length > 65_536) return new Response('Payload too large', { status: 413 })
    const params = new URLSearchParams(body)
    if (!validTwilioSignature(request.url, params, request.headers.get('x-twilio-signature'))) {
      return new Response('Invalid signature', { status: 403 })
    }
     
    const from = params.get('From')?.replace('whatsapp:', '')
    const messageBody = params.get('Body')
    const mediaUrl = params.get('MediaUrl0')
    const mediaContentType = params.get('MediaContentType0')
    const messageType = mediaUrl ? (mediaContentType?.startsWith('image/') ? 'image' : 'document') : 'text'
    
    if (!from || !/^\+[0-9]{7,15}$/.test(from)) {
      logger.error('[WhatsApp] Missing phone number')
      return new Response('Missing phone number', { status: 400 })
    }
    
    // Check if this is a duplicate message (idempotency)
    const messageSid = params.get('MessageSid')
    if (!messageSid || !/^SM[a-f0-9]{32}$/i.test(messageSid)) return new Response('Invalid message ID', { status: 400 })
    if (messageSid) {
      const [existing] = await db
        .select()
        .from(whatsappMessages)
        .where(eq(whatsappMessages.messageSid, messageSid))
        .limit(1)
      
      if (existing) {
        // logger.info('[WhatsApp] Duplicate message ignored:', { messageSid })
        return new Response('OK', { status: 200 })
      }
    }
    
    // Store incoming message
    await db.insert(whatsappMessages).values({
      phone: from,
      direction: "INBOUND",
      messageType,
      content: messageBody || undefined,
      mediaUrl: mediaUrl || undefined,
      mediaContentType: mediaContentType || undefined,
      status: "DELIVERED",
      messageSid: messageSid || undefined,
    })
    
    // Auto-respond with welcome message for new users
    const [previousMessages] = await db
      .select()
      .from(whatsappMessages)
      .where(eq(whatsappMessages.phone, from))
      .limit(1)
    
    if (!previousMessages && messageBody) {
      // First message from this user - send welcome
      try {
        const welcomeMessage = `🌿 Salam! Yaylaq-a xoş gəldiniz!

Sizinlə təbii Gədəbəy məhsulları haqqında paylaşmaq üçün buradayıq.

📋 Kömək üçün aşağıdakı əmrlərdən istifadə edə bilərsiniz:
• "məhsullar" - Bütün məhsulları göstər
• "sifariş" - Sifariş etmək üçün kömək
• "əlaqə" - Bizimlə əlaqə saxlamaq
• "ətraflı" - Haqqımızda ətraflı məlumat

✏️ Sadəcə sualınızı yazın və biz cavab verəcəyik!`

        await sendWhatsAppMessage(from, welcomeMessage)
        logger.info('[WhatsApp] Welcome message sent to:', { from })
      } catch (error) {
        logger.error('[WhatsApp] Failed to send welcome message:', { error })
      }
    }
    
    // Simple AI chatbot logic (can be extended with OpenAI integration)
    if (messageBody) {
      const lowerMessage = messageBody.toLowerCase().trim()
      let response: string | null = null
      
      // Command-based responses
      if (lowerMessage.includes('məhsul') || lowerMessage.includes('ətraflı')) {
        response = `📦 Ən yeni məhsullarımız üçün saytımızı ziyarət edin:
🌐 https://yaylaq.az

Əsas kateqoriyalar:
🍎 Meyvələr
🥬 Tərəvəzlər
🥛 Süd məhsulları
🍯 Bal və digər`
      } else if (lowerMessage.includes('sifariş') || lowerMessage.includes('əlave')) {
        response = `🛒 Sifariş etmək üçün:

1. Saytımızı ziyarət edin: https://yaylaq.az
2. İstədiyiniz məhsulları səbətə əlavə edin
3. Çatdırılma ünvanını daxil edin
4. Sifarişi tamamlayın

📞 və ya bizə zəng edə bilərsiniz: +994 XX XXX XX XX`
      } else if (lowerMessage.includes('əlaqə') || lowerMessage.includes('telefon') || lowerMessage.includes('nömrə')) {
        response = `📞 Bizimlə əlaqə:

📱 Telefon: +994 XX XXX XX XX
📧 Email: info@yaylaq.az
🌐 Sayt: https://yaylaq.az
📍 Ünvan: Gədəbəy rayonu, Azərbaycan

İş saatları: 09:00 - 18:00 (B.e - Şənbə)`
      } else if (lowerMessage.includes('salam') || lowerMessage.includes('sag ol')) {
        response = `😊 Salam! Size necə kömək edə bilərim?

"məhsullar", "sifariş", və ya "əlaqə" yazaraq daha çox məlumat əldə edə bilərsiniz.`
      }
      
      // Send response if applicable
      if (response) {
        try {
          await sendWhatsAppMessage(from, response)
          
          // Store the response in database
          await db.insert(whatsappMessages).values({
            phone: from,
            direction: "OUTBOUND",
            messageType: "text",
            content: response,
            status: "SENT",
          })
          
          logger.info('[WhatsApp] Auto-response sent:', { from, command: lowerMessage })
        } catch (error) {
          logger.error('[WhatsApp] Failed to send auto-response:', { error })
        }
      }
    }
    
    return new Response('OK', { status: 200 })
  } catch (error) {
    logger.error("[WhatsApp] Webhook error:", { error })
    return new Response('Error', { status: 500 })
  }
}

// GET endpoint for webhook verification (Twilio requires this)
export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  const challenge = url.searchParams.get('challenge')
  
  if (challenge) {
    return new Response(challenge, { status: 200 })
  }
  
  return new Response('WhatsApp webhook is active', { status: 200 })
}