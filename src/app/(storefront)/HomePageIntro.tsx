'use client';

import { MotionConfig } from '@/lib/motion';
import Link from 'next/link';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { MarketingHeroSlider } from '@/components/ui/organisms/hero/MarketingHeroSlider';
import type { HomeSettings } from '@/lib/public-settings';

export function HomePageIntro({ settings }: { settings: HomeSettings }) {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary fallback={reset => (
        <section className="rounded-2xl bg-emerald-950 p-8 text-amber-50 sm:p-14" aria-label="Yaylaq vitrini">
          <h1 className="text-4xl font-bold">Təbiətin Ən Saf Dadı</h1>
          <p role="status" className="mt-3">Vitrin hazırda açıla bilmədi.</p>
          <div className="mt-5 flex flex-wrap gap-4">
            <Link href="/products" className="underline">Məhsullara bax</Link>
            <button type="button" onClick={reset} className="underline">Vitrini yenilə</button>
          </div>
        </section>
      )}>
        <MarketingHeroSlider settings={settings} />
      </ErrorBoundary>
    </MotionConfig>
  );
}
