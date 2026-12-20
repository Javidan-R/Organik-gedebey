import type { Metadata } from 'next';
import RetailWorkspace from '@/components/admin/retail/RetailWorkspace';
import '@/components/admin/retail/retail.css';

export const metadata: Metadata = { title: 'Mağaza uçotu' };

export default function RetailPage() {
  return <RetailWorkspace />;
}
