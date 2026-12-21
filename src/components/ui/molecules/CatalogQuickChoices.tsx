'use client';

import { ArrowUpRight, BadgePercent, ShoppingBasket, Star, Wallet } from 'lucide-react';
import type { FilterState } from '@/utils/useProductFilter';

const choices = [
  { id: 'budget', label: '20 ₼-dək', hint: 'Büdcəyə uyğun', icon: Wallet, patch: { minPrice: '', maxPrice: '20', stockFilter: 'in_stock' } },
  { id: 'sale', label: 'Endirimdə', hint: 'Stokda olan təkliflər', icon: BadgePercent, patch: { discountOnly: true, stockFilter: 'in_stock' } },
  { id: 'rated', label: 'Yüksək reytinqli', hint: '4 ulduz və üzəri', icon: Star, patch: { minRating: '4', sortKey: 'rating', stockFilter: 'in_stock' } },
] as const;

export function CatalogQuickChoices({ filters, onChange }: {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
}) {
  return (
    <section aria-label="Sürətli məhsul seçimləri" className="ui-panel grid gap-store p-store sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
      <p className="flex items-center gap-2 font-semibold text-ui-ink"><ShoppingBasket size={18} aria-hidden="true" /> Sürətli seçim</p>
      <ul className="grid min-w-0 gap-2 sm:grid-cols-3">
        {choices.map(({ id, label, hint, icon: Icon, patch }) => {
          const applied = Object.entries(patch).every(([key, value]) => filters[key as keyof FilterState] === value);
          return (
            <li key={id} className="min-w-0">
              <button type="button" aria-pressed={applied}
                className="flex min-h-12 w-full items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-tint px-3 py-2 text-left text-ui-ink transition-colors duration-ui aria-pressed:border-ui-brand aria-pressed:bg-ui-brand aria-pressed:text-ui-on-brand"
                onClick={() => onChange(applied ? { ...filters,
                  ...(id === 'budget' ? { maxPrice: '' } : id === 'sale' ? { discountOnly: false } : { minRating: '', sortKey: 'newest' }),
                } : { ...filters, ...patch })}>
                <Icon size={18} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1"><strong className="block text-sm">{label}</strong><span className="text-xs opacity-85">{hint}</span></span>
                <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
