# Organik Yaylaq — production auditi və buraxılış təlimatı

**Qərar** · Mövcud production bazasının sxemi və məlumatları təsdiqlənənə, lint xətaları bağlanana və staging qəbul yoxlamaları keçənə qədər buraxılış gözləməlidir. Repo Next.js 16.4.6 App Router, TypeScript və Drizzle/PostgreSQL istifadə edir. Prisma sxemi retail modulu ilə məhdudlaşır. NestJS və BullMQ tətbiqdə quraşdırılmayıb. Marketplace və retail ayrılıqda stok saxlayır. Ortaq fiziki stokdan istifadə olunursa, bu birləşmə qaydaları təsdiqlənənə qədər həmin kanallarda eyni stoku paralel satmaq mümkün olmamalıdır.

## 1. Executive Summary

| ID | Ciddilik | Biznes təsiri |
| --- | --- | --- |
| P01 | 🔴 | Mövcud verilənlər bazası üçün təsdiqlənmiş upgrade ardıcıllığı çatışmır. Səhv baseline tətbiqi sifarişləri və hesabatları əlçatmaz edə bilər. |
| P02 | 🔴 | CI və konteyner buraxılışı üçün repoda konfiqurasiya çatışmırdı. Yeni pipeline image, təmiz sxem və smoke-test yoxlamaları əlavə edir. |
| P03 | 🔴 | Retail dəyişikliklərində imzalı CSRF yoxlaması çatışmırdı. Server yoxlaması əlavə edildi. |
| P04 | 🟠 | Audit qeydlərində düzəliş, silmə, büdcə dəyişikliyi və bağlanış səbəbi çatışmırdı. Səbəb API və audit tranzaksiyasına əlavə edildi. |
| P05 | 🟠 | Limitsiz retail ixracı tətbiq yaddaşını və DB cavab müddətini artıra bilərdi. Sətir həddi əlavə edildi. |
| P06 | 🟠 | Health yalnız bağlantını ölçürdü. Sxemi natamam olan instansiya trafik qəbul edə bilərdi. Kritik sxem obyektləri yoxlanır. |
| P07 | 🟠 | Retail-də qaytarma və COGS reversal ayrıca əməliyyat kimi modelləşdirilməyib. Qapalı dövrə aid qaytarmaların auditli maliyyə axını çatışmır. |
| P08 | 🟠 | Marketplace və retail stok mənbələri ayrıdır. Eyni fiziki məhsul iki kanaldan satılırsa, qalıqlar fərqlənə bilər. |
| P09 | 🟠 | Lint konfiqurasiyası yox idi. İlk tam icra 836 xəta və 640 xəbərdarlıq göstərdi. |
| P10 | 🟠 | Retail audit jurnalı API-də var idi, admin iş sahəsində görünmürdü. Son 100 qeyd üçün axtarış və əvvəlki/sonrakı vəziyyət əlavə edildi. |

## 2. Bug Report

