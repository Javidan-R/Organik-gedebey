'use client';

import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform, useSpring, useReducedMotion } from '@/lib/motion';
import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import {
  Sparkles,
  Leaf,
  Heart,
  ChevronDown,
  MapPin,
  Mountain,
  SunMedium,
  CheckCircle2,
  Compass,
  Droplet,
  Trees,
  CloudSun,
  Flame,
  Wind,
  Clock,
  ArrowRight,
  BookOpen,
  Award,
  ShieldCheck,
  Feather,
  Flower2,
} from 'lucide-react';
import './yaylaq-about.css';
import type { Section, Region, Stat } from './page';

interface AboutUsClientProps {
  sections: Section[];
  regions: Region[];
  stats: Stat[];
}

// ─── 1. KƏNDİN 4 FƏSLİ (DƏRİN VƏ GENİŞ HEKAYƏLƏR) ──────────────────────────
const DETAILED_SEASONS = [
  {
    season: 'Yaz Fəsli',
    period: 'Aprel – May',
    title: 'Dağların Oyanışı və İlk Şəfalı Çiçəklər',
    quote: '«Qar əriyər, torpaq nəfəs alar, bulaqlar dağların nəğməsini oxuyar...»',
    desc: 'Murovdağın ətəklərində qarlar əriyib saf çaylara qarışanda Gədəbəy torpağı qış yuxusundan ayılır. Alp çəmənliklərində ilk bənövşələr, zəfəranlar və yabanı kəklikotular cücərir. Bu dövr torpağın ən bakir və mineral baxımından ən zəngin vaxtıdır. Fermerlərimiz babalarından qalan adətlə torpağa əl vurur, bağ-bağatda yaz təmizliyi başlayır. Arılar pətəklərdən çıxaraq təbiətin ilk şəfalı nektarını toplamağa başlayır. Heç bir texnika təbiətin bu incə oyanışına müdaxilə etmir.',
    tradition: 'Bulaq başı ritualları və yabanı yaz göyərtilərinin (çiriş, qulançar, quşəppəyi) toplanması.',
    gradient: 'from-emerald-700 to-teal-600',
    image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop',
    tag: 'Təbiətin Bakir Çağı',
  },
  {
    season: 'Yay Fəsli',
    period: 'İyun – Avqust',
    title: 'Alp Alaçıqlarına Köç və Min Bir Çiçək Balı',
    quote: '«Yaylaq elə bir məkandır ki, orada buludlar başının üstündən yox, ayağının altından keçər...»',
    desc: 'İsti yay günlərində aran istisindən uzaqlaşan kənd camaatı 2200 metr yüksəklikdəki sərin yaylaqlara köç edir. Ağ kətan çadırlar və alaçıqlar qurulur. İnəklər və qoyunlar min bir dərdə dəva olan alp kəklikotusu, dağ yoncası və yabanı yovşanla bəslənir. Südün tərkibi vitaminlə dolur, taxta nehrələrdə kərə yağı çalxalanır. Arıçılar pətəkləri ən uca qayalıqlara çıxarır ki, arılar sivilizasiyadan uzaq, saf dağ çiçəklərindən bal süzsün. Bu bal sadəcə qida deyil, min illərin şəfalı məlhəmidir.',
    tradition: 'Taxta nehrədə kərə yağı çalxalanması və səhər tezdən qaymaq yığımı.',
    gradient: 'from-amber-500 to-yellow-600',
    image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?q=80&w=1200&auto=format&fit=crop',
    tag: 'Bərəkətin Zirvəsi',
  },
  {
    season: 'Payız Fəsli',
    period: 'Sentyabr – Noyabr',
    title: 'Torpağın Səxavəti, Qara Gil Küplər və Doşab Qazanları',
    quote: '«Torpağa verdiyin sevgi payızda süfrənə bərəkət olaraq qayıdar...»',
    desc: 'Payız dağlarda rənglərin möhtəşəm simfoniyasıdır. Meşələr qızılı və qırmızı rənglərə bürünür. Məşhur Gədəbəy qırmızı kartofu torpaqdan xüsusi ehtiramla yığılır. Kənd qadınları həyətlərdə odun ocaqları qalayır; qara tut və yabanı meşə meyvələri mis qazanlarda saatlarla qaynadılaraq şəfalı doşablara çevrilir. Pendirlər xüsusi daş quyularda basdırılmış gil küplərə və motallara doldurulur ki, qışa qədər özünəməxsus kəskin ləzzətini tapsın.',
    tradition: 'Odun ocağında mis qazanlarda şəkərsiz təbii bəhməz və doşab bişirilməsi.',
    gradient: 'from-orange-600 to-amber-700',
    image: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=1200&auto=format&fit=crop',
    tag: 'Torpağın Mükafatı',
  },
  {
    season: 'Qış Fəsli',
    period: 'Dekabr – Mart',
    title: 'Bəyaz Sükut, Od Ocağı və Şəfalı Samovar Çayları',
    quote: '«Kənd evində ocaq yanırsa, süfrədə təbii bal varsa, qış ən gözəl nağıldır...»',
    desc: 'Qışda Murov dağları qalın ağ örpəyə bürünür, dərələrə səssizlik çökür. Bu sükutda kənd evləri həyatın və ailə birliyinin mərkəzinə çevrilir. Peçlərdə quru palıd və fıstıq odunları çırtıldayır. Yaydan yığılıb qurudulmuş kəklikotu, itburnu, yabanı nanə samovarda dəmlənir. Süfrələrə kənd motal pendiri, nehrə yağı və kəhrəba rəngli dağ balı düzülür. Qış kəndlinin torpağa hörmətlə dincəlməyə imkan verdiyi, gələcək yaz üçün güc topladığı müqəddəs zamandır.',
    tradition: 'Təndir çörəyinin bişirilməsi və ocaq başında köhnə dastan və kənd rəvayətlərinin danışılması.',
    gradient: 'from-sky-700 to-indigo-900',
    image: 'https://images.unsplash.com/photo-1517299321609-52687d1bc55a?q=80&w=1200&auto=format&fit=crop',
    tag: 'Sükut və Ruhun Dincəlməsi',
  },
];

