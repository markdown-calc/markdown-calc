import {
  DEPRECATED_FUNCTIONS,
  FormulaSyntaxError,
  THIS_COLUMN,
  colIndex,
  colName,
  hasRange,
  parseExpression,
  parseTarget,
  type ColumnResolver,
  type Node,
  type Target,
} from './formula.ts';
import {
  detectDecimal,
  formatNumber,
  naturalDecimals,
  parseFormatPattern,
  parseNumber,
  type DecimalSep,
  type FormatOverride,
  type NumFormat,
  type Unit,
} from './number.ts';
import { escapeCell, plainText, unwrap } from './text.ts';
import {
  NEUTRAL_LOCALE,
  addMonths,
  canonicalLocale,
  civilFromDays,
  dateDif,
  dateFromParts,
  defaultPattern,
  detectSlashOrder,
  endOfMonth,
  formatTemporal,
  isTemporalPattern,
  isoWeekNumber,
  localeInfo,
  networkDays,
  parseTemporal,
  parseToday,
  toDurationPattern,
  weekday,
  workday,
  type LocaleInfo,
  type ParseContext,
  type TemporalKind,
} from './datetime.ts';
import type { Table } from './table.ts';

export type ErrCode = '#DIV/0!' | '#VALUE!' | '#REF!' | '#NAME?' | '#CYCLE!' | '#NUM!' | '#N/A';

export type Val =
  | {
      k: 'num';
      v: number;
      dec: number;
      fixed?: boolean;
      unit?: Unit;
      kind?: TemporalKind;
      tpat?: string;
      /** A logical value (1 or 0), written as TRUE or FALSE (ADR 0014). */
      logical?: boolean;
    }
  | { k: 'str'; v: string }
  | { k: 'empty' }
  | { k: 'err'; code: ErrCode };

export interface Diagnostic {
  line: number;
  severity: 'error' | 'warning';
  message: string;
}

/** A raw statement from a calc block, with its 0-based document line. */
export interface StatementSource {
  src: string;
  line: number;
}

export interface CalcBlock {
  start: number;
  end: number;
  attrs: Record<string, string>;
  statements: StatementSource[];
  lines: string[];
}

/** A `::` format: number decimals, a number pattern, or a date/time pattern. */
export type CellFormat = FormatOverride | { kind: 'temporal'; pattern: string };

interface Statement {
  target: Target;
  expr: Node;
  fmt: CellFormat | null;
  line: number;
  src: string;
}

interface Effective {
  expr: Node;
  fmt: CellFormat | null;
  line: number;
  src: string;
}

/** Which formula produced a cell (for editor hovers). */
export interface CellFormula {
  /** 0-based table row (0 = header). */
  row: number;
  /** 0-based column. */
  col: number;
  /** Spreadsheet address, e.g. `D3`. */
  ref: string;
  /** The statement as written, e.g. `D = B * C`. */
  formula: string;
  /** 0-based document line of the statement. */
  formulaLine: number;
}

export function parseAttrs(s: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  // Values: "quoted", 'quoted', [bracketed names, may contain spaces], or a bare word.
  for (const m of s.matchAll(/([\w-]+)\s*=\s*("([^"]*)"|'([^']*)'|(?:\[[^\]]*\]|[^\s"'[])+)/g)) {
    attrs[m[1]!.toLowerCase()] = m[3] ?? m[4] ?? m[2]!;
  }
  return attrs;
}

/** Splits on newlines and `;` outside of strings, brackets and parentheses. */
function splitStatements(body: string, firstLine: number): StatementSource[] {
  const out: StatementSource[] = [];
  let cur = '';
  let curLine = firstLine;
  let line = firstLine;
  let depth = 0;
  let inStr = false;
  let inName = false;
  const flush = () => {
    const s = cur.trim();
    if (s && !s.startsWith('#') && !s.startsWith('//')) out.push({ src: s, line: curLine });
    cur = '';
  };
  for (const ch of body) {
    if (inStr) {
      if (ch === '"') inStr = false;
    } else if (inName) {
      if (ch === ']') inName = false;
    } else if (ch === '"') {
      inStr = true;
    } else if (ch === '[') {
      inName = true;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
    }
    if (ch === '\n') {
      line++;
      if (!inStr) {
        flush();
        curLine = line;
        continue;
      }
    }
    if (ch === ';' && !inStr && !inName && depth <= 0) {
      flush();
      curLine = line;
      continue;
    }
    if (!cur.trim()) curLine = line;
    cur += ch;
  }
  flush();
  return out;
}

/** Finds a `<!-- calc ... -->` block directly after a table (one blank line allowed). */
export function findCalcBlock(lines: string[], tableEnd: number, inFence: boolean[]): CalcBlock | null {
  let k = tableEnd;
  if (k < lines.length && lines[k]!.trim() === '') k++;
  if (k >= lines.length || inFence[k] || !/^\s{0,3}<!--\s*calc\b/i.test(lines[k]!)) return null;
  let e = k;
  while (e < lines.length && !lines[e]!.includes('-->')) e++;
  if (e >= lines.length) return null;
  const blockLines = lines.slice(k, e + 1);
  const text = blockLines.join('\n');
  const inner = text.slice(text.indexOf('<!--') + 4, text.lastIndexOf('-->'));
  const afterKeyword = inner.replace(/^\s*calc/i, '');
  let attrs: Record<string, string> = {};
  let statements: StatementSource[];
  if (afterKeyword.startsWith(':')) {
    statements = splitStatements(afterKeyword.slice(1), k);
  } else {
    const nl = afterKeyword.indexOf('\n');
    const attrLine = nl < 0 ? afterKeyword : afterKeyword.slice(0, nl);
    attrs = parseAttrs(attrLine);
    statements = nl < 0 ? [] : splitStatements(afterKeyword.slice(nl + 1), k + 1);
  }
  return { start: k, end: e + 1, attrs, statements, lines: blockLines };
}

/** Finds the assignment `=` (not part of <=, >=, ==, !=, <>), outside strings and brackets. */
function splitAssignment(src: string): [string, string] | null {
  let inStr = false;
  let inName = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (ch === '"') inStr = false;
      continue;
    }
    if (inName) {
      if (ch === ']') inName = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '[') inName = true;
    else if (ch === '=') {
      const prev = src[i - 1] ?? '';
      const next = src[i + 1] ?? '';
      if ('<>!='.includes(prev) || next === '=') continue;
      return [src.slice(0, i).trim(), src.slice(i + 1).trim()];
    }
  }
  return null;
}

/** Splits `expr :: format` (last `::` outside strings). */
function splitFormat(src: string): [string, string | null] {
  let inStr = false;
  let idx = -1;
  for (let i = 0; i < src.length - 1; i++) {
    if (src[i] === '"') inStr = !inStr;
    else if (!inStr && src[i] === ':' && src[i + 1] === ':') idx = i;
  }
  return idx < 0 ? [src, null] : [src.slice(0, idx).trim(), src.slice(idx + 2).trim()];
}

// ---------------------------------------------------------------------------
// Values

const err = (code: ErrCode): Val => ({ k: 'err', code });

function sameUnit(a?: Unit, b?: Unit): boolean {
  return !!a && !!b && a.prefix === b.prefix && a.suffix.trim() === b.suffix.trim();
}

function hasAffix(u?: Unit): boolean {
  return !!u && (u.prefix !== '' || u.suffix !== '');
}

