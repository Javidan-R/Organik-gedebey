import type { Product } from "@/types/products";

/* Məhsulun "təzəlik" etiketi — freshLabel varsa o, yoxdursa createdAt-dan real hesablanır */
export function freshnessLabel(product: Product): string | null {
  const custom = product.freshLabel?.trim();
  if (custom) return custom;
  const t = product.createdAt ? new Date(product.createdAt).getTime() : 0;
  if (!t) return null;
  const hours = (Date.now() - t) / 3_600_000;
  if (hours < 0) return 'İndicə';
  if (hours < 24) return 'Bu gün';
  if (hours < 48) return 'Dünən';
  const days = Math.floor(hours / 24);
  return days <= 7 ? `${days} gün əvvəl` : null;
}

/* Flash endirim pəncərəsi aktivdirmi? (admin-də təyin olunan start/end vaxtlara görə) */
export function flashDealActive(product: Product): boolean {
  if (!product.flashDeal) return false;
  const now = Date.now();
  if (product.flashDealStart && now < new Date(product.flashDealStart).getTime()) return false;
  if (product.flashDealEnd && now > new Date(product.flashDealEnd).getTime()) return false;
  return true;
}

const AZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const AZ_WEEKDAYS: Record<string, string> = {
  Mon: 'bazar ertəsi', Tue: 'çərşənbə axşamı', Wed: 'çərşənbə',
  Thu: 'cümə axşamı', Fri: 'cümə', Sat: 'şənbə', Sun: 'bazar',
};
const BAKU_DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Baku', weekday: 'short', day: 'numeric', month: 'numeric',
});

export function todayLabel(): string {
  const parts = BAKU_DATE.formatToParts();
  const day = parts.find(part => part.type === 'day')?.value;
  const month = AZ_MONTHS[Number(parts.find(part => part.type === 'month')?.value) - 1];
  const weekday = AZ_WEEKDAYS[parts.find(part => part.type === 'weekday')?.value ?? ''];
  return day && month && weekday ? `${day} ${month}, ${weekday}` : 'Bu gün';
}
