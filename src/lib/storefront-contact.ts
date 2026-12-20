import { STORE_WHATSAPP_NUMBER, whatsappLink, whatsappPhone } from './whatsapp-link';
import type { StorefrontConfig } from './types';

export const YAYLAQ_PHONE = `+${STORE_WHATSAPP_NUMBER}`;

export function storefrontContacts(config?: Partial<StorefrontConfig>) {
  const phone = whatsappPhone(config?.contactPhone ?? '') ?? YAYLAQ_PHONE;
  const extended = config?.socialLinks ?? {};
  const whatsapp = config?.socialWhatsapp?.trim() || extended.whatsapp?.trim();
  const configuredWhatsApp = whatsapp && /^https:\/\/wa\.me\/\d{8,15}\/?$/.test(whatsapp)
    ? whatsapp : whatsappLink(whatsappPhone(whatsapp ?? '') ?? phone);
  const profiles = [
    { label: 'Instagram', value: config?.socialInstagram || extended.instagram || process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM, domains: ['instagram.com'] },
    { label: 'Facebook', value: config?.socialFacebook || extended.facebook || process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK, domains: ['facebook.com'] },
    { label: 'Telegram', value: config?.socialTelegram || process.env.NEXT_PUBLIC_SOCIAL_TELEGRAM, domains: ['t.me'] },
    { label: 'YouTube', value: config?.socialYoutube || extended.youtube || process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE, domains: ['youtube.com', 'youtu.be'] },
    { label: 'X', value: config?.socialTwitter || extended.twitter || process.env.NEXT_PUBLIC_SOCIAL_TWITTER, domains: ['x.com', 'twitter.com'] },
    { label: 'TikTok', value: extended.tiktok, domains: ['tiktok.com'] },
  ].flatMap(({ label, value, domains }) => {
    try {
      const url = new URL(value ?? '');
      return url.protocol === 'https:' && !url.username && !url.password && url.pathname !== '/'
        && domains.some(domain => url.hostname === domain || url.hostname === `www.${domain}`)
        ? [{ label, href: url.href }] : [];
    } catch { return []; }
  });

  return {
    phone, email: config?.contactEmail?.trim(), address: config?.contactAddress?.trim(),
    links: [{ label: 'WhatsApp', href: configuredWhatsApp }, ...profiles],
  };
}

export function yaylaqBrandText(value: string) {
  return value.replace(/(?:orqanik|organik|organic)[\s_\-]+g[əe]d[əe]b[əe]y|g[əe]d[əe]b[əe]y[\s_\-]+(?:orqanik|organik|organic)/giu, 'Yaylaq');
}
