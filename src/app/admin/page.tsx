import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyAdminToken } from '@/lib/auth/jwt';
import { COOKIE_ADMIN } from '@/lib/auth/constants';

// /admin — peşəkar giriş nöqtəsi:
// etibarlı admin sessiyası varsa birbaşa panelə, yoxdursa login-ə (next ilə).
export default async function AdminPage() {
  const store = await cookies();
  const token = store.get(COOKIE_ADMIN)?.value;
  const session = token ? await verifyAdminToken(token).catch(() => null) : null;

  if (session) {
    redirect('/admin/dashboard');
  }
  redirect('/admin/login?next=/admin/dashboard');
}