| ID | Qat | Ciddilik | Simptom | Kök səbəb | Təsir | Fix kodu |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | DB | 🔴 | Təmiz sxem üçün köhnə baseline cari kodla uyğun gəlmir. Bəzi repair skriptləri çatışmayan SQL fayllarına istinad edir. | Ayrı Drizzle, manual və retail miqrasiya xətləri | Yeni deploy və mövcud data üçün fərqli risk | [Təmiz bootstrap](../scripts/bootstrap-production.mjs) və [SQL](migrations/production-baseline.sql). Dolu baza üçün upgrade ayrıca blokerdir. |
| P02 | Deploy | 🔴 | Release image və CI gate yox idi | Workflow qovluğu boş idi | Əllə buraxılış və zəif təkrarolunma | [CI](../.github/workflows/production-checks.yml), [Dockerfile](../Dockerfile), [Compose](../compose.yaml) |
| P03 | API | 🔴 | Retail POST imzalı token tələb etmirdi | Origin yoxlaması var idi, endpoint CSRF validatorunu çağırmırdı | Uçot yazıları üçün bir müdafiə qatı çatışmırdı | [Retail POST](../src/app/api/admin/retail/route.ts), [regresiya testi](../scripts/test-retail.cjs) |
| P04 | Admin | 🟠 | Kritik dəyişikliklərin məqsədi qeydə alınmırdı | Komanda sxemində və audit cədvəlində səbəb yox idi | Barışdırma və araşdırma çətinləşirdi | [Komanda sxemi](../src/lib/retail/contracts.ts), [audit yazısı](../src/lib/retail/service.ts), [əlavə sütun](../prisma/migrations/20261209000003_retail_audit_reason/migration.sql) |
| P05 | API | 🟠 | CSV/Excel sorğusu limitsiz qeyd oxuyurdu | İxrac rejimi LIMIT-i silirdi | Yaddaş və gecikmə artımı | [10 000 sətir həddi](../src/lib/retail/service.ts). Hədd aşanda istifadəçi daha kiçik tarix aralığı seçir. |
| P06 | DB | 🟠 | Köhnə sxemlə instansiya sağlam görünürdü | Probe yalnız SELECT 1 edirdi | Trafik qəbul etdikdən sonra endpoint xətaları | [Sxem readiness yoxlaması](../src/lib/db/connectionManager.ts) |
| P07 | Biznes | 🟠 | Retail satışları üçün qaytarma axını yoxdur | Retail komanda və qeyd növündə reversal yoxdur | Qaytarılan məhsulun qalıq və maya uçotu əl əməliyyatına qalır | Açıq. [Cari müqavilə](../src/lib/retail/contracts.ts). Orijinal satış sətrinə bağlı qismən/tam reversal və orijinal xərcin qaytarılması tələb olunur. |
| P08 | Biznes | 🟠 | Kanallar arasında stok avtomatik uzlaşmır | Retail cədvəlləri ilə marketplace inventarı fərqli yazı yollarıdır | Ortaq fiziki stokda ikiqat rezerv riski | Açıq. [Retail yazıları](../src/lib/retail/service.ts), [marketplace status və stok](../src/app/api/orders/%5Bid%5D/status/route.ts). Ortaq stok tələbi biznes qərarıdır. |
| P09 | Kod | 🟠 | Lint işləmirdi | ESLint 9 flat config çatışmırdı | Kod keyfiyyəti yoxlaması buraxılışı qoruya bilmirdi | [ESLint konfiqurasiyası](../eslint.config.mjs). Mövcud lint xətaları açıqdır. |
| P10 | Admin | 🟠 | Retail audit məlumatları adminə görünmürdü | API üçün UI yox idi | Əməliyyatlar dəstək vasitəsilə araşdırılırdı | [Retail audit ekranı](../src/components/admin/retail/RetailAudit.tsx) |
| P11 | Təhlükəsizlik | 🟠 | Production CSP eval-a, optimizator SVG-yə icazə verirdi | Geniş brauzer və şəkil konfiqurasiyası | Brauzer müdafiəsi zəifləyirdi | [Next konfiqurasiyası](../next.config.ts). Inline skriptlər üçün nonce işi açıqdır. |
| P12 | Performans | 🟡 | Bu günün retail hesabatı eyni stoku iki dəfə oxuyurdu | Cari stok və hesabat stoku ayrılıqda sorğulanırdı | Lazımsız DB işi | [Eyni snapshot-ın istifadəsi](../src/lib/retail/service.ts) |
| P13 | API/DB | 🟡 | Audit və health xətaları deployment səviyyəsində yetərincə görünmürdü | Production compiler console çağırışlarını silirdi. Sentry runtime hook qoşulmamışdı. | İnsident diaqnostikası zəifləyirdi | [Next konfiqurasiyası](../next.config.ts), [server instrumentation](../src/instrumentation.ts) |
| P14 | Build/SEO | 🟠 | Build vaxtı menyu, haqqımızda və sitemap DB-yə sorğu göndərirdi | Prerender runtime data ilə işləyirdi | Build-də boş nəticələr artefakta düşə bilərdi | [Menyu](../src/components/Header.tsx), [haqqımızda](../src/app/%28storefront%29/about-us/page.tsx), [sitemap](../src/app/sitemap.ts) sorğu vaxtı hazırlanır. |

Retail uçotunda çəkili orta maya tam qəpiklə hesablanır. Satış endirimi gəlirə tətbiq olunur. Xarab itkisi ayrıca xərcdir. Məxrəc sıfırdırsa marja null qaytarır. Təkrar yazı və gün bağlanışı eyni tranzaksiya kilidi ilə qorunur. Açıq dövrə geriyə tarixli düzəlişlər həmin dövrün sonrakı mayasını yenidən hesablayır. Gün bağlananda snapshot saxlanır və bağlı tarixdə dəyişikliyə icazə verilmir. Açıq dövr üçün geri tarixli maya hesablamasının biznes tərəfindən təsdiqi tələb olunur. [Accounting](../src/lib/retail/accounting.ts) · [Retail service](../src/lib/retail/service.ts)

