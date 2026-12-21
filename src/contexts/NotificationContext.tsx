// src/contexts/NotificationContext.tsx

'use client';

import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import type { Notification } from '@/types/notification';
import { subscribeToNotifications } from '@/lib/pusher/client';

interface NotificationContextValue {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  markAllAsRead: () => Promise<void>;
  dismiss: (id: string) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  refetch: () => void;
  observeList: () => () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

async function fetchNotifications(limit: number, signal: AbortSignal): Promise<Notification[]> {
  const res = await fetch(`/api/notifications?limit=${limit}`, {
    credentials: 'include',
    signal,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch notifications: ${res.status}`);
  }
  const data = await res.json();
  return data.notifications as Notification[];
}

async function fetchUnreadCount(): Promise<number> {
  const res = await fetch('/api/notifications/unread-count', {
    credentials: 'include',
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch unread count: ${res.status}`);
  }
  const data = await res.json();
  return data.count as number;
}

async function markAllAsReadApi(): Promise<{ success: boolean; count: number }> {
  const res = await fetch('/api/notifications/mark-all-read', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to mark all as read: ${res.status}`);
  }
  return res.json();
}

async function dismissApi(id: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/notifications/${id}/dismiss`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`Failed to dismiss notification: ${res.status}`);
  }
  return res.json();
}

async function markAsReadApi(id: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/notifications/${id}/read`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to mark as read: ${res.status}`);
  }
  return res.json();
}

export function NotificationProvider({ children, userId }: { children: React.ReactNode; userId: string }) {
  const queryClient = useQueryClient();
  const [listObservers, setListObservers] = useState(0);
  const observeList = useCallback(() => {
    setListObservers(count => count + 1);
    return () => setListObservers(count => Math.max(0, count - 1));
  }, []);
  const notificationsKey = useMemo(() => ['admin', 'notifications', userId, 'list'] as const, [userId]);
  const unreadCountKey = useMemo(() => ['admin', 'notifications', userId, 'unread'] as const, [userId]);

  const {
    data: notifications = [],
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: notificationsKey,
    queryFn: ({ signal }) => fetchNotifications(50, signal),
    enabled: listObservers > 0,
    staleTime: 60_000,
    gcTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    refetchInterval: 90_000,
    refetchIntervalInBackground: false,
    refetchOnMount: true,
    retry: false,
  });

  const { data: unreadCount = 0 } = useQuery({
    queryKey: unreadCountKey,
    queryFn: fetchUnreadCount,
    staleTime: 1000 * 15,
    gcTime: 1000 * 60 * 2,
    refetchOnWindowFocus: true,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnMount: true,
    retry: false,
  });

  useEffect(() => subscribeToNotifications(userId, (notification: Notification) => {
    const current = queryClient.getQueryData<Notification[]>(notificationsKey);
    if (current?.some(entry => entry.id === notification.id)) return;
    if (current) queryClient.setQueryData(notificationsKey, [notification, ...current].slice(0, 50));
    if (!notification.isRead) queryClient.setQueryData<number>(unreadCountKey, (value = 0) => value + 1);
  }), [userId, queryClient, notificationsKey, unreadCountKey]);

  const markAllMutation = useMutation({
    mutationFn: markAllAsReadApi,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationsKey });
      await queryClient.cancelQueries({ queryKey: unreadCountKey });

      const previousNotifications = queryClient.getQueryData<Notification[]>(notificationsKey);
      const previousCount = queryClient.getQueryData<number>(unreadCountKey);

      if (previousNotifications) {
        queryClient.setQueryData(
          notificationsKey,
          previousNotifications.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
        );
      }
      queryClient.setQueryData(unreadCountKey, 0);

      return { previousNotifications, previousCount };
    },
    onError: (err, _variables, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(notificationsKey, context.previousNotifications);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(unreadCountKey, context.previousCount);
      }
      console.error('[NotificationContext] Mark all read error:', err);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKey });
      queryClient.invalidateQueries({ queryKey: unreadCountKey });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) => dismissApi(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: notificationsKey });
      await queryClient.cancelQueries({ queryKey: unreadCountKey });

      const previousNotifications = queryClient.getQueryData<Notification[]>(notificationsKey);
      const previousCount = queryClient.getQueryData<number>(unreadCountKey);

      if (previousNotifications) {
        const removed = previousNotifications.find((n) => n.id === id);
        queryClient.setQueryData(
          notificationsKey,
          previousNotifications.filter((n) => n.id !== id)
        );
        if (removed && !removed.isRead) {
          queryClient.setQueryData(unreadCountKey, Math.max(0, (previousCount || 0) - 1));
        }
      }

      return { previousNotifications, previousCount };
    },
    onError: (err, _id, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(notificationsKey, context.previousNotifications);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(unreadCountKey, context.previousCount);
      }
      console.error('[NotificationContext] Dismiss error:', err);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKey });
      queryClient.invalidateQueries({ queryKey: unreadCountKey });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markAsReadApi(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: notificationsKey });
      await queryClient.cancelQueries({ queryKey: unreadCountKey });

      const previousNotifications = queryClient.getQueryData<Notification[]>(notificationsKey);
      const previousCount = queryClient.getQueryData<number>(unreadCountKey);

      if (previousNotifications) {
        const updated = previousNotifications.map((n) =>
          n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n
        );
        queryClient.setQueryData(notificationsKey, updated);

        const newCount = updated.filter((n) => !n.isRead).length;
        queryClient.setQueryData(unreadCountKey, newCount);
      }

      return { previousNotifications, previousCount };
    },
    onError: (err, _id, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(notificationsKey, context.previousNotifications);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(unreadCountKey, context.previousCount);
      }
      console.error('[NotificationContext] Mark read error:', err);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKey });
      queryClient.invalidateQueries({ queryKey: unreadCountKey });
    },
  });

  const value: NotificationContextValue = {
    notifications,
    unreadCount,
    isLoading: isPending,
    observeList,
    isError: isError || !!error,
    error: error || null,
    markAllAsRead: useCallback(async () => {
      await markAllMutation.mutateAsync();
    }, [markAllMutation]),
    dismiss: useCallback(async (id: string) => {
      await dismissMutation.mutateAsync(id);
    }, [dismissMutation]),
    markAsRead: useCallback(async (id: string) => {
      await markReadMutation.mutateAsync(id);
    }, [markReadMutation]),
    refetch: useCallback(() => {
      refetch();
      queryClient.invalidateQueries({ queryKey: unreadCountKey });
    }, [refetch, queryClient, unreadCountKey]),
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(loadList = false) {
  const context = useContext(NotificationContext);
  const observeList = context?.observeList;
  useEffect(() => loadList ? observeList?.() : undefined, [loadList, observeList]);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
}