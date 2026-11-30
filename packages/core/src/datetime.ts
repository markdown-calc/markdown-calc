/**
 * Dates, times and durations.
 *
 * Values are numbers of days, like in spreadsheets:
 * - date:      whole days since 1899-12-30 (the serial numbers of Excel and LibreOffice:
 *                2026-11-30 is 46356; the same as Excel for every date from 1900-03-01)
 * - time:      fraction of a day (0.5 = 12:00)
 * - datetime:  days + fraction
 * - duration:  days (1.5 = 36 hours), may exceed one day or be negative
 *
 * There are no time zones: values are wall-clock dates and times.
 * Display patterns use Excel-style tokens (d, dd, ddd, dddd, m, mm, mmm, mmmm, yy, yyyy,
 * h, hh, [h], mm, ss, AM/PM). Month and weekday names come from Intl.
 */

export type TemporalKind = 'date' | 'time' | 'datetime' | 'duration';

export interface ParsedTemporal {
  kind: TemporalKind;
  value: number;
  /** Display pattern that reproduces the input style, e.g. `d.m.yyyy` or `h:mm`. */
  pattern: string;
}

export type DateOrder = 'DMY' | 'MDY' | 'YMD';

export interface LocaleInfo {
  /** BCP 47 tag, or undefined for the locale-neutral (ISO) defaults. */
  tag: string | undefined;
  decimal?: '.' | ',';
  thousands?: string;
  /** Order of numeric dates written with `/`, or null if this locale does not decide it. */
  slashOrder: DateOrder | null;
  /** `.` if the locale writes times as 14.30, else `:`. */
  timeSep: ':' | '.';
  datePattern: string;
  timePattern: string;
  durationPattern: string;
}

export const MS_PER_DAY = 86_400_000;

/** Days from 1899-12-30 (day 0) to 1970-01-01, the Unix epoch. */
export const UNIX_EPOCH_DAY = 25569;

// ---------------------------------------------------------------------------
// Calendar arithmetic (proleptic Gregorian, H. Hinnant's algorithms)

export function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468 + UNIX_EPOCH_DAY;
}

