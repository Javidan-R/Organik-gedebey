'use client';

// OfflineBanner — internet kəsildikdə/storefront API-ləri
// ardıcıl uğursuz olduqda istifadəçiyə aydın bildiriş + retry.
import { useEffect, useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { installApiResultEvents, type ApiResultDetail } from '@/lib/client-api-events';

/**
 * İki siqnalı birləşdirir:
 *  1. navigator.onLine / online-offline event-lər (ani)
 *  2. Son 30s-də 3+ uğursuz fetch (API/DB problemi)
 */
export function OfflineBanner() {
  const queryClient = useQueryClient();
  const [offline, setOffline] = useState(false);
  const [apiFailing, setApiFailing] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const update = () => {
      const nowOffline = !navigator.onLine;
      setOffline(nowOffline);
      if (!nowOffline) setDismissed(false); // onlayn qayıdanda banner yenidən aktiv
    };
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  /* Uğursuz API sorğularını say — monoton pəncərədə 3+ fail = "servis.problem".
     fetch instrumentasiyası bir dəfə quraşdırılır. */
  useEffect(() => {
    installApiResultEvents();
    let fails: number[] = [];
    const onResponse = (event: Event) => {
      const detail = (event as CustomEvent<ApiResultDetail>).detail;
      if (detail?.ok === false && (detail.status === 0 || detail.status >= 500)) {
        const now = Date.now();
        fails = fails.filter(t => now - t < 30_000);
        fails.push(now);
        if (fails.length >= 3) setApiFailing(true);
      } else if (detail?.ok === true) {
        fails = [];
        setApiFailing(false);
      }
    };
    window.addEventListener('yaylaq:api-result', onResponse);
    return () => window.removeEventListener('yaylaq:api-result', onResponse);
  }, []);

  const show = (offline || apiFailing) && !dismissed;
  if (!show) return null;

  return (
    <div className="sf-offline" role="alert">
      <WifiOff size={16} aria-hidden="true" />
      <span>
        {offline
          ? 'İnternet bağlantısı yoxdur — bağlantı bərpa olunanda məlumatlar yenidən yoxlanacaq.'
          : 'Servisə müvəqqəti qoşulmaq mümkün deyil — az sonra yenidən yoxlayın.'}
      </span>
      <button
        type="button"
        className="sf-offline-retry"
        onClick={() => {
          setApiFailing(false);
          setDismissed(false);
          void queryClient.refetchQueries({ type: 'active' });
        }}
      >
        <RefreshCw size={13} aria-hidden="true" /> Yenilə
      </button>
      <button
        type="button"
        className="sf-offline-close"
        aria-label="Xəbərdarlığı bağla"
        onClick={() => setDismissed(true)}
      >
        ✕
      </button>
    </div>
  );
}
