"use client";

/**
 * Sabahkı Mağaza Sifarişi — axşam menyusu.
 * Adminlər axşam saatlarında sabah mağazaya düşəcək məhsulları
 * kateqoriya üzrə (meyvə-tərəvəz, göyərti, çərəz-lavaş və s.) planlaşdırır.
 * Səhər "Qəbul et" basılanda stok artır, mal qəbulu tarixçəsinə yazılır
 * və məhsullar "Bu Gün Gələnlər" statusuna keçir.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import toast from "react-hot-toast";
import {
  CalendarClock,
  Search,
  Plus,
  Minus,
  PackageCheck,
  Trash2,
  XCircle,
  RefreshCw,
  CheckCircle2,
  ClipboardList,
  Info,
  Banknote,
  Boxes,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Copy,
  Layers,
} from "lucide-react";
import { adminFetch } from "@/lib/fetch-admin";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { formatCurrency } from "@/utils/product";
import { WhatsAppShareButton } from "@/components/admin/WhatsAppShareButton";
import {
  storeOrderWhatsappText,
  type StoreOrderShareItem,
} from "@/lib/whatsapp-share";

// ── Types ────────────────────────────────────────────────────────────────
type PlanStatus = "PLANNED" | "RECEIVED" | "CANCELLED";

interface PlanItem {
  id: string;
  planDate: string;
  productId: string;
  variantId: string;
  quantity: number;
  unitCost: string | null;
  note: string | null;
  status: PlanStatus;
  receivedAt: string | null;
  productName: string;
  productSlug: string;
  productImage: string | null;
  productIsFresh: boolean;
  categoryId: string | null;
  categoryName: string;
  variantName: string;
  variantStock: number;
  variantUnit: string | null;
  variantPrice: string;
  variantCost: string | null;
}

interface CatalogVariant {
  id: string;
  name: string;
  stock: number;
  unit: string | null;
  basePrice: string;
  costPrice: string | null;
  sku: string | null;
  isDefault: boolean;
}

interface CatalogEntry {
  productId: string;
  productName: string;
  slug: string;
  categoryId: string | null;
  categoryName: string;
  imageUrl: string | null;
  basePrice: string;
  isNewArrival: boolean;
  variants: CatalogVariant[];
}

// ── Helpers ──────────────────────────────────────────────────────────────
/** Baku vaxtı ilə YYYY-MM-DD (server TZ-dən asılı olmayaraq) */
function bakuDate(addDays = 0): string {
  const d = new Date(Date.now() + 4 * 3_600_000 + addDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function fmtDateLong(iso: string): string {
  try {
    return new Date(`${iso}T12:00:00+04:00`).toLocaleDateString("az-AZ", {
      day: "numeric",
      month: "long",
      weekday: "long",
    });
  } catch {
    return iso;
  }
}

/** YYYY-MM-DD tarixini N gün sürüşdürür (keçmişə də icazə var — tarixçə üçün) */
function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const STATUS_META: Record<
  PlanStatus,
  { label: string; cls: string; dot: string }
> = {
  PLANNED: {
    label: "Planlaşdırılıb",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-400",
  },
  RECEIVED: {
    label: "Qəbul olundu",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  CANCELLED: {
    label: "Ləğv edilib",
    cls: "bg-slate-100 text-slate-500 border-slate-200",
    dot: "bg-slate-300",
  },
};

// ── Page ─────────────────────────────────────────────────────────────────
export default function StoreOrderPage() {
  const [date, setDate] = useState(() => bakuDate(1)); // susmaya görə sabah
  const [items, setItems] = useState<PlanItem[]>([]);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(true);

  // Kompozitor vəziyyəti
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [sel, setSel] = useState<CatalogEntry | null>(null);
  const [selVariant, setSelVariant] = useState<string>("");
  const [qty, setQty] = useState(1);
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);
  // Sətir daxili redaktə (qeyd + alış qiyməti)
  const [editId, setEditId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState("");
  const [editCost, setEditCost] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PlanStatus>("all");
  const [copying, setCopying] = useState(false);
  const [catBusy, setCatBusy] = useState<string | null>(null);

  // Kompozitor rejimi: mövcud kataloq / kataloqda olmayan yeni məhsul
  const [mode, setMode] = useState<"catalog" | "new">("catalog");
  const [catOptions, setCatOptions] = useState<{ id: string; name: string }[]>([]);
  const [np, setNp] = useState({
    name: "",
    categoryId: "",
    variantName: "",
    unit: "",
    price: "",
    cost: "",
  });
  // Mövcud məhsula yeni variant (selVariant === "__new__" sentinel)
  const [nv, setNv] = useState({ name: "", unit: "", price: "", cost: "" });

  const today = bakuDate(0);

  // ── Yükləmə ──
  const loadItems = useCallback(async (d: string) => {
    setLoading(true);
    try {
      const rows = await adminFetch<PlanItem[]>(
        `/api/admin/store-orders?date=${d}`,
      );
      setItems(rows);
    } catch {
      toast.error("Plan yüklənmədi");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const rows = await adminFetch<CatalogEntry[]>(
        "/api/admin/store-orders?view=catalog",
      );
      setCatalog(rows);
    } catch {
      toast.error("Kataloq yüklənmədi");
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const rows = await adminFetch<{ id: string; name: string }[]>(
        "/api/admin/store-orders?view=categories",
      );
      setCatOptions(rows);
    } catch {
      /* kateqoriya seçimi opsionaldır — səhifə işləməyə davam edir */
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadItems(date), 0);
    return () => window.clearTimeout(t);
  }, [date, loadItems]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadCatalog(), 0);
    return () => window.clearTimeout(t);
  }, [loadCatalog]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadCategories(), 0);
    return () => window.clearTimeout(t);
  }, [loadCategories]);

  // Mobil pull-to-refresh — siyahı + kataloq birlikdə yenilənir
  const pull = usePullToRefresh(async () => {
    await Promise.all([loadItems(date), loadCatalog()]);
  });

  // ── Statistika ──
  const stats = useMemo(() => {
    const open = items.filter((i) => i.status === "PLANNED");
    const received = items.filter((i) => i.status === "RECEIVED");
    const totalQty = open.reduce((s, i) => s + i.quantity, 0);
    const estCost = open.reduce(
      (s, i) => s + (i.unitCost ? Number(i.unitCost) * i.quantity : 0),
      0,
    );
    return {
      openCount: open.length,
      receivedCount: received.length,
      totalQty,
      estCost,
      allCount: items.length,
    };
  }, [items]);

  /* Hər məhsul üçün açıq plandakı cəmi miqdar — kataloq kartında
     "Planda · N ədəd" badge-i üçün */
  const productPlannedQty = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of items) {
      if (i.status !== "PLANNED") continue;
      map.set(i.productId, (map.get(i.productId) ?? 0) + i.quantity);
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(
    () =>
      statusFilter === "all"
        ? items
        : items.filter((i) => i.status === statusFilter),
    [items, statusFilter],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, PlanItem[]>();
    for (const i of filteredItems) {
      const key = i.categoryName || "Digər";
      const arr = map.get(key) ?? [];
      arr.push(i);
      map.set(key, arr);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, "az"));
  }, [filteredItems]);

  const categories = useMemo(() => {
    const set = new Map<string, string>();
    for (const c of catalog) set.set(c.categoryName, c.categoryName);
    return [...set.entries()].sort((a, b) => a[1].localeCompare(b[1], "az"));
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((c) => {
      if (catFilter !== "all" && c.categoryName !== catFilter) return false;
      if (!q) return true;
      return (
        c.productName.toLowerCase().includes(q) ||
        c.categoryName.toLowerCase().includes(q) ||
        c.variants.some((v) => v.name.toLowerCase().includes(q))
      );
    });
  }, [catalog, search, catFilter]);

  const selVariantObj = useMemo(
    () => sel?.variants.find((v) => v.id === selVariant) ?? null,
    [sel, selVariant],
  );

  /* ── Əməliyyatlar ── */
  /* Seçilmiş tarixdən bir gün əvvəlki planı cari günə köçürür —
     adətən eyni təchizatçılar/günlər təkrarlanır. */
  const copyPreviousDay = async () => {
    const prev = shiftDate(date, -1);
    setCopying(true);
    try {
      const rows = await adminFetch<PlanItem[]>(
        `/api/admin/store-orders?date=${prev}`,
      );
      const copyable = rows.filter((r) => r.status !== "CANCELLED");
      if (copyable.length === 0) {
        toast("Əvvəlki günün planında köçürüləcək sətir yoxdur");
        return;
      }
      let ok = 0;
      let fail = 0;
      for (const r of copyable) {
        try {
          await adminFetch("/api/admin/store-orders", {
            method: "POST",
            body: {
              planDate: date,
              productId: r.productId,
              variantId: r.variantId,
              quantity: r.quantity,
              unitCost: r.unitCost ?? undefined,
              note: r.note ?? undefined,
            },
          });
          ok++;
        } catch {
          fail++;
        }
      }
      if (fail > 0) toast.error(`${ok} sətir köçürüldü, ${fail} xəta verdi`);
      else toast.success(`${ok} sətir köçürüldü`);
      await loadItems(date);
    } catch {
      toast.error("Əvvəlki günün planı yüklənmədi");
    } finally {
      setCopying(false);
    }
  };

  /* Bir kateqoriyanın bütün açıq sətirlərini ardıcıl qəbul edir. */
  const receiveCategory = async (catItems: PlanItem[]) => {
    const open = catItems.filter((i) => i.status === "PLANNED");
    if (open.length === 0) return;
    setCatBusy(open[0].categoryName);
    let ok = 0;
    let fail = 0;
    for (const item of open) {
      try {
        await adminFetch(`/api/admin/store-orders/${item.id}/receive`, {
          method: "POST",
        });
        ok++;
      } catch {
        fail++;
      }
    }
    if (fail > 0) toast.error(`${ok} qəbul olundu, ${fail} xəta verdi`);
    else toast.success(`${ok} sətir qəbul olundu`);
    setCatBusy(null);
    await loadItems(date);
  };

  const addItem = async () => {
    setAdding(true);
    try {
      let body: Record<string, unknown>;
      if (mode === "new") {
        if (np.name.trim().length < 2) {
          toast.error("Məhsul adı ən azı 2 simvol olmalıdır");
          setAdding(false);
          return;
        }
        body = {
          planDate: date,
          quantity: qty,
          note: note.trim() || undefined,
          unitCost: np.cost.trim() || undefined,
          createProduct: {
            name: np.name.trim(),
            categoryId: np.categoryId || null,
            variantName: np.variantName.trim() || undefined,
            unit: np.unit.trim() || undefined,
            price: np.price.trim() || undefined,
            costPrice: np.cost.trim() || undefined,
          },
        };
      } else if (!sel) {
        toast.error("Məhsul seçin");
        setAdding(false);
        return;
      } else if (selVariant === "__new__") {
        if (!nv.name.trim()) {
          toast.error("Yeni variantın adı lazımdır");
          setAdding(false);
          return;
        }
        body = {
          planDate: date,
          productId: sel.productId,
          quantity: qty,
          unitCost: cost.trim() || undefined,
          note: note.trim() || undefined,
          createVariant: {
            name: nv.name.trim(),
            unit: nv.unit.trim() || undefined,
            price: nv.price.trim() || undefined,
            costPrice: nv.cost.trim() || undefined,
          },
        };
      } else {
        if (!selVariantObj) {
          toast.error("Variant seçin");
          setAdding(false);
          return;
        }
        body = {
          planDate: date,
          productId: sel.productId,
          variantId: selVariantObj.id,
          quantity: qty,
          unitCost: cost.trim() || undefined,
          note: note.trim() || undefined,
        };
      }
      await adminFetch("/api/admin/store-orders", { method: "POST", body });
      toast.success(
        mode === "new"
          ? "Yeni məhsul yaradılıb və planda"
          : selVariant === "__new__"
            ? "Yeni variant yaradılıb və planda"
            : "Plana əlavə olundu",
      );
      setSel(null);
      setSelVariant("");
      setQty(1);
      setCost("");
      setNote("");
      setNp({ name: "", categoryId: "", variantName: "", unit: "", price: "", cost: "" });
      setNv({ name: "", unit: "", price: "", cost: "" });
      await Promise.all([loadItems(date), loadCatalog()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Əlavə olunmadı");
    } finally {
      setAdding(false);
    }
  };

  const patchItem = async (item: PlanItem, patch: Record<string, unknown>) => {
    setBusyId(item.id);
    try {
      await adminFetch(`/api/admin/store-orders/${item.id}`, {
        method: "PATCH",
        body: patch,
      });
      await loadItems(date);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Yenilənmə alınmadı");
    } finally {
      setBusyId(null);
    }
  };

  const changeQty = (item: PlanItem, delta: number) => {
    const next = item.quantity + delta;
    if (next < 1) return;
    void patchItem(item, { quantity: next });
  };

  const startEdit = (item: PlanItem) => {
    setEditId(item.id);
    setEditNote(item.note ?? "");
    setEditCost(item.unitCost ?? "");
  };

  const saveEdit = async (item: PlanItem) => {
    const costVal = editCost.trim();
    await patchItem(item, {
      note: editNote.trim() || null,
      unitCost: costVal || null,
    });
    setEditId(null);
  };

  const receiveItem = async (item: PlanItem) => {
    setBusyId(item.id);
    try {
      await adminFetch(`/api/admin/store-orders/${item.id}/receive`, {
        method: "POST",
      });
      toast.success(`${item.productName} qəbul olundu — "Bu Gün Gələnlər"ə əlavə edildi`);
      await loadItems(date);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Qəbul alınmadı");
    } finally {
      setBusyId(null);
    }
  };

  const deleteItem = async (item: PlanItem) => {
    setBusyId(item.id);
    try {
      await adminFetch(`/api/admin/store-orders/${item.id}`, { method: "DELETE" });
      toast.success("Sətir silindi");
      await loadItems(date);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Silinmə alınmadı");
    } finally {
      setBusyId(null);
    }
  };

  const bulkReceive = async () => {
    const open = items.filter((i) => i.status === "PLANNED");
    if (open.length === 0) {
      toast("Qəbul ediləcək açıq sətir yoxdur");
      return;
    }
    if (
      !window.confirm(
        `${fmtDateLong(date)} üçün ${open.length} sətir (${open.reduce((s, i) => s + i.quantity, 0)} ədəd) qəbul edilsin?\n\nStok artırılacaq və məhsullar "Bu Gün Gələnlər"ə keçəcək.`,
      )
    )
      return;
    setBulkBusy(true);
    try {
      const res = await adminFetch<{
        received: number;
        failed: number;
        errors: { id: string; error: string }[];
      }>("/api/admin/store-orders/bulk-receive", {
        method: "POST",
        body: { planDate: date },
      });
      if (res.failed > 0) {
        toast.error(`${res.received} qəbul olundu, ${res.failed} xəta verdi`);
      } else {
        toast.success(`${res.received} sətir qəbul olundu — hamısı "Bu Gün Gələnlər"də`);
      }
      await loadItems(date);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Qəbul alınmadı");
    } finally {
      setBulkBusy(false);
    }
  };

  // ── WhatsApp paylaşma ──
  const shareItems: StoreOrderShareItem[] = items
    .filter((i) => i.status === "PLANNED")
    .map((i) => ({
      name: i.productName,
      variantName: i.variantName,
      quantity: i.quantity,
      unit: i.variantUnit,
      unitCost: i.unitCost,
      note: i.note,
    }));
  const shareText =
    shareItems.length > 0
      ? storeOrderWhatsappText({ date: fmtDateLong(date), items: shareItems })
      : "";

  // ── Render ──
  return (
    <div className="admin-page-enter space-y-4 pb-28 lg:pb-8">
      {pull.element}
      {/* ── Başlıq kartı ── */}
      <section className="admin-plan-hero">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="admin-plan-hero-icon">
              <CalendarClock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Sabahkı Mağaza Sifarişi
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
                Axşam menyusu — sabah mağazaya düşəcək məhsulları kateqoriya üzrə
                planlaşdırın. Qəbul olunanda stok avtomatik artır və məhsullar
                “Bu Gün Gələnlər”ə keçir.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {shareText && (
              <WhatsAppShareButton
                text={shareText}
                label="Sifarişi paylaş"
                size="sm"
              />
            )}
            <button
              onClick={() => setHelpOpen((v) => !v)}
              className="admin-icon-btn"
              title="Necə işləyir?"
              aria-label="Necə işləyir"
            >
              <Info className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                void loadItems(date);
                void loadCatalog();
              }}
              className="admin-icon-btn"
              title="Yenilə"
              aria-label="Yenilə"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tarix seçimi + statistikalar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setDate((d) => shiftDate(d, -1))}
              className="admin-icon-btn"
              title="Əvvəlki gün"
              aria-label="Əvvəlki gün"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <label className="admin-plan-date">
              <CalendarClock className="w-4 h-4 text-emerald-600" />
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="bg-transparent outline-none font-bold text-slate-800"
              />
            </label>
            <button
              onClick={() => setDate((d) => shiftDate(d, 1))}
              className="admin-icon-btn"
              title="Növbəti gün"
              aria-label="Növbəti gün"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={() => setDate(bakuDate(1))}
            className={`admin-chip ${date === bakuDate(1) ? "is-active" : ""}`}
          >
            Sabah
          </button>
          <button
            onClick={() => setDate(today)}
            className={`admin-chip ${date === today ? "is-active" : ""}`}
          >
            Bu gün
          </button>
          <button
            onClick={() => setDate(bakuDate(2))}
            className={`admin-chip ${date === bakuDate(2) ? "is-active" : ""}`}
          >
            Biri gün
          </button>
          <button
            onClick={() => void copyPreviousDay()}
            disabled={copying}
            className="admin-chip"
            title="Bir gün əvvəlki planı bu günə köçür"
          >
            <Copy className="w-3 h-3 inline -mt-0.5 mr-1" />
            {copying ? "Köçürülür…" : "Dünənki plan"}
          </button>
        </div>

        <div className="admin-kpi-grid mt-4">
          <div className="admin-kpi-card">
            <Boxes className="w-4 h-4 text-amber-500" />
            <div>
              <p className="admin-kpi-value">{stats.openCount}</p>
              <p className="admin-kpi-label">Açıq sətir</p>
            </div>
          </div>
          <div className="admin-kpi-card">
            <ClipboardList className="w-4 h-4 text-sky-500" />
            <div>
              <p className="admin-kpi-value">{stats.totalQty}</p>
              <p className="admin-kpi-label">Cəmi ədəd</p>
            </div>
          </div>
          <div className="admin-kpi-card">
            <Banknote className="w-4 h-4 text-emerald-500" />
            <div>
              <p className="admin-kpi-value">
                {stats.estCost > 0 ? formatCurrency(stats.estCost) : "—"}
              </p>
              <p className="admin-kpi-label">Təxmini maya</p>
            </div>
          </div>
          <div className="admin-kpi-card">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <div>
              <p className="admin-kpi-value">{stats.receivedCount}</p>
              <p className="admin-kpi-label">Qəbul olundu</p>
            </div>
          </div>
        </div>

        {stats.openCount > 0 && (
          <button
            onClick={() => void bulkReceive()}
            disabled={bulkBusy}
            className="admin-sale-submit mt-4 w-full sm:w-auto"
          >
            <PackageCheck className="w-4 h-4" />
            {bulkBusy
              ? "Qəbul edilir…"
              : `Bütün sifarişi qəbul et (${stats.openCount} sətir)`}
          </button>
        )}
      </section>

      {/* ── Necə işləyir ── */}
      {helpOpen && (
        <section className="admin-plan-help">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-slate-600 space-y-1.5">
              <p className="font-black text-slate-800">Addım-addım:</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  <b>Axşam:</b> aşağıdan məhsul seçib miqdar yazın — hər məhsul
                  avtomatik “Gələcək məhsullar”a düşür.
                </li>
                <li>
                  <b>Təchizatçıya göndərin:</b> “Sifarişi paylaş” ilə WhatsApp-da
                  hazır siyahını göndərin.
                </li>
                <li>
                  <b>Səhər:</b> mal gəldikdə “Qəbul et” basın — stok artır, mal
                  qəbulu tarixçəsinə yazılır, məhsul “Bu Gün Gələnlər”ə keçir.
                </li>
                <li>
                  Və ya təkbasına hər sətirdə “Qəbul et” düyməsini istifadə edin.
                </li>
              </ol>
            </div>
          </div>
        </section>
      )}

      {/* ── Məhsul əlavə paneli ── */}
      <section className="admin-plan-add">
        <div className="admin-plan-add-head">
          <h2 className="font-black text-slate-800 text-sm flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" />
            Sifarişə məhsul əlavə et
          </h2>
          <div className="admin-chip-rail mt-2">
            <button
              onClick={() => setMode("catalog")}
              className={`admin-chip ${mode === "catalog" ? "is-active" : ""}`}
            >
              Kataloqdan seç
            </button>
            <button
              onClick={() => setMode("new")}
              className={`admin-chip ${mode === "new" ? "is-active" : ""}`}
            >
              + Yeni məhsul yarat
            </button>
          </div>
        </div>

        {mode === "new" ? (
          /* ── Kataloqda olmayan məhsul: ad + kateqoriya + variant + qiymətlər ── */
          <div className="admin-plan-form !mt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="sm:col-span-2">
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Məhsul adı *
                </label>
                <input
                  value={np.name}
                  onChange={(e) => setNp((s) => ({ ...s, name: e.target.value }))}
                  placeholder="məs. Camış pendiri 5kq"
                  className="admin-plan-input mt-1"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Kateqoriya
                </label>
                <select
                  value={np.categoryId}
                  onChange={(e) => setNp((s) => ({ ...s, categoryId: e.target.value }))}
                  className="admin-plan-input mt-1"
                >
                  <option value="">Seçilməyib</option>
                  {catOptions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Variant adı
                </label>
                <input
                  value={np.variantName}
                  onChange={(e) => setNp((s) => ({ ...s, variantName: e.target.value }))}
                  placeholder="Standart"
                  className="admin-plan-input mt-1"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Vahid
                </label>
                <input
                  value={np.unit}
                  onChange={(e) => setNp((s) => ({ ...s, unit: e.target.value }))}
                  placeholder="kq / ədəd / qutu"
                  className="admin-plan-input mt-1"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Satış qiyməti (₼)
                </label>
                <input
                  type="number" step="0.01" min="0"
                  value={np.price}
                  onChange={(e) => setNp((s) => ({ ...s, price: e.target.value }))}
                  placeholder="isteğe bağlı"
                  className="admin-plan-input mt-1"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Alış qiyməti (₼)
                </label>
                <input
                  type="number" step="0.01" min="0"
                  value={np.cost}
                  onChange={(e) => setNp((s) => ({ ...s, cost: e.target.value }))}
                  placeholder="isteğe bağlı"
                  className="admin-plan-input mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Miqdar *
                </label>
                <div className="flex items-center gap-1 mt-1">
                  <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="admin-qty-btn">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number" min={1} value={qty}
                    onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="admin-qty-input"
                  />
                  <button onClick={() => setQty((q) => q + 1)} className="admin-qty-btn">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Qeyd (isteğe bağlı)"
                    className="admin-plan-input flex-1"
                  />
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 mt-2">
              Məhsul kataloqa əlavə olunur, “Gələcək məhsullar”a yazılır və qəbul
              olunanda “Bu Gün Gələnlər”ə keçir — stok sıfırdan başlayır.
            </p>
            <button
              onClick={() => void addItem()}
              disabled={adding || np.name.trim().length < 2}
              className="admin-sale-submit mt-3 w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              {adding ? "Yaradılır…" : "Məhsulu yarat və plana əlavə et"}
            </button>
          </div>
        ) : (
        <>
        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Məhsul axtar… (məs. alma, lavaş, göyərti)"
            className="admin-plan-search"
          />
        </div>

        {categories.length > 1 && (
          <div className="admin-chip-rail mt-3">
            <button
              onClick={() => setCatFilter("all")}
              className={`admin-chip ${catFilter === "all" ? "is-active" : ""}`}
            >
              Hamısı
            </button>
            {categories.map(([name]) => (
              <button
                key={name}
                onClick={() => setCatFilter(name)}
                className={`admin-chip ${catFilter === name ? "is-active" : ""}`}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {/* Plana salınma göstəricisi — hansı məhsullar artıq
            sifarişə düşüb, hansılar hələ əlavə oluna bilər */}
        {!catalogLoading && catalog.length > 0 && (
          <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              <b className="text-emerald-700">
                {filteredCatalog.filter((c) => productPlannedQty.has(c.productId)).length}
              </b>{" "}
              məhsul plandadır ·{" "}
              <b className="text-slate-700">
                {filteredCatalog.filter((c) => !productPlannedQty.has(c.productId)).length}
              </b>{" "}
              məhsul əlavə oluna bilər
            </span>
          </p>
        )}

        {/* Məhsul grid */}
        <div className="admin-plan-grid mt-3">
          {catalogLoading ? (
            <p className="text-xs text-slate-400 py-6 text-center col-span-full">
              Kataloq yüklənir…
            </p>
          ) : filteredCatalog.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center col-span-full">
              Məhsul tapılmadı
            </p>
          ) : (
            filteredCatalog.slice(0, 60).map((c) => {
              const active = sel?.productId === c.productId;
              const plannedQty = productPlannedQty.get(c.productId) ?? 0;
              return (
                <button
                  key={c.productId}
                  onClick={() => {
                    setSel(active ? null : c);
                    setSelVariant(
                      active
                        ? ""
                        : (c.variants.find((v) => v.isDefault) ?? c.variants[0])
                            ?.id ?? "",
                    );
                  }}
                  className={`admin-plan-card ${active ? "admin-plan-card-on" : ""}`}
                >
                  <div className="admin-plan-thumb">
                    {c.imageUrl ? (
                      <Image
                        src={c.imageUrl}
                        alt={c.productName}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <PackageCheck className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <p className="text-xs font-black text-slate-800 truncate">
                      {c.productName}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {c.categoryName}
                      {c.isNewArrival ? " · Gələnlər" : ""}
                    </p>
                    <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
                      {formatCurrency(Number(c.basePrice))}
                    </p>
                    {plannedQty > 0 && (
                      <span className="admin-plan-chip mt-1 bg-emerald-50 text-emerald-700 border-emerald-200">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        Planda · {plannedQty} ədəd
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
        {filteredCatalog.length > 60 && (
          <p className="text-[10px] text-slate-400 mt-2">
            İlk 60 nəticə göstərilir — axtarışı dəqiqləşdirin.
          </p>
        )}

        {/* Seçilmiş məhsul: variant + miqdar + qiymət + qeyd */}
        {sel && (
          <div className="admin-plan-form">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-black text-slate-800 truncate">
                {sel.productName}
              </p>
              <button
                onClick={() => setSel(null)}
                className="text-slate-400 hover:text-slate-600"
                aria-label="Bağla"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            {sel.variants.length > 1 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {sel.variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setSelVariant(v.id)}
                    className="admin-sale-variant"
                    data-on={selVariant === v.id}
                  >
                    {v.name}
                    <span className="opacity-60 font-medium">
                      {" "}
                      · {v.stock} {v.unit ?? "ədəd"}
                    </span>
                  </button>
                ))}
                {/* Variant hələ bizdə yoxdur — sabah coming variant
                    (məs. "5kq qutu") birbaşa yaradılıb plana bağlanır */}
                <button
                  onClick={() => setSelVariant("__new__")}
                  className="admin-sale-variant border-dashed !border-emerald-300 !text-emerald-700"
                  data-on={selVariant === "__new__"}
                >
                  + Yeni variant
                </button>
              </div>
            )}
            {sel.variants.length === 1 && selVariant !== "__new__" && (
              <p className="text-[11px] text-slate-500 mt-1">
                {sel.variants[0].name} · stok: {sel.variants[0].stock}{" "}
                {sel.variants[0].unit ?? "ədəd"}
                <button
                  onClick={() => setSelVariant("__new__")}
                  className="ml-2 text-emerald-700 font-bold underline underline-offset-2"
                >
                  + yeni variant
                </button>
              </p>
            )}

            {/* Yeni variant formu — ad + vahid + qiymətlər */}
            {selVariant === "__new__" && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                <div className="col-span-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase">
                    Variant adı *
                  </label>
                  <input
                    value={nv.name}
                    onChange={(e) => setNv((s) => ({ ...s, name: e.target.value }))}
                    placeholder="məs. 5kq qutu"
                    className="admin-plan-input mt-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">
                    Vahid
                  </label>
                  <input
                    value={nv.unit}
                    onChange={(e) => setNv((s) => ({ ...s, unit: e.target.value }))}
                    placeholder="kq / qutu"
                    className="admin-plan-input mt-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">
                    Satış qiyməti (₼)
                  </label>
                  <input
                    type="number" step="0.01" min="0"
                    value={nv.price}
                    onChange={(e) => setNv((s) => ({ ...s, price: e.target.value }))}
                    placeholder={sel.basePrice}
                    className="admin-plan-input mt-1"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase">
                    Alış qiyməti (₼)
                  </label>
                  <input
                    type="number" step="0.01" min="0"
                    value={nv.cost}
                    onChange={(e) => setNv((s) => ({ ...s, cost: e.target.value }))}
                    placeholder="isteğe bağlı"
                    className="admin-plan-input mt-1"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Miqdar
                </label>
                <div className="flex items-center gap-1 mt-1">
                  <button
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="admin-qty-btn"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={qty}
                    onChange={(e) =>
                      setQty(Math.max(1, parseInt(e.target.value) || 1))
                    }
                    className="admin-qty-input"
                  />
                  <button
                    onClick={() => setQty((q) => q + 1)}
                    className="admin-qty-btn"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Alış qiyməti (₼)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder={selVariantObj?.costPrice ?? "isteğe bağlı"}
                  className="admin-plan-input mt-1"
                />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] font-black text-slate-400 uppercase">
                  Qeyd (isteğe bağlı)
                </label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="məs. təchizatçıdan, partiya…"
                  className="admin-plan-input mt-1"
                />
              </div>
            </div>

            <button
              onClick={() => void addItem()}
              disabled={
                adding ||
                (selVariant === "__new__" ? !nv.name.trim() : !selVariantObj)
              }
              className="admin-sale-submit mt-3 w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              {adding
                ? "Əlavə olunur…"
                : selVariant === "__new__"
                  ? "Variantı yarat və plana əlavə et"
                  : "Sifarişə əlavə et"}
            </button>
          </div>
        )}
        </>
        )}
      </section>

      {/* ── Plan siyahısı ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-black text-slate-800 text-sm flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-600" />
            {fmtDateLong(date)}
            <span className="text-[10px] font-bold text-slate-400">
              ({filteredItems.length} sətir)
            </span>
          </h2>
          {/* Status filtrleri — tarixçə baxışında qəbul/ləğv
              edilmişləri ayrıca göstərmək üçün */}
          <div className="admin-chip-rail">
            {(
              [
                ["all", `Hamısı (${items.length})`],
                ["PLANNED", `Açıq (${stats.openCount})`],
                ["RECEIVED", `Qəbul (${stats.receivedCount})`],
                ["CANCELLED", `Ləğv (${items.filter((i) => i.status === "CANCELLED").length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`admin-chip ${statusFilter === key ? "is-active" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobil: yapışqan qəbul paneli — siyahı aşağı sürüşdükdə
            də "Qəbul et" əlçatandır */}
        {stats.openCount > 0 && (
          <div className="admin-plan-stickybar lg:hidden">
            <div className="min-w-0">
              <p className="text-[13px] font-black text-white leading-tight">
                {stats.openCount} açıq sətir
              </p>
              <p className="text-[10px] text-emerald-200/80">
                {stats.totalQty} ədəd
                {stats.estCost > 0 && ` · ~${formatCurrency(stats.estCost)} maya`}
              </p>
            </div>
            <button
              onClick={() => void bulkReceive()}
              disabled={bulkBusy}
              className="admin-plan-receive !min-h-[42px] !px-4"
            >
              <PackageCheck className="w-4 h-4" />
              Hamısını qəbul et
            </button>
          </div>
        )}

        {loading ? (
          <div className="admin-plan-skeleton" />
        ) : filteredItems.length === 0 ? (
          <div className="admin-plan-empty">
            <CalendarClock className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-500 mt-2">
              {items.length === 0
                ? "Bu gün üçün hələ sifariş yoxdur"
                : "Bu statusda sətir yoxdur"}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {items.length === 0
                ? "Yuxarıdan məhsul əlavə edin — sabahın menyusu burada görünəcək."
                : "Başqa status filtrini yoxlayın."}
            </p>
          </div>
        ) : (
          grouped.map(([catName, catItems]) => {
            const openItems = catItems.filter((i) => i.status === "PLANNED");
            const catQty = openItems.reduce((s, i) => s + i.quantity, 0);
            const catCost = openItems.reduce(
              (s, i) => s + (i.unitCost ? Number(i.unitCost) * i.quantity : 0),
              0,
            );
            return (
            <div key={catName} className="admin-plan-group">
              <div className="admin-plan-cat">
                <span className="truncate">{catName}</span>
                <span className="admin-plan-cat-meta">
                  {openItems.length > 0 && (
                    <>
                      <span>
                        {openItems.length} açıq · {catQty} ədəd
                        {catCost > 0 && ` · ~${formatCurrency(catCost)}`}
                      </span>
                      <button
                        onClick={() => void receiveCategory(catItems)}
                        disabled={catBusy === catName || bulkBusy}
                        className="admin-plan-cat-receive"
                        title="Bu kateqoriyanın açıq sətirlərini qəbul et"
                      >
                        <PackageCheck className="w-3 h-3" />
                        Qəbul et
                      </button>
                    </>
                  )}
                </span>
              </div>
              <div className="space-y-2">
                {catItems.map((item) => {
                  const meta = STATUS_META[item.status];
                  const busy = busyId === item.id;
                  const open = item.status === "PLANNED";
                  return (
                    <div
                      key={item.id}
                      className={`admin-plan-row ${item.status === "RECEIVED" ? "opacity-70" : ""}`}
                    >
                      <div className="admin-plan-thumb">
                        {item.productImage ? (
                          <Image
                            src={item.productImage}
                            alt={item.productName}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        ) : (
                          <PackageCheck className="w-4 h-4 text-slate-300" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-black text-slate-800 truncate">
                            {item.productName}
                          </p>
                          <span
                            className={`admin-plan-chip ${meta.cls}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                            {meta.label}
                          </span>
                          {item.productIsFresh && open && (
                            <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                              Gələnlərdə
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {item.variantName} · cari stok: {item.variantStock}{" "}
                          {item.variantUnit ?? "ədəd"}
                          {item.variantPrice &&
                            ` · satış ${formatCurrency(Number(item.variantPrice))}`}
                        </p>
                        {editId === item.id ? (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <input
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="Qeyd…"
                              className="admin-plan-input !min-h-[32px] !py-1 text-[11px] flex-1 min-w-[120px]"
                            />
                            <input
                              value={editCost}
                              onChange={(e) => setEditCost(e.target.value)}
                              placeholder="Alış ₼"
                              type="number"
                              step="0.01"
                              min="0"
                              className="admin-plan-input !min-h-[32px] !py-1 text-[11px] w-24"
                            />
                            <button
                              onClick={() => void saveEdit(item)}
                              disabled={busy}
                              className="admin-plan-receive !min-h-[32px] !py-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Saxla</span>
                            </button>
                            <button
                              onClick={() => setEditId(null)}
                              className="admin-icon-btn"
                              aria-label="Ləğv et"
                            >
                              <XCircle className="w-4 h-4 text-slate-400" />
                            </button>
                          </div>
                        ) : (
                          item.note && (
                            <p className="text-[10px] text-slate-400 italic mt-0.5 truncate">
                              📝 {item.note}
                            </p>
                          )
                        )}
                        {item.status === "RECEIVED" && item.receivedAt && (
                          <p className="text-[10px] text-emerald-600 font-bold mt-0.5">
                            Qəbul: {new Date(item.receivedAt).toLocaleString("az-AZ", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        )}
                      </div>

                      {/* Miqdar + maya */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {open ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => changeQty(item, -1)}
                              disabled={busy}
                              className="admin-qty-btn"
                              aria-label="Azalt"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="admin-qty-value w-10 text-center">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => changeQty(item, 1)}
                              disabled={busy}
                              className="admin-qty-btn"
                              aria-label="Artır"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm font-black text-slate-500">
                            ×{item.quantity}
                          </span>
                        )}
                        {item.unitCost && (
                          <span className="text-[10px] font-bold text-slate-400">
                            maya {formatCurrency(Number(item.unitCost) * item.quantity)}
                          </span>
                        )}
                      </div>

                      {/* Əməliyyatlar */}
                      <div className="flex items-center gap-1 shrink-0">
                        {open && (
                          <>
                            <button
                              onClick={() => startEdit(item)}
                              disabled={busy}
                              className="admin-icon-btn"
                              title="Qeyd və maya redaktə et"
                              aria-label="Redaktə et"
                            >
                              <Pencil className="w-4 h-4 text-slate-500" />
                            </button>
                            <button
                              onClick={() => void receiveItem(item)}
                              disabled={busy}
                              className="admin-plan-receive"
                              title="Qəbul et — stok artır + Bu Gün Gələnlər"
                            >
                              <PackageCheck className="w-4 h-4" />
                              <span className="hidden sm:inline">Qəbul et</span>
                            </button>
                            <button
                              onClick={() => void patchItem(item, { status: "CANCELLED" })}
                              disabled={busy}
                              className="admin-icon-btn"
                              title="Ləğv et"
                              aria-label="Ləğv et"
                            >
                              <XCircle className="w-4 h-4 text-amber-500" />
                            </button>
                            <button
                              onClick={() => void deleteItem(item)}
                              disabled={busy}
                              className="admin-icon-btn"
                              title="Sil"
                              aria-label="Sil"
                            >
                              <Trash2 className="w-4 h-4 text-red-400" />
                            </button>
                          </>
                        )}
                        {!open && item.status === "CANCELLED" && (
                          <button
                            onClick={() => void deleteItem(item)}
                            disabled={busy}
                            className="admin-icon-btn"
                            title="Sil"
                            aria-label="Sil"
                          >
                            <Trash2 className="w-4 h-4 text-slate-400" />
                          </button>
                        )}
                        {busy && (
                          <RefreshCw className="w-4 h-4 text-emerald-500 animate-spin" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            );
          })
        )}

        {stats.openCount > 0 && (
          <p className="text-[10px] text-slate-400 flex items-center gap-1 pt-1">
            <AlertTriangle className="w-3 h-3" />
            Qəbuldan sonra məhsullar “Bugün Gələnlər” səhifəsində görünür — qiymət,
            endirim və s. oradan idarə olunur.
          </p>
        )}
      </section>
    </div>
  );
}