export function civilFromDays(z: number): { y: number; m: number; d: number } {
  z = Math.floor(z) - UNIX_EPOCH_DAY + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

export function daysInMonth(y: number, m: number): number {
  return [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][
    m - 1
  ]!;
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function isoWeekday(days: number): number {
  // Day 0 (1899-12-30) was a Saturday (ISO 6).
  return ((((Math.floor(days) + 5) % 7) + 7) % 7) + 1;
}

/** Excel WEEKDAY numbering. Returns null for an unknown type. */
export function weekday(days: number, type = 1): number | null {
  const iso = isoWeekday(days);
  if (type === 1) return (iso % 7) + 1;
  if (type === 2) return iso;
  if (type === 3) return iso - 1;
  if (type >= 11 && type <= 17) return ((iso - (type - 10) + 7) % 7) + 1;
  return null;
}

export function isoWeekNumber(days: number): number {
  const d = Math.floor(days);
  const thursday = d - isoWeekday(d) + 4;
  const { y } = civilFromDays(thursday);
  return Math.floor((thursday - daysFromCivil(y, 1, 1)) / 7) + 1;
}

/** Date with month/day overflow normalised like Excel's DATE (month 13 = January next year). */
export function dateFromParts(y: number, m: number, d: number): number {
  const months = y * 12 + (m - 1);
  const yy = Math.floor(months / 12);
  const mm = months - yy * 12 + 1;
  return daysFromCivil(yy, mm, 1) + d - 1;
}

export function addMonths(days: number, months: number): number {
  const { y, m, d } = civilFromDays(days);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12 + 1;
  return daysFromCivil(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function endOfMonth(days: number, months: number): number {
  const { y, m } = civilFromDays(addMonths(days, months));
  return daysFromCivil(y, m, daysInMonth(y, m));
}

/** Excel DATEDIF. Returns null for an unknown unit or when start > end. */
export function dateDif(start: number, end: number, unit: string): number | null {
  start = Math.floor(start);
  end = Math.floor(end);
  if (start > end) return null;
  const a = civilFromDays(start);
  const b = civilFromDays(end);
  let months = (b.y - a.y) * 12 + (b.m - a.m);
  if (b.d < a.d) months--;
  switch (unit.toUpperCase()) {
    case 'D':
      return end - start;
    case 'M':
      return months;
    case 'Y':
      return Math.floor(months / 12);
    case 'YM':
      return months % 12;
    case 'MD': {
      if (b.d >= a.d) return b.d - a.d;
      const pm = b.m === 1 ? 12 : b.m - 1;
      const py = b.m === 1 ? b.y - 1 : b.y;
      return daysInMonth(py, pm) - a.d + b.d;
    }
    case 'YD': {
      let anniversary = daysFromCivil(b.y, a.m, Math.min(a.d, daysInMonth(b.y, a.m)));
      if (anniversary > end) anniversary = daysFromCivil(b.y - 1, a.m, Math.min(a.d, daysInMonth(b.y - 1, a.m)));
      return end - anniversary;
    }
  }
  return null;
}

const isWorkday = (d: number, holidays: Set<number>) => isoWeekday(d) <= 5 && !holidays.has(d);

/** Working days (Mon–Fri, excluding holidays) between two dates, inclusive; negative if end < start. */
export function networkDays(start: number, end: number, holidays: Set<number>): number {
  start = Math.floor(start);
  end = Math.floor(end);
  const sign = end < start ? -1 : 1;
  const [lo, hi] = sign > 0 ? [start, end] : [end, start];
  let n = 0;
  for (let d = lo; d <= hi; d++) if (isWorkday(d, holidays)) n++;
  return sign * n;
}

/** The date `days` working days after (or before, if negative) `start`. */
export function workday(start: number, days: number, holidays: Set<number>): number {
  let d = Math.floor(start);
  const step = days < 0 ? -1 : 1;
  for (let left = Math.abs(Math.trunc(days)); left > 0; ) {
    d += step;
    if (isWorkday(d, holidays)) left--;
  }
  return d;
}

// ---------------------------------------------------------------------------
// Locale information

const localeCache = new Map<string, LocaleInfo>();

export const NEUTRAL_LOCALE: LocaleInfo = {
  tag: undefined,
  slashOrder: null,
  timeSep: ':',
  datePattern: 'yyyy-mm-dd',
  timePattern: 'hh:mm',
  durationPattern: '[h]:mm',
};

/** Validates a locale tag; returns the canonical tag or null. */
export function canonicalLocale(tag: string): string | null {
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? null;
  } catch {
    return null;
  }
}

function escapeLiteral(s: string): string {
  return /[A-Za-z]/.test(s) ? `"${s}"` : s;
}

export function localeInfo(tag: string | undefined): LocaleInfo {
  if (!tag) return NEUTRAL_LOCALE;
  const cached = localeCache.get(tag);
  if (cached) return cached;
  const sample = Date.UTC(2026, 1, 3, 9, 5); // 3 Feb 2026 09:05: single digits reveal padding
  const parts = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag, { ...o, timeZone: 'UTC' }).formatToParts(sample);

  let datePattern = '';
  const order: string[] = [];
  for (const p of parts({ year: 'numeric', month: 'numeric', day: 'numeric' })) {
    if (p.type === 'day') {
      datePattern += p.value.length === 2 ? 'dd' : 'd';
      order.push('D');
    } else if (p.type === 'month') {
      datePattern += p.value.length === 2 ? 'mm' : 'm';
      order.push('M');
    } else if (p.type === 'year') {
      datePattern += p.value.length === 2 ? 'yy' : 'yyyy';
      order.push('Y');
    } else datePattern += escapeLiteral(p.value.replace(/[‎‏]/g, ''));
  }

  let timePattern = '';
  let timeSep: ':' | '.' = ':';
  let seenHour = false;
  for (const p of parts({ hour: 'numeric', minute: '2-digit' })) {
    if (p.type === 'hour') {
      timePattern += p.value.length === 2 ? 'hh' : 'h';
      seenHour = true;
    } else if (p.type === 'minute') timePattern += 'mm';
    else if (p.type === 'dayPeriod') timePattern += 'AM/PM';
    else {
      if (seenHour && (p.value === '.' || p.value === ':')) timeSep = p.value;
      timePattern += escapeLiteral(p.value.replace(/[‎‏ ]/g, ' '));
    }
  }

  const num = new Intl.NumberFormat(tag).formatToParts(12345.6);
  const decimal = num.find((p) => p.type === 'decimal')?.value;
  const group = num.find((p) => p.type === 'group')?.value.replace(/[  ]/g, ' ');
  const dateSep = datePattern.includes('/') ? '/' : null;
  const info: LocaleInfo = {
    tag,
    decimal: decimal === ',' || decimal === '.' ? decimal : undefined,
    thousands: group,
    slashOrder: dateSep ? (order.join('') as DateOrder) : null,
    timeSep,
    datePattern,
    timePattern,
    durationPattern: `[h]${timeSep}mm`,
  };
  localeCache.set(tag, info);
  return info;
}

export function defaultPattern(kind: TemporalKind, loc: LocaleInfo): string {
  switch (kind) {
    case 'date':
      return loc.datePattern;
    case 'time':
      return loc.timePattern;
    case 'datetime':
      return `${loc.datePattern} ${loc.timePattern}`;
    case 'duration':
      return loc.durationPattern;
  }
}

/** Turns a time-of-day pattern (h:mm) into a duration pattern ([h]:mm). */
export function toDurationPattern(pattern: string): string {
  if (/\[h+\]/i.test(pattern)) return pattern;
  return pattern
    .replace(/\s*(AM\/PM|am\/pm|A\/P|a\/p)/, '')
    .replace(/h{1,2}/i, '[h]')
    .trim();
}

// ---------------------------------------------------------------------------
// Parsing

export interface ParseContext {
  loc: LocaleInfo;
  /** Order for `/` dates when the locale does not decide (detected from the table). */
  slashOrder: DateOrder | null;
}

/** `dd` only when the input shows a leading zero (`05`); `12` could be either style. */
function pad(n: string, two: string, one: string): string {
  return n.length === 2 && n.startsWith('0') ? two : one;
}

function expandYear(y: string): number {
  if (y.length === 4) return Number(y);
  const n = Number(y);
  return n < 30 ? 2000 + n : 1900 + n;
}

const TIME_RE = (sep: string) =>
  new RegExp(`^(-)?(\\d{1,3})${sep}(\\d{2})(?:${sep}(\\d{2}))?(?:\\s*([AaPp])\\.?([Mm])\\.?)?$`);

function parseTimePart(
  s: string,
  ctx: ParseContext,
  allowDuration: boolean,
): { value: number; pattern: string; duration: boolean } | null {
  const seps = ctx.loc.timeSep === '.' ? ['\\.', ':'] : [':'];
  for (const sepRe of seps) {
    const m = TIME_RE(sepRe).exec(s);
    if (!m) continue;
    const [, neg, hs, ms, ss, ap, apM] = m;
    const sep = sepRe === ':' ? ':' : '.';
    let h = Number(hs);
    const min = Number(ms);
    const sec = ss ? Number(ss) : 0;
    if (min > 59 || sec > 59) return null;
    let pattern: string;
    let duration = false;
    if (ap) {
      if (h < 1 || h > 12 || neg) return null;
      const pm = ap.toUpperCase() === 'P';
      h = (h % 12) + (pm ? 12 : 0);
      const upper = ap === ap.toUpperCase() && apM === apM!.toUpperCase();
      pattern = `${pad(hs!, 'hh', 'h')}${sep}mm${ss ? `${sep}ss` : ''} ${upper ? 'AM/PM' : 'am/pm'}`;
    } else if (h >= 24 || neg) {
      if (!allowDuration) return null;
      duration = true;
      pattern = `[h]${sep}mm${ss ? `${sep}ss` : ''}`;
    } else {
      pattern = `${pad(hs!, 'hh', 'h')}${sep}mm${ss ? `${sep}ss` : ''}`;
    }
    const value = (h * 3600 + min * 60 + sec) / 86400;
    return { value: neg ? -value : value, pattern, duration };
  }
  return null;
}

/**
 * Parses a date, time, datetime or duration as written in a cell. Accepts:
 * ISO dates (2026-11-30, 2026-11-30T14:30), day-first dotted dates (30.11.2026),
 * slash dates when the order is known (11/30/2026), times (14:30, 2:30 PM, 14.30 in locales
 * that write times with a dot) and durations (37:30, -1:15).
 */
export function parseTemporal(raw: string, ctx: ParseContext): ParsedTemporal | null {
  const s = raw.trim();
  if (!/\d/.test(s)) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:([T ])(.+))?$/.exec(s);
  if (iso) {
    const [, ys, ms, ds, sep, rest] = iso;
    const date = validDate(Number(ys), Number(ms), Number(ds));
    if (date === null) return null;
    if (!rest) return { kind: 'date', value: date, pattern: 'yyyy-mm-dd' };
    const t = parseTimePart(rest, ctx, false);
    if (!t) return null;
    return { kind: 'datetime', value: date + t.value, pattern: `yyyy-mm-dd${sep === 'T' ? '"T"' : ' '}${t.pattern}` };
  }

  const dm = /^(\d{1,4})([./-])(\d{1,2})\2(\d{2,4})(?:\s+(.+))?$/.exec(s);
  if (dm) {
    const [, a, sep, b, c, rest] = dm;
    let order: DateOrder | null;
    if (a!.length === 4) order = 'YMD';
    else if (sep === '/') order = ctx.loc.slashOrder ?? ctx.slashOrder;
    else order = 'DMY';
    if (!order || (order === 'YMD' && a!.length !== 4) || (order !== 'YMD' && a!.length > 2)) return null;
    let y: number, mo: number, d: number, pattern: string;
    if (order === 'YMD') {
      [y, mo, d] = [Number(a), Number(b), Number(c)];
      pattern = `yyyy${sep}${pad(b!, 'mm', 'm')}${sep}${pad(c!, 'dd', 'd')}`;
      if (c!.length > 2) return null;
    } else {
      const [first, second] = order === 'DMY' ? [a!, b!] : [b!, a!];
      [d, mo, y] = [Number(first), Number(second), expandYear(c!)];
      if (c!.length === 3) return null;
      const yp = c!.length === 2 ? 'yy' : 'yyyy';
      pattern =
        order === 'DMY'
          ? `${pad(a!, 'dd', 'd')}${sep}${pad(b!, 'mm', 'm')}${sep}${yp}`
          : `${pad(a!, 'mm', 'm')}${sep}${pad(b!, 'dd', 'd')}${sep}${yp}`;
    }
    const date = validDate(y, mo, d);
    if (date === null) return null;
    if (!rest) return { kind: 'date', value: date, pattern };
    const t = parseTimePart(rest, ctx, false);
    if (!t) return null;
    return { kind: 'datetime', value: date + t.value, pattern: `${pattern} ${t.pattern}` };
  }

  const t = parseTimePart(s, ctx, true);
  if (t) return { kind: t.duration ? 'duration' : 'time', value: t.value, pattern: t.pattern };
  return null;
}

function validDate(y: number, m: number, d: number): number | null {
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return daysFromCivil(y, m, d);
}

/** Votes for the order of slash dates in a set of cells (a part > 12 must be the day). */
export function detectSlashOrder(cells: string[]): DateOrder | null {
  let dmy = 0;
  let mdy = 0;
  for (const c of cells) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/.exec(c.trim());
    if (!m) continue;
    if (Number(m[1]) > 12) dmy++;
    else if (Number(m[2]) > 12) mdy++;
  }
  return dmy > mdy ? 'DMY' : mdy > dmy ? 'MDY' : null;
}

