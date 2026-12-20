'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';
import { RefreshCw, Wrench } from 'lucide-react';

export function MaintenanceScreen({ message }: { message?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [router]);

  return (
    <main className="grid min-h-dvh place-items-center bg-ui-tint p-4 text-center">
      <section aria-labelledby="maintenance-title" className="ui-panel grid w-full max-w-lg justify-items-center gap-4 p-6 sm:p-10">
        <Wrench aria-hidden="true" className="size-6 text-ui-muted" />
        <h1 id="maintenance-title" className="ui-section-title text-ui-ink">Texniki baxış</h1>
        <p className="ui-section-intro">
          {(typeof message === 'string' && message.trim()) || 'Mağaza müvəqqəti olaraq bağlıdır. Bir az sonra yenidən cəhd edin.'}
        </p>
        <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
          className="inline-flex min-h-11 items-center gap-2 rounded-ui-sm bg-ui-brand px-4 text-sm font-semibold text-ui-on-brand disabled:opacity-60">
          <RefreshCw size={16} aria-hidden="true" /> {pending ? 'Yoxlanılır…' : 'Yenidən yoxla'}
        </button>
      </section>
    </main>
  );
}
