'use client';

import { useMemo, useState } from 'react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ArrowDownToLine, ArrowUpToLine, Eye, EyeOff, Monitor, Smartphone, Search, RotateCcw, Undo2, Redo2 } from 'lucide-react';
import { homeSections, homeSectionDescriptions, homeSectionEnabled, isHomeSectionVisible, moveHomeSection, resolveHomeSections, productGridSections, type HomeSectionId, type HomeSectionPlacement } from '@/lib/storefront/home-layout';
import type { HomeSettings } from '@/lib/public-settings';
import { DraggableSectionCard } from '@/components/admin/molecules/DraggableSectionCard';
import { SectionConfigPanel } from '@/components/admin/molecules/SectionConfigPanel';
import './home-layout-editor.css';

type Filter = 'all' | 'visible' | 'hidden';
type History = { key: string; past: HomeSectionPlacement[][]; future: HomeSectionPlacement[][] };
const featureKeys = { table: 'heroTableEnabled', stories: 'heroPhotoStoriesEnabled', regions: 'heroRegionCollectionEnabled' } as const;

export function HomeLayoutSettings({ value, onChange, settings, onEnableFeature }: {
  value?: HomeSectionPlacement[]; onChange: (layout: HomeSectionPlacement[]) => void; settings: HomeSettings;
  onEnableFeature: (key: keyof HomeSettings) => void;
}) {
  const rows = useMemo(() => resolveHomeSections(value), [value]);
  const key = JSON.stringify(rows);
  const [history, setHistory] = useState<History>({ key: '', past: [], future: [] });
  const { past, future } = history.key === key ? history : { past: [], future: [] };
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [mobile, setMobile] = useState(true);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [expanded, setExpanded] = useState<HomeSectionId | null>(null);
  const [notice, setNotice] = useState('');
  const filtered = rows.filter(row => {
    const displayed = row.visible && homeSectionEnabled(row.id, settings);
    return (filter === 'all' || (filter === 'visible' ? displayed : !displayed)) &&
      (homeSections[row.id] + ' ' + homeSectionDescriptions[row.id]).toLocaleLowerCase('az').includes(search.trim().toLocaleLowerCase('az'));
  });
  const reorderDisabled = Boolean(search.trim()) || filter !== 'all';
  const active = rows.filter(row => row.visible && homeSectionEnabled(row.id, settings));
  const preview = active.filter(row => isHomeSectionVisible(row, mobile));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  function commit(next: HomeSectionPlacement[], message?: string) {
    next = resolveHomeSections(next);
    if (JSON.stringify(next) === key) return;
    setHistory({ key: JSON.stringify(next), past: [...past.slice(-29), rows], future: [] });
    onChange(next);
    if (message) setNotice(message);
  }
  function undo() {
    const previous = past.at(-1);
    if (!previous) return;
    setHistory({ key: JSON.stringify(previous), past: past.slice(0, -1), future: [rows, ...future] });
    onChange(previous);
    setNotice('Əvvəlki düzülüş bərpa edildi.');
  }
  function redo() {
    const next = future[0];
    if (!next) return;
    setHistory({ key: JSON.stringify(next), past: [...past, rows], future: future.slice(1) });
    onChange(next);
    setNotice('Dəyişiklik yenidən tətbiq edildi.');
  }
  function update(id: HomeSectionId, patch: Partial<Omit<HomeSectionPlacement, 'id'>>) {
    commit(rows.map(row => row.id === id ? { ...row, ...patch } : row));
  }
  function move(id: HomeSectionId, target: HomeSectionId | undefined) {
    if (!target || reorderDisabled) return;
    commit(moveHomeSection(rows, id, target), `${homeSections[id]} yeni mövqeyə keçirildi.`);
  }
  function dragEnd(event: DragEndEvent) {
    const from = rows.find(row => row.id === event.active.id);
    const to = rows.find(row => row.id === event.over?.id);
    if (from && to) move(from.id, to.id);
  }

  return <section className="home-layout-editor" aria-labelledby="home-layout-title">
    <header className="layout-editor-header">
      <div><h2 id="home-layout-title">Ana səhifənin düzülüşü</h2><p>Bölmələri seçin, sıralayın və görünüşünü tənzimləyin.</p></div>
      <div className="layout-history"><button type="button" disabled={!past.length} onClick={undo} aria-label="Geri al"><Undo2 size={18}/></button>
        <button type="button" disabled={!future.length} onClick={redo} aria-label="İrəli al"><Redo2 size={18}/></button>
        <button type="button" onClick={() => commit(resolveHomeSections(undefined), 'Standart düzülüş tətbiq edildi.')}><RotateCcw size={16}/> Standart</button></div>
    </header>
    <div className="layout-summary">
      <div><span>Bölmələr</span><strong>{rows.length}</strong></div>
      <div><span>Aktiv</span><strong>{active.length}</strong></div>
      <div><span>Mobildə</span><strong>{active.filter(row => isHomeSectionVisible(row, true)).length}</strong></div>
      <div><span>Kompüterdə</span><strong>{active.filter(row => isHomeSectionVisible(row, false)).length}</strong></div>
    </div>
    <div className="layout-workspace">
      <div className="layout-list-pane">
        <div className="layout-list-toolbar">
          <label className="layout-search"><Search size={17}/><input type="search" aria-label="Bölmə axtar" placeholder="Bölmə axtar..." value={search} onChange={event => setSearch(event.target.value)}/></label>
          <div className="layout-segment" role="group" aria-label="Bölmə filtri">
            {([['all','Hamısı'],['visible','Aktiv'],['hidden','Gizli']] as const).map(([id,label]) =>
              <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
          </div>
        </div>
        <div className="layout-bulk"><button type="button" onClick={() => commit(rows.map(row => ({ ...row, visible: true })))}><Eye size={15}/> Hamısını göstər</button>
          <button type="button" onClick={() => commit(rows.map(row => ({ ...row, visible: false })))}><EyeOff size={15}/> Hamısını gizlət</button></div>
        {reorderDisabled && <p className="layout-hint">Sıralamaq üçün axtarışı və filtri təmizləyin.</p>}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={filtered.map(row => row.id)} strategy={verticalListSortingStrategy}>
            <ol className="layout-list">
              {filtered.map(row => {
                const index = rows.findIndex(item => item.id === row.id);
                const feature = featureKeys[row.id as keyof typeof featureKeys];
                const enabled = homeSectionEnabled(row.id, settings);
                return <DraggableSectionCard key={row.id} id={row.id} title={homeSections[row.id]} position={index + 1}
                  description={homeSectionDescriptions[row.id]} visible={row.visible} isFirst={index === 0} isLast={index === rows.length - 1}
                  reorderDisabled={reorderDisabled} expanded={expanded === row.id} onToggleVisibility={() => update(row.id, { visible: !row.visible })}
                  onToggleExpand={() => setExpanded(current => current === row.id ? null : row.id)}
                  onMoveUp={() => move(row.id, rows[index - 1]?.id)} onMoveDown={() => move(row.id, rows[index + 1]?.id)}
                  badge={<span className="layout-device-label">{!enabled ? 'Bölmə ayarı bağlıdır' : !row.visible ? 'Gizli' : row.device === 'mobile' ? 'Mobil' : row.device === 'desktop' ? 'Kompüter' : 'Bütün cihazlar'}</span>}>
                  <SectionConfigPanel row={row} onChange={patch => update(row.id, patch)}/>
                  {!enabled && feature && <button type="button" className="layout-enable" onClick={() => onEnableFeature(feature)}>Bölmə ayarını aktiv et</button>}
                  {!reorderDisabled && <div className="layout-bulk"><button type="button" disabled={index === 0} onClick={() => move(row.id, rows[0]?.id)}><ArrowUpToLine size={15}/> Əvvələ</button>
                    <button type="button" disabled={index === rows.length - 1} onClick={() => move(row.id, rows.at(-1)?.id)}><ArrowDownToLine size={15}/> Sona</button>
                    <label className="layout-jump">Mövqe<select value={index} onChange={event => move(row.id, rows[Number(event.target.value)]?.id)}>
                      {rows.map((item, position) => <option key={item.id} value={position}>{position + 1} · {homeSections[item.id]}</option>)}</select></label></div>}
                </DraggableSectionCard>;
              })}
            </ol>
          </SortableContext>
        </DndContext>
        {!filtered.length && <p className="layout-hint">Bu seçimdə bölmə yoxdur.</p>}
      </div>
      <aside className="layout-preview-pane" data-mobile-open={mobilePreviewOpen}>
        <div className="layout-preview-heading"><h3>Struktur önizləməsi</h3><button type="button" className="layout-preview-toggle" aria-expanded={mobilePreviewOpen} onClick={() => setMobilePreviewOpen(open => !open)}>{mobilePreviewOpen ? 'Bağla' : 'Aç'}</button><div className="layout-segment" role="group" aria-label="Önizləmə cihazı">
          <button type="button" aria-label="Mobil önizləmə" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={17}/></button>
          <button type="button" aria-label="Kompüter önizləməsi" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={17}/></button>
        </div></div>
        <p>{preview.length} aktiv bölmə · Məzmun məlumat bazasından asılıdır</p>
        <div className="layout-preview-screen" data-mobile={mobile}>
          <div className="layout-preview-navigation">Yaylaq <span>Naviqasiya</span></div>
          {preview.map(row => <button type="button" key={row.id} data-width={row.width} data-surface={row.surface} data-spacing={row.spacing}
            data-selected={expanded === row.id} onClick={() => { setExpanded(row.id); setFilter('all'); setSearch(''); setMobilePreviewOpen(false); requestAnimationFrame(() =>
              document.getElementById(`layout-row-${row.id}`)?.scrollIntoView({ block: 'nearest' })); }}
            className="layout-preview-block">
            <span>{homeSections[row.id]}</span>
            {productGridSections.has(row.id) && <span className="layout-preview-products" style={{ gridTemplateColumns: `repeat(${mobile ? (row.mobileColumns === '1' ? 1 : 2) : (row.columns === 'default' || !row.columns ? 4 : Number(row.columns))}, minmax(0, 1fr))` }}>
              {Array.from({length: mobile ? (row.mobileColumns === '1' ? 1 : 2) : (row.columns === 'default' || !row.columns ? 4 : Number(row.columns))}, (_, index) => <i key={index}/>)}
            </span>}
          </button>)}
          {!preview.length && <p className="layout-hint">Bu cihazda aktiv bölmə yoxdur.</p>}
          <div className="layout-preview-navigation">Alt menyu</div>
        </div>
        <a href="/" target="_blank" rel="noreferrer" className="layout-live-link">Saxlanmış vitrinə bax ↗</a>
      </aside>
    </div>
    <p role="status" className="layout-hint">{notice || 'Dəyişiklikləri yayımlamaq üçün səhifədə Yadda saxla düyməsini seçin.'}</p>
  </section>;
}