// ---------------------------------------------------------------------------
// Formatting

type Token =
  | { t: 'lit'; v: string }
  | { t: 'y'; n: number }
  | { t: 'M'; n: number } // month
  | { t: 'd'; n: number }
  | { t: 'h'; n: number; elapsed: boolean }
  | { t: 'm'; n: number } // minute
  | { t: 's'; n: number; elapsed?: boolean }
  | { t: 'ampm'; upper: boolean };

function tokenize(pattern: string): Token[] {
  const raw: (Token | { t: 'mm?'; n: number; elapsed: boolean })[] = [];
  for (let i = 0; i < pattern.length; ) {
    const rest = pattern.slice(i);
    const elapsed = /^\[(h+|m+|s+)\]/i.exec(rest);
    const ampm = /^(AM\/PM|am\/pm|A\/P|a\/p)/.exec(rest);
    const field = /^(y+|d+|h+|m+|s+)/i.exec(rest);
    if (rest[0] === '"') {
      const j = pattern.indexOf('"', i + 1);
      const end = j < 0 ? pattern.length : j;
      raw.push({ t: 'lit', v: pattern.slice(i + 1, end) });
      i = end + 1;
    } else if (rest[0] === '\\' && rest.length > 1) {
      raw.push({ t: 'lit', v: rest[1]! });
      i += 2;
    } else if (elapsed) {
      const m = elapsed;
      const c = m[1]![0]!.toLowerCase();
      const n = m[1]!.length;
      raw.push(
        c === 'h'
          ? { t: 'h', n, elapsed: true }
          : c === 'm'
            ? { t: 'mm?', n, elapsed: true }
            : { t: 's', n, elapsed: true },
      );
      i += m[0].length;
    } else if (ampm) {
      raw.push({ t: 'ampm', upper: ampm[1]![0] === 'A' });
      i += ampm[0].length;
    } else if (field) {
      const m = field;
      const c = m[1]![0]!.toLowerCase();
      const n = m[1]!.length;
      if (c === 'y') raw.push({ t: 'y', n });
      else if (c === 'd') raw.push({ t: 'd', n });
      else if (c === 'h') raw.push({ t: 'h', n, elapsed: false });
      else if (c === 's') raw.push({ t: 's', n });
      else raw.push({ t: 'mm?', n, elapsed: false });
      i += m[0].length;
    } else {
      raw.push({ t: 'lit', v: rest[0]! });
      i++;
    }
  }
  // Excel rule: m/mm right after an hour or right before seconds means minutes.
  const isField = (x: (typeof raw)[number]) => x.t !== 'lit';
  return raw.map((tok, i) => {
    if (tok.t !== 'mm?') return tok as Token;
    if (tok.elapsed) return { t: 'm', n: tok.n };
    const prev = raw.slice(0, i).reverse().find(isField);
    const next = raw.slice(i + 1).find(isField);
    const minute = tok.n <= 2 && (prev?.t === 'h' || next?.t === 's');
    return minute ? { t: 'm', n: tok.n } : { t: 'M', n: tok.n };
  });
}

