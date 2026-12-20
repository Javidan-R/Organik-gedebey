'use client';

import Link from 'next/link';
import { SectionTitle } from '@/components/atoms/section-title';
import { CheckCircle2, Share2, ChevronRight } from 'lucide-react';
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
    <section id={id} aria-labelledby={`${id}-heading`} className="ui-section-stack ui-defer-paint scroll-mt-28">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          {badge && <p className="w-fit rounded-ui-sm bg-ui-tint px-2.5 py-1 text-xs font-semibold text-ui-ink">{badge}</p>}
          <SectionTitle id={`${id}-heading`}>{title}</SectionTitle>
          {subtitle && <p className="ui-section-intro">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void share()} className="ui-icon-button"
            aria-label={shared ? 'Bölmə paylaşıldı' : 'Bölməni paylaş'}>
            {shared ? <CheckCircle2 size={17} aria-hidden="true" /> : <Share2 size={17} aria-hidden="true" />}
          </button>
          {href && <Link href={href} className="inline-flex min-h-11 items-center gap-1 rounded-ui-sm bg-ui-brand px-3 text-xs font-bold text-ui-on-brand">
            Hamısına bax <ChevronRight size={16} aria-hidden="true" />
          </Link>}
        </div>
      </header>
      {children}
    </section>
  );
}
