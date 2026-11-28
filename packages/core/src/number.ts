export type DecimalSep = '.' | ',';

/** Presentation of a number apart from its decimals: currency/unit affixes and grouping. */
export interface Unit {
  prefix: string;
  suffix: string;
  thousands: string;
}

export interface NumFormat extends Unit {
  /** Fixed number of decimals, or null for "as many as needed". */
  decimals: number | null;
  /** Value is shown multiplied by 100 (suffix contains `%`). */
  percent: boolean;
  negSign: string;
}

export interface ParsedNumber {
  value: number;
  /** Decimals as written in the cell (in displayed units, i.e. before dividing a percentage by 100). */
  decimals: number;
  format: NumFormat;
}

const SPACE_CHARS = [' ', ' ', ' '];

const NUMBER_RE =
  /^([-−+]?)(\p{Sc}?)(\s?)([-−+]?)(\d[\d.,'   ]*?)(\s?)(%|[^\d\s.,]{1,6})?$/u;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parses a human-written number such as `1 234,50 €`, `$12.5`, `-3`, `24 %`, `5 pcs`.
 * Returns null when the text is not a number in the given decimal convention.
 */
export function parseNumber(raw: string, dec: DecimalSep): ParsedNumber | null {
  const s = raw.trim();
  if (!s) return null;
  const m = NUMBER_RE.exec(s);
  if (!m) return null;
  const [sign1 = '', currency = '', gap = '', sign2 = '', core = '', gap2 = '', suffixRaw = ''] = m.slice(1);
  if (sign1 && sign2) return null;
  const sign = sign1 || sign2 || '';
  if (!currency && gap) return null;
  const suffix = suffixRaw;
  if (!suffix && gap2) return null;

  const thousandsChars = dec === ',' ? [...SPACE_CHARS, '.'] : [...SPACE_CHARS, ',', "'"];
  let intPart = core;
  let frac = '';
  const di = core.lastIndexOf(dec);
  if (di >= 0) {
    intPart = core.slice(0, di);
    frac = core.slice(di + 1);
    if (!/^\d+$/.test(frac)) return null;
  }
  const seps = new Set(intPart.replace(/\d/g, ''));
  if (seps.size > 1) return null;
  let thousands = '';
  if (seps.size === 1) {
    thousands = [...seps][0]!;
    if (!thousandsChars.includes(thousands)) return null;
    if (!new RegExp(`^\\d{1,3}(?:${escapeRe(thousands)}\\d{3})+$`).test(intPart)) return null;
  } else if (!/^\d+$/.test(intPart)) {
    return null;
  }

  let value = Number(intPart.split(thousands).join('') + (frac ? '.' + frac : ''));
  if (!Number.isFinite(value)) return null;
  const negative = sign === '-' || sign === '−';
  if (negative) value = -value;
  const percent = suffix === '%';
  if (percent) value /= 100;

  return {
    value,
    decimals: frac.length,
    format: {
      prefix: currency + gap,
      suffix: gap2 + suffix,
      thousands,
      decimals: frac.length,
      percent,
      negSign: sign === '−' ? '−' : '-',
    },
  };
}

/** Rounds half away from zero, tolerant of binary floating point noise (1.005 → 1.01). */
export function roundTo(x: number, decimals: number): number {
  const f = 10 ** decimals;
  return (Math.sign(x) * Math.round(Math.abs(x) * f * (1 + Number.EPSILON))) / f;
}

/** Number of decimals needed to show a value without float noise (max 10). */
export function naturalDecimals(x: number): number {
  const clean = Number(x.toPrecision(12));
  const s = String(Math.abs(clean));
  if (s.includes('e')) return 0;
  const i = s.indexOf('.');
  return i < 0 ? 0 : Math.min(10, s.length - i - 1);
}

export function formatNumber(value: number, fmt: NumFormat, dec: DecimalSep): string {
  const x = fmt.percent ? value * 100 : value;
  const d = fmt.decimals ?? naturalDecimals(x);
  let r = roundTo(x, d);
  if (r === 0) r = 0; // normalise -0
  const negative = r < 0;
  const [ip, fp] = Math.abs(r).toFixed(d).split('.');
  let thousands = fmt.thousands;
  if (thousands === dec) thousands = ' ';
  const grouped = thousands ? ip!.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) : ip!;
  return (
    (negative ? fmt.negSign : '') + fmt.prefix + grouped + (d > 0 ? dec + fp : '') + fmt.suffix
  );
}

export type FormatOverride = { kind: 'decimals'; decimals: number } | { kind: 'full'; format: NumFormat };

/**
 * Parses an explicit format pattern from a `:: pattern` suffix.
 * `2` → two decimals; `0.00 €`, `# ##0,00 €`, `#,##0.00`, `0 %`, `$0.00` → full format.
 */
export function parseFormatPattern(pattern: string): FormatOverride | null {
  const p = pattern.trim();
  if (/^\d+$/.test(p)) return { kind: 'decimals', decimals: Math.min(10, Number(p)) };
  const m = /^(.*?)([#0](?:[#0.,'   ]*[#0])?)(.*)$/u.exec(p);
  if (!m) return null;
  const [, prefix, num, suffix] = m as unknown as string[];
  let decimals = 0;
  let intPart = num!;
  const last = Math.max(num!.lastIndexOf('.'), num!.lastIndexOf(','));
  if (last >= 0) {
    const after = num!.slice(last + 1);
    const before = num!.slice(0, last);
    if (/^[0#]+$/.test(after) && !after.startsWith('#') && before.endsWith('0')) {
      decimals = after.length;
      intPart = before;
    }
  }
  const sepMatch = /[.,'   ]/.exec(intPart);
  const percent = suffix!.includes('%');
  return {
    kind: 'full',
    format: {
      prefix: prefix!,
      suffix: suffix!,
      thousands: sepMatch ? sepMatch[0] : '',
      decimals,
      percent,
      negSign: '-',
    },
  };
}

/** Votes for the decimal separator used in a set of cells. Returns null when undecided. */
export function detectDecimal(cells: string[]): DecimalSep | null {
  let comma = 0;
  let dot = 0;
  for (const c of cells) {
    if (/\d,\d/.test(c) && parseNumber(c, '.') === null && parseNumber(c, ',') !== null) comma++;
    if (/\d\.\d/.test(c) && parseNumber(c, ',') === null && parseNumber(c, '.') !== null) dot++;
  }
  if (comma > dot) return ',';
  if (dot > comma) return '.';
  return null;
}
