import type { Metadata } from 'next';
import { AdminAnalytics } from '@/components/admin/AdminAnalytics';
export const metadata: Metadata = { title: 'Statistika və canlı aktivlik' };
export default function AnalyticsPage() { return <AdminAnalytics/>; }
