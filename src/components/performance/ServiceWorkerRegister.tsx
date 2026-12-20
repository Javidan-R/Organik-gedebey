'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      return;
    }

    const script = new URL('/sw.js', window.location.origin).href;
    const scope = new URL('/', window.location.origin).href;
    void navigator.serviceWorker.getRegistrations().then(registrations =>
      Promise.all(registrations.filter(registration =>
        registration.scope === scope &&
        [registration.active, registration.waiting, registration.installing].some(worker => worker?.scriptURL === script),
      ).map(registration => registration.unregister())),
    ).catch(() => undefined);
  }, []);

  return null;
}
