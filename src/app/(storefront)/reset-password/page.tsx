import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RecoveryForm } from '@/components/auth/RecoveryForm';
export const metadata: Metadata = { title: 'Yeni şifrə', robots: { index: false, follow: false } };
export default function ResetPasswordPage() { return <Suspense fallback={<div role="status" className="p-10 text-center text-sm text-slate-500">Şifrə forması hazırlanır…</div>}><RecoveryForm mode="reset"/></Suspense>; }
