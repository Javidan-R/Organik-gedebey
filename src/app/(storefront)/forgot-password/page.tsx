import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RecoveryForm } from '@/components/auth/RecoveryForm';
export const metadata: Metadata = { title: 'Şifrə bərpası', robots: { index: false, follow: false } };
export default function ForgotPasswordPage() { return <Suspense fallback={<div role="status" className="p-10 text-center text-sm text-slate-500">Bərpa forması hazırlanır…</div>}><RecoveryForm mode="forgot"/></Suspense>; }
