'use client';
import Link from 'next/link';
import { ArrowRight, ClipboardList, Gift, LayoutDashboard, MessageCircle, Package, ReceiptText, Settings, ShieldCheck, Truck, Users, Wallet, Warehouse } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { ROLE_DESCRIPTIONS } from '@/lib/auth/permissions';
import { permissionForAdminPath, requirePermissionPage } from '@/lib/auth/page-permissions';

const tasks = [
  { href: '/admin/dashboard', label: 'Ümumi idarəetmə', description: 'Mağazanın cari göstəriciləri', icon: LayoutDashboard, group: 'İdarəetmə' },
  { href: '/admin/sales/new', label: 'Kassa satışı', description: 'Yeni satış və ödəniş', icon: ReceiptText, group: 'Satış' },
  { href: '/admin/orders', label: 'Sifarişlər', description: 'Sifariş vəziyyəti və detallar', icon: ClipboardList, group: 'Satış' },
  { href: '/admin/deliveries', label: 'Çatdırılmalar', description: 'Təyinat və təhvil prosesi', icon: Truck, group: 'Satış' },
  { href: '/admin/inventory/intake', label: 'Mal qəbulu', description: 'Variant üzrə anbar girişi', icon: Warehouse, group: 'Anbar' },
  { href: '/admin/inventory', label: 'Anbar', description: 'Stok vəziyyəti və hərəkətlər', icon: Warehouse, group: 'Anbar' },
  { href: '/admin/products', label: 'Məhsullar', description: 'Kataloq və variantlar', icon: Package, group: 'Anbar' },
  { href: '/admin/finance', label: 'Maliyyə', description: 'Gəlir və xərclərin uçotu', icon: Wallet, group: 'İdarəetmə' },
  { href: '/admin/users', label: 'Əməkdaşlar', description: 'Hesabların idarə edilməsi', icon: Users, group: 'İdarəetmə' },
  { href: '/admin/users/roles', label: 'Rol icazələri', description: 'Vəzifələr və giriş hüquqları', icon: ShieldCheck, group: 'İdarəetmə' },
  { href: '/admin/settings', label: 'Tənzimləmələr', description: 'Mağaza konfiqurasiyası', icon: Settings, group: 'İdarəetmə' },
  { href: '/admin/loyalty', label: 'Bonus uçotu', description: 'Müştəri bonusları və xalları', icon: Gift, group: 'İdarəetmə' },
  { href: '/admin/whatsapp/inbox', label: 'Müştəri əlaqəsi', description: 'WhatsApp müraciətləri', icon: MessageCircle, group: 'Satış' },
];
export default function WorkspacePage() {
  const { role, profile, can, loading } = usePermissions();
  const visible = tasks.filter(({href}) => { const permission = role === 'COURIER' && href === '/admin/orders' ? 'orders:read:assigned' : permissionForAdminPath(href); return requirePermissionPage(role, href) && (!permission || can(permission)); });
  const groups = [...new Set(visible.map(task => task.group))];
  return <main className="mx-auto max-w-6xl space-y-5 p-3 sm:p-6">
    <header className="relative overflow-hidden rounded-3xl bg-[#183b2b] p-5 text-white sm:p-8"><div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 size-64 rounded-full border-[36px] border-white/5"/><p className="text-sm text-emerald-100">Yaylaq · İş məkanı</p><h1 className="relative mt-2 text-3xl font-bold">{role === 'WAREHOUSE_STAFF' ? 'Anbar əməkdaşı' : profile ? ({OWNER:'Sahib',MANAGER:'Menecer',CASHIER:'Kassir',DELIVERY:'Kuryer'})[profile] : 'İdarəetmə'}</h1><p className="relative mt-2 max-w-xl text-sm text-emerald-100">{profile && ROLE_DESCRIPTIONS[profile]}</p><div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm"><ShieldCheck size={18}/>{visible.length} aktiv iş bölməsi</div></header>
    {loading && <p role="status" className="rounded-xl border bg-white p-4">İcazələr yoxlanılır…</p>}
    {groups.map(group => <section key={group}><h2 className="mb-3 font-bold text-slate-900">{group}</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.filter(task => task.group === group).map(({href,label,description,icon:Icon}) => <Link key={href} href={href} className="group flex min-h-24 items-center gap-3 rounded-2xl border bg-white p-4 transition-colors hover:border-emerald-400 hover:bg-emerald-50"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Icon size={22}/></span><span className="min-w-0 flex-1"><strong className="block text-sm text-emerald-950">{label}</strong><small className="mt-1 block text-xs text-slate-600">{description}</small></span><ArrowRight size={17} className="shrink-0 text-emerald-800 transition-transform group-hover:translate-x-1"/></Link>)}</div></section>)}
    {!loading && !visible.length && <p className="rounded-xl border p-4">Hazırda aktiv əməliyyat icazəniz yoxdur.</p>}
  </main>;
}
