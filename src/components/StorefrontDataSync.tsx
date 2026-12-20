'use client';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CATALOG_EVENT, CATALOG_STORAGE_KEY } from '@/lib/catalog-events';

export function StorefrontDataSync() {
  const client = useQueryClient();
  useEffect(() => {
    const invalidate = () => {
      void client.invalidateQueries({ queryKey: ['catalog'] });
      void client.invalidateQueries({ queryKey: ['categories'] });
      void client.invalidateQueries({ queryKey: ['basket-templates'] });
      void client.invalidateQueries({ queryKey: ['baskets', 'public'] });
      void client.invalidateQueries({ queryKey: ['admin', 'products'] });
      void client.invalidateQueries({ queryKey: ['admin-categories'] });
    };
    const storage = (event: StorageEvent) => { if (event.key === CATALOG_STORAGE_KEY) invalidate(); };
    window.addEventListener(CATALOG_EVENT, invalidate);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(CATALOG_EVENT, invalidate);
      window.removeEventListener('storage', storage);
    };
  }, [client]);
  return null;
}
