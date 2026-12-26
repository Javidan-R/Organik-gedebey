import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

export interface NavigationCounts {
  pendingOrders: number;
  lowStockProducts: number;
  unreadMessages: number;
  activeChatSessions: number;
  activeUsers: number;
}

const EMPTY_COUNTS: NavigationCounts = {
  pendingOrders: 0, lowStockProducts: 0, unreadMessages: 0,
  activeChatSessions: 0, activeUsers: 0,
};

export function useNavigationCounts(): NavigationCounts {
  const { data } = useQuery({
    queryKey: ['admin', 'navigation-counts'],
    queryFn: ({ signal }) => adminFetch<NavigationCounts>('/api/admin/navigation-counts', { signal }),
    staleTime: 90_000,
    refetchInterval: 90_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
  });
  return data ?? EMPTY_COUNTS;
}