// ─── 2. ƏNƏNƏVİ KƏND SƏNƏTKARLIĞI VƏ ƏL ƏMƏYİ ──────────────────────────────
const VILLAGE_CRAFTS = [
  {
    title: 'Cökə Ağacından Yonulmuş Nehrələr',
    subtitle: 'Metalın toxunmadığı saf kərə yağı',
    desc: 'Bizim kəndlərdə nehrə sadəcə qab deyil, ailə yadigarıdır. Yaşlı ustalar tərəfindən dağ cökəsindən oyulan nehrələr südün təbii xüsusiyyətlərini qoruyur. Təmiz dağ qaymağı bu taxta qablarda saatlarla əllə çalxalanır. Nəticədə alınan sarı yağın içində təbii süd damcıları və dağ çiçəklərinin ətri qalır.',
    icon: Trees,
    accent: 'border-amber-300',
  },
  {
    title: 'Qədim Dağ Arıçılığı və Təbii Şan',
    subtitle: 'Heç bir şəkər və kimyəvi qatqı olmadan',
    desc: 'Yaylaq arıçılığı sənaye üsullarını qətiyyətlə rədd edir. Arı ailələrimiz dağ kəklikotusu, pişikotu və sarı çobanyastığı ilə örtülmüş qayalıq dərələrdə yerləşdirilir. Arıya şərbət və ya kimyəvi gücləndirici verilmir; bal yalnız arının öz zəhməti və dağın səxavəti ilə hasilə gəlir.',
    icon: Sparkles,
    accent: 'border-emerald-300',
  },
  {
    title: 'Daş Quyularda Motal Pendiri Məbədi',
    subtitle: 'Aylarla torpağın sərinliyində yetişən dad',
    desc: 'Motal pendirinin sirri onun yetişmə mühitindədir. Qoyun südü təbii mayalanır, sonra təmiz dağ yarpızı və kəklikotu ilə qatışdırılaraq xüsusi təbii dərilərə yığılır. Bu motallar kənd həyətlərindəki qədim daş quyularda aylarla sərinlikdə yetişdirilir. Zaman bu pendirə əvəzolunmaz kəskinlik və dərin ləzzət verir.',
    icon: Mountain,
    accent: 'border-teal-300',
  },
  {
    title: 'Köz Üstündə Mis Qazanlar və Bəhməz',
    subtitle: 'Nənələrimizin ənənəvi şirəçəkmə sənəti',
    desc: 'Payızda bağlardan dərələn qara tut və yabanı meyvələr əllə sıxılır, duru şirə qədim üsulla təmiz ağ torpaqla mayalanır və günlərlə iri mis qazanlarda zəif köz üstündə qatılaşana qədər qaynayır. İçində bir qram belə şəkər olmayan bu doşab təbii vitamin anbarıdır.',
    icon: Flame,
    accent: 'border-rose-300',
  },
];

