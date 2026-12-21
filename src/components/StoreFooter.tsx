'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, ChevronRight, Clock, Leaf, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useApp } from '@/lib/store';
import { storefrontContacts, yaylaqBrandText } from '@/lib/storefront-contact';
import './store-footer.css';

const columns = [
  { label: 'Dağ məhsulları', links: [['Məhsullar', '/products'], ['Kateqoriyalar', '/categories'], ['Hədiyyə səbətləri', '/baskets'], ['Haqqımızda', '/about-us']] },
  { label: 'Xidmətlər', links: [['Çatdırılma və təhvil', '/delivery'], ['Məhsulla bağlı müraciət', '/quality'], ['Geri qaytarma', '/returns']] },
  { label: 'Dəstək', links: [['Tez-tez verilən suallar', '/faq'], ['Onlayn dəstək', '/chat'], ['Əlaqə', '/contact']] },
];
const policies = [['İstifadə şərtləri', '/terms'], ['Məxfilik', '/privacy'], ['Çərəzlər', '/cookies']];

export default function StoreFooter() {
  const config = useApp(state => state.storefrontConfig);
  const contact = storefrontContacts(config);
  const labels = new Map([...(config.footerQuickLinks ?? []), ...(config.footerLinks ?? [])].flatMap(link =>
    link.label && link.href ? [[link.href === '/about' ? '/about-us' : link.href, yaylaqBrandText(link.label)] as const] : []
  ));
  const whatsapp = contact.links.find(link => link.label === 'WhatsApp');

  return (
    <footer className="yaylaq-footer">
      <div className="yaylaq-footer-landscape" aria-hidden="true" />
      <div className="yaylaq-footer-inner">
        <div className="yaylaq-footer-top">
          <section className="yaylaq-footer-brand" aria-label="Yaylaq">
            <Link href="/" className="yaylaq-footer-logo">
              <Image src="/yaylaq-mark.jpg" alt="" width={48} height={48} />
              <span>Yaylaq</span>
            </Link>
            <p>{yaylaqBrandText(config.footerAboutText || 'Azərbaycanın kənd nemətləri, gündəlik və bayram süfrəniz üçün.')}</p>
            <nav className="yaylaq-footer-social" aria-label="Sosial şəbəkələr">
              {contact.links.map(link => <a href={link.href} key={link.label} target="_blank" rel="noopener noreferrer">
                {link.label === 'WhatsApp' && <MessageCircle size={15} />}{link.label}<ArrowUpRight size={13} />
              </a>)}
            </nav>
          </section>
          <section className="yaylaq-footer-support">
            <span className="yaylaq-footer-support-icon"><Leaf size={23} /></span>
            <div>
              <h2>Sifarişinizlə bağlı sual var?</h2>
              <p>Seçim, təhvil vaxtı və məhsullar barədə Yaylaq komandası ilə əlaqə saxlayın.</p>
              <div className="yaylaq-footer-actions">
                <Link href="/chat">Dəstəyə yaz <ArrowUpRight size={15} /></Link>
                {whatsapp && <a href={whatsapp.href} target="_blank" rel="noopener noreferrer">WhatsApp <ArrowUpRight size={15} /></a>}
              </div>
            </div>
          </section>
        </div>
        <div className="yaylaq-footer-links">
          {columns.map(column => <nav aria-label={column.label} key={column.label}>
            <h2>{column.label}</h2>
            <ul>{column.links.map(([label, href]) => <li key={href}><Link href={href}><ChevronRight size={13} />{labels.get(href) ?? label}</Link></li>)}</ul>
          </nav>)}
          <section className="yaylaq-footer-contact" aria-label="Əlaqə">
            <h2>Əlaqə</h2>
            <a href={`tel:${contact.phone}`}><Phone size={15} />{contact.phone}</a>
            {contact.email && <a href={`mailto:${contact.email}`}><Mail size={15} />{contact.email}</a>}
            {contact.address && <p><MapPin size={15} />{contact.address}</p>}
            {config.businessHours?.label && (
              <p><Clock size={15} />{config.businessHours.label}{config.businessHours.open && config.businessHours.close ? ` · ${config.businessHours.open}–${config.businessHours.close}` : ''}</p>
            )}
            {!config.businessHours?.label && config.working_hours && <p><Clock size={15} />{config.working_hours}</p>}
            {config.deliveryInfo && <p className="yaylaq-footer-delivery">{config.deliveryInfo}</p>}
            {config.mapUrl && /^https?:\/\//i.test(config.mapUrl) && (
              <a className="yaylaq-footer-map" href={config.mapUrl} target="_blank" rel="noopener noreferrer">Xəritədə aç <ArrowUpRight size={13} /></a>
            )}
          </section>
        </div>
        <div className="yaylaq-footer-bottom">
          <p>{yaylaqBrandText(config.footerCopyright || `© ${new Date().getFullYear()} Yaylaq. Bütün hüquqlar qorunur.`)}</p>
          <nav aria-label="Sayt məlumatları">{policies.map(([label, href]) => <Link key={href} href={href}>{labels.get(href) ?? label}</Link>)}</nav>
        </div>
      </div>
    </footer>
  );
}
