'use client';

// Storefront widget-ları: Back-to-top, cookie consent, WhatsApp float,
// analitika (GA4/GTM/Pixel) və canlı chat skriptləri.
// Hamısı /admin/settings → storefront ayarlarından idarə olunur.
import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import { ArrowUp, MessageCircle, Phone } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useHydrated } from '@/hooks/useHydrated';
import { useApp } from '@/lib/store';
import { storefrontContacts } from '@/lib/storefront-contact';
import { OfflineBanner } from './OfflineBanner';
import { CommandPalette } from './CommandPalette';
import './widgets.css';

const COOKIE_KEY = 'yaylaq-cookie-consent';

function useScrolled(threshold: number) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold]);
  return scrolled;
}

function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = barRef.current;
      if (!el) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      el.style.transform = `scaleX(${pct / 100})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div className="sf-progress" aria-hidden="true">
      <div ref={barRef} className="sf-progress-bar" />
    </div>
  );
}

function BackToTop() {
  const config = useApp(state => state.storefrontConfig.backToTop);
  const enabled = config?.enabled !== false;
  const threshold = config?.showAfter ?? 300;
  const scrolled = useScrolled(enabled ? threshold : Number.MAX_SAFE_INTEGER);
  if (!enabled || !scrolled) return null;
  return (
    <button
      type="button"
      className="sf-widget sf-back-to-top"
      aria-label="Yuxarı qayıt"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <ArrowUp size={18} aria-hidden="true" />
    </button>
  );
}

function CookieConsent() {
  const config = useApp(state => state.storefrontConfig.cookieConsent);
  const enabled = config?.enabled !== false;
  const ready = useHydrated();
  const [consent, setConsent] = useLocalStorage(COOKIE_KEY, '');
  // Older clients saved the literal string `accepted` without JSON encoding.
  let previouslyAccepted = false;
  if (ready) {
    try { previouslyAccepted = localStorage.getItem(COOKIE_KEY) === 'accepted'; } catch { /* Storage is optional. */ }
  }
  if (!enabled || !ready || consent === 'accepted' || previouslyAccepted) return null;
  const accept = () => setConsent('accepted');
  return (
    <div className="sf-widget sf-cookie" role="dialog" aria-label="Çərəz razılığı">
      <p>
        {config?.message || 'Sayt təcrübənizi yaxşılaşdırmaq üçün çərəzlərdən istifadə edirik.'}
        {config?.policyLink && (
          <>
            {' '}<Link href={config.policyLink} className="sf-cookie-link">Ətraflı</Link>
          </>
        )}
      </p>
      <button type="button" className="sf-cookie-accept" onClick={accept}>Qəbul et</button>
    </div>
  );
}

function WhatsappFloat() {
  const config = useApp(state => state.storefrontConfig);
  const pathname = usePathname();
  const enabled = config.enableWhatsappButton !== false;
  const { links } = storefrontContacts(config);
  const whatsapp = links.find(link => link.label === 'WhatsApp')?.href;
  const phone = storefrontContacts(config).phone;
  const tel = phone ? `tel:${phone.replace(/[^+\d]/g, '')}` : null;
  if (!enabled || !whatsapp) return null;
  /* Səhifə sonunda sabit paneli olan routes-da (cart, fresh-today)
     düymə panelin ÜSTÜNƏ çıxır — kontenti örtmür. */
  const lift = pathname === '/cart' || pathname === '/fresh-today' ? ' sf-widget-lift' : '';
  return (
    <div className={`sf-widget sf-contact-pill${lift}`} role="group" aria-label="Sürətli əlaqə">
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp ilə yazın" className="sf-contact-wa">
        <MessageCircle size={17} aria-hidden="true" />
        <span>Yazın</span>
      </a>
      {tel && (
        <>
          <span className="sf-contact-divider" aria-hidden="true" />
          <a href={tel} aria-label="Zəng et" className="sf-contact-call">
            <Phone size={15} aria-hidden="true" />
            <span>Zəng</span>
          </a>
        </>
      )}
    </div>
  );
}

function AnalyticsScripts() {
  const config = useApp(state => state.storefrontConfig);
  const gaId = config.googleAnalyticsId?.trim();
  const gtmId = (config.gtmId || config.googleTagManagerId || '').trim();
  const pixelId = config.facebookPixelId?.trim();
  const custom = config.customAnalyticsCode?.trim();
  const chat = config.liveChatScript?.trim();
  const chatInjected = useRef(false);

  useEffect(() => {
    if (!chat || chatInjected.current) return;
    try {
      const container = document.createElement('div');
      container.innerHTML = chat;
      const scripts = container.querySelectorAll('script');
      scripts.forEach(oldScript => {
        const script = document.createElement('script');
        Array.from(oldScript.attributes).forEach(attr => script.setAttribute(attr.name, attr.value));
        script.textContent = oldScript.textContent;
        document.body.appendChild(script);
      });
      Array.from(container.children).forEach(node => {
        if (node.tagName !== 'SCRIPT') document.body.appendChild(node);
      });
      chatInjected.current = true;
    } catch { /* invalid chat script — skip */ }
  }, [chat]);

  if (!gaId && !gtmId && !pixelId && !custom && !chat) return null;

  return (
    <>
      {gaId && (
        <>
          <Script id="sf-ga-init" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId.replace(/[^A-Za-z0-9-]/g, '')}');` }} />
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`} strategy="afterInteractive" />
        </>
      )}
      {gtmId && (
        <>
          <Script id="sf-gtm-init" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId.replace(/[^A-Za-z0-9-]/g, '')}');` }} />
          <noscript><iframe src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`} height="0" width="0" style={{ display: 'none', visibility: 'hidden' }} /></noscript>
        </>
      )}
      {pixelId && (
        <Script id="sf-fb-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId.replace(/[^A-Za-z0-9]/g, '')}');fbq('track','PageView');` }} />
      )}
      {custom && <Script id="sf-custom-analytics" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: custom }} />}
    </>
  );
}

export function StorefrontWidgets() {
  return (
    <>
      <ScrollProgress />
      <OfflineBanner />
      <CommandPalette />
      <BackToTop />
      <CookieConsent />
      <WhatsappFloat />
      <AnalyticsScripts />
    </>
  );
}
