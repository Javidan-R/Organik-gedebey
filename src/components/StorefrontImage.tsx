'use client';

import Image, { type ImageProps } from 'next/image';
import { useState } from 'react';
import { dairyPhoto } from '@/lib/storefront/category-photo';

const optimizedHosts = new Set(['res.cloudinary.com', 'images.unsplash.com', 'qadin.net', 'encrypted-tbn0.gstatic.com']);
const defaultPhoto = '/images/home/yaylaq-sufre.jpg';

function usable(source: string) {
  if (source === '/images/yogurt.jpg') return dairyPhoto;
  if (source.startsWith('/') && !source.startsWith('//') && !source.startsWith('/placeholder.') && !source.startsWith('/images/placeholder.')) return source;
  try {
    const url = new URL(source);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export default function StorefrontImage({ src, alt, fallback = defaultPhoto, onError, ...props }: ImageProps & { fallback?: string }) {
  const [failed, setFailed] = useState<ImageProps['src']>();
  const valid = typeof src !== 'string' ? src : usable(src);
  const useFallback = !valid || failed === src;
  const photo = useFallback ? fallback : valid;
  const remote = typeof photo === 'string' && photo.startsWith('https:') ? new URL(photo) : null;
  /* decoding="async" + default lazy: bütün storefront şəkilləri
     mənbə yüklənməsini bloklamır; caller-lar prop ilə üstələyə bilər. */
  return <Image decoding="async" {...props} src={photo} alt={useFallback ? '' : alt}
    unoptimized={props.unoptimized || Boolean(remote && !optimizedHosts.has(remote.hostname))}
    onError={event => { if (!useFallback) setFailed(src); onError?.(event); }} />;
}
