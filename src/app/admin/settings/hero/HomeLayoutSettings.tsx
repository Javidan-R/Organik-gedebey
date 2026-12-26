import { ArrowDown, ArrowUp, LayoutGrid } from 'lucide-react';
import { homeSections, resolveHomeSections, type HomeSectionPlacement } from '@/lib/storefront/home-layout';

export function HomeLayoutSettings({ value, onChange }: {
  value?: HomeSectionPlacement[];
  onChange: (layout: HomeSectionPlacement[]) => void;
}) {
  const rows = resolveHomeSections(value);

  function update(id: HomeSectionPlacement['id'], patch: Partial<Omit<HomeSectionPlacement, 'id'>>) {
    onChange(rows.map(row => row.id === id ? { ...row, ...patch } : row));
  }

  function move(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= rows.length) return;
    [rows[index], rows[target]] = [rows[target], rows[index]];
    onChange(rows);
  }

  return (
    <fieldset className="ui-panel grid gap-3 p-4">
      <legend className="px-2 font-semibold text-ui-ink">Ana səhifənin düzülüşü</legend>
      <p className="text-sm text-ui-muted">Bölmələrin sırasını, genişliyini, boşluğunu və cihaz üzrə görünməsini tənzimləyin. Hero və üst naviqasiya səhifənin əvvəlində qalır. Bölmənin öz aktivlik ayarı da qüvvədədir.</p>
      <ol className="grid gap-3 sm:grid-cols-2">
        {rows.map((row, index) => (
          <li key={row.id} className="grid gap-2 rounded-ui-sm border border-ui-line bg-ui-tint p-3">
            <div className="flex items-center gap-1">
              <LayoutGrid size={16} className="shrink-0 text-ui-muted" aria-hidden="true" />
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={row.visible} className="accent-ui-brand"
                onChange={event => update(row.id, { visible: event.target.checked })} />
              {homeSections[row.id]}
            </label>
            {[{ arrow: ArrowUp, offset: -1, label: 'yuxarı' }, { arrow: ArrowDown, offset: 1, label: 'aşağı' }].map(control => (
              <button key={control.offset} type="button" disabled={!rows[index + control.offset]}
                className="grid size-11 shrink-0 place-items-center rounded-ui-sm text-ui-muted hover:bg-ui-surface disabled:opacity-35"
                aria-label={`${homeSections[row.id]} · ${control.label}`} onClick={() => move(index, control.offset)}>
                <control.arrow size={16} aria-hidden="true" />
              </button>
            ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="grid min-w-0 gap-1 text-xs text-ui-muted">
                Genişlik
                <select className="min-h-11 w-full rounded-ui-sm border border-ui-line bg-ui-surface px-2 text-sm text-ui-ink" value={row.width ?? 'default'} onChange={event => {
                  const width = event.target.value as HomeSectionPlacement['width'];
                  update(row.id, { width });
                }}>
                  <option value="default">Standart</option>
                  <option value="compact">Dar</option>
                  <option value="wide">Geniş</option>
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-xs text-ui-muted">
                Boşluq
                <select className="min-h-11 w-full rounded-ui-sm border border-ui-line bg-ui-surface px-2 text-sm text-ui-ink" value={row.spacing ?? 'default'} onChange={event => update(row.id, { spacing: event.target.value as HomeSectionPlacement['spacing'] })}>
                  <option value="default">Standart</option>
                  <option value="compact">Sıx</option>
                  <option value="roomy">Geniş</option>
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-xs text-ui-muted">
                Cihaz
                <select className="min-h-11 w-full rounded-ui-sm border border-ui-line bg-ui-surface px-2 text-sm text-ui-ink" value={row.device ?? 'all'} onChange={event => update(row.id, { device: event.target.value as HomeSectionPlacement['device'] })}>
                  <option value="all">Hamısı</option>
                  <option value="mobile">Mobil</option>
                  <option value="desktop">Desktop</option>
                </select>
              </label>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="min-h-11 justify-self-start text-sm font-semibold text-ui-ink underline"
        onClick={() => onChange(resolveHomeSections(undefined))}>Standart düzülüşü bərpa et</button>
    </fieldset>
  );
}
