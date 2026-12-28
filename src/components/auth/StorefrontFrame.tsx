'use client';
import { PageContent } from '@/components/ui/templates/PageContent';
import { StorefrontDock } from './StorefrontDock';
import { usePathname } from 'next/navigation';

const accessRoutes = new Set(['/login', '/signup', '/forgot-password', '/reset-password']);
/** Keep checkout-style account access clear of floating storefront controls. */
export function StorefrontFrame({ children, header, footer, chat }: {
  children: React.ReactNode; header: React.ReactNode; footer: React.ReactNode; chat: React.ReactNode;
}) {
  const pathname = usePathname();
  const access = accessRoutes.has(pathname);
  const account = pathname === '/account' || pathname.startsWith('/account/');
  const home = pathname === '/';
  const focused = access || account;
  const purchase = pathname === '/cart' || pathname === '/baskets/build';
  const showDock = !access && !purchase;
  const showContact = showDock && !account && pathname !== '/chat';
  return <div className="storefront-shell flex min-h-screen flex-col" data-dock={showDock} data-contact={showContact} data-purchase={purchase}>
    {!focused && header}
    <PageContent layout={home ? 'full' : 'content'} className={access ? "storefront-main ui-page-access flex-1" : "storefront-main flex-1"}>
      {children}
    </PageContent>
    {!focused && footer}
    {!focused && pathname !== '/chat' && chat}
    {showDock && <StorefrontDock showContact={showContact} />}
  </div>;
}