// ─── 3. FERMERLƏRİMİZİN MANİFESTİ (TƏBİƏT ANDI) ─────────────────────────────
const MANIFESTO_POINTS = [
  {
    title: 'Torpağın Müqəddəsliyi',
    desc: 'Biz torpağı istismar etmirik, onunla bir ailə kimi yaşayırıq. Heç bir sintetik dərman, kimyəvi zəhər və süni gübrə bizim əkin sahələrimizə və yaylaqlarımıza daxil ola bilməz.',
  },
  {
    title: 'Sonsuz Təravət Hörməti',
    desc: 'Bizim üçün qida fabrik məhsulu deyil, canlı enerjidir. Məhsul dağda necə təzə və təbiidsə, süfrənizə də eynilə o cür saf çatmalıdır.',
  },
  {
    title: 'Əcdadların Yolu',
    desc: 'Biz nənə və babalarımızın qoyduğu mayalama, saxlama və yetişdirmə qaydalarını müasir tələskənliyə qurban vermirik. Ləzzət təbiətin tələb etdiyi vaxtda yetişməlidir.',
  },
  {
    title: 'Kənd İnsanına Dəstək',
    desc: 'Hər bağlama dağ kəndində yaşayan zəhmətkeş bir ailənin halal əməyidir. Biz kənd ilə şəhər arasında səmimi, vicdanlı və etibarlı bir könül körpüsüyük.',
  },
];

