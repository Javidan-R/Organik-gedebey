export const cryptoId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0');
};

export const ensureValidUuid = (id?: string): string => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (id && uuidRegex.test(id)) return id;
  return cryptoId();
};

export const INPUT_BASE =
  'w-full px-3 py-2 border rounded-xl text-sm transition shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-100 focus:border-emerald-500 disabled:bg-gray-100 disabled:cursor-not-allowed';

export const TEXTAREA_BASE =
  'w-full px-3 py-2 border rounded-xl text-sm transition shadow-sm min-h-[140px] focus:outline-none focus:ring-4 focus:ring-emerald-100 focus:border-emerald-500';

export const getInputClass = (valid: boolean) =>
  `${INPUT_BASE} ${
    valid
      ? 'border-gray-300'
      : 'border-red-400 focus:border-red-500 focus:ring-red-100'
  }`;
