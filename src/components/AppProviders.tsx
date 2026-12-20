'use client';
import { Providers } from '@/app/providers';
import { StorefrontDataSync } from '@/components/StorefrontDataSync';
import { SessionSync } from '@/components/auth/SessionSync';
import { StoreHydration } from '@/components/Hydrations';
import { NotificationListener } from '@/components/NotificationListener';
import { Toaster } from 'react-hot-toast';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <StoreHydration />
      <SessionSync />
      <StorefrontDataSync />
      {/* Real-time bildirişlər + qlobal toast — hər səhifədə işləyir.
          Səhifə-səviyyəli <Toaster> mount-ları silinib, tək instance kifayətdir. */}
      <NotificationListener />
      <Toaster position="top-center" />
      {children}
    </Providers>
  );
}
