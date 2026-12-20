export const ARABIC_DAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export const ARABIC_MONTHS = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
];

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return formatISODate(d);
}

export function diffDays(fromISO: string, toISO: string): number {
  const from = parseISODate(fromISO);
  const to = parseISODate(toISO);
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function formatArabicDate(iso: string, withDay = true): string {
  const d = parseISODate(iso);
  const dayName = ARABIC_DAYS[d.getDay()];
  const dayNum = d.getDate();
  const month = ARABIC_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  return withDay ? `${dayName}، ${dayNum} ${month} ${year}` : `${dayNum} ${month} ${year}`;
}

export function formatShortArabicDate(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getDayOfWeek(iso: string): number {
  return parseISODate(iso).getDay();
}

export function getMonthKey(iso: string): string {
  return iso.slice(0, 7); // YYYY-MM
}

export function getMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const name = ARABIC_MONTHS[(m || 1) - 1] || '';
  return `${name} ${y}`;
}

export function getMonthShortLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const name = ARABIC_MONTHS[(m || 1) - 1] || '';
  return `${name.split(' ')[0]} ${String(y).slice(-2)}`;
}

export function getMonthsBetween(startISO: string, endISO: string): string[] {
  const s = parseISODate(startISO);
  const e = parseISODate(endISO);
  const months: string[] = [];
  let y = s.getFullYear();
  let m = s.getMonth();
  const endY = e.getFullYear();
  const endM = e.getMonth();

  while (y < endY || (y === endY && m <= endM)) {
    months.push(`${y}-${String(m + 1).padStart(2, '0')}`);
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
    if (months.length > 36) break;
  }
  return months;
}

export function getDaysInMonthKey(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, idx) => {
    return `${y}-${String(m).padStart(2, '0')}-${String(idx + 1).padStart(2, '0')}`;
  });
}

export function clampDateISO(date: string, min: string, max: string): string {
  if (date < min) return min;
  if (date > max) return max;
  return date;
}