function unitAdd(a?: Unit, b?: Unit): Unit | undefined {
  if (!hasAffix(a) && !hasAffix(b)) return a?.thousands ? a : b?.thousands ? b : undefined;
  if (hasAffix(a) && hasAffix(b)) {
    return sameUnit(a, b) ? { ...a!, thousands: a!.thousands || b!.thousands } : undefined;
  }
  return hasAffix(a) ? a : b;
}

function unitMul(a?: Unit, b?: Unit): Unit | undefined {
  if (hasAffix(a) && hasAffix(b)) return undefined;
  return hasAffix(a) ? a : hasAffix(b) ? b : unitAdd(a, b);
}

function unitDiv(a?: Unit, b?: Unit): Unit | undefined {
  if (hasAffix(b)) return undefined;
  return a;
}

function truthy(v: Val): boolean | ErrCode {
  switch (v.k) {
    case 'num':
      return v.v !== 0;
    case 'str':
      return v.v !== '';
    case 'empty':
      return false;
    case 'err':
      return v.code;
  }
}

function logical(b: boolean): Val {
  return { k: 'num', v: b ? 1 : 0, dec: 0, logical: true };
}

function num(v: number, dec: number, unit?: Unit): Val {
  if (!Number.isFinite(v)) return err('#NUM!');
  return unit ? { k: 'num', v, dec, unit } : { k: 'num', v, dec };
}

// ---------------------------------------------------------------------------
// Sheet evaluation

export interface TableResult {
  /** New lines for the table. */
  rows: string[][];
  changedRows: Set<number>;
  summaryRows: Set<number>;
  dec: DecimalSep;
  temporal: ParseContext;
  /** Formulas hoisted from `=...` cells, to be appended to the calc block. */
  hoisted: string[];
  cellFormulas: CellFormula[];
  diagnostics: Diagnostic[];
}

export interface CalcOptions {
  /** Decimal separator used when neither the table nor the document sets or reveals one. */
  decimal?: DecimalSep;
  /** Locale (BCP 47, e.g. `fi-FI`) used when neither the table nor the document sets one. */
  locale?: string;
  /** Value of TODAY()/NOW(): an ISO date or datetime, or `now` for the system clock. */
  today?: string;
  /** Document-wide defaults from front matter (`markdown-calc:` key): `decimal`, `thousands`, `locale`, `today`. */
  defaults?: Record<string, string>;
  /** Decimal separator detected from all tables of the document, used when a table's own cells do not show one. */
  documentDecimal?: DecimalSep;
}

/** The table's locale: calc block `locale=`, then front matter, then the tool option. */
export function tableLocale(attrs: Record<string, string>, opts: CalcOptions): { loc: LocaleInfo; invalid?: string } {
  const tag = attrs.locale ?? opts.defaults?.locale ?? opts.locale;
  if (!tag) return { loc: NEUTRAL_LOCALE };
  const canonical = canonicalLocale(tag);
  return canonical ? { loc: localeInfo(canonical) } : { loc: NEUTRAL_LOCALE, invalid: tag };
}

export function columnResolver(header: string[]) {
  const names = header.map((h) => plainText(h).toLowerCase());
  return (name: string): number | undefined => {
    const i = names.indexOf(name.replace(/\\\|/g, '|').trim().toLowerCase());
    return i < 0 ? undefined : i;
  };
}

export function tableDecimal(table: Table, attrs: Record<string, string>, opts: CalcOptions): DecimalSep {
  const a = attrs.decimal ?? opts.defaults?.decimal ?? tableLocale(attrs, opts).loc.decimal;
  if (a === ',' || a === '.') return a;
  const cells = table.rows
    .slice(1)
    .flat()
    .map((c) => unwrap(c).inner);
  return detectDecimal(cells) ?? opts.documentDecimal ?? opts.decimal ?? '.';
}

/**
 * Grouping separator for computed numbers that have no grouping of their own:
 * the `thousands` attribute (`thousands=space`, `thousands=","`, `thousands=none`), else the first
 * grouping separator used by a number in the table.
 */
export function tableThousands(
  table: Table,
  attrs: Record<string, string>,
  dec: DecimalSep,
  defaults: Record<string, string> = {},
  loc: LocaleInfo = NEUTRAL_LOCALE,
): string {
  const a = attrs.thousands ?? defaults.thousands ?? loc.thousands;
  if (a !== undefined) {
    if (a === 'none' || a === '') return '';
    if (a === 'space' || a === ' ') return ' ';
    return a === dec ? ' ' : a;
  }
  for (const row of table.rows.slice(1)) {
    for (const c of row) {
      const p = parseNumber(unwrap(c).inner, dec);
      if (p?.format.thousands) return p.format.thousands;
    }
  }
  return '';
}

/** Shared state for evaluating all tables of a document together (cross-table references). */
export interface DocContext {
  /** Cells being evaluated, `tableId:row:col`, for cycle detection across tables. */
  visiting: Set<string>;
  /** Column resolvers of named tables, known before any formula is parsed. */
  headers: Map<string, ColumnResolver>;
  /** Prepared named tables, available to formulas while results are computed. */
  tables: Map<string, PreparedTable>;
}

export function newDocContext(): DocContext {
  return { visiting: new Set(), headers: new Map(), tables: new Map() };
}

/** A table whose formulas are parsed and can be evaluated on demand. */
export interface PreparedTable {
  id: number;
  cell(r: number, c: number): Val;
  /** Cells of a range node in this table, as rows of values; null for a single-cell node. */
  matrix(n: Node): Val[][] | null;
  /** Computes every formula cell and returns the new table rows. */
  finish(): TableResult;
}

export function evaluateTable(table: Table, block: CalcBlock | null, opts: CalcOptions): TableResult {
  return prepareTable(table, block, opts).finish();
}

