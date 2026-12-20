import Link from 'next/link';
import FreshReservations from '@/components/fresh-today/FreshReservations';
export const metadata = { title: 'İstək siyahım və ayırmalarım | Yaylaq', robots: { index: false, follow: false } };
export default function FreshWishlistPage() {
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 pb-28"><Link href="/fresh-today" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#133c2c]">← Bu gün gələnlər</Link><FreshReservations initialTab="mine" /></main>;
}
