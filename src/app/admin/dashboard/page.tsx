import type { Metadata } from 'next';
import OperationsWorkspace from '@/components/admin/operations/OperationsWorkspace';
export const metadata: Metadata = { title: 'İş masası və əməliyyatlar' };
export default function DashboardPage() { return <OperationsWorkspace/>; }