export function AboutUsClient({ sections, regions, stats }: AboutUsClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeSeasonTab, setActiveSeasonTab] = useState(0);

  // Scroll və Parallaks effekti
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, { stiffness: 80, damping: 20 });
  const heroParallax = useTransform(smoothProgress, [0, 0.3], [0, 100]);
  const reduced = useReducedMotion();

  const heroSection = sections.find((s) => s.sectionType === 'hero') || sections[0];
  const storySection = sections.find((s) => s.sectionType === 'story') || sections[1];
  const valuesSection = sections.find((s) => s.sectionType === 'values') || sections[2];
  const ctaSection = sections.find((s) => s.sectionType === 'cta') || sections[3];

  return (
    <div
      ref={containerRef}
      className="yaylaq-about relative min-h-screen bg-[#FAF7F2] text-slate-900 selection:bg-emerald-800 selection:text-white"
    >
      {/* ─── 1. BÖLMƏ: HERO (Dağların Zirvəsi və Yaylaq Əzəməti) ───────────── */}
      <section className="yaylaq-about-hero">
        {/* Parallaks Dağ Zirvəsi Şəkli */}
        <motion.div style={{ y: reduced ? 0 : heroParallax }} className="yaylaq-about-landscape">
          <Image
            src={heroSection?.imageUrl || '/images/home/yaylaq-meadow.jpg'}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          {/* Dağ meşəsi və duman çalarları */}
          <div className="yaylaq-about-shade" />
        </motion.div>

        {/* Dağ Relyefi SVG */}
        <div className="absolute inset-x-0 bottom-0 pointer-events-none -z-10 opacity-35">
          <svg viewBox="0 0 1440 320" fill="none" className="w-full h-auto">
            <path
              d="M0,192L60,181.3C120,171,240,149,360,160C480,171,600,213,720,218.7C840,224,960,192,1080,170.7C1200,149,1320,139,1380,133.3L1440,128L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"
              fill="#064e3b"
            />
          </svg>
        </div>

        {/* Təbii İşıq Hissəcikləri */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-amber-400/15 rounded-full blur-[140px] pointer-events-none -z-10" />

        <motion.div
          className="yaylaq-about-lead relative z-10 space-y-5"
        >
          {/* Lokasiya Bədci */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-emerald-300 text-xs sm:text-sm font-bold shadow-lg"
          >
            <Compass className="w-4 h-4 text-amber-300 animate-spin-slow" />
            <span>Yaylaq · Təbii dağ məhsulları</span>
          </motion.div>

          {/* Əsas Başlıq */}
          <motion.h1
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="text-4xl sm:text-6xl md:text-7xl font-black text-white tracking-tight leading-[1.08]"
          >
            {heroSection?.title || 'Dağlardan başlayan hekayə'} <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 via-amber-200 to-teal-200">
              {heroSection?.subtitle || 'Süfrənizə gələn dadlar'}
            </span>
          </motion.h1>

          {/* İzah */}
          <motion.p
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="text-base sm:text-xl text-slate-200 max-w-2xl mx-auto leading-relaxed font-normal"
          >
            {heroSection?.description}
          </motion.p>

          {/* Keçid Düymələri */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-wrap items-center justify-start gap-3 pt-2"
          >
            <a
              href="#deep-story"
              className="inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm sm:text-base shadow-xl shadow-emerald-950/40 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <span>Hekayəmizi Oxu</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#seasons-section"
              className="inline-flex items-center gap-2 px-7 py-4 rounded-2xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white font-bold text-sm sm:text-base transition-all"
            >
              <span>Yaylaqda 4 Fəsil</span>
              <ChevronDown className="w-4 h-4" />
            </a>
          </motion.div>
        </motion.div>
      </section>

      {/* ─── 2. BÖLMƏ: STATİSTİKA VƏ DAĞ QÜRURU ───────────────────────────── */}
      <section className="relative -mt-12 sm:-mt-16 z-20 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 bg-ui-surface border border-emerald-100 rounded-ui-lg p-6 sm:p-8 shadow-xl shadow-emerald-950/5">
          {stats.map((stat, idx) => (
            <motion.div
              key={stat.id || idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: idx * 0.1 }}
              className="flex flex-col items-center text-center p-3 rounded-2xl hover:bg-emerald-50/40 transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-700 to-teal-600 flex items-center justify-center text-white mb-3 shadow-md shadow-emerald-800/20">
                <Mountain className="w-6 h-6" />
              </div>
              <span className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
                {stat.value}
              </span>
              <span className="text-xs sm:text-sm font-bold text-emerald-800 mt-1">
                {stat.label}
              </span>
              {stat.description && (
                <span className="text-[11px] sm:text-xs text-slate-500 mt-0.5 max-w-[200px]">
                  {stat.description}
                </span>
              )}
            </motion.div>
          ))}
        </div>
      </section>

      {/* ─── 3. BÖLMƏ: BİZİM DƏRİN HEKAYƏMİZ (Torpağın Yaddaşı) ────────────── */}
      <section id="deep-story" className="py-24 sm:py-32 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-12 sm:gap-16 items-center">
          
          {/* Şəkil və Təbiət Detalı */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="lg:col-span-6 relative"
          >
            <div className="relative aspect-[4/3] rounded-3xl overflow-hidden shadow-2xl border-4 border-white">
              <Image
                src={storySection?.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=1200&auto=format&fit=crop'}
                alt="Yaylaqda Həyat"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider bg-emerald-700/90 backdrop-blur-xs px-3 py-1 rounded-full">
                  Əsrlərin İrsi
                </span>
                <p className="text-base sm:text-lg font-bold">
                  Torpağın səsinə qulaq asan zəhmətkeş əllər
                </p>
              </div>
            </div>

            {/* Yan Mini Vurğu */}
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="absolute -bottom-8 -right-4 sm:-right-8 bg-ui-surface rounded-ui p-4 sm:p-5 shadow-2xl border border-emerald-100 max-w-[260px] flex items-center gap-3.5"
            >
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-600 shrink-0">
                <Flame className="w-6 h-6 text-amber-500" />
              </div>
              <div>
                <p className="text-xs font-black text-slate-800">Qədim Ocaq Başı</p>
                <p className="text-[11px] text-slate-500">Nəsillərdən qalan ənənəvi təcrübə</p>
              </div>
            </motion.div>
          </motion.div>

          {/* Dərin Esse və İzah */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold uppercase tracking-wide">
              <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
              <span>Kökümüz və Hekayəmiz</span>
            </div>

            <h2 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
              {storySection?.title || 'Dağların Qoynunda Başlayan Hekayəmiz'}
            </h2>

            {storySection?.subtitle && (
              <p className="text-lg sm:text-xl font-bold text-emerald-800">
                {storySection.subtitle}
              </p>
            )}

            <div className="space-y-4 text-slate-700 text-base sm:text-lg leading-relaxed">
              <p>
                Yaylaq sadəcə bir coğrafi məkan deyil, min illərdir təbiətlə insan arasında pozulmayan müqəddəs bir müqavilədir. Gədəbəyin dumanlı meşələri, sıldırım qayaları və dəniz səviyyəsindən 2200 metr yüksəklikdəki alp çəmənlikləri hər zaman öz təravətini qoruyub saxlamışdır.
              </p>
              <p>
                Bizim yolumuz dağ kəndlərinin unudulmaqda olan qədim təsərrüfat ənənələrini qorumaq eşqi ilə başladı. Sənayeləşmiş dünyada süni dadlandırıcılardan, geni dəyişdirilmiş toxumlardan və kimyəvi qoruyuculardan uzaq qalaraq, təbiətin min bir dərdə dəva olan əsl ləzzətlərini şəhər süfrələrinə qaytarmaq istədik.
              </p>
              <p>
                Hər səhər şeh düşən alp çiçəkləri ilə qidalanan arılarımızın balında, taxta nehrələrdə zəhmətlə çalxalanan kərə yağında və daş quyularda aylarla nəfəs alan motal pendirində məhz bu təmiz torpağın nəfəsi var.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── 4. BÖLMƏ: KƏNDİN 4 FƏSLİ (İnteraktiv Zaman Xətti) ───────────────── */}
      <section id="seasons-section" className="py-24 bg-gradient-to-b from-[#132E22] via-[#0C2017] to-slate-950 text-white relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
          
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-16">
            <span className="text-amber-400 font-extrabold text-xs uppercase tracking-widest">
              Zamanın Ahəngi
            </span>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
              Yaylaqda Zaman Necə Axır?
            </h2>
            <p className="text-slate-300 text-sm sm:text-base">
              Yaylaqda saatlar mexaniki əqrəblərlə deyil, təbiətin və günəşin ritmi ilə ölçülür.
            </p>

            {/* Fəsil Düymələri */}
            <div className="flex items-center justify-center gap-2 pt-6 flex-wrap">
              {DETAILED_SEASONS.map((s, idx) => (
                <button
                  key={s.season}
                  onClick={() => setActiveSeasonTab(idx)}
                  className={`px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    activeSeasonTab === idx
                      ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20 scale-105'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {s.season}
                </button>
              ))}
            </div>
          </div>

          {/* Aktiv Fəsil Kartı */}
          <div className="grid lg:grid-cols-12 gap-10 items-center bg-white/[0.04] border border-white/10 rounded-3xl p-6 sm:p-12 backdrop-blur-md">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                <span>{DETAILED_SEASONS[activeSeasonTab].tag}</span>
                <span>•</span>
                <span className="text-amber-300">{DETAILED_SEASONS[activeSeasonTab].period}</span>
              </div>

              <h3 className="text-3xl sm:text-4xl font-black text-white leading-tight">
                {DETAILED_SEASONS[activeSeasonTab].title}
              </h3>

              <p className="italic text-amber-200/90 text-sm sm:text-base border-l-2 border-amber-400 pl-3">
                {DETAILED_SEASONS[activeSeasonTab].quote}
              </p>

              <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
                {DETAILED_SEASONS[activeSeasonTab].desc}
              </p>

              <div className="pt-2 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                <span className="text-xs font-bold uppercase text-amber-400 tracking-wider block mb-1">
                  Bu Fəslin Kənd Adəti:
                </span>
                <p className="text-xs sm:text-sm text-slate-300">
                  {DETAILED_SEASONS[activeSeasonTab].tradition}
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 relative aspect-4/3 rounded-2xl overflow-hidden border-2 border-white/10 shadow-2xl">
              <Image
                src={DETAILED_SEASONS[activeSeasonTab].image}
                alt={DETAILED_SEASONS[activeSeasonTab].title}
                fill
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover transition-transform duration-700 hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* ─── 5. BÖLMƏ: ƏNƏNƏVİ KƏND SƏNƏTI VƏ ƏL ƏMƏYİ ───────────────────────── */}
      <section className="py-24 sm:py-32 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16 space-y-3">
          <span className="text-emerald-800 font-black text-xs uppercase tracking-widest">
            Usta Əllər
          </span>
          <h2 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
            Nəsillərin Qoruduğu Əl Əməyi
          </h2>
          <p className="text-slate-600 text-sm sm:text-base">
            Modern zavod xətlərindən fərqli olaraq, hər nemətimiz canlı təbiətin və əl əməyinin təbii şah əsəridir.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {VILLAGE_CRAFTS.map((craft, idx) => (
            <motion.div
              key={idx}
              whileHover={{ y: -6 }}
              className="bg-ui-surface rounded-ui-lg p-6 sm:p-8 border border-emerald-100 shadow-ui-raised hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold">
                    <craft.icon className="w-6 h-6 text-emerald-700" />
                  </div>
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                    Qədim Adət
                  </span>
                </div>

                <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {craft.title}
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                  {craft.subtitle}
                </p>
                <p className="text-slate-600 text-sm leading-relaxed">
                  {craft.desc}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-bold text-slate-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Qatqısız və Təbii Yolla</span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ─── 6. BÖLMƏ: BÖLGƏLƏR VƏ MÜNBİT TORPAQLAR ─────────────────────────── */}
      <section className="py-20 sm:py-28 bg-[#F4F1EA] px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
            <span className="text-emerald-800 font-black text-xs uppercase tracking-widest">
              Coğrafiyamız
            </span>
            <h2 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
              Təbiətin Seçdiyi Münbit Torpaqlar
            </h2>
            <p className="text-slate-600 text-sm sm:text-base">
              Hər dağ silsiləsinin öz mikroiqlimi, öz bulaq suyu və yetişdirdiyi bərəkətli neməti var.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {regions.map((region, idx) => (
              <motion.div
                key={region.id || idx}
                whileHover={{ y: -6 }}
                className="bg-ui-surface rounded-ui-lg overflow-hidden border border-emerald-100 shadow-ui-raised hover:shadow-xl transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-56 w-full bg-slate-100 overflow-hidden">
                    <Image
                      src={region.imageUrl || 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=800&auto=format&fit=crop'}
                      alt={region.name}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 text-white">
                      <h3 className="text-xl font-black">{region.name}</h3>
                    </div>
                  </div>

                  <div className="p-6 space-y-4">
                    <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">
                      {region.description}
                    </p>

                    {region.featuredProducts && region.featuredProducts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {region.featuredProducts.map((p, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-bold"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 7. BÖLMƏ: FERMERLƏRİN ANDI / MANİFEST ─────────────────────────── */}
      <section className="py-24 px-4 sm:px-6 max-w-5xl mx-auto">
        <div className="relative rounded-3xl bg-gradient-to-br from-emerald-900 via-teal-950 to-slate-950 text-white p-8 sm:p-16 overflow-hidden shadow-2xl">
          <div className="relative z-10 space-y-8">
            <div className="space-y-3">
              <span className="px-3.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black uppercase tracking-wider border border-emerald-500/30">
                Fermerlərimizin Andı
              </span>
              <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
                {valuesSection?.title || 'Təmiz Qida, Vicdanlı Əmək'}
              </h2>
              <p className="text-amber-200 text-sm sm:text-base font-semibold">
                {valuesSection?.subtitle || 'Gələcək nəsillərə təmiz torpaq və sağlam genetik yaddaş qoymaq borcumuzdur.'}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-6 pt-2">
              {MANIFESTO_POINTS.map((m, i) => (
                <div key={i} className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                  <h4 className="text-base font-bold text-emerald-300 flex items-center gap-2">
                    <Leaf className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{m.title}</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {m.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 8. BÖLMƏ: ÇAĞIRIŞ / MAĞAZAYA DƏVƏT ─────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto rounded-3xl bg-amber-500/10 border border-amber-200/80 p-8 sm:p-16 text-center space-y-6">
          <div className="w-16 h-16 rounded-3xl bg-amber-500 text-slate-950 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/30">
            <Mountain className="w-8 h-8" />
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
            {ctaSection?.title || 'Kəndimizin Ətrini Evinizdə Hiss Edin'}
          </h2>
          <p className="text-slate-600 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            {ctaSection?.description || 'Dağ çiçəklərinin balını, nənələrimizin nehrə yağını və təmiz kənd nemətlərini ailənizlə dadmaq üçün mağazamıza keçid edin.'}
          </p>
          <div className="pt-2">
            <Link
              href="/products"
              className="inline-flex items-center gap-3 px-9 py-4 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-black text-base shadow-xl shadow-emerald-900/30 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <span>Yaylaq Nemətlərinə Bax</span>
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}