export function prepareTable(
  table: Table,
  block: CalcBlock | null,
  opts: CalcOptions,
  doc: DocContext = newDocContext(),
  id = 0,
): PreparedTable {
  const diagnostics: Diagnostic[] = [];
  const rows = table.rows.map((r) => [...r]);
  const ncols = table.align.length;
  const header = rows[0]!;
  const resolve = columnResolver(header);
  const attrs = block?.attrs ?? {};
  const dec = tableDecimal(table, attrs, opts);
  const { loc, invalid: invalidLocale } = tableLocale(attrs, opts);
  const thousands = tableThousands(table, attrs, dec, opts.defaults, loc);
  const settingsLine = (block?.start ?? table.start) + 1;
  if (invalidLocale) {
    diagnostics.push({ line: settingsLine, severity: 'error', message: `Unknown locale '${invalidLocale}'` });
  }
  const pctx: ParseContext = {
    loc,
    slashOrder: loc.slashOrder
      ? null
      : detectSlashOrder(
          table.rows
            .slice(1)
            .flat()
            .map((c) => unwrap(c).inner),
        ),
  };
  const todaySpec = attrs.today ?? opts.defaults?.today ?? opts.today;
  const today = todaySpec ? parseToday(todaySpec) : null;
  if (todaySpec && today === null) {
    diagnostics.push({
      line: settingsLine,
      severity: 'error',
      message: `Invalid today '${todaySpec}' (use an ISO date such as 2026-11-30, or 'now')`,
    });
  }

  // 1. Collect statement sources: calc block first, then `=...` cells (hoisting).
  const sources: StatementSource[] = [...(block?.statements ?? [])];
  const hoisted: string[] = [];
  for (let r = 1; r < rows.length; r++) {
    for (let c = 0; c < rows[r]!.length; c++) {
      const { inner } = unwrap(rows[r]![c]!);
      if (inner.length > 1 && inner.startsWith('=') && !inner.startsWith('==')) {
        const src = `${colName(c)}${r + 1} = ${inner.slice(1).trim().replace(/\\\|/g, '|')}`;
        hoisted.push(src);
        sources.push({ src, line: table.start + (r === 0 ? 0 : r + 1) });
      }
    }
  }

  // 2. Parse statements.
  const statements: Statement[] = [];
  for (const s of sources) {
    try {
      const parts = splitAssignment(s.src);
      if (!parts) throw new FormulaSyntaxError("Expected an assignment like 'D = B * C'");
      const [lhs, rhsWithFmt] = parts;
      const [rhs, fmtSrc] = splitFormat(rhsWithFmt);
      const target = parseTarget(lhs, resolve);
      if (target.c2 >= ncols) throw new FormulaSyntaxError(`Column ${colName(target.c2)} does not exist`);
      if (target.r2 !== undefined && target.r2 >= rows.length) {
        throw new FormulaSyntaxError(`Row ${target.r2 + 1} does not exist`);
      }
      const expr = parseExpression(rhs, resolve, (name) => doc.headers.get(name));
      let fmt: CellFormat | null = null;
      if (fmtSrc !== null) {
        fmt = isTemporalPattern(fmtSrc) ? { kind: 'temporal', pattern: fmtSrc } : parseFormatPattern(fmtSrc);
        if (!fmt) throw new FormulaSyntaxError(`Invalid format '${fmtSrc}'`);
      }
      statements.push({ target, expr, fmt, line: s.line, src: s.src });
      for (const m of rhs.matchAll(/\b([A-Za-z]+)\s*\(/g)) {
        const replacement = DEPRECATED_FUNCTIONS[m[1]!.toUpperCase()];
        if (replacement) {
          diagnostics.push({
            line: s.line + 1,
            severity: 'warning',
            message: `${m[1]!.toUpperCase()}() is deprecated; use ${replacement}(): ${s.src}`,
          });
        }
      }
    } catch (e) {
      if (!(e instanceof FormulaSyntaxError)) throw e;
      diagnostics.push({ line: s.line + 1, severity: 'error', message: `${e.message}: ${s.src}` });
    }
  }

  // 3. Summary rows: rows with a single-cell formula that aggregates over a range.
  const key = (r: number, c: number) => `${r}:${c}`;
  const cellFormulas = new Map<string, Effective>();
  const summaryRows = new Set<number>();
  for (const s of statements) {
    const t = s.target;
    if (t.r1 === undefined) continue;
    if (t.r1 === t.r2 && t.c1 === t.c2) {
      cellFormulas.set(key(t.r1, t.c1), { expr: s.expr, fmt: s.fmt, line: s.line, src: s.src });
    }
    if (hasRange(s.expr)) for (let r = t.r1; r <= t.r2!; r++) summaryRows.add(r);
  }
  // Rows derived from summary rows (e.g. `D6 = D5 / B5`, an average from totals) are summary rows too.
  for (let changed = true; changed; ) {
    changed = false;
    for (const s of statements) {
      const t = s.target;
      if (t.r1 === undefined || summaryRows.has(t.r1)) continue;
      if (cellRows(s.expr).some((r) => summaryRows.has(r))) {
        for (let r = t.r1; r <= t.r2!; r++) summaryRows.add(r);
        changed = true;
      }
    }
  }
  const dataRows: number[] = [];
  for (let r = 1; r < rows.length; r++) if (!summaryRows.has(r)) dataRows.push(r);

  // 4. Expand column and range formulas; single-cell formulas always win.
  const formulas = new Map<string, Effective>();
  for (const s of statements) {
    const t = s.target;
    if (t.r1 !== undefined && t.r1 === t.r2 && t.c1 === t.c2) continue;
    const targetRows = t.r1 === undefined ? dataRows : Array.from({ length: t.r2! - t.r1 + 1 }, (_, i) => t.r1! + i);
    for (const r of targetRows) {
      for (let c = t.c1; c <= t.c2; c++) {
        formulas.set(key(r, c), { expr: s.expr, fmt: s.fmt, line: s.line, src: s.src });
      }
    }
  }
  for (const [k, f] of cellFormulas) formulas.set(k, f);

  // 5. Evaluate lazily with memoisation and cycle detection.
  const cache = new Map<string, Val>();
  const visiting = doc.visiting;
  /** Column of the formula being evaluated, for `@2` and `@:@`. */
  let curCol = 0;
  const C = (c: number) => (c === THIS_COLUMN ? curCol : c);

  const literal = (r: number, c: number): Val => {
    const text = rows[r]?.[c] ?? '';
    const { inner } = unwrap(text);
    if (inner === '') return { k: 'empty' };
    if (/^(TRUE|FALSE)$/i.test(inner)) return logical(inner.toUpperCase() === 'TRUE');
    const p = parseNumber(inner, dec);
    if (!p) {
      const t = parseTemporal(inner, pctx);
      if (t) return { k: 'num', v: t.value, dec: 0, kind: t.kind, tpat: t.pattern };
      return { k: 'str', v: inner.replace(/\\\|/g, '|') };
    }
    const f = p.format;
    const unit: Unit = { prefix: f.prefix, suffix: f.percent ? '' : f.suffix, thousands: f.thousands };
    return num(p.value, p.decimals, unit);
  };

  const cell = (r: number, c: number): Val => {
    if (r < 0 || c < 0 || r >= rows.length || c >= ncols) return err('#REF!');
    const k = key(r, c);
    const cached = cache.get(k);
    if (cached) return cached;
    const f = formulas.get(k);
    if (!f) return literal(r, c);
    const vk = `${id}:${k}`;
    if (visiting.has(vk)) return err('#CYCLE!');
    visiting.add(vk);
    const prevCol = curCol;
    curCol = c;
    const v = evalNode(f.expr, r);
    curCol = prevCol;
    visiting.delete(vk);
    cache.set(k, v);
    return v;
  };

  const cols = (c1: number, c2: number) => Array.from({ length: c2 - c1 + 1 }, (_, i) => c1 + i);

  /** Cells of a range as rows of values (row-major); null if the node is not a range. */
  const matrix = (n: Node, row: number): Val[][] | null => {
    switch (n.t) {
      case 'range': {
        const out: Val[][] = [];
        for (let r = n.r1; r <= n.r2; r++) out.push(cols(C(n.c1), C(n.c2)).map((c) => cell(r, c)));
        return out;
      }
      case 'colrange':
        return dataRows.map((r) => cols(C(n.c1), C(n.c2)).map((c) => cell(r, c)));
      case 'rowrange':
        return [cols(n.c1, n.c2).map((c) => cell(row, c))];
      case 'xref': {
        const other = doc.tables.get(n.table);
        if (!other) return [[err('#REF!')]];
        return other.matrix(n.ref);
      }
      default:
        return null;
    }
  };

  const rangeValues = (n: Node, row: number): Val[] | null => matrix(n, row)?.flat() ?? null;

  /** All cells of a range argument (or a single value as a one-element list). */
  const cellsOf = (n: Node, row: number): Val[] => rangeValues(n, row) ?? [evalNode(n, row)];

  /** Evaluates a numeric argument; `def` is used when the argument is omitted. */
  const numArg = (args: Node[], i: number, row: number, def?: number): Extract<Val, { k: 'num' }> | ErrCode => {
    const a = args[i];
    if (!a) return def === undefined ? '#VALUE!' : { k: 'num', v: def, dec: 0 };
    return toNum(evalNode(a, row));
  };

  /** Spreadsheet criteria: 10, ">10", "<>x", "=x", "abc*" (wildcards * and ?). */
  const criterion = (cv: Val): ((v: Val) => boolean) => {
    if (cv.k === 'num') return (v) => v.k === 'num' && v.v === cv.v;
    if (cv.k === 'empty') return (v) => v.k === 'empty';
    if (cv.k === 'err') return () => false;
    const m = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(cv.v)!;
    const op = m[1] ?? '=';
    const operand = m[2]!.trim();
    const n =
      parseNumber(operand, dec)?.value ?? parseNumber(operand, '.')?.value ?? parseTemporal(operand, pctx)?.value;
    if (n !== undefined) {
      const x = n;
      return (v) => {
        if (v.k !== 'num') return op === '<>';
        switch (op) {
          case '=':
            return v.v === x;
          case '<>':
            return v.v !== x;
          case '<':
            return v.v < x;
          case '>':
            return v.v > x;
          case '<=':
            return v.v <= x;
          default:
            return v.v >= x;
        }
      };
    }
    if (operand === '') return (v) => (op === '<>' ? v.k !== 'empty' : v.k === 'empty');
    const re = new RegExp(
      `^${operand
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.')}$`,
      'i',
    );
    const textOf = (v: Val) => (v.k === 'str' ? v.v : v.k === 'num' ? valueText(v, dec) : '');
    if (op === '<>') return (v) => !re.test(textOf(v));
    if (op === '=') return (v) => re.test(textOf(v));
    return (v) => {
      if (v.k !== 'str') return false;
      const c = v.v.localeCompare(operand, undefined, { sensitivity: 'base' });
      return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0;
    };
  };

  /** SUMIF/COUNTIF/AVERAGEIF and their -IFS variants. */
  const conditional = (name: string, args: Node[], row: number): Val => {
    const multi = name.endsWith('IFS');
    const kind = name.startsWith('SUM') ? 'sum' : name.startsWith('COUNT') ? 'count' : 'avg';
    let valueCells: Val[] | null = null;
    let pairs: Node[];
    if (multi) {
      if (kind === 'count') pairs = args;
      else {
        if (!args[0]) return err('#VALUE!');
        valueCells = cellsOf(args[0], row);
        pairs = args.slice(1);
      }
      if (pairs.length === 0 || pairs.length % 2) return err('#VALUE!');
    } else {
      if (args.length < 2 || args.length > (kind === 'count' ? 2 : 3)) return err('#VALUE!');
      pairs = [args[0]!, args[1]!];
      if (kind !== 'count') valueCells = cellsOf(args[2] ?? args[0]!, row);
    }
    const tests: { cells: Val[]; test: (v: Val) => boolean }[] = [];
    for (let i = 0; i < pairs.length; i += 2) {
      const cv = evalNode(pairs[i + 1]!, row);
      if (cv.k === 'err') return cv;
      tests.push({ cells: cellsOf(pairs[i]!, row), test: criterion(cv) });
    }
    const len = tests[0]!.cells.length;
    if (tests.some((t) => t.cells.length !== len) || (valueCells && valueCells.length !== len)) {
      return err('#VALUE!');
    }
    const nums: Extract<Val, { k: 'num' }>[] = [];
    let count = 0;
    for (let i = 0; i < len; i++) {
      if (!tests.every((t) => t.test(t.cells[i]!))) continue;
      count++;
      const v = valueCells?.[i];
      if (v?.k === 'err') return v;
      if (v?.k === 'num') nums.push(v);
    }
    if (kind === 'count') return { k: 'num', v: count, dec: 0 };
    // No matches: take the kind of the values that could have been summed (0 hours is 0:00).
    if (!nums.length && kind === 'sum') {
      const candidates = (valueCells ?? []).filter((v): v is Extract<Val, { k: 'num' }> => v.k === 'num');
      if (candidates.length) return aggregate(candidates, 0, 'sum');
    }
    const total = nums.reduce((a, b) => a + b.v, 0);
    if (kind === 'sum') return aggregate(nums, total, 'sum');
    return nums.length ? aggregate(nums, total / nums.length, 'keep') : err('#DIV/0!');
  };

  /** Numbers from function arguments: ranges skip text/empty, direct text is #VALUE!. */
  const numbers = (args: Node[], row: number): { nums: Extract<Val, { k: 'num' }>[]; error?: ErrCode } => {
    const nums: Extract<Val, { k: 'num' }>[] = [];
    for (const a of args) {
      const rv = rangeValues(a, row);
      const vals = rv ?? [evalNode(a, row)];
      for (const v of vals) {
        if (v.k === 'err') return { nums, error: v.code };
        if (v.k === 'num') nums.push(v);
        else if (v.k === 'str' && !rv) return { nums, error: '#VALUE!' };
      }
    }
    return { nums };
  };

  const toNum = (v: Val): Extract<Val, { k: 'num' }> | ErrCode => {
    if (v.k === 'num') return v;
    if (v.k === 'empty') return { k: 'num', v: 0, dec: 0 };
    if (v.k === 'err') return v.code;
    return '#VALUE!';
  };

  /**
   * Combines values for an aggregate. `sum`: times and durations add up to a duration.
   * `keep`: values of one temporal kind keep it (average or latest date). Otherwise plain numbers.
   */
  const aggregate = (
    nums: Extract<Val, { k: 'num' }>[],
    value: number,
    mode: 'sum' | 'keep' | 'plain' = 'plain',
  ): Val => {
    const kinds = new Set(nums.map((n) => n.kind));
    if (nums.length && !kinds.has(undefined)) {
      const first = nums[0]!;
      if (mode === 'sum' && [...kinds].every((k) => k === 'time' || k === 'duration')) {
        const durationSource = nums.find((n) => n.kind === 'duration');
        const tpat = durationSource?.tpat ?? toDurationPattern(first.tpat ?? loc.timePattern);
        return { k: 'num', v: value, dec: 0, kind: 'duration', tpat };
      }
      if (mode === 'keep' && kinds.size === 1) {
        return { k: 'num', v: value, dec: 0, kind: first.kind!, ...(first.tpat ? { tpat: first.tpat } : {}) };
      }
    }
    let dec = 0;
    let unit: Unit | undefined = nums[0]?.unit;
    for (const n of nums) {
      dec = Math.max(dec, n.dec);
      unit = unitAdd(unit, n.unit);
    }
    return num(value, dec, unit);
  };

  const T = (v: number, kind: TemporalKind, tpat?: string): Val =>
    Number.isFinite(v) ? { k: 'num', v, dec: 0, kind, ...(tpat ? { tpat } : {}) } : err('#NUM!');

  /**
   * Arithmetic with dates and times (values are days):
   * date ± n → date; date − date → number of days; date + time → datetime;
   * datetime − datetime / time − time → duration; time ± time or duration → time;
   * duration ± duration → duration; duration ÷ n → duration; other × and ÷ → plain numbers
   * (so `duration * 24` gives hours).
   */
  const temporalArithmetic = (op: string, a: Extract<Val, { k: 'num' }>, b: Extract<Val, { k: 'num' }>): Val => {
    const ka = a.kind;
    const kb = b.kind;
    const pat = (v: Extract<Val, { k: 'num' }>) => v.tpat ?? defaultPattern(v.kind!, loc);
    const isPoint = (k?: TemporalKind) => k === 'date' || k === 'datetime';
    if (op === '+') {
      if (isPoint(ka) && isPoint(kb)) return num(a.v + b.v, 0);
      const [p, q] = isPoint(ka) ? [a, b] : isPoint(kb) ? [b, a] : [null, null];
      if (p && q) {
        if (p.kind === 'date' && (q.kind === 'time' || q.kind === 'duration')) {
          return T(p.v + q.v, 'datetime', `${pat(p)} ${q.kind === 'time' ? pat(q) : loc.timePattern}`);
        }
        return T(p.v + q.v, p.kind!, pat(p));
      }
      // The left operand decides: clock time + time or duration is a time, duration + time a duration.
      const lead = ka ? a : b;
      if (lead.kind === 'time') return T(a.v + b.v, 'time', pat(lead));
      return T(a.v + b.v, 'duration', pat(lead));
    }
    if (op === '-') {
      if (ka === 'date' && kb === 'date') return num(a.v - b.v, 0);
      if ((isPoint(ka) && isPoint(kb)) || (ka === 'time' && kb === 'time')) {
        return T(a.v - b.v, 'duration', ka === 'time' ? toDurationPattern(pat(a)) : loc.durationPattern);
      }
      if (isPoint(ka) || ka === 'time') {
        if (isPoint(kb) || kb === 'time') return num(a.v - b.v, 0);
        return T(a.v - b.v, ka!, pat(a));
      }
      if (ka === 'duration') return T(a.v - b.v, 'duration', pat(a));
      return num(a.v - b.v, 0);
    }
    if (op === '/') {
      if (b.v === 0) return err('#DIV/0!');
      if (ka === 'duration' && !kb) return T(a.v / b.v, 'duration', pat(a));
      return num(a.v / b.v, Math.max(a.dec, b.dec));
    }
    if (op === '*') return num(a.v * b.v, Math.max(a.dec, b.dec));
    if (op === '^') return num(a.v ** b.v, 0);
    return err('#VALUE!');
  };

  const dateArg = (args: Node[], i: number, row: number): number | ErrCode => {
    const a = args[i];
    if (!a) return '#VALUE!';
    const v = toNum(evalNode(a, row));
    return typeof v === 'string' ? v : v.v;
  };

  const holidaySet = (n: Node | undefined, row: number): Set<number> | ErrCode => {
    const set = new Set<number>();
    if (!n) return set;
    for (const v of cellsOf(n, row)) {
      if (v.k === 'err') return v.code;
      if (v.k === 'num') set.add(Math.floor(v.v));
    }
    return set;
  };

  /** Exact-match equality for lookups: numbers by value, text case-insensitively. */
  const same = (a: Val, b: Val): boolean => {
    if (a.k === 'num' && b.k === 'num') return a.v === b.v;
    if (a.k === 'str' && b.k === 'str') return a.v.toLowerCase() === b.v.toLowerCase();
    return false;
  };

  /** Ordering for approximate lookups; null when the values cannot be compared. */
  const order = (a: Val, b: Val): number | null => {
    if (a.k === 'num' && b.k === 'num') return a.v - b.v;
    if (a.k === 'str' && b.k === 'str') return a.v.localeCompare(b.v, undefined, { sensitivity: 'base' });
    return null;
  };

  const wildcard = (pattern: string) =>
    new RegExp(
      `^${pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.')}$`,
      'i',
    );

  /**
   * Position (0-based) of `value` in `list`. mode 0: exact; 2: exact with wildcards * and ?;
   * -1: exact or the largest smaller value; 1: exact or the smallest larger value.
   * The approximate modes do not need sorted data.
   */
  const find = (value: Val, list: Val[], mode: number): number => {
    if (mode === 2 && value.k === 'str') {
      const re = wildcard(value.v);
      return list.findIndex((v) => v.k === 'str' && re.test(v.v));
    }
    const exact = list.findIndex((v) => same(v, value));
    if (exact >= 0 || mode === 0 || mode === 2) return exact;
    let best = -1;
    list.forEach((v, i) => {
      const o = order(v, value);
      if (o === null) return;
      if (mode === -1 && o < 0 && (best < 0 || order(v, list[best]!)! > 0)) best = i;
      if (mode === 1 && o > 0 && (best < 0 || order(v, list[best]!)! < 0)) best = i;
    });
    return best;
  };

  /** Excel's sorted-data approximate match: the last value <= target before the first larger one. */
  const findSorted = (value: Val, list: Val[], descending = false): number => {
    let best = -1;
    for (let i = 0; i < list.length; i++) {
      const o = order(list[i]!, value);
      if (o === null) continue;
      if (descending ? o >= 0 : o <= 0) best = i;
      else break;
    }
    return best;
  };

  const matrixOf = (n: Node, row: number): Val[][] => matrix(n, row) ?? [[evalNode(n, row)]];

  const intArg = (n: Node | undefined, row: number, def: number): number | ErrCode => {
    if (!n) return def;
    const v = toNum(evalNode(n, row));
    return typeof v === 'string' ? v : Math.trunc(v.v);
  };

  const lookupFn = (name: string, args: Node[], row: number): Val | null => {
    switch (name) {
      case 'XLOOKUP': {
        if (args.length < 3 || args.length > 5) return err('#VALUE!');
        const value = evalNode(args[0]!, row);
        if (value.k === 'err') return value;
        const keys = matrixOf(args[1]!, row).flat();
        const results = matrixOf(args[2]!, row).flat();
        if (keys.length !== results.length) return err('#VALUE!');
        const mode = intArg(args[4], row, 0);
        if (typeof mode === 'string') return err(mode);
        if (![0, -1, 1, 2].includes(mode)) return err('#VALUE!');
        const i = find(value, keys, mode);
        if (i >= 0) return results[i]!;
        return args[3] ? evalNode(args[3], row) : err('#N/A');
      }
      case 'VLOOKUP': {
        if (args.length < 3 || args.length > 4) return err('#VALUE!');
        const value = evalNode(args[0]!, row);
        if (value.k === 'err') return value;
        const m = matrixOf(args[1]!, row);
        const col = intArg(args[2], row, 1);
        if (typeof col === 'string') return err(col);
        if (col < 1 || col > (m[0]?.length ?? 0)) return err('#REF!');
        const approx = args[3] ? truthy(evalNode(args[3], row)) : true;
        if (typeof approx === 'string') return err(approx);
        const keys = m.map((r) => r[0]!);
        const i = approx ? findSorted(value, keys) : find(value, keys, value.k === 'str' ? 2 : 0);
        return i >= 0 ? m[i]![col - 1]! : err('#N/A');
      }
      case 'INDEX': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const m = matrixOf(args[0]!, row);
        const a = intArg(args[1], row, 1);
        if (typeof a === 'string') return err(a);
        const b = intArg(args[2], row, 1);
        if (typeof b === 'string') return err(b);
        // A single row or column can be indexed with one number.
        let [r, c] = [a, b];
        if (!args[2] && m.length === 1) [r, c] = [1, a];
        const v = m[r - 1]?.[c - 1];
        return v ?? err('#REF!');
      }
      case 'MATCH': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const value = evalNode(args[0]!, row);
        if (value.k === 'err') return value;
        const list = matrixOf(args[1]!, row).flat();
        const type = intArg(args[2], row, 1);
        if (typeof type === 'string') return err(type);
        let i: number;
        if (type === 0) i = find(value, list, value.k === 'str' && /[*?]/.test(value.v) ? 2 : 0);
        else if (type === 1) i = findSorted(value, list);
        else if (type === -1) i = findSorted(value, list, true);
        else return err('#VALUE!');
        return i >= 0 ? { k: 'num', v: i + 1, dec: 0 } : err('#N/A');
      }
    }
    return null;
  };

  const dateFn = (name: string, args: Node[], row: number): Val | null => {
    const arity = (min: number, max = min) => args.length >= min && args.length <= max;
    const nums = (count: number): number[] | ErrCode => {
      const out: number[] = [];
      for (let i = 0; i < count; i++) {
        const v = dateArg(args, i, row);
        if (typeof v === 'string') return v;
        out.push(v);
      }
      return out;
    };
    switch (name) {
      case 'TODAY':
      case 'NOW': {
        if (!arity(0)) return err('#VALUE!');
        if (today === null) return err('#VALUE!');
        return name === 'TODAY' ? T(Math.floor(today), 'date') : T(today, 'datetime');
      }
      case 'DATE': {
        if (!arity(3)) return err('#VALUE!');
        const v = nums(3);
        if (typeof v === 'string') return err(v);
        return T(dateFromParts(Math.trunc(v[0]!), Math.trunc(v[1]!), Math.trunc(v[2]!)), 'date');
      }
      case 'TIME': {
        if (!arity(3)) return err('#VALUE!');
        const v = nums(3);
        if (typeof v === 'string') return err(v);
        const secs = Math.trunc(v[0]!) * 3600 + Math.trunc(v[1]!) * 60 + Math.trunc(v[2]!);
        return T((((secs % 86400) + 86400) % 86400) / 86400, 'time');
      }
      case 'YEAR':
      case 'MONTH':
      case 'DAY': {
        if (!arity(1)) return err('#VALUE!');
        const v = dateArg(args, 0, row);
        if (typeof v === 'string') return err(v);
        const c = civilFromDays(v);
        return { k: 'num', v: name === 'YEAR' ? c.y : name === 'MONTH' ? c.m : c.d, dec: 0 };
      }
      case 'HOUR':
      case 'MINUTE':
      case 'SECOND': {
        if (!arity(1)) return err('#VALUE!');
        const v = dateArg(args, 0, row);
        if (typeof v === 'string') return err(v);
        const secs = Math.round((v - Math.floor(v)) * 86400) % 86400;
        const out =
          name === 'HOUR' ? Math.floor(secs / 3600) : name === 'MINUTE' ? Math.floor((secs % 3600) / 60) : secs % 60;
        return { k: 'num', v: out, dec: 0 };
      }
      case 'WEEKDAY': {
        if (!arity(1, 2)) return err('#VALUE!');
        const v = dateArg(args, 0, row);
        if (typeof v === 'string') return err(v);
        const type = args[1] ? dateArg(args, 1, row) : 1;
        if (typeof type === 'string') return err(type);
        const w = weekday(v, Math.trunc(type));
        return w === null ? err('#NUM!') : { k: 'num', v: w, dec: 0 };
      }
      case 'ISOWEEKNUM': {
        if (!arity(1)) return err('#VALUE!');
        const v = dateArg(args, 0, row);
        if (typeof v === 'string') return err(v);
        return { k: 'num', v: isoWeekNumber(v), dec: 0 };
      }
      case 'EDATE':
      case 'EOMONTH': {
        if (!arity(2)) return err('#VALUE!');
        const v = nums(2);
        if (typeof v === 'string') return err(v);
        const first = toNum(evalNode(args[0]!, row));
        const tpat = typeof first !== 'string' && first.kind === 'date' ? first.tpat : undefined;
        const fn = name === 'EDATE' ? addMonths : endOfMonth;
        return T(fn(v[0]!, Math.trunc(v[1]!)), 'date', tpat);
      }
      case 'DAYS': {
        if (!arity(2)) return err('#VALUE!');
        const v = nums(2);
        if (typeof v === 'string') return err(v);
        return { k: 'num', v: Math.floor(v[0]!) - Math.floor(v[1]!), dec: 0 };
      }
      case 'DATEDIF': {
        if (!arity(3)) return err('#VALUE!');
        const v = nums(2);
        if (typeof v === 'string') return err(v);
        const unit = evalNode(args[2]!, row);
        if (unit.k !== 'str') return err('#VALUE!');
        const r = dateDif(v[0]!, v[1]!, unit.v);
        return r === null ? err('#NUM!') : { k: 'num', v: r, dec: 0 };
      }
      case 'NETWORKDAYS':
      case 'WORKDAY': {
        if (!arity(2, 3)) return err('#VALUE!');
        const v = nums(2);
        if (typeof v === 'string') return err(v);
        const hol = holidaySet(args[2], row);
        if (typeof hol === 'string') return err(hol);
        if (name === 'NETWORKDAYS') return { k: 'num', v: networkDays(v[0]!, v[1]!, hol), dec: 0 };
        const first = toNum(evalNode(args[0]!, row));
        const tpat = typeof first !== 'string' && first.kind === 'date' ? first.tpat : undefined;
        return T(workday(v[0]!, v[1]!, hol), 'date', tpat);
      }
      case 'TEXT': {
        if (!arity(2)) return err('#VALUE!');
        const value = evalNode(args[0]!, row);
        const pattern = evalNode(args[1]!, row);
        if (value.k === 'err') return value;
        if (pattern.k !== 'str') return err('#VALUE!');
        if (value.k !== 'num') return { k: 'str', v: valueText(value, dec, loc) };
        if (isTemporalPattern(pattern.v)) return { k: 'str', v: formatTemporal(value.v, pattern.v, loc) };
        const f = parseFormatPattern(pattern.v);
        if (!f) return err('#VALUE!');
        const fmt: NumFormat =
          f.kind === 'full'
            ? f.format
            : { prefix: '', suffix: '', thousands: '', decimals: f.decimals, percent: false, negSign: '-' };
        return { k: 'str', v: formatNumber(value.v, fmt, dec) };
      }
    }
    return null;
  };

  const callFn = (name: string, args: Node[], row: number): Val => {
    const dv = dateFn(name, args, row) ?? lookupFn(name, args, row);
    if (dv) return dv;
    switch (name) {
      case 'IF': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const c = truthy(evalNode(args[0]!, row));
        if (typeof c === 'string') return err(c);
        if (c) return evalNode(args[1]!, row);
        return args[2] ? evalNode(args[2], row) : logical(false);
      }
      case 'AND':
      case 'OR':
      case 'NOT': {
        if (name === 'NOT' && args.length !== 1) return err('#VALUE!');
        const vals = args.map((a) => truthy(evalNode(a, row)));
        const e = vals.find((v) => typeof v === 'string');
        if (typeof e === 'string') return err(e);
        const b = name === 'AND' ? vals.every(Boolean) : name === 'OR' ? vals.some(Boolean) : !vals[0];
        return logical(b);
      }
      case 'ROUND': {
        if (args.length < 1 || args.length > 2) return err('#VALUE!');
        const x = toNum(evalNode(args[0]!, row));
        if (typeof x === 'string') return err(x);
        let d = 0;
        if (args[1]) {
          const dv = toNum(evalNode(args[1], row));
          if (typeof dv === 'string') return err(dv);
          d = Math.trunc(dv.v);
        }
        const f = 10 ** d;
        const v = (Math.sign(x.v) * Math.round(Math.abs(x.v) * f * (1 + Number.EPSILON))) / f;
        return { k: 'num', v, dec: Math.max(0, d), fixed: true, ...(x.unit ? { unit: x.unit } : {}) };
      }
      case 'ABS':
      case 'INT':
      case 'SIGN':
      case 'SQRT': {
        if (args.length !== 1) return err('#VALUE!');
        const x = toNum(evalNode(args[0]!, row));
        if (typeof x === 'string') return err(x);
        if (name === 'ABS') return { ...x, v: Math.abs(x.v) };
        if (name === 'INT') return { ...x, v: Math.floor(x.v), dec: 0 };
        if (name === 'SIGN') return { k: 'num', v: Math.sign(x.v), dec: 0 };
        if (x.v < 0) return err('#NUM!');
        return num(Math.sqrt(x.v), x.dec);
      }
      case 'ROUNDUP':
      case 'ROUNDDOWN':
      case 'TRUNC': {
        if (args.length < 1 || args.length > 2) return err('#VALUE!');
        const x = numArg(args, 0, row);
        if (typeof x === 'string') return err(x);
        const dv = numArg(args, 1, row, 0);
        if (typeof dv === 'string') return err(dv);
        const d = Math.trunc(dv.v);
        const f = 10 ** d;
        const scaled = Math.abs(x.v) * f;
        const clean = Number(scaled.toPrecision(12));
        const mag = name === 'ROUNDUP' ? Math.ceil(clean) : Math.floor(clean);
        const v = (Math.sign(x.v) * mag) / f;
        const fixed = name !== 'TRUNC';
        return { k: 'num', v, dec: Math.max(0, d), ...(fixed ? { fixed } : {}), ...(x.unit ? { unit: x.unit } : {}) };
      }
      case 'CEILING':
      case 'FLOOR': {
        if (args.length < 1 || args.length > 2) return err('#VALUE!');
        const x = numArg(args, 0, row);
        if (typeof x === 'string') return err(x);
        const sg = numArg(args, 1, row, 1);
        if (typeof sg === 'string') return err(sg);
        if (sg.v === 0) return { k: 'num', v: 0, dec: 0 };
        const q = Number((x.v / sg.v).toPrecision(12));
        const v = (name === 'CEILING' ? Math.ceil(q) : Math.floor(q)) * sg.v;
        return num(v, sg.dec, x.unit);
      }
      case 'MOD':
      case 'POWER': {
        if (args.length !== 2) return err('#VALUE!');
        const a = numArg(args, 0, row);
        if (typeof a === 'string') return err(a);
        const b = numArg(args, 1, row);
        if (typeof b === 'string') return err(b);
        if (name === 'POWER') return num(a.v ** b.v, a.dec);
        if (b.v === 0) return err('#DIV/0!');
        return num(a.v - b.v * Math.floor(a.v / b.v), Math.max(a.dec, b.dec), a.unit);
      }
      case 'IFERROR': {
        if (args.length !== 2) return err('#VALUE!');
        const v = evalNode(args[0]!, row);
        return v.k === 'err' ? evalNode(args[1]!, row) : v;
      }
      case 'SUMIF':
      case 'COUNTIF':
      case 'AVERAGEIF':
      case 'SUMIFS':
      case 'COUNTIFS':
      case 'AVERAGEIFS':
        return conditional(name, args, row);
      case 'SUMPRODUCT': {
        if (!args.length) return err('#VALUE!');
        const lists = args.map((a) => cellsOf(a, row));
        const len = lists[0]!.length;
        if (lists.some((l) => l.length !== len)) return err('#VALUE!');
        let total = 0;
        let decs = 0;
        for (let i = 0; i < len; i++) {
          let p = 1;
          for (const l of lists) {
            const v = l[i]!;
            if (v.k === 'err') return v;
            if (v.k === 'num') decs = Math.max(decs, v.dec);
            p *= v.k === 'num' ? v.v : 0;
          }
          total += p;
        }
        return num(total, decs);
      }
      case 'COUNTA':
      case 'COUNTBLANK': {
        let count = 0;
        for (const a of args) {
          for (const v of cellsOf(a, row)) {
            if ((v.k === 'empty') === (name === 'COUNTBLANK')) count++;
          }
        }
        return { k: 'num', v: count, dec: 0 };
      }
    }
    const { nums, error } = numbers(args, row);
    if (error) return err(error);
    const values = nums.map((n) => n.v);
    switch (name) {
      case 'SUM':
        return aggregate(
          nums,
          values.reduce((a, b) => a + b, 0),
          'sum',
        );
      case 'PRODUCT':
        return aggregate(
          nums,
          values.reduce((a, b) => a * b, 1),
        );
      case 'AVERAGE':
      case 'AVG':
      case 'MEAN':
        if (!values.length) return err('#DIV/0!');
        return aggregate(nums, values.reduce((a, b) => a + b, 0) / values.length, 'keep');
      case 'MIN':
        return values.length ? aggregate(nums, Math.min(...values), 'keep') : { k: 'num', v: 0, dec: 0 };
      case 'MAX':
        return values.length ? aggregate(nums, Math.max(...values), 'keep') : { k: 'num', v: 0, dec: 0 };
      case 'MEDIAN': {
        if (!values.length) return err('#NUM!');
        const s = [...values].sort((a, b) => a - b);
        const mid = Math.floor(s.length / 2);
        return aggregate(nums, s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2, 'keep');
      }
      case 'COUNT':
        return { k: 'num', v: values.length, dec: 0 };
      case 'STDEV':
      case 'STDEVP':
      case 'VAR':
      case 'VARP': {
        const population = name.endsWith('P');
        const n = values.length;
        if (n < (population ? 1 : 2)) return err('#DIV/0!');
        const mean = values.reduce((a, b) => a + b, 0) / n;
        const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (population ? n : n - 1);
        const result = name.startsWith('STDEV') ? Math.sqrt(variance) : variance;
        return name.startsWith('STDEV') ? aggregate(nums, result, 'sum') : num(result, 0);
      }
    }
    return err('#NAME?');
  };

  const evalNode = (n: Node, row: number): Val => {
    switch (n.t) {
      case 'num':
        return n.logical ? logical(n.v !== 0) : { k: 'num', v: n.v, dec: n.dec };
      case 'str':
        return { k: 'str', v: n.v };
      case 'cell':
        return cell(n.row, C(n.col));
      case 'col':
        return cell(row, C(n.col));
      case 'range':
        if (n.r1 === n.r2 && n.c1 === n.c2) return cell(n.r1, C(n.c1));
        return err('#VALUE!');
      case 'colrange':
      case 'rowrange':
        return err('#VALUE!');
      case 'xref': {
        const other = doc.tables.get(n.table);
        if (!other) return err('#REF!');
        const r = n.ref;
        if (r.t === 'cell') return other.cell(r.row, r.col);
        if (r.t === 'range' && r.r1 === r.r2 && r.c1 === r.c2) return other.cell(r.r1, r.c1);
        return err('#VALUE!');
      }
      case 'unary': {
        const x = toNum(evalNode(n.e, row));
        if (typeof x === 'string') return err(x);
        if (n.op === '+') return x;
        return x.kind && x.kind !== 'duration' ? num(-x.v, 0) : { ...x, v: -x.v };
      }
      case 'pct': {
        const x = toNum(evalNode(n.e, row));
        if (typeof x === 'string') return err(x);
        return num(x.v / 100, x.dec);
      }
      case 'call':
        return callFn(n.name, n.args, row);
      case 'bin': {
        const l = evalNode(n.l, row);
        const r = evalNode(n.r, row);
        if (n.op === '&') {
          if (l.k === 'err') return l;
          if (r.k === 'err') return r;
          return { k: 'str', v: valueText(l, dec, loc) + valueText(r, dec, loc) };
        }
        if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) {
          if (l.k === 'err') return l;
          if (r.k === 'err') return r;
          return logical(compare(l, r, n.op));
        }
        const a = toNum(l);
        if (typeof a === 'string') return err(a);
        const b = toNum(r);
        if (typeof b === 'string') return err(b);
        if (a.kind || b.kind) return temporalArithmetic(n.op, a, b);
        const d = Math.max(a.dec, b.dec);
        switch (n.op) {
          case '+':
            return num(a.v + b.v, d, unitAdd(a.unit, b.unit));
          case '-':
            return num(a.v - b.v, d, unitAdd(a.unit, b.unit));
          case '*':
            return num(a.v * b.v, d, unitMul(a.unit, b.unit));
          case '/':
            if (b.v === 0) return err('#DIV/0!');
            return num(a.v / b.v, d, unitDiv(a.unit, b.unit));
          case '^':
            return num(a.v ** b.v, d);
        }
        return err('#VALUE!');
      }
    }
  };

  const finish = (): TableResult => {
    // 6. Write results back into the cells.
    const changedRows = new Set<number>();
    const sortedTargets = [...formulas.entries()]
      .map(([k, f]) => {
        const [r, c] = k.split(':').map(Number) as [number, number];
        return { r, c, f };
      })
      .sort((a, b) => a.r - b.r || a.c - b.c);
    for (const { r, c, f } of sortedTargets) {
      let v = cell(r, c);
      const row = rows[r]!;
      while (row.length <= c) row.push('');
      const old = row[c]!;
      let detail = '';
      if (v.k === 'num' && f.fmt) {
        if (f.fmt.kind === 'temporal' && !v.kind) detail = ' (a date/time format needs a date or time value)';
        if (f.fmt.kind !== 'temporal' && v.kind)
          detail = ' (a number format cannot show a date or time; use a pattern such as d.m.yyyy)';
        if (detail) v = err('#VALUE!');
      }
      if (v.k === 'err' && v.code === '#VALUE!' && !detail && today === null && /\b(TODAY|NOW)\(/i.test(f.src)) {
        detail =
          ' (TODAY() and NOW() need a fixed date: set today=YYYY-MM-DD in the calc block or front matter, or --today)';
      }
      const text = renderValue(v, old, f.fmt, dec, thousands, loc, pctx);
      if (v.k === 'err') {
        diagnostics.push({
          line: table.start + r + 2,
          severity: 'error',
          message: `${colName(c)}${r + 1}: ${v.code}${detail}`,
        });
      }
      if (text !== old) {
        row[c] = text;
        changedRows.add(r);
      }
    }
    // Hoisted cells are rewritten even if the formula failed to parse, so the error is visible.
    for (const h of hoisted) {
      const m = /^([A-Z]+)(\d+)/.exec(h)!;
      const r = Number(m[2]) - 1;
      const c = colIndex(m[1]!);
      if (!formulas.has(key(r, c))) {
        const { open, close } = unwrap(rows[r]![c]!);
        rows[r]![c] = `${open}#ERROR!${close}`;
        changedRows.add(r);
      }
    }

    const cellFormulaInfo: CellFormula[] = sortedTargets.map(({ r, c, f }) => ({
      row: r,
      col: c,
      ref: `${colName(c)}${r + 1}`,
      formula: f.src,
      formulaLine: f.line,
    }));
    return { rows, changedRows, summaryRows, dec, temporal: pctx, hoisted, cellFormulas: cellFormulaInfo, diagnostics };
  };

  return {
    id,
    cell,
    matrix: (n: Node) => matrix(n, 0),
    finish,
  };
}

