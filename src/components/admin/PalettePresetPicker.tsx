'use client';

import { useId } from 'react';
import { Check, Palette } from 'lucide-react';
import { Card } from '@/components/atoms/card';
import { SectionTitle } from '@/components/atoms/section-title';
import { paletteSwatches, type PalettePreset } from '@/lib/storefront/palette-presets';
import type { StorefrontAppearance } from '@/lib/storefront/appearance';
import type { StorefrontPalette } from '@/lib/storefront/palette';
import { StorefrontAppearancePreview } from './StorefrontAppearancePreview';

export function PalettePresetPicker({ value, presets, onChange }: {
  value: StorefrontAppearance;
  presets: readonly PalettePreset[];
  onChange: (colors: Required<StorefrontPalette>) => void;
}) {
  const group = useId();
  const swatches = paletteSwatches(value);
  const signature = swatches.map(swatch => swatch.color).join('/');
  const options = presets.map(preset => ({
    ...preset,
    swatches: paletteSwatches(preset.colors),
  }));
  const active = options.find(option => option.swatches.map(swatch => swatch.color).join('/') === signature);

  return (
    <Card variant="soft" padding="lg" className="ui-section-stack">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionTitle as="h3" id={`${group}-title`} className="flex items-center gap-2">
            <Palette size={22} aria-hidden="true" /> Rəng presetləri
          </SectionTitle>
          <p className="ui-section-intro mt-2">Palitranı seçin və vitrində necə görünəcəyinə baxın. Dəyişikliklər «Saxla» düyməsindən sonra yayımlanır.</p>
        </div>
        <p className="rounded-ui-sm bg-ui-tint px-3 py-2 text-sm font-semibold text-ui-ink" role="status">
          {active?.name ?? 'Fərdi palitra'}
        </p>
      </header>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <fieldset className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2" aria-labelledby={`${group}-title`}>
          {options.map(option => (
            <label key={option.id} className="relative min-w-0 cursor-pointer">
              <input type="radio" name={group} checked={active?.id === option.id}
                onChange={() => onChange(option.colors)} className="peer sr-only" />
              <span className="grid h-full gap-2 rounded-ui-sm border border-ui-line bg-ui-surface p-3 text-ui-ink transition-colors duration-ui peer-checked:border-ui-brand peer-checked:bg-ui-tint peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ui-brand motion-reduce:transition-none">
                <span aria-hidden="true" className="grid h-5 grid-cols-3 overflow-hidden rounded-ui-sm border border-ui-line">
                  {option.swatches.map(swatch => <span key={swatch.label} style={{ backgroundColor: swatch.color }} />)}
                </span>
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  {option.name} {active?.id === option.id && <Check size={16} aria-hidden="true" />}
                </span>
                <span className="text-xs text-ui-muted">{option.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid min-w-0 gap-3">
          <StorefrontAppearancePreview settings={value} />
          <dl className="grid gap-2 rounded-ui-sm border border-ui-line bg-ui-surface p-3">
            {swatches.map(swatch => (
              <div key={swatch.label} className="flex items-center justify-between gap-2 text-sm">
                <dt>{swatch.label}</dt>
                <dd className="flex items-center gap-2 font-mono text-xs text-ui-muted">
                  <span aria-hidden="true" className="size-4 rounded-full border border-ui-line" style={{ backgroundColor: swatch.color }} />
                  {swatch.color.toUpperCase()}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Card>
  );
}
