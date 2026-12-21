// lib/seo/schema.ts
import type { Product } from '@/types/products';

type SchemaProduct = Pick<Product, 'name' | 'images' | 'description' | 'variants' | 'slug'>;

export const productJsonLd = (p: SchemaProduct, price: number) => ({
  "@context": "https://schema.org/",
  "@type": "Product",
  name: p.name,
  image: p.images?.slice(0,4) || [],
  description: p.description,
  brand: "Yaylaq",
  sku: p.variants?.[0]?.sku || p.slug,
  offers: {
    "@type": "Offer",
    priceCurrency: "AZN",
    price,
    availability: (p.variants?.[0]?.stock ?? 0) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
  },
})