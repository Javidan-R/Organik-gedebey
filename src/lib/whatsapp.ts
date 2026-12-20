// src/lib/whatsapp.ts
// Shared WhatsApp utilities for webhook and inbox

import { logger } from '@/lib/logger'

export async function sendWhatsAppMessage(to: string, message: string, mediaUrl?: string) {
  const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID
  const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN
  const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER
  
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_WHATSAPP_NUMBER) {
    throw new Error('[WhatsApp] Twilio credentials not configured')
  }

  try {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        },
        body: new URLSearchParams({
          From: TWILIO_WHATSAPP_NUMBER.startsWith('whatsapp:') ? TWILIO_WHATSAPP_NUMBER : `whatsapp:${TWILIO_WHATSAPP_NUMBER}`,
          To: `whatsapp:${to}`,
          Body: message,
          ...(mediaUrl && { MediaUrl: mediaUrl }),
        }),
      }
    )

    if (!response.ok) {
      throw new Error(`Twilio API error: ${response.statusText}`)
    }

    const data: { sid?: string; status?: string } = await response.json()
    return { sid: data.sid ?? null, status: data.status === 'sent' ? 'SENT' : data.status === 'delivered' ? 'DELIVERED' : 'QUEUED' }
  } catch (error) {
    logger.error('[WhatsApp] Failed to send message:', { error })
    throw error
  }
}