/** Rows of the fixed cell references (`B5`, `B2:B4`) in an expression. */
function cellRows(n: Node): number[] {
  switch (n.t) {
    case 'cell':
      return [n.row];
    case 'range': {
      const out: number[] = [];
      for (let r = n.r1; r <= n.r2; r++) out.push(r);
      return out;
    }
    case 'unary':
    case 'pct':
      return cellRows(n.e);
    case 'bin':
      return [...cellRows(n.l), ...cellRows(n.r)];
    case 'call':
      return n.args.flatMap(cellRows);
    default:
      return [];
  }
}

function compare(l: Val, r: Val, op: string): boolean {
  let a: number | string;
  let b: number | string;
  if (l.k === 'str' || r.k === 'str') {
    a = valueText(l, '.').toLowerCase();
    b = valueText(r, '.').toLowerCase();
  } else {
    a = l.k === 'num' ? l.v : 0;
    b = r.k === 'num' ? r.v : 0;
  }
  switch (op) {
    case '=':
      return a === b;
    case '<>':
      return a !== b;
    case '<':
      return a < b;
    case '>':
      return a > b;
    case '<=':
      return a <= b;
    default:
      return a >= b;
  }
}

function valueText(v: Val, dec: DecimalSep, loc: LocaleInfo = NEUTRAL_LOCALE): string {
  switch (v.k) {
    case 'num':
      if (v.kind) return formatTemporal(v.v, v.tpat ?? defaultPattern(v.kind, loc), loc);
      return formatNumber(
        v.v,
        { prefix: '', suffix: '', thousands: '', decimals: null, percent: false, negSign: '-' },
        dec,
      );
    case 'str':
      return v.v;
    case 'empty':
      return '';
    case 'err':
      return v.code;
  }
}