/** True if a `::` format pattern is a date/time pattern rather than a number pattern. */
export function isTemporalPattern(pattern: string): boolean {
  const bare = pattern.replace(/"[^"]*"/g, '').replace(/\\./g, '');
  if (/[0#]/.test(bare)) return false;
  return /[ydhs]|m|AM\/PM|\[h\]/i.test(bare) && tokenize(pattern).some((t) => t.t !== 'lit');
}

const nameCache = new Map<string, string>();

function intlName(tag: string | undefined, days: number, opts: Intl.DateTimeFormatOptions, inContext: boolean): string {
  const key = `${tag}|${days}|${JSON.stringify(opts)}|${inContext}`;
  const hit = nameCache.get(key);
  if (hit) return hit;
  const date = (Math.floor(days) - UNIX_EPOCH_DAY) * MS_PER_DAY;
  const locale = tag ?? 'en';
  let name: string;
  if (opts.month && inContext) {
    // Month names next to a day number use the "format" form (Finnish: "marraskuuta").
    const part = new Intl.DateTimeFormat(locale, { day: 'numeric', ...opts, timeZone: 'UTC' })
      .formatToParts(date)
      .find((p) => p.type === 'month')?.value;
    name =
      part && /\p{L}/u.test(part) ? part : new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(date);
  } else {
    name = new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(date);
  }
  nameCache.set(key, name);
  return name;
}

const two = (n: number) => String(n).padStart(2, '0');

/** Formats a temporal value with an Excel-style pattern. Month/weekday names follow the locale. */
export function formatTemporal(value: number, pattern: string, loc: LocaleInfo): string {
  const tokens = tokenize(pattern);
  const hasElapsed = tokens.some((t) => (t.t === 'h' || t.t === 'm' || t.t === 's') && 'elapsed' in t && t.elapsed);
  // Durations ([h]) show a sign; dates before 1899-12-30 are simply negative day numbers.
  const negative = value < 0 && hasElapsed;
  const v = negative ? -value : value;
  // Round to whole seconds once, so 14:29:59.9999 shows as 14:30.
  const totalSeconds = Math.round(v * 86400);
  const days = Math.floor(totalSeconds / 86400);
  const secOfDay = totalSeconds - days * 86400;
  const { y, m, d } = civilFromDays(days);
  const hasAmPm = tokens.some((t) => t.t === 'ampm');
  const hour = Math.floor(secOfDay / 3600);
  const minute = Math.floor((secOfDay % 3600) / 60);
  const second = secOfDay % 60;
  const hasDayNumber = tokens.some((t) => t.t === 'd' && t.n <= 2);

  let out = negative ? '-' : '';
  for (const t of tokens) {
    switch (t.t) {
      case 'lit':
        out += t.v;
        break;
      case 'y':
        out += t.n <= 2 ? two(y % 100) : String(y);
        break;
      case 'M':
        out +=
          t.n === 1
            ? String(m)
            : t.n === 2
              ? two(m)
              : intlName(loc.tag, days, { month: t.n === 3 ? 'short' : 'long' }, hasDayNumber);
        break;
      case 'd':
        out +=
          t.n === 1
            ? String(d)
            : t.n === 2
              ? two(d)
              : intlName(loc.tag, days, { weekday: t.n === 3 ? 'short' : 'long' }, false);
        break;
      case 'h': {
        let h = t.elapsed ? Math.floor(totalSeconds / 3600) : hour;
        if (hasAmPm && !t.elapsed) h = h % 12 === 0 ? 12 : h % 12;
        out += t.n >= 2 ? two(h) : String(h);
        break;
      }
      case 'm': {
        const mm = 'elapsed' in t && (t as { elapsed?: boolean }).elapsed ? Math.floor(totalSeconds / 60) : minute;
        out += t.n >= 2 ? two(mm) : String(mm);
        break;
      }
      case 's': {
        const ss = t.elapsed ? totalSeconds : second;
        out += t.n >= 2 ? two(ss) : String(ss);
        break;
      }
      case 'ampm': {
        const pm = hour >= 12;
        out += t.upper ? (pm ? 'PM' : 'AM') : pm ? 'pm' : 'am';
        break;
      }
    }
  }
  return out;
}

/** Parses an ISO date or datetime, or `now`, for the `today` option. */
export function parseToday(spec: string, now: () => Date = () => new Date()): number | null {
  const s = spec.trim();
  if (s.toLowerCase() === 'now') {
    const n = now();
    return (
      daysFromCivil(n.getFullYear(), n.getMonth() + 1, n.getDate()) +
      (n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds()) / 86400
    );
  }
  const p = parseTemporal(s, { loc: NEUTRAL_LOCALE, slashOrder: null });
  return p && (p.kind === 'date' || p.kind === 'datetime') ? p.value : null;
}
