/** Dates are 'YYYY-MM-DD' strings in the shop's timezone (its trading day). */

export function todayIn(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(now);
  } catch {
    return isoDate(now);
  }
}

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Parse YYYY-MM-DD as a calendar date (UTC noon avoids DST edges). */
export const parseDay = (s: string) => new Date(`${s}T12:00:00Z`);

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Monday-based week start. */
export function weekStart(day: string): string {
  const dow = (parseDay(day).getUTCDay() + 6) % 7; // Mon=0
  return addDays(day, -dow);
}

export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;

export function addMonths(day: string, n: number): string {
  const d = parseDay(monthStart(day));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

export function monthEnd(day: string): string {
  return addDays(addMonths(day, 1), -1);
}

const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_AR = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
let arabicDates = () => false;
/** Called by the i18n module so day and month names follow the app language. */
export function setDateLanguage(isArabic: () => boolean) { arabicDates = isArabic; }
const WEEKDAYS = new Proxy(WEEKDAYS_EN, { get: (t, k) => (arabicDates() ? WEEKDAYS_AR : t)[k as unknown as number] });
const MONTHS = new Proxy(MONTHS_EN, { get: (t, k) => (arabicDates() ? MONTHS_AR : t)[k as unknown as number] });

export const weekdayLabel = (day: string) => WEEKDAYS[(parseDay(day).getUTCDay() + 6) % 7];
export const monthLabel = (day: string) => MONTHS[parseDay(day).getUTCMonth()];
export const shortDate = (day: string) => `${parseDay(day).getUTCDate()} ${monthLabel(day)}`;
export const longDate = (day: string) =>
  `${weekdayLabel(day)} ${parseDay(day).getUTCDate()} ${monthLabel(day)} ${day.slice(0, 4)}`;

export function timeOf(iso: string, timezone?: string) {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(new Date(iso));
  } catch {
    return new Date(iso).toTimeString().slice(0, 5);
  }
}
