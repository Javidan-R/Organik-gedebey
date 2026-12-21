'use client';

// Serverdən gələn runtime ayarları: custom CSS/JS + elan banneri + top banner.
import Script from 'next/script';
import Link from 'next/link';
import { useState } from 'react';
import { X } from 'lucide-react';
import type { StorefrontConfig } from '@/lib/types';
import './runtime.css';

type Props = Pick<StorefrontConfig,
  'customCss' | 'customJs' | 'showAnnouncementBanner' | 'announcementText' | 'announcementColor'
  | 'topBannerText' | 'topBannerLink' | 'topBannerEnabled'
>;

export function StorefrontRuntime({ customCss, customJs, showAnnouncementBanner, announcementText, announcementColor, topBannerText, topBannerLink, topBannerEnabled }: Props) {
  const [dismissed, setDismissed] = useState(false);
  const showTop = Boolean(topBannerEnabled && topBannerText);
  const topText = topBannerText || '';
  const topLink = topBannerLink || '';
  const showAnnouncement = Boolean(showAnnouncementBanner && announcementText && !dismissed);
  if (!customCss && !customJs && !showTop && !showAnnouncement) return null;

  const inner = (
    <>
      {showTop && (
        <div className="storefront-topbar" role="region" aria-label="Elan">
          {topLink ? <Link href={topLink}>{topText}</Link> : <span>{topText}</span>}
        </div>
      )}
      {showAnnouncement && (
        <div
          className="storefront-announcement"
          role="region"
          aria-label="Elan banneri"
          style={announcementColor ? { background: announcementColor } : undefined}
        >
          <span>{announcementText}</span>
          <button type="button" onClick={() => setDismissed(true)} aria-label="Elanı bağla">
            <X size={14} />
          </button>
        </div>
      )}
      {customCss ? <style id="storefront-custom-css" dangerouslySetInnerHTML={{ __html: customCss }} /> : null}
      {customJs ? <Script id="storefront-custom-js" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: customJs }} /> : null}
    </>
  );
  return inner;
}
