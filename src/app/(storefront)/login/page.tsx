import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth/AuthForm';
export const metadata: Metadata = { title: 'Hesaba giriş', robots: { index: false, follow: false } };
export default function LoginPage() { return <AuthForm mode="login" />; }
