// src/app/admin/AdminClientLayout.tsx
"use client";

import { PageContent } from '@/components/ui/templates/PageContent';
import { requirePermissionPage, permissionForAdminPath } from '@/lib/auth/page-permissions';
import { Can } from '@/components/auth/Can';
import { usePermissions } from '@/hooks/usePermissions';
import { ROLE_LABELS, SELLER_HOME, sellerCanOpen, COURIER_HOME, courierCanOpen } from '@/lib/auth/staff-roles';
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut, LayoutDashboard, Package, Settings,
  ChevronRight, Bell, Search, Menu, X, Leaf, ShoppingCart, Truck, TrendingUp, Warehouse,
  DollarSign, MessageSquare, Percent,
  UserCheck, RefreshCw, CheckCircle2,
  AlertTriangle, Star, Command, Home, Package2,
  CreditCard,
  ArrowRight, Info, XCircle, LineChart, UserRoundCheck,
  BookOpen, ClipboardList, PackageSearch, Grid2X2,
  Calendar, CalendarClock, ReceiptText, Undo2, ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback, useSyncExternalStore, type RefObject } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { motion, AnimatePresence, useScroll, useSpring } from "framer-motion";
import { useAdminAppearance } from '@/hooks/useAdminAppearance';
import type { Notification } from '@/types/notification';
import { NotificationProvider, useNotifications } from "@/contexts/NotificationContext";
import { useNavigationCounts } from "@/hooks/useNavigationCounts";
import type { NavigationCounts } from "@/hooks/useNavigationCounts";
import { AdminHealthBadge } from "@/components/admin/AdminHealthBadge";
import "@/components/admin/admin-mobile.css";
import "@/components/admin/admin-ops-mobile.css";

// ============================================================
// Types
// ============================================================
type NavItemBase = {
  id: string;
  href: string;
  label: string;
  icon: React.ReactNode;
  badgeKey?: keyof NavigationCounts;
};

type NavItemLink = NavItemBase & { type: "link" };
type NavItemGroupTitle = NavItemBase & { type: "group-title"; groupId: string };
type NavItemGroupLink = NavItemBase & { type: "group-link"; groupId: string };

type NavItem = NavItemLink | NavItemGroupTitle | NavItemGroupLink;

type GroupedNavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  badgeKey?: keyof NavigationCounts;
};

// ============================================================
// Navigation Items
// ============================================================
const navItems: NavItem[] = [
  { id: "workspace", href: "/admin/workspace", label: "İş məkanım", icon: <LayoutDashboard className="w-4 h-4" />, type: "link" },
  { id: "dash", href: "/admin/dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-4 h-4" />, type: "link" },
  { id: "fresh-today", href: "/admin/fresh-today", label: "Bugün Gələnlər", icon: <Calendar className="w-4 h-4" />, type: "link" },
  { id: "store-order", href: "/admin/store-order", label: "Sabahkı Sifariş", icon: <CalendarClock className="w-4 h-4" />, type: "link" },
  { id: "sales-group-title", href: "#", label: "Satış & Sifarişlər", icon: <ShoppingCart className="w-4 h-4" />, type: "group-title", groupId: "sales" },
  { id: "orders", href: "/admin/orders", label: "Bütün Sifarişlər", icon: <ClipboardList className="w-4 h-4" />, type: "group-link", groupId: "sales", badgeKey: "pendingOrders" },
  { id: "deliveries", href: "/admin/deliveries", label: "Çatdırılmalar", icon: <Truck className="w-4 h-4" />, type: "group-link", groupId: "sales" },
  { id: "returns", href: "/admin/returns", label: "Geri qaytarmalar", icon: <Undo2 className="w-4 h-4" />, type: "group-link", groupId: "sales" },
  { id: "new-sale", href: "/admin/sales/new", label: "Satış qeydiyyatı", icon: <ClipboardList className="w-4 h-4" />, type: "group-link", groupId: "sales" },
  { id: "whatsapp", href: "/admin/whatsapp/inbox", label: "WhatsApp", icon: <MessageSquare className="w-4 h-4" />, type: "group-link", groupId: "sales", badgeKey: "unreadMessages" },
  { id: "chat", href: "/admin/chat", label: "Dəstək Chatı", icon: <MessageSquare className="w-4 h-4" />, type: "group-link", groupId: "sales", badgeKey: "activeChatSessions" },
  { id: "inventory-group-title", href: "#", label: "Stok & Məhsul", icon: <Warehouse className="w-4 h-4" />, type: "group-title", groupId: "inventory" },
  { id: "products", href: "/admin/products", label: "Məhsullar", icon: <PackageSearch className="w-4 h-4" />, type: "group-link", groupId: "inventory", badgeKey: "lowStockProducts" },
  { id: "categories", href: "/admin/categories", label: "Kateqoriyalar", icon: <Grid2X2 className="w-4 h-4" />, type: "group-link", groupId: "inventory" },
  { id: "baskets", href: "/admin/baskets", label: "Səbətlər", icon: <ClipboardList className="w-4 h-4" />, type: "group-link", groupId: "inventory" },
  { id: "basket-config", href: "/admin/basket-config", label: "Səbət Qaydaları", icon: <Settings className="w-4 h-4" />, type: "group-link", groupId: "inventory" },
  { id: "home-layout", href: "/admin/settings/home-layout", label: "Ana səhifənin düzülüşü", icon: <ClipboardList className="w-4 h-4" />, type: "link" },
  { id: "hero", href: "/admin/settings/hero", label: "Önə Çıxanlar", icon: <ClipboardList className="w-4 h-4" />, type: "link" },
  { id: "intake", href: "/admin/inventory/intake", label: "Mal qəbulu", icon: <Warehouse className="w-4 h-4" />, type: "group-link", groupId: "inventory" },
  { id: "spoilage", href: "/admin/inventory/spoilage", label: "Xarab olma", icon: <AlertTriangle className="w-4 h-4" />, type: "group-link", groupId: "inventory" },
  { id: "finance-group-title", href: "#", label: "Maliyyə & Analitika", icon: <LineChart className="w-4 h-4" />, type: "group-title", groupId: "finance" },
  { id: "retail", href: "/admin/retail", label: "Mağaza uçotu", icon: <ClipboardList className="w-4 h-4" />, type: "group-link", groupId: "finance" },
  { id: "forecast", href: "/admin/forecast", label: "Satış Proqnozu", icon: <TrendingUp className="w-4 h-4" />, type: "group-link", groupId: "finance" },
  { id: "fin-overview", href: "/admin/finance", label: "Ümumi Maliyyə", icon: <CreditCard className="w-4 h-4" />, type: "group-link", groupId: "finance" },
  { id: "expenses", href: "/admin/expenses", label: "Xərclər", icon: <CreditCard className="w-4 h-4" />, type: "group-link", groupId: "finance" },
  { id: "daily-sum", href: "/admin/summary/daily", label: "Günlük Hesabat", icon: <TrendingUp className="w-4 h-4" />, type: "group-link", groupId: "finance" },
  { id: "users", href: "/admin/users", label: "İstifadəçilər", icon: <UserRoundCheck className="w-4 h-4" />, type: "link", badgeKey: "activeUsers" },
  { id: "loyalty", href: "/admin/loyalty", label: "Bonus uçotu", icon: <ClipboardList className="w-4 h-4" />, type: "link" },
  { id: "user-roles", href: "/admin/users/roles", label: "Rol matrisi", icon: <ShieldCheck className="w-4 h-4" />, type: "link" },
  { id: "about-us", href: "/admin/about-us", label: "Haqqımızda", icon: <BookOpen className="w-4 h-4" />, type: "link" },
  { id: "settings", href: "/admin/settings", label: "Tənzimləmələr", icon: <Settings className="w-4 h-4" />, type: "link" },
];

