type Pack = { name?: string | null; unit?: string | null; weight?: string | number | null };

export type PackMeasure = { amountMilli: number; unit: 'kq' | 'litr' };

/** A stock unit is one sellable pack. Only explicit sizes are converted to physical quantities. */
export function packMeasure(pack: Pack): PackMeasure | null {
  const unit = pack.unit?.trim().toLocaleLowerCase('az') ?? '';
  const name = [pack.unit, pack.name].filter(Boolean).join(' ').toLocaleLowerCase('az');
  const match = name.match(/(?:^|\s|\()(\d+(?:[.,]\d+)?)\s*(kq|kg|qram|qr|q|g|litr|lt|ml)(?=\s|\)|$)/u);
  if (match) {
    const amount = Number(match[1].replace(',', '.'));
    const mass = ['kq', 'kg', 'qram', 'qr', 'q', 'g'].includes(match[2]);
    const milli = Math.round(amount * (['qram', 'qr', 'q', 'g', 'ml'].includes(match[2]) ? 1 : 1000));
    if (Number.isSafeInteger(milli) && milli > 0) return { amountMilli: milli, unit: mass ? 'kq' : 'litr' };
  }
  const weight = Number(pack.weight);
  if (Number.isFinite(weight) && weight > 0 && !['litr','lt','ml'].includes(unit)) {
    const amountMilli = Math.round(weight * 1000);
    if (Number.isSafeInteger(amountMilli) && amountMilli > 0) return { amountMilli, unit: 'kq' };
  }
  if (unit === 'kq' || unit === 'kg') return { amountMilli: 1000, unit: 'kq' };
  if (unit === 'litr' || unit === 'lt') return { amountMilli: 1000, unit: 'litr' };
  return null;
}

export function formatPhysicalQuantity(milli: number) {
  return (milli / 1000).toLocaleString('az-AZ', { maximumFractionDigits: 3 });
}

export function stockQuantityLabel(stock: number, pack: Pack) {
  const measure = packMeasure(pack);
  if (!measure) return `${stock} ${pack.unit?.trim() || 'ədəd'}`;
  const physical = `${formatPhysicalQuantity(stock * measure.amountMilli)} ${measure.unit}`;
  return measure.amountMilli === 1000 ? physical : `${stock} paket · ${physical}`;
}

/** Converts measured bulk intake into exact complete sale packs; no rounding or phantom stock. */
export function packsFromMeasuredQuantity(value: string, measure: PackMeasure) {
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(value.trim())) return null;
  const milli = Math.round(Number(value.replace(',', '.')) * 1000);
  if (!Number.isSafeInteger(milli) || milli <= 0 || milli % measure.amountMilli !== 0) return null;
  const packs = milli / measure.amountMilli;
  return packs <= 1_000_000 ? packs : null;
}

/** Store the physical measure on the immutable order line for future cash reports. */
export function saleUnitSnapshot(pack: Pack) {
  const measure = packMeasure(pack);
  return measure && measure.amountMilli !== 1000
    ? `paket (${measure.amountMilli / 1000} ${measure.unit})`
    : measure?.unit || pack.unit || 'ədəd';
}