Marketplace testləri arxivlənmiş məhsulu və saxta qiyməti rədd edir, eyni checkout və POS sorğusunu bir dəfə yazır, stokun bərpası və ödəniş qaytarmasını yoxlayır. Köhnə sifarişlərdə COGS məlumatının tamlığı və bütün endpoint-lərdə mütləq audit staging data ilə ayrıca uzlaşdırılmalıdır. [Marketplace regresiyaları](../scripts/test-commerce-api.cjs)

## 3. Hard-code Audit

| Yer | Cari davranış və təsir | Refaktor statusu |
| --- | --- | --- |
| [Retail settings](../src/lib/retail/service.ts#L18) və [büdcə](../src/components/admin/retail/Reports.tsx) | Büdcə faizi, marja hədəfi və yatan stok müddəti DB-də saxlanılır. Büdcə faizi UI-dan dəyişir. | Büdcə yazısına səbəb əlavə edildi. Digər iki parametr üçün owner UI açıqdır. |
| [Xəbərdarlıqlar](../src/components/admin/retail/Reports.tsx#L98) | 5% xarab, 40% xərc və ikiqat stok dəyəri eyni hədləri bütün mağazalara tətbiq edir. | Açıq. `retail_settings`-də yoxlanılan sahələr, sürgülər və audit yazısı tələb olunur. |
| [Kateqoriya müqavilələri](../src/lib/retail/contracts.ts#L4) | Xərc və xarab kateqoriyaları kod buraxılışına bağlıdır. | Açıq. Stabil ID, arxiv və köhnə mətn dəyərlərinin xəritələnməsi tələb olunur. |
| [Rol iyerarxiyası](../src/lib/auth/staff-roles.ts) | Ayrı ADMIN, MANAGER, SELLER və WAREHOUSE_STAFF rolları var. | DB permission matrisi açıqdır. Mövcud rollar saxlanılıb. |
| [Biznes təqvimi](../src/lib/commerce/reporting.ts) və [məbləğ formatı](../src/lib/operations/contracts.ts) | AZN və az-AZ locale ilə göstərilir. Gün sərhədi sabit +04 üzərindədir. | Audit ekranı Asia/Baku ilə göstərilir. Tarixi hesabatlar üçün IANA timezone və valyuta sazlaması açıqdır. |
| [İnteqrasiya dəyişənləri](../.env.example) | Deployment dəyərləri və opsional servislər ayrı saxlanılır. | Nümunə və konteyner daxilolmaları əlavə edildi. `NEXT_PUBLIC_*` dəyərlərini build vaxtı verin. |
| [Checkout müqavilələri](../src/lib/commerce/rules.ts) | Məhsul qiyməti serverdən gəlir. Bəzi checkout və keçid qaydaları kodla məhdudlaşır. | Açıq. İcazəli status keçidləri maliyyə yan təsirləri ilə birlikdə versiyalanmalıdır. |

## 4. Optimizasiya Planı

| Sorğu və ya əməliyyat | Əvvəl | Sonra və ölçmə |
| --- | --- | --- |
| Cari gün üçün retail paneli | 9 SQL statement, eyni stok sorğusu iki dəfə | 8 SQL statement. Bu, kod yollarından sayılıb. Real p95 staging-də ölçülməlidir. [Servis](../src/lib/retail/service.ts#L70) |
| Retail ixracı | Sətir həddi yox idi | 10 001 sətir oxunuşu ilə hədd aşkarlanır, maksimum 10 000 sətir qaytarılır. İxrac üçün zaman və RSS ölçülməlidir. [Servis](../src/lib/retail/service.ts#L79) |
| Kataloq | Məhsul əlaqələri toplu oxunur | Mövcud toplu sorğular qorunur. 24 məhsul və tam kataloq üçün DB p95 və response ölçüsünü qeyd edin. [Kataloq](../src/lib/data/catalog.ts) |
| Maliyyə hesabı və inventar | Filtrlər hesab və tarixlə işləyir | Cari baseline composite indeksləri ehtiva edir. Staging planında sorğuları `EXPLAIN (ANALYZE, BUFFERS)` ilə yoxlayın. [İndekslər](../drizzle/manual/007_daily_reporting_indexes.sql) |
| Retail yazısı | Qlobal tranzaksiya kilidi və geriyə tarixli replay | `pg_stat_activity` üzrə kilid gözləməsini və əməliyyat p95-i ölçün. Qlobal kilid bağlanış, replay və stok invariantlarını ortaq qoruyur. |
| Frontend | Export, qrafik və admin bundle çəkisi ölçülməyib | Staging-də mobil LCP, INP və JS ölçüsünü bazaya yazın. Hədəflər LCP ≤ 2.5 s, INP ≤ 200 ms. Ağır qrafiklər və ixrac importlarını həmin ölçü əsasında bölün. |

Təklif olunan qəbul ssenarisi 10 dəqiqə ərzində 25 paralel istifadəçi ilə kataloq, checkout və paneldir. İlkin hədəflər panel p95 ≤ 750 ms, checkout p95 ≤ 1 s və gözlənilməz 5xx < 0.5%. Bu hədəflər ölçülməyib. Partition, materialized view, Redis və BullMQ qərarı staging ölçüləri və real data həcmi ilə əsaslandırılmalıdır. Audit export, şəkilli backup və tarixi stock replay ayrıca ölçülməlidir.

## 5. Admin Panel Spec

Mövcud retail API yalnız ADMIN və SUPERADMIN üçün açıqdır. Aşağıdakı matris tələb olunan gələcək icazələri göstərir. `İdarə` yazma, `Oxu` yalnız baxış icazəsidir.

| Resurs | OWNER | MANAGER | STAFF | VIEWER |
| --- | --- | --- | --- | --- |
| Product | İdarə | İdarə | — | Oxu |
| Receipt, Sale, Damage | İdarə | İdarə | İdarə | Oxu |
| Expense | İdarə | İdarə | — | Oxu |
| Day Close | İdarə | İdarə | — | — |
| Force Adjust, Settings | İdarə | — | — | — |
| Audit Log | Oxu | Oxu | — | Oxu |
| Users və rol təyinatı | İdarə | — | — | — |

| Ekran | Əsas görünüş | Qalan tələb |
| --- | --- | --- |
| Dashboard | KPI kartları, qrafik və son əməliyyatlar | Vahid alert, xəta və boş vəziyyətlərin brauzerdə yoxlanması |
| Product | Axtarışlı cədvəl və məhsul detallar paneli | Qiymət tarixçəsi, bulk edit, restore və mağaza üzrə stok uyğunluğu |
| Receipt | Təchizatçı və tarix filtri, qeyd forması | PO uyğunsuzluğu preview və receipt təsdiq axını |
| Sale | POS və satış siyahısı, mobil qeyd forması | Retail qaytarma, qismən refund və COGS reversal |
| Damage | Şəkil, səbəb, stok dəyəri preview və siyahı | DB-dən kateqoriya idarəsi və görüntü saxlama siyasəti |
| Expense | Tarix və kateqoriya üzrə xərclər | Dinamik kateqoriya və approval ssenarisi |
| Stock | Qalıq, dəyər və sayım | Force-adjust reason, replay preview, vahid stok mənbəyi |
| Reports | Dövr, marja, büdcə, CSV/XLSX | PDF, drill-down, böyük ixrac üçün job |
| Day Close | Xəbərdarlıq, bağlanış, audit səbəbi | Reconciliation preview və yeni günə düzəliş əməliyyatı |
| Settings | Retail büdcə faizi sürgüsü | Marja, idle və alert hədləri, kateqoriyalar, permission matrix |
| Audit Log | Son 100 qeyd, axtarış, əvvəlki/sonrakı vəziyyət, Bakı vaxtı | Cursor, server filtri və icazəli audit export |
| Users | İstifadəçi siyahısı, rol, blok və export | OWNER/STAFF/VIEWER matrisinin migrasiyası və per-resource yoxlama |

Hər ekran üçün ilkin yüklənmədə skeleton və ya status, boş filtrlərdə aydın boş vəziyyət, xətada retry düyməsi tələb olunur. Mobil görünüşdə formalar bir sütun, əməliyyatlar görünən yerdə və cədvəllər kart və ya özü daxilində sürüşən container olmalıdır. Kritik addımda server icazəni və reason-u yoxlayır, yazı ilə auditi birlikdə commit edir. Retail UI hazırda brauzerin təsdiq dialoqundan istifadə edir. Qapalı gün dəyişiklikləri ayrıca adjustment kimi modelləşdirilməlidir. Soft delete/restore və dry-run hələ açıqdır.

## 6. Production Checklist

| Maddə | Status | Sübut və ya açıq şərt |
| --- | --- | --- |
| Env template | ⚠️ | Əsas və inteqrasiya dəyişənləri sənədləşib. Secret store, domen və provayder dəyərləri staging-də təsdiqlənməlidir. |
| Sentry | ⚠️ | Server instrumentasiyası var. DSN, test event və alert marşrutu yoxlanmalıdır. |
| Strukturlaşdırılmış log/Pino | ⚠️ | Mövcud logger konteksti redaktə edir. Pino və mərkəzi log sink açıqdır. |
| Uptime/performans | ⚠️ | Health var. Xarici monitor və alert işə salınmalıdır. |
| DB migrations | ⚠️ | Təmiz baza və retail replay sınaqdan keçib. Production clone upgrade ayrıca təsdiqlənməlidir. |
| Backup | ⚠️ | Müvəqqəti DB-də dump və restore sınağı keçib. Avtomatik production backup, retention və RPO/RTO açıqdır. |
| CSP/HSTS/X-Frame | ⚠️ | Headerlər var. Inline skriptlər üçün nonce və brauzer uyğunluğu açıqdır. |
| Input sanitization | ⚠️ | Zod, parametrli sorğular və retail CSRF mövcuddur. Bütün mutation-lar üçün tam inventar açıqdır. |
| Rate limit | ⚠️ | Seçilmiş endpoint-lərdə per-process limit var. Çox instansiya üçün məcburi ortaq rate limit təsdiqlənməyib. |
| HTTPS | ⚠️ | HSTS var. Reverse proxy TLS, sertifikat və redirect staging-də yoxlanmalıdır. |
| Məlumat məxfiliyi | ⚠️ | Hesab export API mövcuddur. Silmə, retention və audit ixrac siyasəti açıqdır. |
| Load test | ❌ | Staging ssenarisi və ölçmə hədləri sənədləşib. |
| Playwright E2E | ❌ | HTTP smoke mövcuddur. Əsas UI axınları üçün brauzer testi açıqdır. |
| Kritik unit test | ✅ | Mövcud maliyyə, checkout, auth və retail ssenariləri keçir. |
| CI/CD | ⚠️ | CI workflow əlavə edildi. Uzaq icra, buraxılış təsdiqi və deploy mərhələsi açıqdır. |
| Docker + Compose | ⚠️ | Fayllar əlavə edildi. Yerli Docker daemon əlçatan deyil. |
| Staging | ❌ | Production clone və inteqrasiya dəyərləri verilməyib. |
| Rollback | ⚠️ | Aşağıdakı məşq addımları var. Production artefaktı ilə rollback sınağı açıqdır. |
| Runbook/API | ⚠️ | Bu runbook və smoke daxil edildi. Tam OpenAPI sənədi açıqdır. |
| Health | ✅ | DB və əsas sxem obyektlərini yoxlayır. Uğursuzluqda 503 qaytarır. |

## 7. Prioritetli Roadmap

1. **P0 · 1–2 gün**. Git obyektini etibarlı remote-dan bərpa et, prod clone ilə sxem fərqini çıxar, mövcud DB upgrade ardıcıllığını test et. CI image və smoke yaşıl olduqdan sonra staging TLS-i və geri dönüşü yoxla.
2. **P1 · 3–5 gün**. Lint xətalarını mərhələlərlə bağla və CI-a qoş. Retail reversal, stok mənbəyi və seller/manager icazələrini təsdiqlə. Yazılar, role matrix və refund üçün E2E testlər əlavə et.
3. **P2 · 1 həftə**. Settings və kateqoriyaları DB-dən idarə et. Audit cursor/filtr, bulk/restore və reconciliation preview əlavə et. Paylaşılan limit və backup planını staging-də sına.
4. **P3**. Staging ölçülərinə görə export worker, Redis cache, index tuning və frontend bundle bölünməsi tətbiq et. Hər dəyişiklik üçün əvvəlki və sonrakı p95/RSS rəqəmlərini saxla.

## 8. Test Strategiyası

Yerli nəticə · TypeScript, 781 mənbə faylının sintaksis yoxlaması, 43 Jest testi, 91 regresiya testi və 3 retail testi keçdi. Müvəqqəti PostgreSQL bazasında fresh rezervasiya və maliyyə rollback-i, retail miqrasiyasının təkrar icrası və DB backup/restore sınağı keçdi. Standalone build DB-yə qoşulmadan tamamlandı. Runtime sınağı health, mağaza ana səhifəsi, anonim admin rəddi və test kateqoriyasının sitemap-da görünməsini təsdiqlədi.

| Dəyişiklik | Test |
| --- | --- |
| Baseline və retail patch | Təmiz DB-də bootstrap, retail migrate iki dəfə, constraint SQL, fresh transaction testi və restore probe |
| CSRF | Token yoxdursa 403 və sıfır yazı. Validator uğurludursa komanda actor ilə yazılır. |
| Audit və gün bağlanışı | Səbəbsiz komanda rədd edilir. Səbəb auditdə qalır. Köhnə qeyd oxunur. Bağlı gündə düzəliş rədd edilir. |
| Retail money və stok | Çəkili orta maya, endirim, zərər, sıfır marja, təkrar receipt və versiya konflikti |
| İxrac | Kiçik ixrac mövcud hesabatla müqayisə edilir. PostgreSQL testində 10 001 qeyd həddi və 50 sətirlik list yoxlanır. Staging-də HTTP cavabı və browser ixracı yoxlanmalıdır. |
| Report stok sorğusu | Bu gün stok və məhsul dəyərləri eyni snapshot-dan qaytarılır. Keçmiş dövr və bugünkü stok ayrılıqda yoxlanır. |
| Headers və runtime | Standalone smoke, DB sxemi natamam olanda 503, admin girişsiz 401, ana səhifə 200. Staging-də CSP browser console və provider callback-ləri yoxlanır. |
| Frontend audit | Klaviatura ilə filtrləmə, details, boş siyahı, API xətası, mobil overflow və reason dialog ssenariləri Playwright-a daxil edilməlidir. |

## 9. Migration Plan və Runbook

### Təmiz PostgreSQL

Eyni runtime versiyasını və lockfile-ı istifadə edin. Build dəyişənləri kimi ictimai ünvanları verin. Məxfi dəyərləri runtime secret store-dan ötürün.

```sh
npm ci
npm run db:bootstrap
NODE_ENV=production npm run migrate:retail
psql -X -v ON_ERROR_STOP=1 "$DATABASE_URL" -f drizzle/manual/006_finance_integrity.sql
psql -X -v ON_ERROR_STOP=1 "$DATABASE_URL" -f drizzle/manual/007_daily_reporting_indexes.sql
npm run typecheck
npm run test:regression
npm run audit:routes
npm run audit:db -- --require-indexes
npm run test:fresh:db
```

`db:bootstrap` public sxemində obyekt tapdıqda dayanır. `006_finance_integrity.sql` bir dəfə, `007_daily_reporting_indexes.sql` təkrar tətbiq oluna bilər. `test:fresh:db` staging və ya ayrıca test bazası üçündür. Image içində retail miqrasiyası üçün `node scripts/migrate-retail.cjs` işlədilə bilər. Migration rolunu tətbiqin DB rolundan ayırın.

### Sifarişsiz kataloqla buraxılış

Tam bərpa backup-ını giriş icazəsi məhdud, şifrələnmiş backup anbarında saxlayın. Buraxılış üçün kataloq nüsxəsini ayrıca boş bazada yaradın. Bu nüsxəyə kateqoriyalar, məhsullar, variantlar, şəkillər, etiketlər və səbət tərkibi daxil edilir. Sifarişlər, hesablar və əməliyyat tarixçəsi ayrıca qalır. İlk admin hesabı buraxılış bazasında yaradılır.

Bu buraxılış üçün ayrıca klonda `npm run migrate:retail` (o cümlədən `retail_audit.reason`), `010_catalog_read_indexes.sql` və `015_order_scope_indexes.sql` təsdiqlənib. Dolu bazada iki indeks faylını tranzaksiyadan kənar icra edin. Bu miqrasiyalar kataloq nüsxəsinə artıq daxildirsə, `npm run audit:db -- --require-indexes` və `/api/health` ilə vəziyyəti təsdiqləyin.

Sifarişsiz dump ayrıca lokal PostgreSQL instansiyasına bərpa olunub. Nüsxədə 10 məhsul, 0 sifariş, 0 sifariş sətri və 0 istifadəçi var. `public` sxemində fiziki olaraq 64 cədvəl və 821 sütun var. Drizzle kontraktındakı 58 cədvəlin və 728 sütunun hamısı mövcuddur. İndeks auditi 5/5 keçib. Staging image-i və brauzer üzərindən sifariş qəbulu ayrıca yoxlanmalıdır.

Kataloqu bərpa etdikdən sonra həmin bazaya aid `DATABASE_URL`, `BOOTSTRAP_ADMIN_EMAIL` və `BOOTSTRAP_ADMIN_PASSWORD` dəyərlərini serverin məxfi dəyişənlərindən ötürüb `npm run db:bootstrap:admin` işə salın. Konteynerdə eyni əməliyyat `node scripts/bootstrap-admin.mjs` ilə işləyir. Skript ilk `SUPERADMIN` hesabını yaradır və artıq admin varsa dayanır. `/admin/login` girişini yoxladıqdan sonra bootstrap parolunu mühit dəyişənlərindən çıxarın. Müştərilər vitrin üzərindən qeydiyyatdan keçə bilərlər.

### Mövcud baza

1. Əvvəlki image digest-i və DB sxemini qeyd edin. `pg_dump --format=custom` və provayder snapshot-ı alın. Snapshot-ı ayrıca instansiyaya qaytarın.
2. Klonda sütunları, enum-ları, indeksləri və constraint-ləri müqayisə edin. Xüsusilə `token_version`, məhsul `base_price`, fresh `terms_version`, retail `supplier` və `reason` yoxlanmalıdır. Tarixi manual skriptləri tətbiqdən əvvəl fayl və data precondition-larına görə təsdiqləyin.
3. Yeni mağaza versiyasını başlatmazdan əvvəl mövcud bazada `008_basket_product_highlight.sql` və `009_fresh_product_fields.sql` miqrasiyalarını tətbiq edin. Təmiz bazada bu addımı `db:bootstrap` yerinə yetirir. Retail miqrasiyası eyni tranzaksiya kilidi ilə işləyir. Yeni `reason` nullable-dır. Köhnə audit sətirləri oxuna bilir. Mövcud release üçün `006` constraint-lərini tətbiqdən əvvəl kataloqdan yoxlayın.
   Klonda `npm run audit:db -- --require-indexes` işlədin. Açıq `DATABASE_URL` lokal env fayllarından üstündür. Audit çatışmayan və istifadəyə hazır olmayan indeksləri bildirir. `010_catalog_read_indexes.sql` və `015_order_scope_indexes.sql` fayllarındakı indeksləri ayrıca, tranzaksiyadan kənar tətbiq edin.
4. Staging-də stok sayı və dəyərini, bağlı gün snapshot-larını, order/ledger cəmlərini və refund-u müqayisə edin. DB migration uğurlu olduqdan sonra yeni image-i bir instansiyada başladın. `/api/health` 200, storefront 200, anonim retail 401 olmalıdır.
5. TLS reverse proxy-də bitir. İctimai trafikdə `http` → `https` redirect və etibarlı sertifikatı yoxlayın. Proxy xaricdən gələn IP header-lərini öz müşahidə etdiyi IP ilə əvəz etməlidir. Compose portu loopback-də açır.
6. Tətbiq xətasında əvvəlki image digest-inə qayıdın. Nullable audit sütunu tətbiq rollback-ində qala bilər. Məlumat korlanmasında incident qaydasına uyğun olaraq snapshot-dan ayrıca instansiyaya bərpa edin, yeni yazıları uzlaşdırın və trafik keçidini bundan sonra edin.

```sh
pg_dump --format=custom --no-owner --no-acl --file=yaylaq.dump "$DATABASE_URL"
pg_restore --exit-on-error --no-owner --no-acl --dbname="$RESTORE_DATABASE_URL" yaylaq.dump
docker compose --env-file .env.production up --build -d
curl --fail --silent --show-error http://127.0.0.1:3000/api/health
```

Production üçün Sentry DSN və health monitor qoşulduqdan sonra staging-də idarə olunan test insidenti yaradın. Health üçün 503, checkout üçün 5xx, DB üçün yüksələn statement latency və auditli maliyyə əməliyyatlarında gecikmə alarmlarını yoxlayın.
