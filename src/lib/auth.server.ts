// Compatibility helper for Server Components. Session creation belongs to the validated login endpoint.
import 'server-only';
import { getServerSession } from '@/lib/auth';

export async function isAdminServer(): Promise<boolean> {
  const session = await getServerSession();
  return session?.user.type === 'admin';
}
