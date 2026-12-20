import StorefrontImage from '@/components/StorefrontImage';
import './card-product-image.css';

interface CardProductImageProps {
  src: string;
  alt: string;
  sizes: string;
  fallback?: string;
  fit?: 'cover' | 'contain';
}

/** The card owns the image frame so its dimensions stay stable while photos load. */
export function CardProductImage({ src, alt, sizes, fallback, fit = 'cover' }: CardProductImageProps) {
  return (
    <span className="card-product-image" key={src}>
      <StorefrontImage src={src} alt={alt} sizes={sizes} fallback={fallback} quality={85}
        fill loading="lazy" className={fit === 'contain' ? 'object-contain' : 'object-cover'} />
    </span>
  );
}
