export const CAIRO = 'Africa/Cairo';
const dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: CAIRO });
const dateShort = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', timeZone: CAIRO });
const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: CAIRO });
const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: CAIRO });

export function dayKey(value: string | Date) {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return dayKeyFmt.format(d);
}

/**
 * The Arabic name for a club, or a neutral placeholder while the name map is
 * still loading. The raw source name is never shown: it is Latin and the app
 * is Arabic only.
 */
export function teamPrimary(_name: string, nameAr?: string | null) {
  return nameAr && nameAr.trim() ? nameAr : '…';
}

const CLUB_PREFIXES = /^(?:\d+\.\s*)?(?:FC|AFC|AC|AS|SS|SSC|SV|TSG|VfB|VfL|SC|RC|RCD|CA|CF|UD|US|CD|GD|SK|FK|BK|IF|AFC)\s+/i;

/** Drop club prefixes so the English line reads "Lazio", not "SS Lazio". */
export function stripClubPrefix(name: string) {
  let out = name.replace(CLUB_PREFIXES, '').trim();
  out = out.replace(/^(?:\d+\.\s*)/, '').trim();
  return out || name;
}

export function teamSecondary(name: string, nameAr?: string | null) {
  return nameAr && nameAr.trim() ? stripClubPrefix(name) : '';
}

export function fmtDate(value?: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return dateFmt.format(d);
}
export function fmtDateShort(value?: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return dateShort.format(d);
}
export function fmtTime(value?: string | null) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return timeFmt.format(d);
}
export function isToday(value?: string | null) {
  if (!value) return false;
  return dayKey(value) === dayKey(new Date());
}
export function dayRange(offsetDays = 0) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + offsetDays);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
export function initials(name?: string | null) {
  if (!name) return '؟';
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
}
export function toLocalInput(value?: string | null) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
