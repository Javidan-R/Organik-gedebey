'use client';

import Link from 'next/link';
import { ArrowLeft, Check, Leaf, LockKeyhole, PackageCheck, ShieldCheck, Sparkles } from 'lucide-react';
import { adminPasswordRequirements, adminPasswordSchema, passwordRequirements, passwordSchema } from '@/lib/auth/schemas';
import './auth.css';

type Kind = 'login' | 'signup' | 'recovery' | 'admin';
const COPY = {
  login: { label: 'SİZİN ŞƏXSİ KƏND SÜFRƏNİZ', title: 'Yenidən xoş\ngəldiniz.', text: 'Sevdiyiniz dadlara, sifarişlərinizə və sizə aid bütün seçimlərə qaldığınız yerdən davam edin.' },
  signup: { label: 'DOĞMA DADLARA İLK ADDIM', title: 'Gözəl seçimlər\nburadan başlayır.', text: 'Bir hesabla sifarişlərinizi izləyin, ünvanlarınızı saxlayın və sevimli kənd nemətlərinə daha rahat qayıdın.' },
  recovery: { label: 'HESABINIZA YENİDƏN QAYIDIN', title: 'Kiçik bir addım.\nYeni başlanğıc.', text: 'Hesabınızı bərpa edin və doğma dadlarla görüşünüzə davam edin.' },
  admin: { label: 'YAYLAQ İDARƏETMƏ MƏRKƏZİ', title: 'Aydın baxış.\nDüzgün idarəetmə.', text: 'Məhsullar, sifarişlər və mağaza seçimləri. Gündəlik işiniz üçün vahid idarəetmə məkanı.' },
};

export function AuthExperience({ kind, children }: { kind: Kind; children: React.ReactNode }) {
  const copy = COPY[kind];
  return <div className={`auth-experience${kind === 'admin' ? ' auth-experience-admin' : ''}`}>
    <aside className="auth-brand-panel"><div className="auth-brand-top"><Link href="/" className="auth-brand"><span><Leaf size={25} /></span><b>YAYLAQ<small>{kind === 'admin' ? 'İDARƏETMƏ' : 'DOĞMA KƏND DADLARI'}</small></b></Link><span className="auth-private-badge"><LockKeyhole size={12} />{kind === 'admin' ? 'İş məkanı' : 'Şəxsi hesab'}</span></div>
      <div className="auth-brand-copy"><span className="auth-eyebrow">{copy.label}</span><h1>{copy.title}</h1><p>{copy.text}</p></div>
      {kind !== 'admin' && <div className="auth-photo-strip" aria-hidden="true">
        <img src="/images/home/yaylaq-sufre.jpg" alt="" loading="lazy" />
        <img src="/images/home/yaylaq-basket-village-dairy.webp" alt="" loading="lazy" />
        <img src="/images/home/yaylaq-basket-village-breakfast.webp" alt="" loading="lazy" />
      </div>}
      <div className="auth-postcard" aria-hidden="true"><svg viewBox="0 0 420 180" fill="none"><circle cx="317" cy="42" r="25" fill="#c6b17b"/><path d="M0 140 84 44 155 108 242 22 345 116 420 67v113H0Z" fill="#426b4c"/><path d="m242 22 33 34-33-10-22 8 22-32Z" fill="#91a67b"/><path d="M0 147c91-66 132 17 218-15s138-36 202 2v46H0Z" fill="#64855b"/><path d="M0 170c116-35 184 24 265-6s111-20 155-5v21H0Z" fill="#8da36f"/><path d="M119 126h62v49h-62Z" fill="#e5d9b8"/><path d="m109 126 40-31 42 31Z" fill="#b49b6c"/><path d="M145 146h15v29h-15Z" fill="#365c3d"/><path d="M56 109v56m-17-13 17-38 18 38Z" fill="#284d36" stroke="#284d36" strokeWidth="3"/><path d="M318 139c-49 10-10 17-27 25s-31 10-23 16h28c-5-5 19-9 22-16s-28-16 6-25Z" fill="#e8dbb4"/></svg><span><Sparkles size={13}/> Hər şey öz yerində.</span></div>
      <div className="auth-brand-benefits"><span><PackageCheck size={17}/>{kind === 'admin' ? 'Mağaza əməliyyatları' : 'Sifarişlər bir yerdə'}</span><span><ShieldCheck size={17}/>{kind === 'admin' ? 'Səlahiyyətli giriş' : 'Şəxsi seçimləriniz'}</span></div>
    </aside>
    <section className="auth-form-panel"><Link href="/" className="auth-back"><ArrowLeft size={15}/>Mağazaya qayıt</Link><div className="auth-form-content">{children}</div><div className="auth-form-footnote"><ShieldCheck size={15}/><span>{kind === 'admin' ? 'Yalnız səlahiyyətli əməkdaş hesabları üçün.' : 'Giriş məlumatlarınız yalnız hesabınıza daxil olmaq üçün istifadə olunur.'}</span></div></section>
  </div>;
}

export function PasswordChecklist({ value, admin = false }: { value: string; admin?: boolean }) {
  const requirements = admin ? adminPasswordRequirements : passwordRequirements;
  const count = requirements.filter(rule => rule.test(value)).length;
  const valid = (admin ? adminPasswordSchema : passwordSchema).safeParse(value).success;
  return <div className="auth-password-checklist"><div className="auth-password-heading"><span>Şifrə tələbləri</span><b>{!value ? 'Yeni şifrə seçin' : valid ? 'Tələblər tamamlandı' : `${count}/${requirements.length} tamamlandı`}</b></div><div className="auth-password-segments" aria-label={`Şifrə tələbləri: ${count}/${requirements.length}`}>{requirements.map((rule, index) => <span key={rule.label} data-met={index < count}/>)}</div><ul>{requirements.map(rule => <li key={rule.label} data-met={rule.test(value)}><Check size={13}/>{rule.label}</li>)}</ul>{new TextEncoder().encode(value).length > 72 && <p className="auth-inline-error">Şifrə 72 baytdan uzun ola bilməz.</p>}</div>;
}
