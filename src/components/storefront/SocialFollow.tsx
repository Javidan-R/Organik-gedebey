'use client';

import { useMemo, type ReactElement, type SVGProps } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useApp } from '@/lib/store';
import { storefrontContacts } from '@/lib/storefront-contact';

type SocialId = 'instagram' | 'tiktok' | 'facebook' | 'youtube' | 'telegram' | 'x';

type IconProps = SVGProps<SVGSVGElement>;

/* Sadə, tanınan brend qlifləri — lucide-də brand ikonları yoxdur */
export const InstagramIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
    <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);
export const TikTokIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
    <path d="M16.6 3c.4 2.2 1.8 3.6 4.1 3.8v3c-1.6 0-3-.5-4.1-1.3v6.6c0 3.9-2.9 6.4-6.5 6.4-3.4 0-6.1-2.5-6.1-5.9 0-3.5 2.8-6 6.3-5.9v3.1c-1.8-.2-3.2 1-3.2 2.8 0 1.7 1.3 2.9 3 2.9 1.9 0 3.2-1.4 3.2-3.6V3h3.3z" />
  </svg>
);
export const FacebookIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
    <path d="M13.5 21v-8h2.7l.4-3.2h-3.1V7.7c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.5H7.4V13h2.7v8h3.4z" />
  </svg>
);
export const YouTubeIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
    <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15.2V8.8l5.2 3.2-5.2 3.2z" />
  </svg>
);
export const TelegramIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
    <path d="M21.9 4.6 2.9 11.9c-.8.3-.8 1.4.1 1.7l4.7 1.5 1.8 5.6c.3.8 1.2 1 1.7.4l2.5-2.5 4.9 3.6c.7.5 1.7.1 1.9-.7l3-14.1c.2-.9-.7-1.6-1.6-1.2zM8.6 14.1l9.7-8.1c.3-.2.5.2.3.4l-8.1 7.3-.3 3-1.6-2.6z" />
  </svg>
);
export const XIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
    <path d="M17.5 3h3.1l-6.8 7.8L21.8 21h-6.3l-4.9-6.4L5 21H1.9l7.3-8.3L1.7 3h6.4l4.4 5.9L17.5 3zm-1.1 16.1h1.7L7.1 4.8H5.3l11.1 14.3z" />
  </svg>
);

const PLATFORM_META: Record<SocialId, { label: string; Icon: (p: IconProps) => ReactElement; className: string }> = {
  instagram: { label: 'Instagram', Icon: InstagramIcon, className: 'sf-social-instagram' },
  tiktok: { label: 'TikTok', Icon: TikTokIcon, className: 'sf-social-tiktok' },
  facebook: { label: 'Facebook', Icon: FacebookIcon, className: 'sf-social-facebook' },
  youtube: { label: 'YouTube', Icon: YouTubeIcon, className: 'sf-social-youtube' },
  telegram: { label: 'Telegram', Icon: TelegramIcon, className: 'sf-social-telegram' },
  x: { label: 'X', Icon: XIcon, className: 'sf-social-x' },
};

function platformId(label: string): SocialId | null {
  const map: Record<string, SocialId> = {
    Instagram: 'instagram', TikTok: 'tiktok', Facebook: 'facebook',
    YouTube: 'youtube', Telegram: 'telegram', X: 'x',
  };
  return map[label] ?? null;
}

/**
 * SocialFollow — "Bizi izləyin" zolağı.
 * Admin ayarlarındakı social linklərdən real profilləri çəkir;
 * platform ikonları + brend rəngləri + hover animasiyası.
 * Heç bir profil quraşdırılmayıbsa render olunmur.
 */
export function SocialFollow({ compact = false }: { compact?: boolean }) {
  const config = useApp(state => state.storefrontConfig);
  const contacts = useMemo(() => storefrontContacts(config), [config]);

  const profiles = contacts.links
    .filter(link => link.label !== 'WhatsApp')
    .map(link => ({ ...link, id: platformId(link.label) }))
    .filter((link): link is typeof link & { id: SocialId } => link.id !== null);

  if (!profiles.length) return null;

  return (
    <section className={`sf-social${compact ? ' sf-social-compact' : ''}`} aria-label="Sosial şəbəkələrimiz">
      <div className="sf-social-inner">
        <div className="sf-social-copy">
          <p className="sf-social-eyebrow">SOSİAL ŞƏBƏKƏLƏRDƏ</p>
          <h2 className="sf-social-title">Kənddən süfrənizə — hər gün bir hekayə</h2>
          <p className="sf-social-text">
            Yeni məhsullar, məişət anları və endirimlərdən ilk siz xəbərdar olun.
          </p>
        </div>
        <div className="sf-social-chips">
          {profiles.map(({ id, label, href }) => {
            const { Icon, className } = PLATFORM_META[id];
            return (
              <a
                key={id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`sf-social-chip ${className}`}
                aria-label={`${label} profilimizə keçin`}
              >
                <Icon width={17} height={17} aria-hidden="true" />
                <span>{label}</span>
                <ArrowUpRight size={13} className="sf-social-arrow" aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
