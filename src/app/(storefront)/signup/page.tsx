import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth/AuthForm';
export const metadata: Metadata = { title: 'Qeydiyyat', robots: { index: false, follow: false } };
export default function SignupPage() { return <AuthForm mode="signup" />; }
