'use client';

import { useId, useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronRight, Grid2X2, Search } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import type { Category } from '@/lib/types';
import styles from './category-directory.module.css';

export function CategoryDirectory({ categories, pathname, onNavigate, compact = false }: {
  categories: readonly Category[];
  pathname: string;
  onNavigate: () => void;
  compact?: boolean;
}) {
  const listId = useId();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const available = useMemo(
    () => categories.filter(category => !category.archived && category.isActive !== false),
    [categories],
  );
  const term = search.trim().toLocaleLowerCase('az');
  const matched = term
    ? available.filter(category => category.name.toLocaleLowerCase('az').includes(term))
    : available;
  const initialCount = compact ? 4 : 8;
  const visible = expanded || term ? matched : matched.slice(0, initialCount);

  return (
    <section className={styles.directory} data-compact={compact} aria-label="Kateqoriyalar">
      <Link href="/categories" className={styles.all} onClick={onNavigate}>
        <span className={styles.allIcon}><Grid2X2 size={20} aria-hidden="true" /></span>
        <span><strong>Bütün kateqoriyalar</strong><small>{available.length} kateqoriya</small></span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </Link>

      {available.length > 8 && (
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="Kateqoriya axtar"
            placeholder="Kateqoriya axtar"
            value={search}
            maxLength={100}
            onChange={event => setSearch(event.target.value)}
          />
        </label>
      )}

      <div id={listId} className={styles.grid}>
        {visible.map((category, index) => {
          const href = `/categories/${category.slug || category.id}`;
          return (
            <Link
              href={href}
              key={category.id}
              onClick={onNavigate}
              prefetch={false}
              aria-current={pathname === href ? 'page' : undefined}
              className={styles.category}
              style={{ '--ci': index } as CSSProperties}
            >
              <span className={styles.photo}>
                <Image
                  src={category.image || category.imageUrl || categoryPhoto(category)}
                  fallback={categoryPhoto(category)}
                  alt=""
                  fill
                  sizes="48px"
                  className={styles.image}
                />
              </span>
              <strong>{category.name}</strong>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          );
        })}
      </div>

      {!matched.length && <p className={styles.empty}>{term ? 'Uyğun kateqoriya tapılmadı.' : 'Kateqoriyalar hazırda yüklənməyib.'}</p>}

      {!term && matched.length > initialCount && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? 'Daha az göstər' : `Daha çox kateqoriya (${matched.length - initialCount})`}
          <ChevronDown size={17} aria-hidden="true" />
        </button>
      )}
      <div className={styles.shortcuts}>
        <Link href="/products" className={styles.catalog} onClick={onNavigate}>Bütün məhsullara bax <ChevronRight size={16} aria-hidden="true" /></Link>
        <Link href="/baskets#table-planner" className={styles.catalog} onClick={onNavigate}>Süfrəni hazırla <ChevronRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}
