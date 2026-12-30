'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Gift, ArrowRight, Wallet } from 'lucide-react';
import { requestJson } from '@/lib/api/client';
import { formatBonus } from '@/lib/commerce/bonus';
export function AccountRewardCard({ userId }: { userId: string }) {
  const query = useQuery({ queryKey: ['account-loyalty', userId, 'overview'], queryFn: ({signal}) => requestJson<{ loyalty: { points: number }; bonus: { balance: number } }>('/api/account/loyalty', {signal}), staleTime: 30_000 });
  return <Link href="/account/loyalty" className="group relative block overflow-hidden rounded-[1.5rem] border border-[#c4a66c] bg-[#183b2b] p-4 text-[#fff7e3] shadow-sm sm:p-6"><div className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full border-[36px] border-white/5"/><div className="relative flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-bold"><Wallet size={19}/> Yaylaq bonus hesabı</span><ArrowRight size={20} className="transition-transform group-hover:translate-x-1"/></div><div className="relative mt-4 grid grid-cols-2 gap-3"><div><small className="text-[#e1c994]">Bonus balansı</small><strong className="block break-words text-2xl font-bold tabular-nums sm:text-4xl">{query.data ? formatBonus(Math.round(query.data.bonus.balance*100)) : '—'}</strong></div><div className="border-l border-white/20 pl-3"><small className="text-[#e1c994]">Xallar</small><strong className="block text-2xl font-bold tabular-nums sm:text-4xl">{query.data?.loyalty.points ?? '—'}</strong></div></div>{query.isError && <p role="status" className="mt-3 text-sm text-amber-100">Balans hazırda yüklənmədi. Ətraflı baxış üçün hesabı açın.</p>}<div className="relative mt-4 flex flex-wrap items-center gap-2 text-xs text-[#e1c994]"><Gift size={15}/> 10 ₼ alışa 0,50 ₼ bonus · Xalları bonusa çevir</div></Link>;
}
