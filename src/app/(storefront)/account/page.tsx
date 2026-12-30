'use client';
import { AccountRewardCard } from '@/components/account/AccountRewardCard';
import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { AccountOffers } from '@/components/account/AccountOffers';
import { ArrowRight, Check, Heart, LogOut, MapPin, ShieldCheck, ShoppingBag, Sparkles, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import { AccountOrderSnapshot } from '@/components/account/AccountOrderSnapshot';
import { AccountOverviewStats } from '@/components/account/AccountOverviewStats';
export default function AccountPage() {
 const { user, logout } = useAuth(); const [pending,setPending]=useState(false);const[error,setError]=useState('');
 if(!user)return null;
 const complete=[!!user.firstName && !!user.lastName, !!user.phone, !!user.addresses?.length].filter(Boolean).length;
 async function leave(){setPending(true);try{await logout();}catch{setError('Çıxış alınmadı. Yenidən cəhd edin.');setPending(false);}}
 return <>
  <header className="account-page-heading"><span className="account-eyebrow"><Sparkles size={14}/> SİZİN ŞƏXSİ MƏKANINIZ</span><h1>Xoş gəldiniz, {user.firstName}.</h1><p>Doğma dadlara, sevimli seçimlərə və sifarişlərinizə buradan davam edin.</p></header>
  <section aria-labelledby="account-welcome-title" className="grid overflow-hidden rounded-[1.75rem] bg-yaylaq-pine text-yaylaq-ivory sm:grid-cols-[1.15fr_1fr]">
    <div className="flex flex-col items-start justify-center gap-4 p-6 sm:p-8">
      <h2 id="account-welcome-title" className="font-yaylaq-display text-[clamp(1.75rem,4vw,3.25rem)] leading-tight">Sevdiyiniz dadlara qayıdın.</h2>
      <p className="max-w-sm text-sm leading-relaxed text-[#efe1c4]">Bəyəndiyiniz məhsulları, əvvəlki alışlarınızı və günün endirimlərini bir yerdə görün.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Link href="/account/offers" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-yaylaq-honey px-4 text-sm font-bold text-yaylaq-pine motion-safe:transition-transform motion-safe:active:scale-95">Təkliflərim <ArrowRight size={17} aria-hidden="true" /></Link>
        <Link href="/account/loyalty" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Xallarım</Link>
      </div>
    </div>
    <div className="relative min-h-32 sm:min-h-52">
      <Image src="/images/home/yaylaq-sovqat.jpg" alt="" fill sizes="(max-width: 639px) 94vw, (max-width: 1023px) 48vw, 500px" className="object-cover" />
    </div>
  </section>
  <AccountOffers key={user.id} userId={user.id} preview />
  <AccountRewardCard userId={user.id} />
  <AccountOverviewStats />
  <AccountOrderSnapshot userId={user.id} />
  <section className="account-panel"><div className="account-panel-heading"><div><h2>Hesabınızı tamamlayın</h2><p>Profil və ünvan məlumatları növbəti sifarişinizi asanlaşdırır.</p></div><b>{Math.round(complete/3*100)}%</b></div><div className="account-completion-bar"><span style={{width:`${complete/3*100}%`}}/></div><div className="account-completion-items">{[{done:!!user.firstName&&!!user.lastName,label:'Ad və soyad',href:'/account/settings'},{done:!!user.phone,label:'Telefon',href:'/account/settings'},{done:!!user.addresses?.length,label:'Çatdırılma ünvanı',href:'/account/addresses'}].map(item=><Link key={item.label} href={item.href}><span className={item.done?'is-complete':''}>{item.done?<Check size={13}/>:<span/>}</span>{item.label}<ArrowRight size={13}/></Link>)}</div></section>
  <div className="account-shortcuts">{[{href:'/account/settings',icon:UserRound,title:'Profil və seçimlər',text:'Ad, telefon və bildiriş üstünlükləri'},{href:'/account/security',icon:ShieldCheck,title:'Hesab təhlükəsizliyi',text:'Şifrənizi idarə edin'},{href:'/account/wishlist',icon:Heart,title:'Bəyəndiyiniz dadlar',text:'Yadda saxladığınız məhsullara qayıdın'},{href:'/account/orders',icon:ShoppingBag,title:'Sifariş tarixçəsi',text:'Sifarişlərinizin vəziyyətinə baxın'}].map(({href,icon:Icon,title,text})=><Link key={href} href={href}><Icon size={22}/><div><h3>{title}</h3><p>{text}</p></div><ArrowRight size={17}/></Link>)}</div>
  <div className="account-next-step"><section><h2><MapPin size={17}/>Çatdırılma dəftəriniz</h2>{user.addresses?.length ? <><strong>{(user.addresses.find(a => a.isDefault) || user.addresses[0]).label}</strong><p>{(user.addresses.find(a => a.isDefault) || user.addresses[0]).fullAddress}</p><Link href="/account/addresses">Ünvanları idarə et <ArrowRight size={15}/></Link></> : <><strong>İlk ünvanınızı əlavə edin</strong><p>Çatdırılma məlumatlarınız növbəti sifariş zamanı hazır olsun.</p><Link href="/account/addresses">Ünvan əlavə et <ArrowRight size={15}/></Link></>}</section><section><h2><BellMark/>Sizə uyğun yeniliklər</h2><strong>Hansı xəbərləri almaq istəyirsiniz?</strong><p>Sifariş yenilikləri, yeni məhsullar və mövsümi təklifləri özünüz seçin.</p><Link href="/account/settings#notification-details">Bildiriş seçimlərinə bax <ArrowRight size={15}/></Link></section></div>
  <section className="account-session-card"><ShieldCheck size={23}/><div><strong>Hesabınıza nəzarət sizdədir</strong><p>Ortaq cihaz istifadə edirsinizsə, alış-verişdən sonra hesabdan çıxın.</p></div><button type="button" onClick={leave} disabled={pending}><LogOut size={16}/>{pending?'Çıxış edilir…':'Çıxış et'}</button></section>{error&&<p role="alert" className="account-alert error">{error}</p>}
 </>;
}
function BellMark(){return <Sparkles size={17}/>}
