'use client';

import { useEffect, useRef, useCallback } from 'react';
import Pusher, { type Channel } from 'pusher-js';

const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || 'eu';

type Connection = {
  client: Pusher;
  channels: Map<string, { channel: Channel; subscribers: number }>;
};

export function usePusher(userId: string | null) {
  const connection = useRef<Connection | null>(null);

  useEffect(() => {
    if (!userId || !pusherKey) return;
    const client = new Pusher(pusherKey, { cluster: pusherCluster, authEndpoint: '/api/pusher/auth', forceTLS: true });
    const channels: Connection['channels'] = new Map();
    connection.current = { client, channels };

    return () => {
      for (const [name, entry] of channels) {
        entry.channel.unbind_all();
        client.unsubscribe(name);
      }
      channels.clear();
      client.disconnect();
      connection.current = null;
    };
  }, [userId]);

  const subscribe = useCallback(<Payload,>(name: string, event: string, callback: (data: Payload) => void) => {
    const active = connection.current;
    if (!active) return () => {};
    const { client, channels } = active;
    const entry = channels.get(name) ?? { channel: client.subscribe(name), subscribers: 0 };
    const listener = (data: Payload) => callback(data);
    entry.channel.bind(event, listener);
    entry.subscribers += 1;
    channels.set(name, entry);

    let subscribed = true;
    return () => {
      if (!subscribed || channels.get(name) !== entry) return;
      subscribed = false;
      entry.channel.unbind(event, listener);
      entry.subscribers -= 1;
      if (entry.subscribers === 0) {
        channels.delete(name);
        client.unsubscribe(name);
      }
    };
  }, []);

  return { subscribe };
}
