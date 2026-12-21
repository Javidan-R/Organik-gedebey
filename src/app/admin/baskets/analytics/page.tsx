import type { Metadata } from 'next';
import { AdminBasketAnalytics } from '@/components/admin/AdminBasketAnalytics';
export const metadata: Metadata = { title: 'Səbət statistikası' };
export default function BasketAnalyticsPage() { return <AdminBasketAnalytics/>; }
