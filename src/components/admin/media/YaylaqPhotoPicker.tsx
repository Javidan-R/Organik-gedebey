'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown, ImageIcon, Search } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { yaylaqPhotoOptions, type YaylaqPhoto, type YaylaqPhotoCategory } from '@/data/yaylaq-photography';

const categories: ReadonlyArray<{ id: YaylaqPhotoCategory; label: string }> = [
  { id: 'hero', label: 'Yaylaq mənzərələri' },
  { id: 'basket', label: 'Kənd səbətləri' },
  { id: 'table', label: 'Süfrələr' },
  { id: 'product', label: 'Məhsullar' },
];

const PAGE_SIZE = 6;

export function YaylaqPhotoPicker({
  value,
  onSelect,
  allowedCategories,
}: {
  value?: string;
  onSelect: (photo: YaylaqPhoto) => void;
  allowedCategories?: readonly YaylaqPhotoCategory[];
}) {
  const id = useId();
  const available = allowedCategories
    ? categories.filter(category => allowedCategories.includes(category.id))
    : categories;
  const selection = yaylaqPhotoOptions.find(photo => photo.src === value);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<YaylaqPhotoCategory>(
    selection && available.some(item => item.id === selection.category)
      ? selection.category
      : available[0]?.id ?? 'hero',
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const matches = open ? yaylaqPhotoOptions.filter(photo =>
    photo.category === category && photo.label.toLocaleLowerCase('az').includes(search.trim().toLocaleLowerCase('az')),
  ) : [];
  const pageCount = Math.ceil(matches.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(0, pageCount - 1));

  return (
    <section className="min-w-0 rounded-ui-sm border border-ui-line bg-ui-surface text-ui-ink">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(current => !current)}
        className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-semibold"
      >
        <ImageIcon className="size-4 shrink-0 text-ui-brand" aria-hidden />
        <span className="min-w-0 flex-1">Yaylaq şəkil kitabxanası</span>
        <ChevronDown className={`size-4 shrink-0 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {selection && (
        <p className="px-3 pb-2 text-xs text-ui-muted">Seçilib: {selection.label}</p>
      )}
      {open && (
        <div id={id} className="space-y-3 border-t border-ui-line p-3">
          <div className="flex flex-wrap gap-1" aria-label="Şəkil kateqoriyası">
            {available.map(item => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === category}
                className="min-h-11 rounded-ui-sm border border-ui-line px-2 text-xs font-medium aria-pressed:bg-ui-brand aria-pressed:text-ui-on-brand"
                onClick={() => { setCategory(item.id); setSearch(''); setPage(0); }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="flex min-w-0 items-center gap-2 rounded-ui-sm border border-ui-line px-2">
            <Search className="size-4 shrink-0 text-ui-muted" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={event => { setSearch(event.target.value); setPage(0); }}
              placeholder="Şəkil axtar"
              aria-label="Kitabxanada şəkil axtar"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-sm"
            />
          </label>
          <p className="text-xs text-ui-muted" role="status">{matches.length} şəkil</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {matches.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(photo => (
              <button
                key={photo.src}
                type="button"
                aria-pressed={value === photo.src}
                className="group relative min-w-0 overflow-hidden rounded-ui-sm border border-ui-line text-left aria-pressed:border-ui-brand aria-pressed:ring-1 aria-pressed:ring-ui-brand"
                onClick={() => onSelect(photo)}
              >
                <span className={`relative block overflow-hidden ${photo.category === 'product' ? 'aspect-square' : 'aspect-video'}`}>
                  <Image src={photo.src} alt="" fill sizes="(max-width: 640px) 40vw, 180px"
                    className="object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105" />
                </span>
                {value === photo.src && <Check className="absolute right-1 top-1 size-6 rounded-full bg-ui-brand p-1 text-ui-on-brand" aria-hidden />}
                <span className="block break-words p-2 text-xs font-medium">{photo.label}</span>
              </button>
            ))}
          </div>
          {!matches.length && <p className="py-4 text-center text-sm text-ui-muted">Uyğun şəkil tapılmadı.</p>}
          {pageCount > 1 && (
            <nav aria-label="Şəkil səhifələri" className="flex items-center justify-between gap-2">
              <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}
                className="min-h-11 rounded-ui-sm border border-ui-line px-3 text-xs disabled:opacity-40">Əvvəlki</button>
              <span className="text-xs tabular-nums text-ui-muted">{currentPage + 1} / {pageCount}</span>
              <button type="button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}
                className="min-h-11 rounded-ui-sm border border-ui-line px-3 text-xs disabled:opacity-40">Növbəti</button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}
