# Yaylaq mobil vitrin auditi

| Sahə | Kök səbəb | Tətbiq edilən dəyişiklik | Yoxlama |
| --- | --- | --- | --- |
| Üst menyu | İlk HTML masaüstü menyusunu göstərirdi. Brauzer ölçünü oxuyanda menyunu dəyişirdi. | Menyunun ilkin görünüşünü CSS seçir. Kateqoriya lenti şəkilli, üfüqi sürüşən keçidlərdir. Axtarış paketi düyməyə basıldıqda yüklənir. | 320 və 390 piksel enlərdə Chrome sınağı. |
| Alt menyu | Beş sütunda altıncı keçid ikinci sətir açırdı. Çərəz bildirişi və üzən düymələr eyni yeri tuturdu. | Bütün keçidlər bir sıradadır. Təhlükəsiz ekran kənarı nəzərə alınır. Çərəz bildirişi naviqasiyanın üstündə açılır. | Alt menyuda sətir sayı və sənədin üfüqi daşması yoxlanılır. |
| Kataloq | İlk görünüş iri verilənlər paketini gözləyirdi. Arxa plan sorğuları kateqoriya məlumatını təkrarlayırdı. | İlk server cavabı 36 məhsuldur. Qalan səhifələr mərhələli gəlir. Sonrakı sorğu uğursuz olduqda mövcud məhsullar ekranda qalır. | Birinci səhifədən sonra bağlantı kəsilməsi üçün avtomatik test. |
| Brauzer yaddaşı | Kateqoriyalarla birlikdə bütöv kataloq hər Zustand dəyişikliyində yaddaşa yazılırdı. | Diskdə yalnız səbətdə olan məhsulların nümayiş məlumatı, səbət, favoritlər və vitrin ayarları saxlanılır. Köhnə məlumat yeni formata keçir. | Səbət və katalog reqressiya testləri. |
| Hərəkət | Paralaks sürüşdürmə zamanı hesablanırdı və fon qatları davamlı animasiya alırdı. | Telefon üçün foto keçidi, şəkilli slayd seçimi və toxunuşa reaksiya saxlanılıb. Davamlı fon hərəkətləri məhdudlaşdırılıb. | Slayd dəyişmə və azaldılmış hərəkət rejimi. |

## Kod

- `src/components/HeaderClient.tsx` və `src/components/storefront-header.css` mobil başlıq və kateqoriya lenti
- `src/components/auth/StorefrontDock.tsx` və `src/components/auth/storefront-mobile.css` alt menyu
- `src/components/ui/organisms/MarketingHeroSlider.tsx` şəkilli səhnə seçimi
- `src/hooks/useStorefrontCatalog.ts` mərhələli sorğu və mövcud məlumatın qorunması
- `src/lib/store.ts` səssiz yaddaş ehtiyatı və məhdud səbət görünüşü

## Düzəlişdən əvvəl və sonra

- Kataloq ilk server cavabında 100 məhsul əvəzinə 36 məhsul hazırlayır. Bu rəqəm məhsul sayıdır, şəbəkə vaxtı ölçüsü deyil.
- Brauzer sınağında eyni 15,50 manat qiyməti serverdə və Chrome-da fərqli mətn kimi render olunurdu. İndi hər iki tərəf eyni format funksiyasından istifadə edir.
- 100 000 səhifəlik pəncərə üçün 500 sintetik hesablama əvvəl 548,71 ms, sonra 0,55 ms çəkdi. Bu, yalnız səhifə düymələrinin hesablanması ölçüsüdür.

## Qalan yoxlama

Fiziki iOS və Android cihazlarında zəif şəbəkə üzrə LCP və INP ölçüləri ayrıca aparılmalıdır. Avtomatik lint siyahısı bütün modullarda əl ilə davranış sınağını əvəz etmir.
