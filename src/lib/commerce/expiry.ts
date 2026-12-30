/* Variant partiya son-istifadə tarixçəsinin biznes məntiqi.
   Anbarçı üçün "vaxtı çatmaq üzrə" məhsul = itki riski; satışda isə
   vaxtı keçmiş partiya fiziki olaraq saytda görünməməlidir. */

export type ExpiryState = 'expired' | 'critical' | 'warning' | 'ok' | 'none';

export interface ExpiryInfo {
  state: ExpiryState;
  /** Qalan tam günlər — mənfi = vaxtı keçib. Tarix yoxdursa null. */
  daysLeft: number | null;
}

const DAY_MS = 86_400_000;

/** Kritik hədd: 3 gün və az — dərhal endirim/xəbərdarlıq tələb edir. */
export const EXPIRY_CRITICAL_DAYS = 3;
/** Xəbərdarlıq həddi: 7 gün — planlı satış təbliği üçün. */
export const EXPIRY_WARNING_DAYS = 7;

export function expiryInfo(expiresAt: string | null | undefined, now: Date = new Date()): ExpiryInfo {
  if (!expiresAt) return { state: 'none', daysLeft: null };
  const expiry = new Date(expiresAt);
  if (!Number.isFinite(expiry.getTime())) return { state: 'none', daysLeft: null };
  /* Son istifadə tarixi gün sonudur — həmin gün daxil stoku "vaxtı çatıb"
     sayırıq, ona görə millisaniyə yox, təqvim günü fərqi götürürük. */
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const expiryDay = Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), expiry.getUTCDate());
  const daysLeft = Math.round((expiryDay - today) / DAY_MS);
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= EXPIRY_CRITICAL_DAYS) return { state: 'critical', daysLeft };
  if (daysLeft <= EXPIRY_WARNING_DAYS) return { state: 'warning', daysLeft };
  return { state: 'ok', daysLeft };
}

export const EXPIRY_LABELS: Record<ExpiryState, string> = {
  expired: 'Vaxtı keçib',
  critical: 'Təcili satılmalıdır',
  warning: 'Vaxtı yaxınlaşır',
  ok: 'Təzə',
  none: 'Tarix qeyd olunmayıb',
};
