const symbols: Record<string, string> = { AZN: '₼', USD: '$', EUR: '€', GBP: '£', TRY: '₺' };
const formats = new Map<string, Intl.NumberFormat>();

/** Keep Azeri price punctuation identical across Node and browser ICU distributions. */
export function formatAzeriMoney(value: number, currencyCode = 'AZN', minimum = 2, maximum = 2) {
  const finiteDigits = (digits: number, fallback: number) => Number.isFinite(digits) ? Math.min(6, Math.max(0, Math.trunc(digits))) : fallback;
  const min = finiteDigits(minimum, 2);
  const max = Math.max(min, finiteDigits(maximum, 2));
  const key = `${min}:${max}`;
  let formatter = formats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
    formats.set(key, formatter);
  }
  const amount = formatter.formatToParts(Number.isFinite(value) ? value : 0)
    .map(part => part.type === 'group' ? '.' : part.type === 'decimal' ? ',' : part.value).join('');
  const code = currencyCode.toUpperCase().trim() || 'AZN';
  return `${amount}\u00a0${Object.hasOwn(symbols, code) ? symbols[code] : code}`;
}
