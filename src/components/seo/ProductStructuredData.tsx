// src/components/seo/ProductStructuredData.tsx
import type { Product } from "@/types/products";
import { APP_CONFIG } from '@/lib/config';
import { productDisplayPrice, minPrice, productTotalStock } from '@/lib/calc';

/**
 * Schema.org Product JSON-LD.
 * Təhlükəsizlik: `<` → `\u003c` escape (JsonLd.tsx ilə eyni pattern) —
 * məhsul adı/təsvirində `</script>` olsa belə breakout olmur.
 */
export function ProductStructuredData({ product }: { product: Product }) {
  const approvedReviews = (product.reviews ?? []).filter(r => r.approved);
  const basePrice = minPrice(product);
  const displayPrice = productDisplayPrice(product);
  const totalStock = productTotalStock(product);
  const siteUrl = APP_CONFIG.url.replace(/\/$/, '');

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription ?? product.description ?? "",
    image: (product.images ?? []).map((img) => img.url).filter(Boolean),
    sku: product.slug,
    brand: { "@type": "Brand", name: APP_CONFIG.siteName },
    offers: {
      "@type": "Offer",
      // Aşağı qiymət (endirimli) — Google zəngin nəticələr üçün düzgün siqnal
      price: displayPrice > 0 ? displayPrice : basePrice,
      priceCurrency: "AZN",
      availability:
        totalStock > 0 && !product.archived
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: `${siteUrl}/products/${product.slug}`,
    },
  };

  // AggregateRating YALNIZ təsdiqlənmiş rəylər üzrə (əvvəl hamısı sayılırdı —
  // rədd edilmiş rəylər də SEO reytinqini şişirirdi)
  if (approvedReviews.length > 0) {
    const avg = approvedReviews.reduce((s, r) => s + (r.rating ?? 0), 0) / approvedReviews.length;
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: avg.toFixed(1),
      reviewCount: approvedReviews.length,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
    />
  );
}