function buildNavGroups(items: NavItem[]): { label: string; items: GroupedNavItem[] }[] {
  const groups: { label: string; items: GroupedNavItem[] }[] = [];
  const standalone: GroupedNavItem[] = [];
  const byId = new Map<string, (typeof groups)[number]>();
  for (const item of items) {
    if (item.type === 'group-title') {
      const group = { label: item.label, items: [] };
      byId.set(item.groupId, group);
      groups.push(group);
    }
  }
  for (const item of items) {
    if (item.type === 'group-title') continue;
    const group = item.type === 'group-link' ? byId.get(item.groupId) : undefined;
    (group?.items ?? standalone).push({ href: item.href, label: item.label, icon: item.icon, badgeKey: item.badgeKey });
  }

  if (standalone.length) {
    groups.unshift({ label: "Əsas", items: standalone });
  }
  return groups;
}

const navGroups = buildNavGroups(navItems);

/* Kuryer (DELIVERY) üçün minimal naviqasiya — data-səviyyəli filtr API-də
   tətbiq olunur; burada yalnız icazəli səhifələr göstərilir. */
const courierNavItems: NavItem[] = [
  { id: "courier-workspace", href: "/admin/workspace", label: "İş məkanım", icon: <LayoutDashboard className="w-4 h-4" />, type: "link" },
  { id: "courier-deliveries", href: "/admin/deliveries", label: "Çatdırılmalar", icon: <Truck className="w-4 h-4" />, type: "link" },
  { id: "courier-orders", href: "/admin/orders", label: "Sifarişlərim", icon: <ClipboardList className="w-4 h-4" />, type: "link" },
];
const courierNavGroups = buildNavGroups(courierNavItems);
const courierMobileLinks = [
  { href: "/admin/deliveries", icon: Truck, label: "Çatdırılma" },
  { href: "/admin/orders", icon: ShoppingCart, label: "Sifariş" },
];

function navGroupsForRole(role: string | undefined | null) {
  return role === "COURIER" ? courierNavGroups : navGroups;
}

