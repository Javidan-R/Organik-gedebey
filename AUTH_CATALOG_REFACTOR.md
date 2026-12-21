# Auth və kataloq refaktoru — 6 noyabr 2026

Bu dəyişikliklər giriş/qeydiyyat, sessiya idarəsi, admin əməliyyatları və ictimai kataloq arasında vahid məlumat axını yaradır.

## Davranış dəyişiklikləri

- Giriş və qeydiyyat bir `AuthForm` istifadə edir. Ad/soyad sahələri birbaşa API müqaviləsinə uyğundur. Qeydiyyat zamanı serverin saxlamadığı sosial və üstünlük sahələri çıxarılıb. Email, telefon və şifrə validasiyası client və server arasında paylaşılır; server xətaları müvafiq sahədə göstərilir.
- Login, signup və müştəri `/me` cavabları eyni sessiya obyektini qaytarır. Şifrə, hash və token versiyası client cavabına daxil edilmir. Müştəri girişində admin rolları qəbul edilmir.
- LocalStorage-dan istifadəçi kimliyi bərpa edilmir. Başlanğıcda server sessiyası yoxlanılır. Eyni `/me` sorğuları paylaşılır; gecikmiş cavab yeni giriş/çıxış vəziyyətini üstələmir. Tablar arasında sessiya dəyişməsi siqnallaşdırılır.
- Şifrə bərpa tokeninin ayrıca məqsədi və auditoriyası var. İstifadə zamanı token versiyası atomik dəyişir; link yenidən işləyə bilmir. Şifrə dəyişikliyi əvvəlki tokenləri etibarsız edir. Ümumi auth yoxlamalarında mövcud 10 saniyəlik istifadəçi keşi digər server prosesində ləğvin görünməsinə bu qədər gecikmə əlavə edə bilər; müştəri `/me` hesabı birbaşa bazadan yoxlayır.
- Admin sessiyası React Query ilə layout və naviqasiya arasında paylaşılır. İcazəsiz sessiya giriş səhifəsinə yönləndirilir; şəbəkə/server xətası üçün təkrar yoxlama göstərilir. JWT və kukinin admin ömrü 8 saatla uyğunlaşdırılıb.
- İstifadə olunmayan NextAuth SessionProvider-in hər səhifədə yaratdığı paralel sessiya yoxlaması çıxarılıb. Mövcud NextAuth endpoint-i uyğunluq üçün saxlanılır və hesab vəziyyətini/token versiyasını yoxlayır.

## Admin–storefront–API

- `src/lib/data/catalog.ts` ana səhifə, məhsullar siyahısı və ictimai məhsul API-si üçün ortaq oxuma servisidir. Əlaqəli şəkil, variant, etiket və təsdiqlənmiş rəylər toplu oxunur, Map ilə birləşdirilir.
- İctimai cavablar daxili maya dəyəri, təchizatçı, variant SKU və çatdırılma maya dəyərini paylaşmır. Admin formatter həmin məlumatları saxlayır. Variant qiyməti və ümumi stok eyni formatter-dən gəlir.
- İctimai `/api/products` artıq autentifikasiya tələb edən admin siyahısının surəti deyil. Parametrlər yoxlanılır və səhifələmə məlumatı qaytarılır. Məhsul detalları arxivdəki məhsulları göstərmir. Metadata və detal renderi eyni request daxilində memoizasiya olunur.
- Qorunmayan ictimai kateqoriya POST əməliyyatı canonical admin endpoint-inə yönəldilib. Mövcud olmayan məhsul arxiv API-ləri əlavə edilib; kateqoriya hook-ları mövcud batch müqaviləsinə keçirilib.
- Admin məhsul API-sində sxemdə olmayan variant/etiket sütunlarına istinadlar çıxarılıb. Statistika bütün kataloqu Node yaddaşına yükləmək əvəzinə PostgreSQL-də hesablanır. Mövcud admin UI-nin lokal filtrləri üçün hook bütün səhifələri oxuyur; çox böyük kataloq üçün ayrıca server filtrləri olan UI gələcək iş olaraq qalır.
- Admin yazma əməliyyatları CSRF və autentifikasiya yoxlamalarını bölüşür. Sifariş hesablarında imzasız JWT payload oxuma helper-i serverdə təsdiqlənən müştəri sessiyası ilə əvəz edilib.
- Uğurlu məhsul, kateqoriya, inventar, səbət və tənzimləmə dəyişiklikləri eyni və digər tablarda sorğu keşini yeniləyir. Başqa cihazda açıq katalogun yenilənməsi görünən səhifədə 60 saniyəlik sorğu və fokus yoxlaması ilə aparılır; bu, websocket vasitəsilə anlıq yenilənmə deyil. Checkout serveri qiymət və stoku ayrıca doğrulayır.
- Public settings üçün açıq icazəli sahələr siyahısı və `/api/settings` var. Admin settings-in bütün açarları ictimai cavaba daxil edilmir. Tənzimləmələr bir atomik upsert ilə saxlanılır və storefront yenilənir.

