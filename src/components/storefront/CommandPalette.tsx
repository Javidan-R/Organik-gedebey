"use client";

// CommandPalette — storefront üçün premium ⌘K axtarış/keçid paneli.
// Mənbələr: sürətli keçidlər, son axtarışlar, canlı məhsul axtarışı (/api/products?search=).
// Klaviatura: ↑/↓ naviqasiya, Enter seç, Esc bağla, ⌘K|Ctrl+K|/ aç.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  ArrowRight,
  CornerDownLeft,
  Package,
  ShoppingCart,
  Home,
  Sparkles,
  Clock,
  X,
  LayoutGrid,
  Gift,
  User,
  Flame,
} from "lucide-react";
import { getFirstImageUrl } from "@/utils/product";
import "./command-palette.css";

const RECENT_KEY = "yaylaq-cmdk-recent";
const MAX_RECENT = 6;
const DEBOUNCE_MS = 250;
const EMPTY_PRODUCTS: ApiProduct[] = [];

type PaletteItem = {
  id: string;
  kind: "action" | "product" | "see-all" | "recent";
  label: string;
  hint?: string;
  href: string;
  image?: string;
  price?: number;
  icon?: React.ReactNode;
};

type ApiProduct = {
  id: string;
  name: string;
  slug?: string;
  price?: number;
  basePrice?: number;
  images?: Array<{ url?: string }> | string[];
  category?: { name?: string } | null;
};

function readRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function pushRecent(term: string) {
  const clean = term.trim().slice(0, 100);
  if (!clean) return;
  try {
    const next = [clean, ...readRecents().filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage dolu və ya əlçatan deyil — səssiz keç */
  }
}

const QUICK_ACTIONS: PaletteItem[] = [
  { id: "a-home", kind: "action", label: "Ana səhifə", hint: "İlk səhifəyə qayıt", href: "/", icon: <Home className="h-4 w-4" /> },
  { id: "a-products", kind: "action", label: "Bütün məhsullar", hint: "Kataloqu aç", href: "/products", icon: <LayoutGrid className="h-4 w-4" /> },
  { id: "a-sale", kind: "action", label: "Endirimli məhsullar", hint: "Endirimlər bölməsi", href: "/products?sale=1", icon: <Flame className="h-4 w-4" /> },
  { id: "a-baskets", kind: "action", label: "Hədiyyə səbətləri", hint: "Hazır və fərdi səbətlər", href: "/baskets", icon: <Gift className="h-4 w-4" /> },
  { id: "a-cart", kind: "action", label: "Səbətim", hint: "Sifarişi tamamla", href: "/cart", icon: <ShoppingCart className="h-4 w-4" /> },
  { id: "a-account", kind: "action", label: "Hesabım", hint: "Sifarişlər və profil", href: "/account", icon: <User className="h-4 w-4" /> },
];

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setProducts([]);
    setActive(0);
  }, []);

  const openPalette = useCallback(() => {
    setRecents(readRecents());
    setOpen(true);
  }, []);

  // ─── Xarici açar: header axtarış düyməsi `yaylaq:open-cmdk` göndərir ───
  useEffect(() => {
    const onOpen = () => openPalette();
    window.addEventListener("yaylaq:open-cmdk", onOpen);
    return () => window.removeEventListener("yaylaq:open-cmdk", onOpen);
  }, [openPalette]);

  // ─── Qlobal açarlar: ⌘K / Ctrl+K / "/" ───
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) close(); else openPalette();
        return;
      }
      if (e.key === "/" && !typing && !open) {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, openPalette]);

  // Açılanda input-a fokus + body scroll kilidi
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // ─── Debounce-li məhsul axtarışı ───
  // Qısa sorğularda state toxunulmur — köhnə nəticələr `visibleProducts` ilə gizlədilir
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const term = query.trim();
    abortRef.current?.abort();
    if (term.length < 2) return;
    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      try {
        const res = await fetch(
          `/api/products?search=${encodeURIComponent(term)}&limit=8&includeCategories=false`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) throw new Error("search failed");
        const data = await res.json();
        const list = Array.isArray(data?.products) ? (data.products as ApiProduct[]) : [];
        setProducts(list);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) setProducts([]);
      } finally {
        setSearching(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  // ─── Derived: yalnız ≥2 simvollu sorğuda köhnə nəticələr göstərilmir ───
  const hasTerm = query.trim().length >= 2;
  const isSearching = searching && hasTerm;
  const visibleProducts = useMemo(() => (hasTerm ? products : EMPTY_PRODUCTS), [hasTerm, products]);

  // ─── Element siyahısı (naviqasiya üçün yastı) ───
  const items = useMemo<PaletteItem[]>(() => {
    const term = query.trim();
    const list: PaletteItem[] = [];

    if (!term) {
      list.push(...QUICK_ACTIONS);
      for (const r of recents) {
        list.push({
          id: `r-${r}`,
          kind: "recent",
          label: r,
          hint: "Son axtarış",
          href: `/products?q=${encodeURIComponent(r)}`,
          icon: <Clock className="h-4 w-4" />,
        });
      }
      return list;
    }

    if (isSearching) {
      list.push({ id: "loading", kind: "action", label: "Axtarılır…", hint: "", href: "#", icon: <Search className="h-4 w-4 animate-pulse" /> });
    }

    for (const p of visibleProducts) {
      const slug = p.slug || p.id;
      list.push({
        id: `p-${p.id}`,
        kind: "product",
        label: p.name,
        hint: p.category?.name,
        href: `/products/${encodeURIComponent(slug)}`,
        image: getFirstImageUrl(p as never) || undefined,
        price: Number(p.price ?? p.basePrice ?? 0),
        icon: <Package className="h-4 w-4" />,
      });
    }

    if (term.length >= 2) {
      list.push({
        id: "see-all",
        kind: "see-all",
        label: `"${term}" üzrə bütün nəticələr`,
        hint: "Kataloqda aç",
        href: `/products?q=${encodeURIComponent(term)}`,
        icon: <ArrowRight className="h-4 w-4" />,
      });
    }
    return list;
  }, [query, isSearching, visibleProducts, recents]);

  // Aktiv indeks həmişə siyahı hüdudlarında qalır (effect-siz clamp)
  const activeIndex = Math.min(active, Math.max(0, items.length - 1));

  // Aktiv element siyahıda görünmürsə scroll et
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const go = useCallback(
    (item: PaletteItem | undefined) => {
      if (!item || item.href === "#") return;
      if (item.kind === "product" || item.kind === "see-all" || item.kind === "recent") {
        const term = query.trim();
        if (term) pushRecent(term);
      }
      close();
      router.push(item.href);
    },
    [close, router, query]
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      go(items[activeIndex]);
    }
  };

  if (!open) return null;

  return (
    <div className="cmdk-root" role="presentation">
      <button
        type="button"
        aria-label="Axtarışı bağla"
        className="cmdk-backdrop"
        onClick={close}
      />
      <div
        className="cmdk-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Sürətli axtarış"
      >
        <div className="cmdk-search">
          <Search className="cmdk-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={items[activeIndex] ? `cmdk-opt-${items[activeIndex].id}` : undefined}
            value={query}
            onChange={(e) => { const v = e.target.value; setQuery(v); setActive(0); if (v.trim().length < 2) { setProducts([]); setSearching(false); } }}
            onKeyDown={onKeyDown}
            placeholder="Məhsul, kateqoriya axtar… və ya keçid seç"
            className="cmdk-input"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button type="button" className="cmdk-clear" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Təmizlə">
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="cmdk-kbd">ESC</kbd>
        </div>

        <div ref={listRef} id="cmdk-list" role="listbox" className="cmdk-list">
          {items.length === 0 && !searching && (
            <p className="cmdk-empty">Nəticə tapılmadı — başqa söz yoxlayın.</p>
          )}
          {items.map((item, idx) => (
            <button
              key={item.id}
              id={`cmdk-opt-${item.id}`}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              data-idx={idx}
              onMouseEnter={() => setActive(idx)}
              onClick={() => go(item)}
              className={`cmdk-item ${idx === activeIndex ? "cmdk-item-active" : ""} ${item.kind === "product" ? "cmdk-item-product" : ""}`}
            >
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt="" className="cmdk-thumb" loading="lazy" />
              ) : (
                <span className="cmdk-icon">{item.icon}</span>
              )}
              <span className="cmdk-text">
                <span className="cmdk-label">{item.label}</span>
                {item.hint && <span className="cmdk-hint">{item.hint}</span>}
              </span>
              {item.price != null && item.price > 0 && (
                <span className="cmdk-price">{item.price.toFixed(2)} ₼</span>
              )}
              {item.kind === "see-all" && <ArrowRight className="cmdk-arrow" aria-hidden="true" />}
            </button>
          ))}
        </div>

        <div className="cmdk-footer">
          <span className="cmdk-hint-chip"><kbd>↑↓</kbd> naviqasiya</span>
          <span className="cmdk-hint-chip"><kbd>↵</kbd> aç</span>
          <span className="cmdk-hint-chip"><CornerDownLeft className="h-3 w-3" /> və ya klik</span>
          <span className="cmdk-hint-chip cmdk-hint-right"><Sparkles className="h-3 w-3" /> ⌘K ilə aç</span>
        </div>
      </div>
    </div>
  );
}
