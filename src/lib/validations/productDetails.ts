import { z } from 'zod';

const detailList = z.array(z.string().trim().min(1).max(500)).max(30).transform(values => [...new Set(values)]);
export const productDetailsSchema = z.object({
  benefits: detailList.optional(),
  usageTips: detailList.optional(),
  certificates: detailList.optional(),
  allergens: detailList.optional(),
  storageNotes: detailList.optional(),
});
