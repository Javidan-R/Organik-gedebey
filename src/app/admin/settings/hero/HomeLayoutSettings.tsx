import { ArrowDown, ArrowUp } from 'lucide-react';
import { homeSections, resolveHomeSections, type HomeSectionPlacement } from '@/lib/storefront/home-layout';

export function HomeLayoutSettings({ value, onChange }: {
  value?: HomeSectionPlacement[];
  onChange: (layout: HomeSectionPlacement[]) => void;
}) {
  const rows = resolveHomeSections(value);

  function move(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= rows.length) return;
    [rows[index], rows[target]] = [rows[target], rows[index]];
    onChange(rows);
  }

  return (
    <fieldset className="ui-panel grid gap-3 p-4">
      <legend className="px-2 font-semibold text-ui-ink">Ana səhifənin düzülüşü</legend>
      <p className="text-sm text-ui-muted">Bölmələri sıralayın və vitrində hansılarının görünəcəyini seçin. Hero və üst naviqasiya səhifənin əvvəlində qalır. Bölmənin öz aktivlik ayarı da qüvvədədir.</p>
      <ol className="max-h-[32rem] space-y-2 overflow-y-auto">
        {rows.map((row, index) => (
          <li key={row.id} className="flex items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-tint px-2">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={row.visible} className="accent-ui-brand"
                onChange={event => onChange(rows.map(item => item.id === row.id ? { ...item, visible: event.target.checked } : item))} />
              {homeSections[row.id]}
            </label>
            {[{ arrow: ArrowUp, offset: -1, label: 'yuxarı' }, { arrow: ArrowDown, offset: 1, label: 'aşağı' }].map(control => (
              <button key={control.offset} type="button" disabled={!rows[index + control.offset]}
                className="grid size-11 shrink-0 place-items-center rounded-ui-sm text-ui-muted hover:bg-ui-surface disabled:opacity-35"
                aria-label={`${homeSections[row.id]} · ${control.label}`} onClick={() => move(index, control.offset)}>
                <control.arrow size={16} aria-hidden="true" />
              </button>
            ))}
          </li>
        ))}
      </ol>
      <button type="button" className="min-h-11 justify-self-start text-sm font-semibold text-ui-ink underline"
        onClick={() => onChange(resolveHomeSections(undefined))}>Standart düzülüşü bərpa et</button>
    </fieldset>
  );
}
