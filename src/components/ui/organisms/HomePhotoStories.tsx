'use client';

import Image from '@/components/StorefrontImage';
import type { HomeSettings } from '@/lib/public-settings';
import type { HomeStoryId } from '@/lib/types';
import Link from 'next/link';
import { useBelowBreakpoint } from '@/hooks/useIsMobile';
import { isHomeSectionVisible, resolveHomeSections } from '@/lib/storefront/home-layout';
import { ArrowUpRight, Gift, Mountain, Sun, Wheat } from 'lucide-react';
import './home-photo-stories.css';

const stories = [
  {
    id: 'morning', kicker: 'Səhər süfrəsi', tag: 'Günün başlanğıcı', title: 'Çay dəmlənsin, süfrə açılsın', description: 'Kənd pendirini, balı və səhər süfrənizin digər dadlarını seçin.',
    action: 'Süfrəni qur', href: '#table-planner', photo: '/images/home/yaylaq-breakfast-v2.jpg',
    icon: Sun, span: 'feature' as const,
  },
  {
    id: 'gift', kicker: 'Kənd sovqatı', tag: 'Sevgi payı', title: 'Sovqatı özünüz yığın', description: 'Baldan mürəbbəyədək özünüz seçdiyiniz məhsullarla səbət hazırlayın.',
    action: 'Səbət yarat', href: '/baskets/build', photo: '/images/home/yaylaq-sovqat.jpg',
    icon: Gift, span: 'std' as const,
  },
  {
    id: 'village', kicker: 'Yaylaq hekayəsi', tag: 'Mənşə', title: 'Yaylaq haradan başladı?', description: 'Yaylaqın yaranma hekayəsi və kənd məhsullarını seçərkən nəyə diqqət etdiyimiz.',
    action: 'Hekayəni oxu', href: '/about-us', photo: '/images/home/yaylaq-meadow.jpg',
    icon: Mountain, span: 'std' as const,
  },
] satisfies { id: HomeStoryId; kicker: string; tag: string; title: string; description: string; action: string; href: string; photo: string; icon: typeof Sun; span: 'feature' | 'std' }[];

export function HomePhotoStoryCard({ storyId, settings, hrefOverride, compact = false, preview }: {
  storyId: HomeStoryId;
  settings: HomeSettings;
  hrefOverride?: string;
  compact?: boolean;
  preview?: { name: string; image: string; price: number };
  index?: number;
}) {
  const mobile = useBelowBreakpoint(768);
  const { id, kicker, tag, title, description, action, href, photo, icon: Icon, span } = stories.find(story => story.id === storyId) ?? stories[0];
  const custom = settings.homeStoryCards?.[id];
  const tableVisible = settings.heroTableEnabled !== false && isHomeSectionVisible(resolveHomeSections(settings.homeSectionLayout).find(row => row.id === 'table'), mobile);
  const destination = hrefOverride || (href === '#table-planner' && !tableVisible ? '/baskets#table-planner' : href);
  return (
    <article className="hps-story" data-span={compact ? "std" : span} data-compact={compact || undefined}>
      <Link href={destination} prefetch={false} className="hps-story-link">
        <span className="hps-story-media">
          <Image src={preview?.image || custom?.image || photo} fallback={photo} alt="" fill sizes={span === 'feature' ? '(max-width: 860px) 100vw, 58vw' : '(max-width: 860px) 100vw, 30vw'} style={{ objectPosition: 'center' }} />
          <span className="hps-story-shade" aria-hidden="true" />
        </span>
        <div className="hps-story-body">
          <div className="hps-story-top">
            <span className="hps-story-kicker"><Icon size={13} aria-hidden="true" /> {kicker}</span>
            <span className="hps-story-tag">{tag}</span>
          </div>
          <h3 className="hps-story-title">{preview?.name || custom?.title?.trim() || title}</h3>
          <span className="hps-story-desc">{preview ? description : custom?.description?.trim() || description}</span>
          <span className="hps-story-foot">
            <span className="hps-story-cta">{compact ? "Süfrəyə bax" : action}<ArrowUpRight size={16} aria-hidden="true" /></span>
            {preview && <strong>{preview.price.toFixed(2)} ₼</strong>}
          </span>
        </div>
      </Link>
    </article>
  );
}

export function HomePhotoStories({ settings }: { settings: HomeSettings }) {
  return (
    <section className="hps" aria-labelledby="hps-heading">
      <div className="hps-panel">
        <header className="hps-head">
          <div className="hps-head-copy">
            <span className="hps-eyebrow"><Wheat size={14} aria-hidden="true" /> Yaylaq jurnalı</span>
            <h2 id="hps-heading">Kənddən süfrənizə, <em>süfrədən</em> <em>sovqata</em></h2>
            <p className="hps-head-sub">Hər hekayənin arxasında bir dad, hər dadın arxasında bir məkan var.</p>
          </div>
        </header>

        <div className="hps-grid">
          {stories.map(({ id }) => <HomePhotoStoryCard key={id} storyId={id} settings={settings} />)}
        </div>
      </div>
    </section>
  );
}
