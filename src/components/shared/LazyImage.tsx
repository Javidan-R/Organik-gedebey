'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

interface LazyImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  fallback?: React.ReactNode;
  placeholder?: string;
}

/** Native lazy loading avoids an observer for every image. */
export function LazyImage({ src, ...props }: LazyImageProps) {
  return <ImageState key={src} src={src} {...props} />;
}

function ImageState({
  src, alt, fallback, placeholder, className, onLoad, onError,
  loading = 'lazy', decoding = 'async', ...props
}: LazyImageProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  if (status === 'error' && fallback) return <>{fallback}</>;

  return (
    <div className={cn('relative overflow-hidden', className)}>
      {status === 'loading' && (
        <div aria-hidden="true" className="absolute inset-0 bg-gray-200 motion-safe:animate-pulse"
          style={placeholder ? { backgroundImage: `url(${placeholder})`, backgroundSize: 'cover' } : undefined} />
      )}
      <img {...props} src={src} alt={alt} loading={loading} decoding={decoding}
        onLoad={(event) => { setStatus('loaded'); onLoad?.(event); }}
        onError={(event) => { setStatus('error'); onError?.(event); }}
        className={cn('transition-opacity duration-300 motion-reduce:transition-none',
          status === 'loading' ? 'opacity-0' : 'opacity-100', className)} />
    </div>
  );
}
