'use client';

import Image from '@/components/StorefrontImage';
import type { HomeSettings } from '@/lib/public-settings';
import type { HomeStoryId } from '@/lib/types';
import Link from 'next/link';
import { motion } from '@/lib/motion';
import { useMotionPreference } from '@/hooks/useMotionPreference';
import { ArrowUpRight, Gift, Mountain, Sun, Wheat } from 'lucide-react';
import './home-photo-stories.css';

const stories = [
  {
    id: 'morning', kicker: 'Səhər süfrəsi', tag: 'Günün başlanğıcı', title: 'Çay dəmlənsin, süfrə açılsın', description: 'Kənd pendirini, balı və səhər süfrənizin digər dadlarını seçin.',
    action: 'Süfrəni qur', href: '#table-planner', photo: '/images/home/yaylaq-breakfast-v2.jpg',
    icon: Sun, span: 'feature' as const, rotate: -1.2,
  },
  {
    id: 'gift', kicker: 'Kənd sovqatı', tag: 'Sevgi payı', title: 'Sovqatı özünüz yığın', description: 'Baldan mürəbbəyədək özünüz seçdiyiniz məhsullarla səbət hazırlayın.',
    action: 'Səbət yarat', href: '/baskets/build', photo: '/images/home/yaylaq-sovqat.jpg',
    icon: Gift, span: 'std' as const, rotate: 1.4,
  },
  {
    id: 'village', kicker: 'Yaylaq hekayəsi', tag: 'Mənşə', title: 'Yaylaq haradan başladı?', description: 'Yaylaqın yaranma hekayəsi və kənd məhsullarını seçərkən nəyə diqqət etdiyimiz.',
    action: 'Hekayəni oxu', href: '/about-us', photo: '/images/home/yaylaq-meadow.jpg',
    icon: Mountain, span: 'std' as const, rotate: -.8,
  },
] satisfies { id: HomeStoryId; kicker: string; tag: string; title: string; description: string; action: string; href: string; photo: string; icon: typeof Sun; span: 'feature' | 'std'; rotate: number }[];

export function HomePhotoStories({ settings }: { settings: HomeSettings }) {
  const reduced = useMotionPreference();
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
          {stories.map(({ id, kicker, tag, title, description, action, href, photo, icon: Icon, span, rotate }, index) => {
            const custom = settings.homeStoryCards?.[id];
            return (
              <motion.article key={id} className="hps-story" data-span={span}
                initial={reduced ? false : { opacity: 0.75, y: 20 }}
                whileInView={{ opacity: 1, y: 0, rotate }}
                viewport={{ once: true, amount: .15 }}
                transition={{ duration: reduced ? 0 : .55, delay: reduced ? 0 : index * .07, ease: [0.22, 1, 0.36, 1] }}>
                <Link href={href} prefetch={false} className="hps-story-link">
                  <span className="hps-story-media">
                    <Image src={custom?.image || photo} fallback={photo} alt="" fill sizes={span === 'feature' ? '(max-width: 860px) 100vw, 58vw' : '(max-width: 860px) 100vw, 30vw'} style={{ objectPosition: 'center' }} />
                    <span className="hps-story-shade" aria-hidden="true" />
                  </span>
                  <span className="hps-story-tape" aria-hidden="true" />
                  <div className="hps-story-body">
                    <div className="hps-story-top">
                      <span className="hps-story-kicker"><Icon size={13} aria-hidden="true" /> {kicker}</span>
                      <span className="hps-story-tag">{tag}</span>
                    </div>
                    <h3 className="hps-story-title">{custom?.title?.trim() || title}</h3>
                    <span className="hps-story-desc">{custom?.description?.trim() || description}</span>
                    <span className="hps-story-foot">
                      <span className="hps-story-cta">{action}<ArrowUpRight size={16} aria-hidden="true" /></span>
                    </span>
                  </div>
                </Link>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
