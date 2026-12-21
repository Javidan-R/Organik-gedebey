# Refaktor qeydləri — 6 noyabr 2026

## Tətbiq edilənlər

- Ana səhifədə şəkil, variant, etiket və rəylər məhsul üzrə bir dəfə indekslənir. Hər məhsul üçün bütün əlaqəli massivlərin təkrar süzülməsi aradan qaldırılıb. Canlı qiymət və stok üçün mövcud dinamik render saxlanılıb.
- QueryClient qurulması və provider-lər birləşdirilib. Təkrarlanan online/offline dinləyiciləri və istifadə olunmayan ikinci keş köməkçiləri çıxarılıb. Yazma əməliyyatlarının avtomatik təkrarı söndürülüb.
- Admin naviqasiya sayğacları React Query vasitəsilə paylaşılır; arxa planda periodik sorğular dayandırılır və sorğular ləğv edilə bilir.
- Məhsul və kateqoriya admin sorğuları ortaq transportdan istifadə edir. HTTP statusu xəta obyektində saxlanılır. Kateqoriya dəyişiklikləri həm admin, həm də ictimai sorğu keşini yeniləyir.
- HTTP-only CSRF kukisi üçün autentifikasiya tələb edən `/api/admin/csrf` endpoint-i əlavə edilib. Paralel token sorğuları paylaşılır. İmza həmişə server sirri ilə HMAC-SHA256 istifadə edir.
- API-lərə ümumi public keş tətbiqi ləğv edilib. Endpoint öz ayrıca siyasətini müəyyən etmədikdə şəxsi məlumatlar ortaq keşə yazılmır.
- Service worker yalnız versiyalı statik resursları və şəkilləri keşləyir; HTML, API və RSC məlumatlarını keşləmir. Köhnə keşlər silinir, şəkil keşi 100 elementlə məhdudlaşır.
- LazyImage, LoadingButton, CheckboxChip, FormGroup, PerformanceMonitor və classNames təkrarlanmaları ortaq implementasiyaya yönləndirilib. Mövcud import yolları qorunub. Eyni məzmunlu, istifadə edilməyən `Toast 2.tsx` silinib.
- LazyImage yerli brauzer lazy loading istifadə edir; hər şəkil üçün observer yaratmır. Şəkil dəyişdikdə vəziyyət yenilənir və istifadəçi callback-ləri saxlanılır.
- Mobil breakpoint dinləyicisi yalnız breakpoint dəyişəndə render yaradır. Debounce callback sabitdir və unmount zamanı taymer təmizlənir.
- Maliyyə və sifariş ixracında PDF/Excel modulları əməliyyat zamanı yüklənir. Mövcud olmayan file-saver istinadı çıxarılıb. CSV-də dırnaq, sətirsonu və formula prefiksləri işlənir.
- İstifadə olunmayan xarici font stylesheet-i çıxarılıb. Devtools ayrıca development modulunda yüklənir.
- Admin üçün yüklənmə skeleti, düymələrə busy vəziyyəti, seçimlərə aria-pressed əlavə edilib. Production xəta ekranında texniki detallar göstərilmir.
- Zod 4 issues formatı nəzərə alınır. TypeScript 5.9 üçün ignoreDeprecations dəyəri düzəldilib.

## Yoxlama

- `node --test scripts/test-refactor.mjs scripts/test-commerce.mjs`: 12 test keçdi.
- `COMMERCE_TEST_MODULES=/tmp/yaylaq-commerce-check/node_modules node --test scripts/test-commerce-api.cjs`: 7 test keçdi. Bu ikinci əmr həmin müvəqqəti asılılıq qovluğundan istifadə edir.
- 20 əsas dəyişdirilmiş TS/TSX modulu TypeScript transpileModule ilə yoxlanıb: 0 sintaksis diaqnostikası. Bu, tam tip yoxlamasını əvəz etmir.
- `node --check public/sw.js`: uğurlu.
- Tam build, ESLint və tip yoxlaması təsdiqlənməyib: mövcud node_modules fayllarının oxunması ETIMEDOUT ilə dayanır və ya cavab vermir.
- Git status `fatal: unable to read tree` xətası verir. Git tarixçəsi dəyişdirilməyib.
- Lighthouse/Core Web Vitals və production brauzer ölçümü aparılmayıb; faizlə sürət artımı iddia edilmir.

