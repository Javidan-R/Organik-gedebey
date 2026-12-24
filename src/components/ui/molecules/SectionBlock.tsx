'use client';

import Link from 'next/link';
import { SectionTitle } from '@/components/atoms/section-title';
import { CheckCircle2, Share2, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function SectionBlock({ id, title, subtitle, href, badge, children }: {
  id: string;
  title: string;
  subtitle?: string;
  href?: string;
  badge?: string;
  children: ReactNode;
}) {
  const [shared, setShared] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function share() {
    const url = new URL(window.location.href);
    url.hash = id;
    try {
      if (navigator.share) await navigator.share({ title, url: url.href });
      else if (navigator.clipboard) await navigator.clipboard.writeText(url.href);
      else return;
      setShared(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShared(false), 2000);
    } catch {
      // Cancellation leaves the existing share button available.
    }
  }

  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="sb ui-section-stack ui-defer-paint scroll-mt-28">
      <header className="sb-head">
        <div className="sb-titles">
          <p className="sb-kicker">
            <span className="sb-kicker-line" aria-hidden="true" />
            {badge ?? 'Yaylaq'}
          </p>
          <SectionTitle id={`${id}-heading`} className="sb-title">{title}</SectionTitle>
          {subtitle && <p className="sb-sub">{subtitle}</p>}
        </div>
        <div className="sb-actions">
          <button type="button" onClick={() => void share()} className="sb-icon"
            aria-label={shared ? 'Bölmə paylaşıldı' : 'Bölməni paylaş'}>
            {shared ? <CheckCircle2 size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
          </button>
          {href && (
            <Link href={href} className="sb-more">
              Hamısı <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>
      <div className="sb-rule" aria-hidden="true" />
      <div className="sb-body">{children}</div>
    </section>
  );
}