## Komponentlər və sürət

- Login/signup-un ağır animasiyalı, dörd addımlı təkrarlanan UI-si əvəzinə ortaq, responsive forma qurulub.
- `Input` native `required`, unikal id/label, aria-invalid və sahə xətaları ilə düzgün əlaqələndirilib.
- Məhsullar səhifəsi bütün Zustand store-a abunə olmaq əvəzinə istifadə etdiyi sahələri seçir. Storefront kataloqu admin məhsul keşi ilə eyni query key istifadə etmir.
- Fresh/upcoming hook-ları paylaşılır, ləğv edilən sorğular və infinite pagination istifadə edir. Təkrarlanan localStorage hook-ları birləşdirilib; SSR başlanğıcı deterministikdir və ardıcıl functional update-lər itmir.
- `useOptimizedQueries` artıq dövr daxilində hook çağırmır; `useQueries` istifadə edir. İkinci yaddaş keşi səbəbindən invalidasiyadan sonra köhnə məlumat qayıtması aradan qaldırılıb.
- İstifadə edilməyən nömrəli mənbə surətləri və iki köhnə package-lock surəti silinib. Əsas package-lock saxlanılıb.
- Storefront ilkin hidrasiya axını admin sifarişlərini istəmir; ictimai kataloq cavabındakı kateqoriyalardan istifadə edir.

## Yoxlama və məhdudiyyətlər

Yeni yoxlamalar `scripts/test-auth.cjs` faylındadır. Mövcud ticarət və refaktor testləri də saxlanılıb. Testlər real TS implementasiyasını yükləyir; API inteqrasiyalarında DB, email və bəzi token yoxlama asılılıqları yaddaşda əvəz edilir. Bunlar production PostgreSQL, email çatdırılması və brauzer E2E yoxlamasını əvəz etmir.

Fayl sistemində mövcud asılılıqların oxunması zamanı ETIMEDOUT və uzun gözləmələr var. Buna görə tam build, lint və tam tip yoxlaması təsdiqlənmir. Sintaksis yoxlaması ayrıca aparılır; sintaksis uğuru tam tip yoxlaması deyil. Git ağacı da əvvəlki `unable to read tree` vəziyyətindədir; Git tarixçəsinə müdaxilə edilməyib. Performans faizi və Lighthouse nəticəsi ölçülməyib.

Son tamamlanan yoxlamalar: 657 TS/TSX mənbə faylı sintaksis yoxlamasından keçib. Auth üzrə 10, mövcud ticarət API-si üzrə 16, ticarət qaydaları və refaktor üzrə birlikdə 15 test uğurlu olub (cəmi 41). Sınaqlar müvəqqəti yerli TypeScript/Zod/Zustand asılılıqları ilə işlədilib. Tam tip yoxlaması, build, brauzer E2E və performans ölçümü bu nəticəyə daxil deyil.

Normal asılılıqları olan mühitdə yoxlama əmrləri: `npm run test:regression`, `npm run check:syntax`, `npm run typecheck`, `npm run lint`, `npm run build`.
