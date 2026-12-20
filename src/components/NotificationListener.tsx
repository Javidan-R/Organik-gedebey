'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/lib/auth-store';
import toast from 'react-hot-toast';

export function NotificationListener() {
  const userId = useAuthStore(state => state.user?.id);

  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;

    void import('@/lib/pusher/client').then(({ subscribeToNotifications }) => {
      if (disposed) return;
      unsubscribe = subscribeToNotifications(userId, notification => {
        toast.success(notification.title, { duration: 3000, position: 'top-right' });
      });
    }).catch(() => {
      // The inbox remains available when the realtime client cannot load.
    });

    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, [userId]);

  return null;
}
