/** Validate catalogue edits before touching prices, variants or stock. */
export function productUpdateError(data: Record<string, unknown>): string | null {
  for (const field of ['basePrice', 'price', 'costPrice', 'minStock', 'shelfLifeDays', 'discountValue']) {
    const value = data[field];
    if (value != null && (!Number.isFinite(Number(value)) || Number(value) < 0 || (['minStock', 'shelfLifeDays'].includes(field) ? !Number.isInteger(Number(value)) || Number(value) > 2_147_483_647 : Number(value) > 99_999_999.99))) return `${field}: müsbət rəqəm tələb olunur`;
  }
  for (const field of ['archived', 'isOrganic', 'isGlutenFree', 'isVegan', 'isFeatured', 'isNewArrival']) {
    if (data[field] !== undefined && typeof data[field] !== 'boolean') return `${field}: boolean tələb olunur`;
  }
  const type = String(data.discountType ?? '').toUpperCase();
  if (type && !['PERCENTAGE', 'FIXED'].includes(type)) return 'Endirim növü düzgün deyil';
  if (type === 'PERCENTAGE' && Number(data.discountValue) > 100) return 'Endirim 100%-dən çox ola bilməz';
  for (const field of ['discountStart', 'discountEnd']) {
    if (data[field] && !Number.isFinite(new Date(data[field] as string).getTime())) return 'Endirim tarixi düzgün deyil';
  }
  if (data.discountStart && data.discountEnd && new Date(data.discountStart as string) > new Date(data.discountEnd as string)) return 'Endirim tarixlərinin ardıcıllığı düzgün deyil';
  if (data.variants !== undefined) {
    if (!Array.isArray(data.variants) || !data.variants.length || data.variants.length > 20) return '1–20 variant tələb olunur';
    if (data.variants.some(v => !v || typeof v !== 'object')) return 'Variant düzgün deyil';
    if (data.variants.filter(v => v.isDefault).length > 1) return 'Yalnız bir əsas variant seçilə bilər';
    const ids = data.variants.flatMap(v => v.id ? [v.id] : []);
    if (new Set(ids).size !== ids.length) return 'Variant təkrarlana bilməz';
    for (const variant of data.variants) {
      if (!variant || typeof variant !== 'object') return 'Variant düzgün deyil';
      for (const field of ['price', 'basePrice', 'costPrice', 'arrivalCost', 'stock', 'minStock']) {
        if (variant[field] != null && (!Number.isFinite(Number(variant[field])) || Number(variant[field]) < 0 || Number(variant[field]) > (['stock', 'minStock'].includes(field) ? 2_147_483_647 : 99_999_999.99))) return `Variant ${field}: rəqəm düzgün deyil`;
      }
      for (const field of ['stock', 'minStock']) {
        if (variant[field] !== undefined && (variant[field] == null || !Number.isInteger(Number(variant[field])))) return 'Stok tam ədəd olmalıdır';
      }
      if (typeof variant.name !== 'string' || !variant.name.trim()) return 'Variant adı boş ola bilməz';
      if (variant.isDefault !== undefined && typeof variant.isDefault !== 'boolean') return 'Əsas variant seçimi düzgün deyil';
      if (variant.grade && !['A', 'B', 'C', 'UNSORTED'].includes(String(variant.grade).toUpperCase())) return 'Variantın keyfiyyət sinfi düzgün deyil';
      for (const field of ['batchDate', 'expiryDate', 'updatedAt']) {
        if (variant[field] && !Number.isFinite(new Date(variant[field]).getTime())) return 'Variant tarixi düzgün deyil';
      }
      if (variant.batchDate && variant.expiryDate && new Date(variant.batchDate) >= new Date(variant.expiryDate)) return 'Son istifadə tarixi partiya tarixindən sonra olmalıdır';
    }
  }
  return null;
}
