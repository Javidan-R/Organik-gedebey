export type PackageVariant = { id: string; variant: string; price: string | number; originalPrice?: string | number | null; stock?: number | null };
export function basketOffer<V extends PackageVariant>(basket: { variants?: V[]; archived?: boolean | null; isActive?: boolean | null }, selectedId?: string) {
  const variants = basket.variants ?? [];
  const valid = (v: V) => Number.isFinite(Number(v.price)) && Number(v.price) > 0;
  const variant = selectedId ? variants.find(v => v.id === selectedId) : variants.find(v => v.variant === 'standard' && (v.stock ?? 0) > 0 && valid(v))
    ?? variants.find(v => (v.stock ?? 0) > 0 && valid(v)) ?? variants.find(v => v.variant === 'standard') ?? variants[0];
  const price = variant && valid(variant) ? Math.round(Number(variant.price) * 100) / 100 : 0;
  const rawOriginal = Number(variant?.originalPrice);
  const originalPrice = price > 0 && Number.isFinite(rawOriginal) && rawOriginal > price ? rawOriginal : null;
  const stock = Number.isFinite(Number(variant?.stock)) ? Math.max(0, Math.floor(Number(variant?.stock ?? 0))) : 0;
  return { variant, price, stock, originalPrice, discountPercent: originalPrice ? Math.round((originalPrice - price) / originalPrice * 100) : 0,
    available: Boolean(variant && valid(variant) && stock > 0 && !basket.archived && basket.isActive !== false) };
}
