'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

type Country = { iso: string; name: string; dial: string };

const COUNTRIES: Country[] = [
  { iso: 'AZ', name: 'Azərbaycan', dial: '994' },
  { iso: 'TR', name: 'Türkiyə', dial: '90' },
  { iso: 'GE', name: 'Gürcüstan', dial: '995' },
  { iso: 'KZ', name: 'Qazaxıstan', dial: '7' },
  { iso: 'RU', name: 'Rusiya', dial: '7' },
  { iso: 'UA', name: 'Ukrayna', dial: '380' },
  { iso: 'DE', name: 'Almaniya', dial: '49' },
  { iso: 'GB', name: 'Böyük Britaniya', dial: '44' },
  { iso: 'US', name: 'ABŞ / Kanada', dial: '1' },
];

/** Azərbaycan operator kodları — "0" prefiksi daxili format üçündür, E.164-ə düşəndə atılır */
const AZ_PREFIXES = ['050', '051', '055', '070', '077', '099', '040', '010'];

type Parts = { country: string; prefix: string; subscriber: string };

function parseInitial(value: string): Parts {
  const digits = value.replace(/\D/g, '');
  const country =
    COUNTRIES.find((c) => c.dial.length > 1 && digits.startsWith(c.dial)) ??
    COUNTRIES[0];
  const rest = digits.slice(country.dial.length);
  if (country.iso === 'AZ' && rest.length >= 2) {
    const operator = `0${rest.slice(0, 2)}`;
    return {
      country: country.iso,
      prefix: AZ_PREFIXES.includes(operator) ? operator : '',
      subscriber: rest.slice(2),
    };
  }
  return { country: country.iso, prefix: '', subscriber: rest };
}

const segmentClass =
  'rounded-ui border-2 bg-ui-surface text-ui-ink shadow-ui outline-none transition-all duration-200 text-sm font-semibold focus:border-ui-brand focus:ring-4 focus:ring-ui-brand/20 hover:border-ui-brand/60';
const errorClass = 'border-rose-400 focus:border-rose-500 focus:ring-rose-200/70 hover:border-rose-400';
const normalClass = 'border-ui-line';

export function PhoneInput({
  name = 'phone',
  label,
  value,
  onChange,
  error,
  helper,
}: {
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  helper?: string;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  const [parts, setParts] = useState<Parts>(() => parseInitial(value));

  const country = COUNTRIES.find((c) => c.iso === parts.country) ?? COUNTRIES[0];
  const isAz = country.iso === 'AZ';

  const emit = (next: Parts) => {
    setParts(next);
    const c = COUNTRIES.find((x) => x.iso === next.country) ?? COUNTRIES[0];
    const subscriber = next.subscriber.replace(/\D/g, '');
    const national =
      c.iso === 'AZ'
        ? (next.prefix ? next.prefix.slice(1) : '') + subscriber
        : subscriber;
    onChange(national ? `+${c.dial}${national}` : '');
  };

  return (
    <div className="flex min-w-0 w-full flex-col space-y-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-semibold text-slate-700 mb-1.5 block">
          {label}
        </label>
      )}
      <div className="flex min-w-0 flex-wrap gap-1.5 sm:gap-2">
        {/* Ölkə seçimi — dialing code ilə */}
        <div className="relative min-w-0 shrink">
          <select
            aria-label="Ölkə kodu"
            autoComplete="tel-country-code"
            value={parts.country}
            onChange={(e) => {
              const iso = e.target.value;
              emit({
                country: iso,
                prefix: iso === 'AZ' ? parts.prefix : '',
                subscriber: parts.subscriber,
              });
            }}
            className={`${segmentClass} ${error ? errorClass : normalClass} w-[6.4rem] appearance-none pl-2.5 pr-7 py-2.5 text-xs sm:w-auto sm:pl-3 sm:pr-8 sm:py-3 sm:text-sm`}
          >
            {COUNTRIES.map((c) => (
              <option key={`${c.iso}-${c.dial}`} value={c.iso}>
                {c.iso} +{c.dial}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 sm:right-2 sm:h-4 sm:w-4" />
        </div>

        {/* Azərbaycan: operator prefiksi (055, 010, 077...) */}
        {isAz && (
          <div className="relative shrink-0">
            <select
              aria-label="Operator prefiksi"
              value={parts.prefix}
              onChange={(e) => emit({ ...parts, prefix: e.target.value })}
              className={`${segmentClass} ${error ? errorClass : normalClass} w-[4.6rem] appearance-none pl-2.5 pr-6 py-2.5 text-xs sm:w-auto sm:pl-3 sm:pr-7 sm:py-3 sm:text-sm`}
            >
              <option value="">Prefiks</option>
              {AZ_PREFIXES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 sm:right-2 sm:h-4 sm:w-4" />
          </div>
        )}

        {/* Abunəçi nömrəsi */}
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || helper ? messageId : undefined}
          value={parts.subscriber}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '');
            emit({
              ...parts,
              subscriber: digits.slice(0, isAz ? 7 : 12),
            });
          }}
          placeholder={isAz ? '123 45 67' : 'Nömrə'}
          maxLength={isAz ? 7 : 12}
          className={`${segmentClass} ${error ? errorClass : normalClass} min-w-0 basis-full flex-1 px-3 py-2.5 text-base min-h-11 sm:basis-24 sm:text-sm sm:px-4 sm:py-3`}
        />
      </div>
      {helper && !error && (
        <p id={messageId} className="text-xs text-slate-500">{helper}</p>
      )}
      {error && (
        <p id={messageId} role="alert" className="text-xs text-rose-600">{error}</p>
      )}
    </div>
  );
}
