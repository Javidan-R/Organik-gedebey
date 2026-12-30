/**
 * Bonus sistemi — Trendyol/Temu tərzi cashback.
 *
 * Qayda: təhvil verilmiş (DELIVERED) hər sifarişin yekun məbləğindən
 * 5% bonus yazılır — praktikada "hər 10 ₼-ə 0.50 ₼ bonus".
 * Balans `users.bonus_balance`-də qəpik (1/100 ₼) ilə saxlanılır;
 * hər hərəkət `bonus_transactions` jurnalına yazılır.
 */

export const BONUS_EARN_PERCENT = 5;

/** Sifariş məbləğindən (manat, onluq) qazanılacaq bonus — qəpik. */
export function bonusEarnQepik(orderTotalAzn: number): number {
  if (!Number.isFinite(orderTotalAzn) || orderTotalAzn <= 0) return 0;
  return Math.round(orderTotalAzn * 100 * (BONUS_EARN_PERCENT / 100));
}

/** Qəpik → "0,50 ₼" formatı (az decimal). */
export function formatBonus(qepik: number): string {
  return `${(qepik / 100).toFixed(2).replace('.', ',')} ₼`;
}

export const BONUS_KIND_LABELS: Record<string, string> = {
  CONVERT: 'Xallar bonusa çevrildi',
  EARN: 'Bonus qazanıldı',
  REDEEM: 'Bonusa sifarişdə istifadə edildi',
  CLAWBACK: 'Bonus geri alındı',
  RESTORE: 'Bonus qaytarıldı',
};

export const POINTS_PER_CONVERSION = 100;
export const CONVERSION_BONUS_QEPIK = 10;
export function pointsToBonus(points: number): number {
  return Number.isSafeInteger(points) && points > 0 && points % POINTS_PER_CONVERSION === 0 ? points / POINTS_PER_CONVERSION * CONVERSION_BONUS_QEPIK : 0;
}

/** Cumulative reward reversal, rounded once across partial returns. */
export function proportionalReward(originalReward: number, refundedMinor: number, orderMinor: number): number {
  if (![originalReward, refundedMinor, orderMinor].every(Number.isSafeInteger) || originalReward <= 0 || refundedMinor <= 0 || orderMinor <= 0) return 0;
  const numerator = BigInt(originalReward) * BigInt(Math.min(refundedMinor, orderMinor));
  return Number(numerator / BigInt(orderMinor));
}