## Növbəti mühit yoxlaması

Asılılıqlar normal oxunan mühitdə build, lint və tip yoxlamasını yenidən işlədin. Admin girişindən sonra məhsul/kateqoriya dəyişmə, CSV/PDF/Excel ixracı və köhnə service worker-dən yenisinə keçidi brauzerdə yoxlayın. Tam vizual yenidən dizayn və performans rəqəmləri bu dəyişikliklərin yoxlanmış nəticəsi deyil.


## Əlavə hesabat və inteqrasiya düzəlişləri

- Gündəlik ekran vahid tarix və API hesabatına keçirilib; lokal store əsasında bir-birindən ayrı hesablamalar əsas ekrandan çıxarılıb. Yüklənmə, xəta, boş nəticə, təkrar yükləmə və gün sonu saxlama vəziyyətləri əlavə edilib.
- Bakı günü üçün sərhədlər və mümkünsüz tarix yoxlaması ortaq reporting modulundadır. Gözləyən, ləğv və geri qaytarılmış sifarişlər gündəlik satışdan çıxarılır. Bu hesabat aktiv sifariş dövriyyəsidir; bank daxilolması hesabatı deyil.
- Gündəlik summary artıq ödənişləri sorğu massivindən səhv oxumur; sifariş cəmləri və məhsul bölgüsü alınmış məlumatdan hesablanır. Müstəqil DB oxumaları paraleldir. Sorğu uğursuzluğu sıfır rəqəmlə gizlədilmir.
- Mənfəət satış minus satılan malların maya dəyəri minus xərclərdir; alışların çıxıldığı pul axını ayrıca göstərilir. Hesab qalığı mövcud olmayan balance sütunundan deyil, seçilən gün sonuna qədər ledger-dən hesablanır.
- Gün sonu qeydi atomic upsert istifadə edir, numeric sütunlar üçün decimal string göndərir və buraxılmış sahələri saxlayır. Mənfi və həddən böyük məbləğlər qəbul edilmir.
- Daily stats cavabı ilə useDailyMetrics müqaviləsi uyğunlaşdırılıb. Sifariş və stok dəyişiklikləri gündəlik hesabat, inventar, məhsullar və dashboard keşlərini yeniləyir.
- İnventar hook-u mövcud stock endpoint-inə yönəldilib. Variantın məhsula aidliyi yoxlanır, paralel stok yazmaları row lock ilə qorunur; manual azalma satış kimi loglanmır.
- Köhnə daily UI köməkçiləri route modulundan komponent moduluna çıxarılıb; Next page ixrac məhdudiyyətləri qorunur. Şifrə bərpa transport təkrarı çıxarılıb.
- DailySummaryService-də uydurma sabit aylıq xərclər çıxarılıb; ləğv/refund filtrasiya, top-10 xaricində satılmış məhsulların səhvən satılmamış sayılması və səkkiz günlük forecast intervalı düzəldilib.

Əlavə yoxlama: 15 commerce/refactor testi və 16 commerce API testi keçir (31). Bütün mənbələrdə TypeScript transpile sintaksis yoxlaması keçir. Tam tsc və next build uzun müddət çıxış vermədiyi üçün dayandırılıb; uğurlu build və tam tip yoxlaması təsdiqlənmir. Brauzerdə və real verilənlər bazasında inteqrasiya yoxlaması, sürət ölçümü aparılmayıb. Bütün saytın tam auditinin bitdiyi iddia edilmir.