/** Formats a computed value for a cell, keeping the cell's emphasis and number style. */
export function renderValue(
  v: Val,
  oldText: string,
  override: CellFormat | null,
  dec: DecimalSep,
  defaultThousands = '',
  loc: LocaleInfo = NEUTRAL_LOCALE,
  pctx: ParseContext = { loc, slashOrder: null },
): string {
  const { inner, open, close } = unwrap(oldText);
  let body: string;
  if (v.k === 'num' && v.kind) {
    // Dates and times: explicit pattern, else the style already in the cell, else the source style.
    let pattern: string;
    if (override?.kind === 'temporal') pattern = override.pattern;
    else {
      const existing = inner.startsWith('=') ? null : parseTemporal(inner, pctx);
      pattern = existing && existing.kind === v.kind ? existing.pattern : (v.tpat ?? defaultPattern(v.kind, loc));
    }
    body = formatTemporal(v.v, pattern, loc);
    return open + body + close;
  }
  switch (v.k) {
    case 'err':
      body = v.code;
      break;
    case 'empty':
      body = '';
      break;
    case 'str':
      body = escapeCell(v.v);
      break;
    case 'num': {
      let fmt: NumFormat;
      if (override?.kind === 'temporal') {
        body = '#VALUE!';
        break;
      }
      // Logical values are written as TRUE/FALSE unless the statement asks for a number format.
      if (v.logical && !override) {
        body = v.v ? 'TRUE' : 'FALSE';
        break;
      }
      if (override?.kind === 'full') {
        fmt = override.format;
      } else {
        const existing = inner.startsWith('=') ? null : parseNumber(inner, dec);
        const hint: Unit = v.unit ?? { prefix: '', suffix: '', thousands: '' };
        const ex = existing?.format;
        const base: Unit =
          ex && (ex.prefix || ex.suffix)
            ? { prefix: ex.prefix, suffix: ex.suffix, thousands: ex.thousands || hint.thousands || defaultThousands }
            : {
                prefix: hint.prefix,
                suffix: hint.suffix,
                thousands: ex?.thousands || hint.thousands || defaultThousands,
              };
        const percent = existing?.format.percent ?? false;
        let decimals: number;
        if (override?.kind === 'decimals') {
          decimals = override.decimals;
        } else {
          const hint = v.dec;
          const shown = percent ? v.v * 100 : v.v;
          decimals = v.fixed ? hint : Math.max(hint, Math.min(naturalDecimals(shown), 2));
        }
        fmt = {
          prefix: base.prefix,
          suffix: base.suffix,
          thousands: base.thousands,
          decimals,
          percent,
          negSign: existing?.format.negSign ?? '-',
        };
      }
      body = formatNumber(v.v, fmt, dec);
      break;
    }
  }
  return body === '' ? '' : open + body + close;
}
