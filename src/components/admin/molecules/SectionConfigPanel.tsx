import { productGridSections, type HomeSectionPlacement } from '@/lib/storefront/home-layout';

const options = {
  width: { default: 'Standart', compact: 'Dar', wide: 'Geniş' },
  spacing: { default: 'Standart', compact: 'Sıx', roomy: 'Aralı' },
  device: { all: 'Bütün cihazlar', mobile: 'Yalnız mobil', desktop: 'Yalnız kompüter' },
  surface: { default: 'Mövcud', paper: 'Açıq', tint: 'Rəngli', outline: 'Çərçivəli' },
  columns: { default: 'Avtomatik', '2': '2 sütun', '3': '3 sütun', '4': '4 sütun' },
  mobileColumns: { default: 'Avtomatik', '1': '1 sütun', '2': '2 sütun' },
} as const;

export function SectionConfigPanel({ row, onChange }: {
  row: HomeSectionPlacement; onChange: (patch: Partial<Omit<HomeSectionPlacement, 'id'>>) => void;
}) {
  function select<K extends keyof typeof options>(field: K, label: string, defaultValue: string) {
    return <label className="layout-field" key={field}>{label}
      <select value={row[field] ?? defaultValue} onChange={event => onChange({ [field]: event.target.value })}>
        {Object.entries(options[field]).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>;
  }
  return <div className="layout-settings-grid">
    {select('width', 'Genişlik', 'default')}
    {select('spacing', 'Boşluq', 'default')}
    {select('device', 'Cihaz', 'all')}
    {select('surface', 'Fon və çərçivə', 'default')}
    {productGridSections.has(row.id) && <>
      {select('columns', 'Kompüterdə məhsul sütunu', 'default')}
      {select('mobileColumns', 'Mobildə məhsul sütunu', 'default')}
    </>}
  </div>;
}