// ============================================================
// Notifications Panel
// ============================================================
function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { notifications, isLoading, isError, unreadCount, markAllAsRead, dismiss, markAsRead, refetch } = useNotifications(true);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const handleMarkAllAsRead = useCallback(async () => {
    if (isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await markAllAsRead();
    } catch (error) {
      console.error("Failed to mark all as read:", error);
    } finally {
      setIsMarkingAll(false);
    }
  }, [markAllAsRead, isMarkingAll]);

  const formatTime = useCallback((dateStr: string) => {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "İndi";
    if (diffMins < 60) return `${diffMins} dəq əvvəl`;
    if (diffHours < 24) return `${diffHours} saat əvvəl`;
    if (diffDays === 1) return "Dünən";
    if (diffDays < 7) return `${diffDays} gün əvvəl`;
    return date.toLocaleDateString("az-AZ", { day: "numeric", month: "short" });
  }, []);

  const getNotificationIcon = useCallback((type: string) => {
    const map: Record<string, React.ComponentType<{ className?: string }>> = {
      ORDER_CREATED: ShoppingCart,
      ORDER_PAID: CreditCard,
      ORDER_CONFIRMED: CheckCircle2,
      ORDER_SHIPPED: Truck,
      ORDER_DELIVERED: Package,
      ORDER_CANCELLED: XCircle,
      ORDER_STATUS_CHANGED: RefreshCw,
      NEW_PRODUCT: Package2,
      LOW_STOCK: AlertTriangle,
      OUT_OF_STOCK: AlertTriangle,
      STOCK_RESTOCKED: Package,
      NEW_MESSAGE: MessageSquare,
      SYSTEM: Info,
      PROMOTION: Star,
      CUSTOMER_REGISTERED: UserCheck,
      DELIVERY_STARTED: Truck,
      DELIVERY_COMPLETED: CheckCircle2,
      PAYMENT_RECEIVED: DollarSign,
      COUPON_USED: Percent,
      WAREHOUSE_ALERT: Warehouse,
      PRICE_CHANGE: TrendingUp,
      CHAT_MESSAGE: MessageSquare,
    };
    return map[type] || Info;
  }, []);

  const getNotificationColor = useCallback((type: string) => {
    const map: Record<string, string> = {
      ORDER_CREATED: "text-blue-600 bg-blue-50 border-blue-100",
      ORDER_PAID: "text-emerald-600 bg-emerald-50 border-emerald-100",
      ORDER_CONFIRMED: "text-emerald-600 bg-emerald-50 border-emerald-100",
      ORDER_SHIPPED: "text-indigo-600 bg-indigo-50 border-indigo-100",
      ORDER_DELIVERED: "text-emerald-600 bg-emerald-50 border-emerald-100",
      ORDER_CANCELLED: "text-red-600 bg-red-50 border-red-100",
      ORDER_STATUS_CHANGED: "text-amber-600 bg-amber-50 border-amber-100",
      NEW_PRODUCT: "text-purple-600 bg-purple-50 border-purple-100",
      LOW_STOCK: "text-amber-600 bg-amber-50 border-amber-100",
      OUT_OF_STOCK: "text-red-600 bg-red-50 border-red-100",
      STOCK_RESTOCKED: "text-blue-600 bg-blue-50 border-blue-100",
      NEW_MESSAGE: "text-violet-600 bg-violet-50 border-violet-100",
      SYSTEM: "text-slate-500 bg-slate-50 border-slate-100",
      PROMOTION: "text-pink-600 bg-pink-50 border-pink-100",
      CUSTOMER_REGISTERED: "text-teal-600 bg-teal-50 border-teal-100",
      DELIVERY_STARTED: "text-indigo-600 bg-indigo-50 border-indigo-100",
      DELIVERY_COMPLETED: "text-emerald-600 bg-emerald-50 border-emerald-100",
      PAYMENT_RECEIVED: "text-green-600 bg-green-50 border-green-100",
      COUPON_USED: "text-orange-600 bg-orange-50 border-orange-100",
      WAREHOUSE_ALERT: "text-amber-600 bg-amber-50 border-amber-100",
      PRICE_CHANGE: "text-yellow-600 bg-yellow-50 border-yellow-100",
      CHAT_MESSAGE: "text-violet-600 bg-violet-50 border-violet-100",
    };
    return map[type] || "text-slate-400 bg-slate-50 border-slate-100";
  }, []);

  const getNotificationLink = useCallback((notification: Notification) => {
    const { refType, refId } = notification;
    if (refType === "ORDER" && refId) return `/admin/orders/${refId}`;
    if (refType === "PRODUCT" && refId) return `/admin/products/${refId}`;
    if (refType === "MESSAGE") return "/admin/whatsapp/inbox";
    if (refType === "USER" && refId) return `/admin/users/${refId}`;
    if (refType === "COUPON") return "/admin/promotions";
    return null;
  }, []);

  const handleNotificationClick = useCallback(async (notification: Notification) => {
    try {
      if (!notification.isRead) await markAsRead(notification.id);
      const link = getNotificationLink(notification);
      if (link) {
        onClose();
        router.push(link);
      }
    } catch (error) {
      console.error("Failed to handle notification click:", error);
    }
  }, [markAsRead, getNotificationLink, onClose, router]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ duration: 0.15 }}
      className="absolute right-0 top-full mt-2 w-[400px] max-w-[calc(100vw-2rem)] bg-white/95 backdrop-blur-xl border border-slate-200/80 rounded-2xl shadow-2xl overflow-hidden z-50"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-white/60">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-slate-800">Bildirişlər</span>
          {unreadCount > 0 && (
            <span className="text-[10px] font-bold bg-emerald-500 text-white px-1.5 py-0.5 rounded-full">
              {unreadCount} yeni
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              disabled={isMarkingAll}
              className="text-[11px] text-slate-500 hover:text-emerald-600 transition-colors px-2 py-0.5 rounded hover:bg-slate-50 disabled:opacity-50"
            >
              {isMarkingAll ? "Oxunur..." : "Hamısını oxu"}
            </button>
          )}
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="max-h-[420px] overflow-y-auto overscroll-contain">
        {isLoading ? (
          <div className="py-10 space-y-4 px-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 animate-pulse">
                <div className="w-8 h-8 rounded-lg bg-slate-200" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-slate-200 rounded w-3/4" />
                  <div className="h-2 bg-slate-100 rounded w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="py-10 text-center px-4">
            <XCircle className="w-10 h-10 mx-auto text-red-400 mb-3" />
            <p className="text-[13px] text-slate-400 mb-1">Bildirişlər yüklənərkən xəta baş verdi</p>
            <button
              onClick={refetch}
              className="text-[12px] text-emerald-500 hover:text-emerald-600 transition-colors mt-2 flex items-center justify-center gap-1.5 mx-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Yenidən cəhd et
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-10 text-center">
            <CheckCircle2 className="w-10 h-10 mx-auto text-slate-300 mb-3" />
            <p className="text-[13px] text-slate-500">Bildiriş yoxdur</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Yeni bildirişlər burada görünəcək</p>
          </div>
        ) : (
          notifications.map((notification) => {
            const Icon = getNotificationIcon(notification.type);
            const colorClass = getNotificationColor(notification.type);
            const link = getNotificationLink(notification);
            const timeAgo = formatTime(notification.createdAt);
            return (
              <div
                key={notification.id}
                className={`relative flex gap-3 px-4 py-3 border-b border-slate-50 hover:bg-slate-50/80 transition-colors cursor-pointer ${
                  !notification.isRead ? "bg-emerald-50/40" : ""
                }`}
                onClick={() => handleNotificationClick(notification)}
              >
                {!notification.isRead && (
                  <div className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                )}
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border ${colorClass}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-[12px] font-semibold leading-snug ${notification.isRead ? "text-slate-400" : "text-slate-800"}`}>
                      {notification.title}
                    </p>
                    {link && <ArrowRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">{notification.message}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="text-[10px] text-slate-400">{timeAgo}</span>
                    {notification.refType && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-medium uppercase tracking-wide">
                        {notification.refType}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss(notification.id);
                  }}
                  className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex-shrink-0 mt-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {notifications.length > 0 && (
        <div className="border-t border-slate-100">
          <Link
            href="/admin/notifications"
            onClick={onClose}
            className="flex items-center justify-center gap-1.5 py-3 text-[12px] text-slate-500 hover:text-emerald-600 transition-colors"
          >
            Bütün bildirişlər <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </motion.div>
  );
}

// ============================================================
// Search Overlay
// ============================================================
/* Axtarış bütün admin səhifələrini əhatə edir — siyahı naviqasiya
   qrupları ilə eyni mənbədən generasiya olunur, drift olmur. */
const searchablePages: { label: string; href: string; icon: React.ReactNode }[] = navGroups.flatMap(group =>
  group.items.map(item => ({ label: item.label, href: item.href, icon: item.icon }))
);

function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const permissions = usePermissions();
  const normalized = query.trim().toLocaleLowerCase('az');
  const results = searchablePages.filter(item => {
    const permission = permissions.role === 'COURIER' && item.href === '/admin/orders' ? 'orders:read:assigned' : permissionForAdminPath(item.href);
    return requirePermissionPage(permissions.role, item.href) && (!permission || permissions.can(permission)) && (!normalized || item.label.toLocaleLowerCase('az').includes(normalized) || item.href.toLocaleLowerCase('az').includes(normalized));
  });

  useEffect(() => setActiveIndex(0), [query]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(index => Math.max(0, Math.min(index + 1, results.length - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(index => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault();
      onClose();
      window.location.href = results[activeIndex].href;
    }
  };

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            className="fixed top-[15%] left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-lg bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl z-[70] overflow-hidden border border-slate-200/80"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
              <Search className="w-5 h-5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Səhifə axtar..."
                className="flex-1 text-sm outline-none bg-transparent"
                role="combobox"
                aria-expanded="true"
                aria-controls="admin-search-results"
                aria-activedescendant={results[activeIndex] ? `admin-search-${activeIndex}` : undefined}
              />
              <kbd className="text-[10px] bg-slate-100 px-2 py-1 rounded text-slate-400 border border-ui-line">ESC</kbd>
            </div>
            <div ref={listRef} id="admin-search-results" role="listbox" className="p-2 max-h-80 overflow-y-auto">
              {results.length === 0 ? (
                <p className="px-3 py-8 text-center text-[13px] text-slate-400">“{query}” üçün nəticə tapılmadı</p>
              ) : results.map((item, i) => (
                <Link
                  key={item.href}
                  id={`admin-search-${i}`}
                  href={item.href}
                  data-index={i}
                  role="option"
                  aria-selected={i === activeIndex}
                  onClick={onClose}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    i === activeIndex ? "bg-emerald-50 text-emerald-800" : "hover:bg-slate-50"
                  }`}
                >
                  <span className="w-4 h-4 flex-shrink-0 text-slate-500 [&>svg]:w-4 [&>svg]:h-4">{item.icon}</span>
                  {item.label}
                  {i === activeIndex && <ArrowRight className="w-3.5 h-3.5 ml-auto text-emerald-600" />}
                </Link>
              ))}
            </div>
            <div className="border-t border-slate-100 px-4 py-2 flex items-center gap-3 text-[10px] text-slate-400">
              <span><kbd className="px-1 rounded bg-slate-100 border border-ui-line">↑↓</kbd> naviqasiya</span>
              <span><kbd className="px-1 rounded bg-slate-100 border border-ui-line">↵</kbd> aç</span>
              <span className="ml-auto">{results.length} səhifə</span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ============================================================
// TopHeader Component
// ============================================================
function TopHeader({ onMenuClick, onSearchTrigger }: { onMenuClick: () => void; onSearchTrigger: () => void }) {
  const pathname = usePathname();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const { time, date } = useClock();
  const { unreadCount } = useNotifications();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const segments = pathname.split("/").filter(Boolean);
  const crumbs = segments.slice(1).map((s, i) => ({
    label: s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " "),
    href: "/" + segments.slice(0, i + 2).join("/"),
  }));

  return (
    <header className="h-[60px] bg-white/80 backdrop-blur-md border-b border-slate-200/60 flex items-center justify-between px-4 lg:px-5 flex-shrink-0 z-30">
      <div className="flex items-center gap-3">
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={onMenuClick}
          className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200"
        >
          <Menu className="w-[18px] h-[18px]" />
        </motion.button>
        {/* Mobil səhifə başlığı — breadcrumb-lar ≥md-də görünür */}
        <div className="md:hidden flex items-center min-w-0">
          <span className="truncate text-[13px] font-bold text-slate-800">
            {crumbs.length ? crumbs[0].label : 'Panel'}
          </span>
        </div>
        <div className="hidden md:flex items-center gap-1.5 text-[12px]">
          <Link href="/admin/workspace" className="text-slate-400 hover:text-slate-600 flex items-center gap-1">
            <Home className="w-3.5 h-3.5" />
          </Link>
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1.5">
              <ChevronRight className="w-3 h-3 text-slate-300" />
              <Link
                href={c.href}
                className={i === crumbs.length - 1 ? "text-slate-800 font-semibold" : "text-slate-400 hover:text-slate-600"}
              >
                {c.label}
              </Link>
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <AdminHealthBadge />
        <div className="hidden xl:flex flex-col items-end mr-2">
          <span className="text-[12px] font-mono font-semibold text-slate-800 tabular-nums">{time}</span>
          <span className="text-[10px] text-slate-400 capitalize">{date}</span>
        </div>

        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={onSearchTrigger}
          className="flex items-center gap-2 pl-3 pr-2 h-9 rounded-xl bg-slate-100/80 border border-transparent text-slate-400 hover:text-slate-700 text-[12px] w-10 sm:w-36 md:w-48"
        >
          <Search className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="hidden sm:inline flex-1 text-left">Axtarış...</span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-ui-surface border border-ui-line rounded text-[9px] font-mono text-slate-400 shadow-ui">
            <Command className="w-2.5 h-2.5" />K
          </kbd>
        </motion.button>

        <div className="relative" ref={notifRef}>
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => setNotifOpen((o) => !o)}
            className="relative w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <>
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full border-2 border-white animate-ping" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full border-2 border-white" />
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center px-1 border-2 border-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              </>
            )}
          </motion.button>
          <AnimatePresence>
            {notifOpen && <NotificationsPanel onClose={() => setNotifOpen(false)} />}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}

