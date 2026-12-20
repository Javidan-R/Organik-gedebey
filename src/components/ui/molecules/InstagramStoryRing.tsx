'use client';

import type { CSSProperties, ReactNode } from 'react';
import styles from './instagram-story-ring.module.css';

interface Props {
  /** true → boz halqa (artıq görülüb); false → Instagram spektr halqası */
  viewed?: boolean;
  /** animasiyalı sheen effekti (default: !viewed) */
  active?: boolean;
  /** 'rect' — kart/photo üçün; 'circle' — avatar üçün */
  shape?: 'rect' | 'circle';
  /** daxili radius — foto layout-u ilə uyğunlaşdırmaq üçün */
  radius?: number;
  className?: string;
  children: ReactNode;
}

/** Instagram "story" halqası — istənilən məzmunu ətrafına yerləşdirilir. */
export function InstagramStoryRing({
  viewed = false,
  active,
  shape = 'rect',
  radius,
  className,
  children,
}: Props) {
  const isActive = active ?? !viewed;
  const style = radius != null
    ? ({ '--isr-radius': `${radius}px` } as CSSProperties)
    : undefined;

  return (
    <span
      className={`isr-ring ${styles.ring} ${className ?? ''}`}
      data-viewed={viewed}
      data-active={isActive}
      data-shape={shape}
      style={style}
    >
      <span className={styles.inner}>{children}</span>
    </span>
  );
}
