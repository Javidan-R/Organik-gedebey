// src/hooks/usePickupSlots.ts

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { requestJson, RequestError } from '@/lib/api/client';
import type { PickupSlotWithAvailability } from '@/types/pickup';

const PICKUP_SLOTS_QUERY_KEY = ['pickup-slots'];

interface UsePickupSlotsOptions {
  date?: string | null;
  enabled?: boolean;
  checkout?: boolean;
}

/**
 * Pickup slotlarını çəkmək üçün React Query hook-u
 */
export function usePickupSlots({ date, enabled = true, checkout = false }: UsePickupSlotsOptions = {}) {
  const queryClient = useQueryClient();

  const queryKey = [...PICKUP_SLOTS_QUERY_KEY, date, checkout];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      if (!date) return { slots: [], date: null };

      const params = new URLSearchParams();
      params.set('date', date);
      if (checkout) params.set('checkout', '1');

      return requestJson<{
        slots: (PickupSlotWithAvailability & { availableFrom?: string })[];
        hours?: { startTime: string; endTime: string } | null;
        date: string;
      }>(`/api/pickup-slots?${params.toString()}`, { signal, cache: 'no-store' });
    },
    staleTime: 1000 * 30, // 30 saniyə
    gcTime: 1000 * 60 * 5, // 5 dəqiqə
    enabled: !!date && enabled,
    retry: (attempt, error) => attempt < 1 && !(error instanceof RequestError && error.status < 500),
    retryDelay: 1000,
  });

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: PICKUP_SLOTS_QUERY_KEY });
  }, [queryClient]);

  return {
    slots: data?.slots || [],
    date: data?.date || null,
    hours: data && 'hours' in data ? data.hours : null,
    isLoading,
    error: error instanceof Error ? error : error ? new Error('Götürmə vaxtları yüklənmədi') : null,
    refetch,
    invalidate,
  };
}

/**
 * Müəyyən bir slotun doluluq dərəcəsini qaytarır (0-100)
 */
export function getSlotOccupancy(slot: PickupSlotWithAvailability): number {
  if (slot.capacity <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((slot.booked / slot.capacity) * 100)));
}

/**
 * Slotun boş olub-olmadığını qaytarır
 */
export function isSlotAvailable(slot: PickupSlotWithAvailability): boolean {
  return slot.status === 'AVAILABLE' && slot.booked < slot.capacity && !slot.isHoliday && !slot.isLunchBreak;
}

/**
 * Slotun dolu olub-olmadığını qaytarır
 */
export function isSlotFull(slot: PickupSlotWithAvailability): boolean {
  return slot.status === 'FULL' || slot.booked >= slot.capacity;
}

/**
 * Slotun bağlı olub-olmadığını qaytarır
 */
export function isSlotClosed(slot: PickupSlotWithAvailability): boolean {
  return slot.status === 'CLOSED';
}

/**
 * Slotun seçilə bilən olub-olmadığını qaytarır
 */
export function isSlotSelectable(slot: PickupSlotWithAvailability): boolean {
  return isSlotAvailable(slot);
}