// ============================================================
// Sidebar Component
// ============================================================
/* Collapse yalnız ≥1024px-də aktivdir — mobil-də drawer həmişə tam açılır,
   əks halda localStorage-dan qalan "collapsed" vəziyyəti mobil menyunu
   68px-lik ikon zolağına çevirirdi (istifadəçi "menu itdi" deyirdi). */
function subscribeDesktopViewport(onChange: () => void) {
  const mq = window.matchMedia('(min-width: 1024px)');
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
const getDesktopViewport = () => window.matchMedia('(min-width: 1024px)').matches;
const getServerViewport = () => true;

function Sidebar({
  open,
  onClose,
  collapsed,
  toggleCollapse,
}: {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  toggleCollapse: () => void;
}) {
  const pathname = usePathname();
  const isDesktop = useSyncExternalStore(subscribeDesktopViewport, getDesktopViewport, getServerViewport);
  const railCollapsed = collapsed && isDesktop;
  const { user, logout } = useAdminAuth();
  const permissions = usePermissions();
  const canOpen = (href: string) => {
    const permission = user?.role === 'COURIER' && href.startsWith('/admin/orders') ? 'orders:read:assigned' : permissionForAdminPath(href);
    return requirePermissionPage(user?.role, href) && (!permission || permissions.can(permission));
  };
  const [loggingOut, setLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const counts = useNavigationCounts();

  const isActive = useCallback(
    (href: string) => pathname === href || (href !== "/admin" && pathname.startsWith(href + "/")),
    [pathname]
  );

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      console.error("Logout error:", err);
      window.location.replace("/admin/login");
    } finally {
      setLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{ width: railCollapsed ? 68 : 264 }}
        transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
        className={`admin-sidebar-drawer fixed top-0 left-0 h-screen z-50 flex flex-col bg-white/95 backdrop-blur-xl border-r border-slate-200/60 shadow-2xl lg:relative lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-[60px] flex items-center justify-between px-3 border-b border-slate-100 flex-shrink-0">
          {!railCollapsed ? (
            <Link href="/admin/dashboard" className="flex items-center gap-2.5 min-w-0">
              <div className="relative flex-shrink-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                  <Leaf className="w-[18px] h-[18px] text-white" />
                </div>
                <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-white" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-slate-800 tracking-tight leading-none">Yaylaq</p>
                <p className="text-[9px] text-emerald-500 font-semibold uppercase tracking-[0.15em] mt-0.5">Admin Panel</p>
              </div>
            </Link>
          ) : (
            <div className="w-full flex justify-center">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg">
                <Leaf className="w-[18px] h-[18px] text-white" />
              </div>
            </div>
          )}
          <div className="flex items-center gap-1">
            <button
              onClick={toggleCollapse}
              className="hidden lg:flex w-6 h-6 rounded-md items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <ChevronRight className={`w-3.5 h-3.5 transition-transform duration-300 ${railCollapsed ? "rotate-180" : ""}`} />
            </button>
            <button
              onClick={onClose}
              className="lg:hidden w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobil sürətli keçidlər — əsas əməliyyatlar bir toxunuşda */}
        {user?.role !== "COURIER" && (
        <div className="admin-sidebar-quick" aria-label="Sürətli keçidlər">
          {[
            { href: '/admin/fresh-today', icon: <Calendar className="w-[18px] h-[18px]" />, label: 'Gələnlər' },
            { href: '/admin/store-order', icon: <CalendarClock className="w-[18px] h-[18px]" />, label: 'Plan' },
            { href: '/admin/sales/new', icon: <ClipboardList className="w-[18px] h-[18px]" />, label: 'Satış' },
            { href: '/admin/orders', icon: <ShoppingCart className="w-[18px] h-[18px]" />, label: 'Sifariş' },
            { href: '/admin/inventory/intake', icon: <Warehouse className="w-[18px] h-[18px]" />, label: 'Qəbul' },
            { href: '/admin/summary/daily', icon: <TrendingUp className="w-[18px] h-[18px]" />, label: 'Hesabat' },
            { href: '/admin/whatsapp/inbox', icon: <MessageSquare className="w-[18px] h-[18px]" />, label: 'WhatsApp' },
            { href: '/admin/retail', icon: <LineChart className="w-[18px] h-[18px]" />, label: 'Uçot' },
            { href: '/admin/inventory/spoilage', icon: <AlertTriangle className="w-[18px] h-[18px]" />, label: 'Xarab' },
          ].filter(item => canOpen(item.href)).map(item => (
            <Link key={item.href} href={item.href} onClick={onClose}>
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
        )}

        <nav className="admin-sidebar-nav flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-1 scrollbar-none">
          {navGroupsForRole(user?.role).map(group => ({ ...group, items: group.items.filter(item => canOpen(item.href)) })).filter(group => group.items.length > 0).map((group, gIdx) => (
            <div key={gIdx}>
              {!railCollapsed && (
                <p className="admin-sidebar-group-label px-2 py-1.5 mb-0.5">
                  {group.label}
                </p>
              )}
              {railCollapsed && <div className="h-px bg-slate-100 mx-1 my-2" />}

              <ul className="space-y-0.5">
                {group.items.map((item: GroupedNavItem, idx: number) => {
                  const active = isActive(item.href ?? "");
                  const badgeValue = item.badgeKey ? counts[item.badgeKey] : undefined;
                  return (
                    <li key={idx} style={{ ['--admin-i' as string]: Math.min(gIdx * 8 + idx, 24) }}>
                      <Link
                        href={item.href ?? "#"}
                        onClick={onClose}
                        title={railCollapsed ? item.label : undefined}
                        className={[
                          "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 relative group",
                          railCollapsed ? "justify-center" : "",
                          active
                            ? "text-emerald-600 bg-emerald-50/80 font-semibold"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-50",
                        ].join(" ")}
                      >
                        {active && (
                          <motion.span
                            layoutId="admin-nav-active"
                            className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-emerald-500 rounded-full"
                            transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                          />
                        )}
                        <span className={`w-4 h-4 flex-shrink-0 ${active ? "text-emerald-600" : "text-slate-400"}`}>
                          {item.icon}
                        </span>
                        {!railCollapsed && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {badgeValue !== undefined && badgeValue > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500 text-white min-w-[18px] text-center">
                                {badgeValue > 99 ? '99+' : badgeValue}
                              </span>
                            )}
                          </>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex-shrink-0 p-2 border-t border-slate-100 bg-slate-50/60">
          {!railCollapsed ? (
            <div className="bg-ui-surface border border-slate-200/80 rounded-ui-sm p-2.5 mb-2 shadow-ui">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-white text-[11px] font-black">
                  {user?.firstName ? user.firstName.slice(0, 2).toUpperCase() : "AD"}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-slate-800 truncate">
                    {user?.firstName ? `${user.firstName} ${user.lastName ?? ""}` : "Admin"}
                  </p>
                  <p className="text-[10px] text-emerald-600 font-medium truncate">{ROLE_LABELS[user?.role ?? ""] ?? user?.role}</p>
                </div>
                <Link href="/admin/settings" className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600">
                  <Settings className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex justify-center mb-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-white text-[11px] font-black">
                {user?.firstName ? user.firstName.slice(0, 2).toUpperCase() : "AD"}
              </div>
            </div>
          )}

          <button
            onClick={() => setShowLogoutConfirm(true)}
            disabled={loggingOut}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-medium transition-all text-slate-500 hover:text-red-500 hover:bg-red-50 ${
              railCollapsed ? "justify-center" : ""
            }`}
          >
            <LogOut className={`w-3.5 h-3.5 flex-shrink-0 ${loggingOut ? "animate-spin" : ""}`} />
            {!railCollapsed && <span>{loggingOut ? "Çıxılır..." : "Sistemdən Çıx"}</span>}
          </button>

          <AnimatePresence>
            {showLogoutConfirm && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center"
                onClick={() => setShowLogoutConfirm(false)}
              >
                <div className="bg-ui-surface p-6 rounded-ui shadow-xl max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
                  <h3 className="text-lg font-bold">Çıxış etmək istəyirsiniz?</h3>
                  <p className="text-sm text-slate-500 mt-2">Mövcud admin sessiyası sonlandırılacaq.</p>
                  <div className="flex gap-3 mt-6 justify-end">
                    <button onClick={() => setShowLogoutConfirm(false)} className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-100">
                      Ləğv et
                    </button>
                    <button onClick={handleLogout} className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600">
                      Çıxış
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.aside>
    </>
  );
}

// ============================================================
// Mobile Bottom Nav
// ============================================================
function MobileBottomNav() {
  const pathname = usePathname();
  const counts = useNavigationCounts();
  const { user } = useAdminAuth();
  const permissions = usePermissions();
  /* Gündəlik əməliyyatlar önə çıxarılıb: POS satışı və WhatsApp inbox
     ən çox istifadə olunan axınlardır; PRODUCTS/USERS sidebar-dadır. */
  const links = user?.role === "COURIER"
    ? courierMobileLinks
    : [
        { href: "/admin/dashboard", icon: LayoutDashboard, label: "Panel" },
        { href: "/admin/orders", icon: ShoppingCart, label: "Sifariş", badge: counts.pendingOrders },
        { href: "/admin/sales/new", icon: ReceiptText, label: "Satış" },
        { href: "/admin/whatsapp/inbox", icon: MessageSquare, label: "WhatsApp", badge: counts.unreadMessages },
        { href: "/admin/summary/daily", icon: TrendingUp, label: "Hesabat" },
      ];
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <nav
      className="admin-safe-bottom lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/70 bg-white/92 backdrop-blur-xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      aria-label="Mobil naviqasiya"
    >
      <div className="flex items-stretch justify-around px-1 pt-1.5">
        {links.filter(l => { const permission = user?.role === 'COURIER' && l.href.startsWith('/admin/orders') ? 'orders:read:assigned' : permissionForAdminPath(l.href); return requirePermissionPage(user?.role, l.href) && (!permission || permissions.can(permission)); }).map((l) => {
          const active = isActive(l.href);
          const badge = l.badge ?? 0;
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[52px] min-w-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 transition-all duration-150 active:scale-95 ${
                active
                  ? "text-emerald-700"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="admin-mobile-nav-dot"
                  className="absolute -top-1.5 h-1 w-8 rounded-full bg-emerald-600"
                  transition={{ type: "spring", stiffness: 500, damping: 32 }}
                />
              )}
              <span className="relative">
                <l.icon className={`h-[22px] w-[22px] transition-transform ${active ? "scale-110" : ""}`} strokeWidth={active ? 2.4 : 2} />
                {badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white ring-2 ring-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              <span className={`text-[10px] leading-none ${active ? "font-bold" : "font-medium"}`}>
                {l.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Scroll progress — nazik gradient zolaq səhifə yuxarısında
function ScrollProgress({ container }: { container: RefObject<HTMLElement | null> }) {
  const { scrollYProgress } = useScroll({ container });
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: 0.4 });
  return (
    <motion.div
      className="admin-scroll-progress"
      style={{ scaleX }}
      data-visible="true"
      aria-hidden="true"
    />
  );
}

function useClock() {
  const [time, setTime] = useState("");
  const [date, setDate] = useState("");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setDate(now.toLocaleDateString("az-AZ", { weekday: "short", day: "numeric", month: "short" }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return { time, date };
}

function LoadingScreen() {
  return (
    <div className="fixed inset-0 bg-white flex items-center justify-center z-[200]">
      <div className="flex flex-col items-center gap-5">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-xl animate-pulse">
          <Leaf className="w-7 h-7 text-white" />
        </div>
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em]">Yaylaq Admin</p>
      </div>
    </div>
  );
}

// ============================================================
// Qorunan Panel Layout (Yalnız daxil olmuş adminlər üçün)
// ============================================================
function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const [openSidebarPath, setOpenSidebarPath] = useState<string | null>(null);
  const { collapsed, setCollapsed, theme } = useAdminAppearance();
  const [searchOpen, setSearchOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const { user, loading, error, status, refetch, logout } = useAdminAuth();
  const router = useRouter();
  const pathname = usePathname();

  if (openSidebarPath !== null && openSidebarPath !== pathname) setOpenSidebarPath(null);
  const sidebarOpen = openSidebarPath !== null && openSidebarPath === pathname;
  const toggleCollapse = useCallback(() => setCollapsed(value => !value), [setCollapsed]);


  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!loading && !user && (status === 401 || status === 403)) {
      router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [loading, user, status, pathname, router]);

  useEffect(() => {
    if (pathname === '/admin/forbidden' || pathname === '/admin/workspace') return;
    if (user?.role === 'SELLER' && !sellerCanOpen(pathname)) router.replace(SELLER_HOME);
    if (user?.role === 'COURIER' && !courierCanOpen(pathname)) router.replace(COURIER_HOME);
  }, [user?.role, pathname, router]);

  if (loading || (!user && (status === 401 || status === 403))) return <LoadingScreen />;
  if (!user) return (
    <div role="alert" className="mx-auto my-20 max-w-md rounded-ui border border-ui-line bg-ui-surface p-8 text-center">
      <h1 className="text-xl font-semibold">Panelə bağlantı qurulmadı</h1>
      <p className="mt-3 text-sm text-slate-600">{error || 'Bir qədər sonra yenidən cəhd edin.'}</p>
      <button type="button" onClick={() => void refetch()} className="mt-6 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white">Yenidən yoxla</button>
    </div>
  );

  if (user.role === 'SELLER') {
    if (!sellerCanOpen(pathname) && pathname !== '/admin/forbidden' && pathname !== '/admin/workspace') return <LoadingScreen />;
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="border-b border-emerald-900 bg-emerald-950 px-4 py-4 text-white sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-semibold text-emerald-200">Yaylaq · Satıcı</p><strong>{user.name || user.email}</strong></div>
            <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Satıcı əməliyyatları">
              <Link href="/admin/workspace" className="min-h-11 rounded-lg bg-white/10 px-3 py-2">İş məkanım</Link>
              <Can permission="orders:create"><Link href={SELLER_HOME} aria-current={pathname === SELLER_HOME ? 'page' : undefined} className="rounded-lg bg-white/10 px-3 py-2 aria-[current=page]:bg-white aria-[current=page]:text-emerald-950">Satış qeydiyyatı</Link></Can>
              <Can permission="whatsapp:read"><Link href="/admin/whatsapp/inbox" aria-current={pathname === '/admin/whatsapp/inbox' ? 'page' : undefined} className="rounded-lg bg-white/10 px-3 py-2 aria-[current=page]:bg-white aria-[current=page]:text-emerald-950">WhatsApp</Link></Can>
              <button type="button" onClick={() => void logout().catch(() => router.replace('/admin/login'))} className="px-3 py-2">Çıxış</button>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    );
  }

  // RBAC page guard — birbaşa URL ilə icazəsiz səhifəyə giriş qadağandır.
  // Backend API-lər yenə də ayrıca enforce edir; bu, UI səviyyəli qorumadır.
  if (!requirePermissionPage(user.role, pathname)) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <div role="alert" className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-black text-slate-900">Giriş qadağandır</h1>
          <p className="mt-2 text-sm text-slate-600">
            Bu bölmə üçün tələb olunan icazəniz yoxdur{user.role ? ` (rol: ${ROLE_LABELS[user.role] ?? user.role})` : ''}.
          </p>
          <Link href="/admin/dashboard" className="mt-5 inline-flex rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white">
            Panelə qayıt
          </Link>
        </div>
      </div>
    );
  }

  return (
    <NotificationProvider key={user.id} userId={user.id}>
      <div data-admin-theme={theme} className="admin-root flex h-screen bg-ui-tint text-ui-ink overflow-hidden antialiased">
        <Sidebar open={sidebarOpen} onClose={() => setOpenSidebarPath(null)} collapsed={collapsed} toggleCollapse={toggleCollapse} />

        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <TopHeader onMenuClick={() => setOpenSidebarPath(pathname)} onSearchTrigger={() => setSearchOpen(true)} />

          <main ref={mainRef} className="flex-1 overflow-y-auto bg-ui-tint pb-20 lg:pb-0">
            <PageContent as="div" layout="workspace" className="min-h-full">
              {/* Səhifə keçidi — maili morph hiss olunmasın deyə contentspace
                  yox, yalnız opacity/translate animasiyası */}
              <div key={pathname} className="admin-page-enter min-h-full">
                {children}
              </div>
            </PageContent>
          </main>
        </div>

        <MobileBottomNav />
        <ScrollProgress container={mainRef} />
        <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
      </div>
    </NotificationProvider>
  );
}

// ============================================================
// Main Root Export
// ============================================================
export default function AdminClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Login səhifəsini tam zəmanətlə müəyyən edirik
  const isLoginPage = pathname === "/admin/login" || pathname?.startsWith("/admin/login");

  // Əgər login səhifəsidirsə, sidebar və digər panel komponentləri qətiyyən render olmur
  if (isLoginPage) {
    return <div className="min-h-screen bg-slate-950">{children}</div>;
  }

  return <ProtectedAdminLayout>{children}</ProtectedAdminLayout>;
}