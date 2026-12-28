'use client';

import { useLocalStorage } from '@/hooks/useLocalStorage';
import { AnimatePresence, motion } from '@/lib/motion';
import { useMemo, useState } from 'react';
import { ChevronRight, Clock, Search, TrendingUp, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Image from '@/components/StorefrontImage';
import type { Product } from '@/lib/store';

interface SearchSuggestion {
  id: string;
  term: string;
  type: 'trending' | 'recent';
}

const suggestions: SearchSuggestion[] = [
  { id: '1', term: 'Bal', type: 'trending' },
  { id: '2', term: 'Qaymaq', type: 'trending' },
  { id: '3', term: 'Pendir', type: 'trending' },
  { id: '4', term: 'Kərə yağı', type: 'recent' },
  { id: '5', term: 'Gədəbəy kartofu', type: 'recent' },
];

export interface MobileSearchDrawerProps {
  isOpen?: boolean;
  onClose?: () => void;
  products?: Product[];
}

export function MobileSearchDrawer({
  isOpen: externalIsOpen,
  onClose: externalOnClose,
  products = [],
}: MobileSearchDrawerProps) {
  const router = useRouter();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [storedSearches, setRecentSearches] = useLocalStorage<string[]>('recentSearches', []);
  const recentSearches = Array.isArray(storedSearches) ? storedSearches : [];

  const isControlled = externalIsOpen !== undefined;
  const showDrawer = isControlled ? externalIsOpen : internalIsOpen;

  const handleClose = () => {
    if (isControlled) externalOnClose?.();
    else setInternalIsOpen(false);
  };

  const handleSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = [clean, ...recentSearches.filter(s => s !== clean)].slice(0, 5);
    setRecentSearches(updated);
    router.push(`/products?search=${encodeURIComponent(clean)}`);
    handleClose();
    setQuery('');
  };

  const matchedProducts = useMemo(() => {
    if (!query.trim() || !products.length) return [];
    const q = query.toLowerCase();
    return products
      .filter(p => p.name?.toLowerCase().includes(q) || p.originRegion?.toLowerCase().includes(q))
      .slice(0, 5);
  }, [query, products]);

  return (
    <>
      {!isControlled && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => setInternalIsOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-full border border-[#0e2419]/15 bg-[#f9f7f2] text-[#0e2419] md:hidden"
          aria-label="Axtarış"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </motion.button>
      )}

      <AnimatePresence>
        {showDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={handleClose}
              className="fixed inset-0 z-50 bg-[#0e2419]/60 backdrop-blur-[3px]"
            />
            <motion.div
              initial={{ y: '-100%', opacity: 0.85 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '-100%', opacity: 0.85 }}
              transition={{ type: 'spring', damping: 30, stiffness: 290 }}
              className="fixed inset-x-0 top-0 z-50 flex max-h-[86dvh] flex-col rounded-b-[1.75rem] border-b border-[#0e2419]/12 bg-[#f6f2e8] text-[#0e2419] shadow-[0_24px_60px_-24px_rgba(14,36,25,0.45)]"
            >
              <div className="border-b border-[#0e2419]/10 p-4">
                <div className="flex items-center gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={handleClose}
                    aria-label="Axtarışı bağla"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0e2419]/15 bg-[#efeae0] text-[#0e2419]"
                  >
                    <X className="h-5 w-5" />
                  </motion.button>
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4c6054]" />
                    <input
                      type="text"
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSearch(query)}
                      placeholder="Bölgə və ya məhsul axtar…"
                      className="w-full rounded-full border border-[#0e2419]/15 bg-[#f9f7f2] py-2.5 pl-10 pr-4 text-sm text-[#0e2419] placeholder:text-[#4c6054]/70 focus:border-[#1a402d] focus:outline-none"
                      autoFocus
                    />
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleSearch(query)}
                    className="rounded-full bg-[#0e2419] px-4 py-2.5 text-sm font-bold text-[#e8cd82]"
                  >
                    Axtar
                  </motion.button>
                </div>
              </div>

              <div className="space-y-5 overflow-y-auto p-4">
                {matchedProducts.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#4c6054]">
                        Tapılan Məhsullar
                      </h3>
                      <span className="rounded-full bg-[#efeae0] px-2 py-0.5 text-[10px] font-bold text-[#0e2419]">
                        {matchedProducts.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {matchedProducts.map((p, idx) => {
                        const img = p.images?.[0]?.url || p.image;
                        return (
                          <motion.button
                            key={p.id}
                            type="button"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.04 }}
                            onClick={() => {
                              router.push(`/products/${p.id}`);
                              handleClose();
                            }}
                            className="flex w-full items-center gap-3 rounded-2xl border border-[#0e2419]/10 bg-[#f9f7f2] p-2.5 text-left transition-colors hover:bg-[#efeae0]"
                          >
                            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#efeae0]">
                              {img && <Image src={img} alt={p.name} fill className="object-cover" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-[#0e2419]">{p.name}</p>
                              <p className="text-xs font-extrabold text-[#9b6b1d]">₼{p.basePrice}</p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#4c6054]" />
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-[#9b6b1d]" />
                    <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#4c6054]">
                      Populyar Axtarışlar
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSearch(item.term)}
                        className="rounded-full border border-[#0e2419]/14 bg-[#f9f7f2] px-3.5 py-1.5 text-xs font-bold text-[#0e2419] transition-transform active:scale-95 hover:border-[#0e2419]"
                      >
                        {item.term}
                      </button>
                    ))}
                  </div>
                </div>

                {recentSearches.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#4c6054]" />
                        <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#4c6054]">
                          Son Axtarışlar
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRecentSearches([])}
                        className="text-xs font-bold text-[#7f1d2d] underline"
                      >
                        Təmizlə
                      </button>
                    </div>
                    <div className="space-y-1">
                      {recentSearches.map((term, index) => (
                        <button
                          key={`${term}-${index}`}
                          type="button"
                          onClick={() => handleSearch(term)}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm font-semibold text-[#0e2419] transition-colors hover:bg-[#efeae0]"
                        >
                          <span>{term}</span>
                          <ChevronRight className="h-4 w-4 text-[#4c6054]" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}