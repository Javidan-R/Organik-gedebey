import { z } from 'zod';

export const productContentInput = z.object({
  name: z.string().trim().min(2).max(200),
  origin: z.string().trim().max(100).default(''),
  description: z.string().trim().max(1000).default(''),
});

const suggestions = z.array(z.string().trim().min(1).max(220)).min(1).max(5);
export const productContentDraft = z.object({
  benefits: suggestions,
  usageTips: suggestions,
});
export type ProductContentInput = z.infer<typeof productContentInput>;
export type ProductContentDraft = z.infer<typeof productContentDraft>;

export function localProductContent(input: ProductContentInput): ProductContentDraft {
  const name = input.name.toLocaleLowerCase('az');
  const dairy = /süd|qatıq|pendir|qaymaq|şor|yağ|süzmə/u.test(name);
  const produce = /alma|armud|pomidor|xiyar|meyvə|tərəvəz|kartof|gilas|üzüm|göyərti/u.test(name);
  return {
    benefits: dairy
      ? ['Süd məhsullarından ibarət gündəlik süfrə seçimlərinə əlavə edilə bilər.']
      : produce
        ? ['Müxtəlif yeməklər və gündəlik süfrə üçün uyğun seçimdir.']
        : ['Gündəlik süfrəni müxtəlifləşdirmək üçün istifadə oluna bilər.'],
    usageTips: dairy
      ? ['Qablaşdırmadakı saxlanma və istifadə göstərişlərinə əməl edin.', 'Məhsulun tərkibi və allergen məlumatını yoxlayın.']
      : produce
        ? ['İstifadədən əvvəl uyğun qaydada yuyun və hazırlayın.', 'Məhsulu salat, qarnir və ya uyğun yeməklərdə istifadə edin.']
        : ['Məhsulun qablaşdırmasındakı hazırlama və istifadə qaydalarını izləyin.', 'Süfrənizə uyğun digər məhsullarla birlikdə seçin.'],
  };
}
