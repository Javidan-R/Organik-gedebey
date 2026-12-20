type DisplayVariant = { name?: string | null; label?: string | null; unit?: string | null; sku?: string | null };

const generic = /^(?:standart|standard|default|variant|əsas)$/iu;
const normalize = (value: string) => value.trim().toLocaleLowerCase('az');

export function variantLabels(variants: readonly DisplayVariant[]) {
  const candidates = variants.map(variant => {
    const name = variant.name?.trim();
    const label = variant.label?.trim();
    return (name && !generic.test(name) ? name : label && !generic.test(label) ? label : name || label) || 'Variant';
  });
  const names = candidates.map((name, index) => {
    if (!(generic.test(name) && variants.length > 1) && candidates.filter(value => normalize(value) === normalize(name)).length === 1) return name;
    const { unit, sku } = variants[index];
    const detail = [unit, sku].find(value =>
      value?.trim() && variants.filter(variant => [variant.unit, variant.sku].some(field => field?.trim() && normalize(field) === normalize(value))).length === 1
    );
    if (detail) return generic.test(name) ? detail.trim() : `${name} · ${detail.trim()}`;
    return generic.test(name) ? `Variant ${index + 1}` : `${name} · ${index + 1}`;
  });
  return names.map((name, index) => names.filter(value => normalize(value) === normalize(name)).length > 1 ? `${name} · ${index + 1}` : name);
}
