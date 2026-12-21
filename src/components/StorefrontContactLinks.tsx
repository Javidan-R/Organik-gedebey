'use client';

import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import { useApp } from '@/lib/store';
import { storefrontContacts } from '@/lib/storefront-contact';

export function StorefrontContactLinks() {
  const config = useApp(state => state.storefrontConfig);
  const contact = storefrontContacts(config);
  return (
    <div className="mt-7 flex flex-wrap gap-3 text-sm font-semibold">
      <a href={`tel:${contact.phone}`} className="inline-flex items-center gap-2 rounded-full border px-4 py-2"><Phone size={15} />{contact.phone}</a>
      {contact.email && <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-2 rounded-full border px-4 py-2"><Mail size={15} />{contact.email}</a>}
      {contact.links.map(link => <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border px-4 py-2">{link.label}<ArrowUpRight size={15} /></a>)}
      {contact.address && <p className="flex w-full items-center gap-2"><MapPin size={15} />{contact.address}</p>}
    </div>
  );
}
