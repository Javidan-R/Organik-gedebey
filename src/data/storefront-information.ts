import { FREE_DELIVERY_THRESHOLD } from '@/lib/commerce/rules';

type InformationPage = {
  section: string;
  title: string;
  intro: string;
  blocks: { title: string; text: string }[];
  action: { label: string; href: string };
};

export const storefrontInformation: Record<string, InformationPage> = {
  faq: {
    section: 'Alış-verişə kömək', title: 'Tez-tez verilən suallar',
    intro: 'Sifariş, ödəniş və təhvil haqqında lazım olan cavablar bir yerdə.',
    blocks: [
      { title: 'Sifarişimi necə göndərim?', text: 'Məhsulun variantını seçib səbətə əlavə edin. Əlaqə və təhvil məlumatlarını daxil edin, yekun məbləği yoxlayın və sifarişi göndərin.' },
      { title: 'Mağazadan təhvil ala bilərəm?', text: 'Səbətdə mağazadan təhvil seçin. Mövcud vaxt aralıqları mağazanın iş qrafikinə uyğun göstərilir. Getməzdən əvvəl hesabınızda sifarişin hazır olduğunu yoxlayın.' },
      { title: 'Endirim nə vaxt görünür?', text: 'Hesabınıza daxil olduqda ilk üç sifariş üçün 10% endirim səbətdə avtomatik hesablanır.' },
      { title: 'Sifarişin vəziyyətini harada izləyim?', text: 'Hesabınızın Sifarişlərim bölməsində sifariş nömrəsi, cari mərhələ və ödəniş məlumatları göstərilir.' },
    ],
    action: { label: 'Sifarişlərim', href: '/account/orders' },
  },
  contact: {
    section: 'Dəstək', title: 'Yaylaq ilə əlaqə',
    intro: 'Məhsul, sifariş və ya təhvil vaxtı haqqında sualınızı bizə yazın.',
    blocks: [
      { title: 'Sifariş haqqında yazın', text: 'Sifariş nömrəsini qeyd etsəniz, dəstək komandası müraciətinizi daha tez tapa bilər.' },
      { title: 'Məhsul seçərkən kömək alın', text: 'Məhsulun adını və maraqlandığınız variantı yazın. Qiymət, tərkib və mövcud seçimlər haqqında məlumat alın.' },
    ],
    action: { label: 'Onlayn dəstəyə keç', href: '/chat' },
  },
  delivery: {
    section: 'Təhvil üsulları', title: 'Çatdırılma və mağazadan təhvil',
    intro: 'Səbətdə sizə uyğun təhvil üsulunu seçin. Yekun məbləğ sifariş göndərilməzdən əvvəl göstərilir.',
    blocks: [
      { title: 'Ünvana çatdırılma', text: 'MİDA və Kristal üçün bina, blok və mənzil nömrəsini daxil edin. Digər ünvanlar üçün küçə və ərazi məlumatını da yazın.' },
      { title: 'Çatdırılma haqqı', text: `Endirim tətbiq edilməzdən əvvəl məhsulların cəmi ${FREE_DELIVERY_THRESHOLD} ₼-i keçdikdə çatdırılma pulsuzdur. Digər hallarda ünvanınıza və qüvvədə olan kampaniyaya uyğun məbləğ səbətdə hesablanır.` },
      { title: 'Mağazadan təhvil', text: 'Mövcud tarix və vaxt aralığını seçin. Sifariş hazır olduqda vəziyyəti hesabınızda yenilənir.' },
    ],
    action: { label: 'Səbətə keç', href: '/cart' },
  },
  quality: {
    section: 'Dəstək', title: 'Məhsulla bağlı müraciət',
    intro: 'Məhsulun tərkibi, saxlanması və ya təhvil zamanı vəziyyəti haqqında bizə yaza bilərsiniz.',
    blocks: [
      { title: 'Məhsulu almadan əvvəl', text: 'Variantı və çəkini məhsul səhifəsində yoxlayın. Tərkib və ya allergen haqqında məlumat lazımdırsa, dəstək komandasına yazın.' },
      { title: 'Sifarişi aldıqdan sonra', text: 'Çatışmayan, səhv və ya zədələnmiş məhsul varsa, sifariş nömrəsini və məhsulun adını qeyd edin. Mümkündürsə, problemin fotosunu əlavə edin.' },
    ],
    action: { label: 'Dəstəyə yaz', href: '/contact' },
  },
  returns: {
    section: 'Dəstək', title: 'Ləğv və geri qaytarma',
    intro: 'Çatdırılmış sifarişdə hər məhsulu ayrıca, təhvil anından 2 saat ərzində geri qaytara bilərsiniz — "Sifarişlərim" səhifəsində məhsulun üzərində "Geri qaytar" düyməsi görünür.',
    blocks: [
      { title: 'Məhsul-bazlı qaytarma', text: 'Hər bir sətiri ayrıca, qismən miqdarla qaytarmaq olar. "Sifarişlərim" → sifariş → "Məhsullar və ödəniş" bölməsində məhsulun yanında "Geri qaytar" seçin, miqdar və səbəb göstərin.' },
      { title: '2 saatlıq müddət', text: 'Qaytarma sorğusu yalnız sifariş mağazadan təhvil verildikdən sonra 2 saat ərzində qəbul olunur. Müddət bitdikdən sonra müraciət üçün dəstək komandasına yazın.' },
      { title: 'Sorğunun izlənməsi', text: 'Sorğunuz "gözləyir" vəziyyətinə düşür; mağaza təsdiq etdikdən sonra emal olunur və ödəniş geri qaytarılır. Statusu eyni bölmədə görə bilərsiniz.' },
    ],
    action: { label: 'Sifarişlərimə bax', href: '/account/orders' },
  },
  terms: {
    section: 'Sayt məlumatları', title: 'İstifadə şərtləri',
    intro: 'Yaylaq saytında məhsul seçimi və sifarişin işlənmə qaydası.',
    blocks: [
      { title: 'Qiymət və məhsul seçimi', text: 'Variantı, miqdarı və qiyməti sifarişdən əvvəl yoxlayın. Sayt məhsul və çatdırılma məbləğini göndərməzdən əvvəl yenidən hesablayır.' },
      { title: 'Sifariş və təsdiq', text: 'Göndərilən sifariş nömrə ilə qeydə alınır. Mağaza sifarişi təsdiqlədikdən sonra hazırlıq başlayır. Vəziyyəti hesabınızdan izləyə bilərsiniz.' },
      { title: 'Əlaqə və təhvil məlumatları', text: 'Mağazanın sizinlə əlaqə saxlaya bilməsi üçün düzgün nömrə və təhvil məlumatı daxil edin.' },
    ],
    action: { label: 'Sifariş barədə sual ver', href: '/contact' },
  },
  privacy: {
    section: 'Sayt məlumatları', title: 'Məxfilik məlumatları',
    intro: 'Hesab, sifariş və dəstək müraciəti üçün saytda hansı məlumatlardan istifadə olunduğunu öyrənin.',
    blocks: [
      { title: 'Hesab və sifariş', text: 'Ad və əlaqə məlumatları hesabınıza bağlanır. Sifarişdə seçdiyiniz məhsullar, məbləğ, təhvil ünvanı və ya vaxtı saxlanır.' },
      { title: 'Dəstək və WhatsApp', text: 'Saytdakı dəstək söhbəti müraciətinizin cavablandırılması üçün saxlanır. WhatsApp düyməsi seçildikdə həmin xidmət ayrıca açılır.' },
      { title: 'Məlumatlarınızı idarə edin', text: 'Profil və ünvan məlumatlarını hesabınızdan yeniləyə bilərsiniz. Məlumatlarınızla bağlı digər sualları dəstək komandasına göndərin.' },
    ],
    action: { label: 'Hesab ayarlarına keç', href: '/account/settings' },
  },
  cookies: {
    section: 'Sayt məlumatları', title: 'Çərəzlər və brauzer yaddaşı',
    intro: 'Sayt hesabın, səbətin və dəstək söhbətinin işləməsi üçün brauzer yaddaşından istifadə edir.',
    blocks: [
      { title: 'Giriş sessiyası', text: 'Sessiya çərəzləri girişinizi yadda saxlayır. Hesabdan çıxdıqda giriş sessiyası bağlanır.' },
      { title: 'Səbət və söhbət', text: 'Səbət seçimləri və dəstək söhbətinin identifikatoru brauzerdə saxlanıla bilər. Bu, səhifəni yeniləyəndə həmin seçimlərə qayıtmağa kömək edir.' },
      { title: 'Brauzer ayarları', text: 'Sayt məlumatlarını brauzerinizin ayarlarından silə bilərsiniz. Bundan sonra yenidən daxil olmaq və səbəti yenidən qurmaq lazım ola bilər.' },
    ],
    action: { label: 'Məxfilik məlumatlarına bax', href: '/privacy' },
  },
};
