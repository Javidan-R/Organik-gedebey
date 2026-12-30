'use client';

import Link from 'next/link';
import { ArrowUpRight, MessageCircle, Phone, Globe } from 'lucide-react';
import { InstagramIcon, FacebookIcon, TikTokIcon, TelegramIcon, YouTubeIcon, XIcon } from './SocialFollow';
import { useApp } from '@/lib/store';
import { storefrontContacts } from '@/lib/storefront-contact';
import './storefront-support-bar.css';

export function StorefrontSupportBar() {
  const config = useApp(state => state.storefrontConfig);
  const { phone, links } = storefrontContacts(config);
  const whatsapp = links.find(link => link.label === 'WhatsApp');
  const social = links.filter(link => link.label !== 'WhatsApp');
  const icons = { Instagram: InstagramIcon, Facebook: FacebookIcon, TikTok: TikTokIcon, Telegram: TelegramIcon, YouTube: YouTubeIcon, X: XIcon };
  return (
    <section className="store-support-bar" aria-label="Yaylaq əlaqə və sosial kanalları">
      <div className="store-support-copy">
        <h2>Seçiminizdə kömək edək?</h2>
        <p>Məhsul, sifariş və çatdırılma barədə bizə müraciət edin.</p>
      </div>
      <div className="store-support-actions">
        {whatsapp && <a className="store-support-primary" href={whatsapp.href} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden="true" /> WhatsApp-a yaz <ArrowUpRight size={15} aria-hidden="true" /></a>}
        <Link href="/contact"><Globe size={19} aria-hidden="true" /> Sayt üzərindən dəstək</Link>
        <a href={`tel:${phone}`}><Phone size={19} aria-hidden="true" /> Zəng et</a>
      </div>
      {social.length > 0 && <nav className="store-support-social" aria-label="Bizi izləyin"><div className="store-support-social-title"><strong>Yaylaqı izləyin</strong><p>Yeni məhsullar və mövsümi təkliflər</p></div><div className="store-support-social-grid">{social.map(link => { const Icon = icons[link.label as keyof typeof icons] ?? Globe; return <a key={link.label} data-platform={link.label} href={link.href} target="_blank" rel="noopener noreferrer"><Icon width={21} height={21} aria-hidden="true" /><span>{link.label}</span><ArrowUpRight size={14} aria-hidden="true" /></a>; })}</div></nav>}
    </section>
  );
}
