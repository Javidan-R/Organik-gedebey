'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { NavItem } from '@/const/navigation';

export function DockNav({ items, badgeMap = {}, onAction }: {
  items: NavItem[];
  variant?: 'mobile';
  badgeMap?: Record<string, number>;
  onAction?: (key: string) => void;
}) {
  const pathname = usePathname();
  return <div className="mx-3 mb-3 flex justify-around rounded-2xl border border-emerald-100 bg-white/95 px-2 py-2 shadow-lg backdrop-blur" aria-label="Mobil naviqasiya">
    {items.map(item => {
      const Icon = item.icon;
      const active = item.href === '/' ? pathname === '/' : !!item.href && pathname.startsWith(item.href);
      const badge = badgeMap[item.key] ?? item.badge ?? 0;
      const content = <><span className="relative">{Icon && <Icon size={21} aria-hidden="true" />}{badge > 0 && <span className="absolute -right-3 -top-2 rounded-full bg-emerald-700 px-1 text-[10px] text-white">{badge > 99 ? '99+' : badge}</span>}</span><span className="mt-1 text-[10px]">{item.label}</span></>;
      const className = `flex min-h-11 min-w-14 flex-col items-center justify-center rounded-xl px-3 ${active ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600'}`;
      return item.href ? <Link key={item.key} href={item.href} aria-current={active ? 'page' : undefined} className={className}>{content}</Link> : <button key={item.key} type="button" onClick={() => onAction?.(item.action ?? item.key)} className={className}>{content}</button>;
    })}
  </div>;
}
