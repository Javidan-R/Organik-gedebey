// src/lib/pusher/client.ts
'use client';

import Pusher from 'pusher-js';
import type { Notification } from '@/types/notification';
import { logger } from '@/lib/logger';
import { pusherErrorCode, pusherPublicConfig } from './config';

const config = pusherPublicConfig(process.env.NEXT_PUBLIC_PUSHER_KEY, process.env.NEXT_PUBLIC_PUSHER_CLUSTER);
const subscribers = new Map<string, number>();
let pusherClient: Pusher | null = null;
let rejected = false;
let warned = false;

export function getPusherClient(): Pusher | null {
  if (!config || rejected) return null;

  if (!pusherClient) {
    const client = new Pusher(config.key, {
      cluster: config.cluster,
      channelAuthorization: { endpoint: '/api/pusher/auth', transport: 'ajax' },
      forceTLS: true,
    });
    pusherClient = client;

    logger.info('Pusher client initialized');

    pusherClient.connection.bind('connected', () => {
      warned = false;
      logger.info('[Pusher] Connected');
    });

    pusherClient.connection.bind('disconnected', () => {
      logger.info('[Pusher] Disconnected');
    });

    pusherClient.connection.bind('error', (err: unknown) => {
      const code = pusherErrorCode(err);
      if (code !== undefined && code >= 4000 && code < 4100) {
        rejected = true;
        client.disconnect();
      }
      if (!warned) {
        warned = true;
        logger.warn('[Pusher] Canlı bağlantı əlçatan deyil', { code });
      }
    });
  }

  return pusherClient;
}

export function subscribeToNotifications(
  userId: string,
  callback: (notification: Notification) => void
) {
  const client = getPusherClient();
  if (!client) return () => {};

  const channelName = `private-user-${userId}`;
  const channel = client.subscribe(channelName);
  channel.bind('new-notification', callback);
  subscribers.set(channelName, (subscribers.get(channelName) ?? 0) + 1);
  let active = true;

  return () => {
    if (!active) return;
    active = false;
    channel.unbind('new-notification', callback);
    if (client !== pusherClient) return;
    const remaining = (subscribers.get(channelName) ?? 1) - 1;
    if (remaining > 0) subscribers.set(channelName, remaining);
    else {
      subscribers.delete(channelName);
      client.unsubscribe(channelName);
    }
  };
}

export function cleanupPusherClient() {
  if (pusherClient) {
    pusherClient.disconnect();
    pusherClient = null;
    subscribers.clear();
  }
}