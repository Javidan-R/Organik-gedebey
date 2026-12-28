export const tableOccasionTerms = {
  breakfast: ['bal', 'pendir', 'qaymaq', 'yağ', 'yumurta', 'süd', 'qatıq', 'kəsmik'],
  family: [],
  gift: ['bal', 'çay', 'bəhməz', 'mürəbbə', 'quru', 'fındıq', 'qoz', 'şirə', 'şərbət'],
} as const;

export type TableOccasion = keyof typeof tableOccasionTerms;

export function matchesTableOccasion(name: string, occasion: TableOccasion) {
  const normalized = name.toLocaleLowerCase('az');
  const terms: readonly string[] = tableOccasionTerms[occasion];
  return !terms.length || terms.some(term => normalized.includes(term));
}
