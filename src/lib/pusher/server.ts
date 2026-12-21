// lib/pusher/server.ts
import Pusher from 'pusher'
import { logger } from '../logger'

// ─── Lazy singleton ──────────────────────────────────────────────────────
// Əvvəl `new Pusher()` module import zamanı boş credential-lərlə yaradılırdı —
// env var-lar yoxdursa import özü partlaya bilərdi. İndi ilk istifadə anında
// yaradılır və hər funksiya env yoxlamasından keçir.
let pusherInstance: Pusher | null = null
let warned = false

export function getServerPusher(): Pusher | null {
  const appId = process.env.PUSHER_APP_ID
  const key = process.env.PUSHER_KEY
  const secret = process.env.PUSHER_SECRET
  const cluster = process.env.PUSHER_CLUSTER
  if (!appId || !key || !secret || !cluster) {
    if (!warned) {
      warned = true
      logger.error('[Pusher] Missing required environment variables: PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER — realtime deaktivdir')
    }
    return null
  }
  if (!pusherInstance) {
    pusherInstance = new Pusher({ appId, key, secret, cluster, useTLS: true })
  }
  return pusherInstance
}

async function trigger(channel: string, event: string, data: unknown): Promise<boolean> {
  const client = getServerPusher()
  if (!client) return false
  try {
    await client.trigger(channel, event, data as object)
    return true
  } catch (error) {
    logger.error(`[Pusher] Failed to trigger "${event}" on ${channel}:`, error)
    return false
  }
}

/**
 * Send real-time notification to user
 */
export async function sendRealtimeNotification(
  userId: string,
  notification: {
    type: string
    title: string
    message: string
    refId?: string
    refType?: string
    data?: Record<string, unknown>
  }
) {
  const sent = await trigger(`private-user-${userId}`, 'new-notification', notification)
  if (sent) logger.info(`[Pusher] Notification sent to user ${userId}`)
  // Don't throw - notification is still saved in DB
}

/**
 * Broadcast order update to all admins
 */
export async function broadcastOrderUpdate(order: unknown) {
  await trigger('admin-orders', 'order-updated', order)
}

/**
 * Broadcast to all admins
 */
export async function broadcastToAdmins(
  event: string,
  data: unknown
) {
  await trigger('admin-channel', event, data)
}

/**
 * Broadcast new WhatsApp message to all admins
 */
export async function broadcastWhatsAppMessage(message: unknown) {
  await trigger('private-admin-whatsapp', 'new-message', message)
}

/**
 * Broadcast WhatsApp conversation update
 */
export async function broadcastWhatsAppConversation(phone: string, data: Record<string, unknown>) {
  await trigger('private-admin-whatsapp', 'conversation-updated', { phone, ...data })
}
