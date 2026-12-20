import { CommerceError } from './errors';

export function assertVariantVersion(existing: { updatedAt?: Date | string | null }, submitted: { updatedAt?: string }) {
  if (submitted.updatedAt && existing.updatedAt && new Date(existing.updatedAt).getTime() !== new Date(submitted.updatedAt).getTime()) {
    throw new CommerceError('Variantın stoku və ya məlumatı artıq dəyişib. Redaktəni bağlayıb yenidən açın.', 409);
  }
}
/** Basket package kinds have stable identities, including when a template omits their UUIDs. */
export function planBasketVariants<T extends { id?: string; variant: string; updatedAt?: string }>(
  existing: Array<{ id: string; variant: string; updatedAt?: Date | string | null }>, incoming: T[], referencedIds: string[], createId: () => string,
) {
  const planned = incoming.map(item => {
    const byId = item.id ? existing.find(row => row.id === item.id) : undefined;
    if (byId && byId.variant !== item.variant) throw new CommerceError('Mövcud paketin növünü dəyişmək olmaz. Yeni paket əlavə edin.', 409);
    const match = byId ?? existing.find(row => row.variant === item.variant);
    if (match) assertVariantVersion(match, item);
    return { ...item, id: match?.id ?? item.id ?? createId() };
  });
  const removed = existing.filter(row => !planned.some(item => item.id === row.id)).map(row => row.id);
  if (removed.some(id => referencedIds.includes(id))) throw new CommerceError('Sifarişdə istifadə olunan paketi silmək olmaz. Satışı dayandırmaq üçün stokunu 0 edin.', 409);
  return { planned, removed };
}
