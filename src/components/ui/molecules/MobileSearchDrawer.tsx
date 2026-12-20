// src/components/ui/molecules/MobileSearchDrawer.tsx
'use client';

import { motion, AnimatePresence } from '@/lib/motion';
import { useState, useEffect, useMemo } from 'react';
import { Search, X, TrendingUp, Clock, ChevronRight } from 'lucide-react';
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
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Həm xarici (props), həm daxili idarəetməyə uyğunluq
  const isControlled = externalIsOpen !== undefined;
  const showDrawer = isControlled ? externalIsOpen : internalIsOpen;

  const handleClose = () => {
    if (isControlled) {
      externalOnClose?.();
    } else {
      setInternalIsOpen(false);
    }
  };

  useEffect(() => {
    try {
      const stored = localStorage.getItem('recentSearches');
      if (stored) {
        setRecentSearches(JSON.parse(stored));
      }
    } catch {
      // localStorage xətalarını nəzərə almamaq üçün
    }
  }, []);

  const handleSearch = (term: string) => {
    if (term.trim()) {
      const updated = [term, ...recentSearches.filter((s) => s !== term)].slice(0, 5);
      setRecentSearches(updated);
      try {
        localStorage.setItem('recentSearches', JSON.stringify(updated));
      } catch {}
      router.push(`/products?search=${encodeURIComponent(term)}`);
      handleClose();
      setQuery('');
    }
  };

  const handleClearRecent = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('recentSearches');
    } catch {}
  };

  // Məhsullar üzrə sürətli axtarış nəticəsi
  const matchedProducts = useMemo(() => {
    if (!query.trim() || !products.length) return [];
    const q = query.toLowerCase();
    return products
      .filter((p) => p.name?.toLowerCase().includes(q) || p.originRegion?.toLowerCase().includes(q))
      .slice(0, 4);
  }, [query, products]);

  return (
    <>
      {/* Sərbəst istifadə edildikdə açma düyməsi */}
      {!isControlled && (
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setInternalIsOpen(true)}
          className="md:hidden p-2 rounded-xl hover:bg-slate-100 transition-colors"
          aria-label="Axtarış"
        >
          <Search className="w-5 h-5 text-slate-600" />
        </motion.button>
      )}

      {/* Drawer */}
      <AnimatePresence>
        {showDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleClose}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50"
            />
            <motion.div
              initial={{ y: '-100%' }}
              animate={{ y: 0 }}
              exit={{ y: '-100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="fixed top-0 left-0 right-0 bg-white z-50 shadow-2xl rounded-b-3xl max-h-[85vh] flex flex-col"
            >
              {/* Search Input */}
              <div className="p-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={handleClose}
                    className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
                  >
                    <X className="w-6 h-6" />
                  </motion.button>
                  <div className="flex-1 relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearch(query)}
                      placeholder="Təbii kənd məhsulu axtarın..."
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-100 text-slate-800 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                      autoFocus
                    />
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleSearch(query)}
                    className="bg-emerald-600 text-white px-4 py-2.5 rounded-2xl text-sm font-semibold shadow-sm hover:bg-emerald-700 transition-colors"
                  >
                    Axtar
                  </motion.button>
                </div>
              </div>

              {/* Nəticələr və Təkliflər */}
              <div className="p-4 overflow-y-auto space-y-5">
                {/* Real-time Məhsul Nəticələri */}
                {matchedProducts.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                      Tapılan Məhsullar
                    </h3>
                    <div className="divide-y divide-slate-100">
                      {matchedProducts.map((p) => {
                        const img = p.images?.[0]?.url || p.image;
                        return (
                          <div
                            key={p.id}
                            onClick={() => {
                              router.push(`/products/${p.id}`);
                              handleClose();
                            }}
                            className="py-2.5 flex items-center gap-3 cursor-pointer hover:bg-slate-50 rounded-xl px-2 transition-colors"
                          >
                            <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                              {img && <Image src={img} alt={p.name} fill className="object-cover" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-slate-800 truncate">{p.name}</p>
                              <p className="text-xs text-emerald-600 font-bold">₼{p.basePrice}</p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Populyar axtarışlar */}
                {suggestions.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-2.5">
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Populyar Axtarışlar
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {suggestions.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => handleSearch(item.term)}
                          className="px-3.5 py-1.5 bg-ui-tint border border-slate-200/60 rounded-full text-xs font-medium text-slate-700 hover:border-emerald-500 hover:text-emerald-700 transition-colors"
                        >
                          {item.term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Son axtarışlar */}
                {recentSearches.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Son Axtarışlar
                        </h3>
                      </div>
                      <button
                        onClick={handleClearRecent}
                        className="text-xs text-rose-500 hover:underline"
                      >
                        Təmizlə
                      </button>
                    </div>
                    <div className="space-y-1">
                      {recentSearches.map((term, index) => (
                        <div
                          key={index}
                          onClick={() => handleSearch(term)}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 text-left cursor-pointer transition-colors"
                        >
                          <span className="text-sm text-slate-700">{term}</span>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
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