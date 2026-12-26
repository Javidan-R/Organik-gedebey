'use client';

import { useState, type ComponentProps } from 'react';
import { INPUT_BASE } from '../products/productEditorFields';

type Props = Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange' | 'max'> & {
  value: number | string | undefined;
  onValueChange: (value: string) => void;
  integer?: boolean;
  max?: number;
  allowEmpty?: boolean;
};

/** Preserve the typed separator while the parent stores a numeric value. */
export function DecimalInput({ value, onValueChange, integer = false, max = 100000, allowEmpty = false, className, onBlur, ...props }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const displayed = draft ?? String(value ?? '');
  return (
    <input {...props} type="text" inputMode={integer ? 'numeric' : 'decimal'}
      className={className ?? `${INPUT_BASE} min-h-11 min-w-0 text-base sm:text-sm`}
      value={displayed}
      onChange={event => {
        const next = event.target.value.trim();
        if (!(integer ? /^\d*$/ : /^\d*(?:[.,]\d{0,2})?$/).test(next)) return;
        const normalized = next.replace(',', '.');
        const numeric = Number(normalized);
        if (normalized !== '.' && (!Number.isFinite(numeric) || numeric > max)) return;
        setDraft(next);
        if (normalized === '.') return;
        onValueChange(next === '' && allowEmpty ? '' : String(numeric));
      }}
      onBlur={event => { setDraft(null); onBlur?.(event); }}
    />
  );
}
