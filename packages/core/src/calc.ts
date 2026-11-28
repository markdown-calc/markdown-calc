import {
  FormulaSyntaxError,
  THIS_COLUMN,
  colIndex,
  colName,
  hasRange,
  parseExpression,
  parseTarget,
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
import type { Table } from './table.ts';

export type ErrCode = '#DIV/0!' | '#VALUE!' | '#REF!' | '#NAME?' | '#CYCLE!' | '#NUM!';

export type Val =
  | { k: 'num'; v: number; dec: number; fixed?: boolean; unit?: Unit }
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

interface Statement {
  target: Target;
  expr: Node;
  fmt: FormatOverride | null;
  line: number;
  src: string;
}

interface Effective {
  expr: Node;
  fmt: FormatOverride | null;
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
  /** Formulas hoisted from `=...` cells, to be appended to the calc block. */
  hoisted: string[];
  cellFormulas: CellFormula[];
  diagnostics: Diagnostic[];
}

export interface CalcOptions {
  /** Decimal separator used when neither the table nor the document sets or reveals one. */
  decimal?: DecimalSep;
  /** Document-wide defaults from front matter (`mdcalc:` key): `decimal`, `thousands`. */
  defaults?: Record<string, string>;
}

export function columnResolver(header: string[]) {
  const names = header.map((h) => plainText(h).toLowerCase());
  return (name: string): number | undefined => {
    const i = names.indexOf(name.replace(/\\\|/g, '|').trim().toLowerCase());
    return i < 0 ? undefined : i;
  };
}

export function tableDecimal(table: Table, attrs: Record<string, string>, opts: CalcOptions): DecimalSep {
  const a = attrs['decimal'] ?? opts.defaults?.['decimal'];
  if (a === ',' || a === '.') return a;
  const cells = table.rows.slice(1).flat().map((c) => unwrap(c).inner);
  return detectDecimal(cells) ?? opts.decimal ?? '.';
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
): string {
  const a = attrs['thousands'] ?? defaults['thousands'];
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

export function evaluateTable(
  table: Table,
  block: CalcBlock | null,
  opts: CalcOptions,
): TableResult {
  const diagnostics: Diagnostic[] = [];
  const rows = table.rows.map((r) => [...r]);
  const ncols = table.align.length;
  const header = rows[0]!;
  const resolve = columnResolver(header);
  const attrs = block?.attrs ?? {};
  const dec = tableDecimal(table, attrs, opts);
  const thousands = tableThousands(table, attrs, dec, opts.defaults);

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
      const expr = parseExpression(rhs, resolve);
      let fmt: FormatOverride | null = null;
      if (fmtSrc !== null) {
        fmt = parseFormatPattern(fmtSrc);
        if (!fmt) throw new FormulaSyntaxError(`Invalid format '${fmtSrc}'`);
      }
      statements.push({ target, expr, fmt, line: s.line, src: s.src });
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
    const targetRows =
      t.r1 === undefined ? dataRows : Array.from({ length: t.r2! - t.r1 + 1 }, (_, i) => t.r1! + i);
    for (const r of targetRows) {
      for (let c = t.c1; c <= t.c2; c++) {
        formulas.set(key(r, c), { expr: s.expr, fmt: s.fmt, line: s.line, src: s.src });
      }
    }
  }
  for (const [k, f] of cellFormulas) formulas.set(k, f);

  // 5. Evaluate lazily with memoisation and cycle detection.
  const cache = new Map<string, Val>();
  const visiting = new Set<string>();
  /** Column of the formula being evaluated, for `@2` and `@:@`. */
  let curCol = 0;
  const C = (c: number) => (c === THIS_COLUMN ? curCol : c);

  const literal = (r: number, c: number): Val => {
    const text = rows[r]?.[c] ?? '';
    const { inner } = unwrap(text);
    if (inner === '') return { k: 'empty' };
    const p = parseNumber(inner, dec);
    if (!p) return { k: 'str', v: inner.replace(/\\\|/g, '|') };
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
    if (visiting.has(k)) return err('#CYCLE!');
    visiting.add(k);
    const prevCol = curCol;
    curCol = c;
    const v = evalNode(f.expr, r);
    curCol = prevCol;
    visiting.delete(k);
    cache.set(k, v);
    return v;
  };

  const rangeValues = (n: Node, row: number): Val[] | null => {
    if (n.t === 'range') {
      const out: Val[] = [];
      for (let r = n.r1; r <= n.r2; r++) for (let c = C(n.c1); c <= C(n.c2); c++) out.push(cell(r, c));
      return out;
    }
    if (n.t === 'colrange') {
      const out: Val[] = [];
      for (const r of dataRows) for (let c = C(n.c1); c <= C(n.c2); c++) out.push(cell(r, c));
      return out;
    }
    if (n.t === 'rowrange') {
      const out: Val[] = [];
      for (let c = n.c1; c <= n.c2; c++) out.push(cell(row, c));
      return out;
    }
    return null;
  };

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
    const n = parseNumber(operand, dec) ?? parseNumber(operand, '.');
    if (n) {
      const x = n.value;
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
      '^' + operand.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$',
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
    const total = nums.reduce((a, b) => a + b.v, 0);
    if (kind === 'sum') return aggregate(nums, total);
    return nums.length ? aggregate(nums, total / nums.length) : err('#DIV/0!');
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

  const aggregate = (
    nums: Extract<Val, { k: 'num' }>[],
    value: number,
    extraDec = 0,
  ): Val => {
    let dec = 0;
    let unit: Unit | undefined = nums[0]?.unit;
    for (const n of nums) {
      dec = Math.max(dec, n.dec);
      unit = unitAdd(unit, n.unit);
    }
    return num(value, dec + extraDec, unit);
  };

  const callFn = (name: string, args: Node[], row: number): Val => {
    switch (name) {
      case 'IF': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const c = truthy(evalNode(args[0]!, row));
        if (typeof c === 'string') return err(c);
        if (c) return evalNode(args[1]!, row);
        return args[2] ? evalNode(args[2], row) : { k: 'num', v: 0, dec: 0 };
      }
      case 'AND':
      case 'OR':
      case 'NOT': {
        if (name === 'NOT' && args.length !== 1) return err('#VALUE!');
        const vals = args.map((a) => truthy(evalNode(a, row)));
        const e = vals.find((v) => typeof v === 'string');
        if (typeof e === 'string') return err(e);
        const b = name === 'AND' ? vals.every(Boolean) : name === 'OR' ? vals.some(Boolean) : !vals[0];
        return { k: 'num', v: b ? 1 : 0, dec: 0 };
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
        return aggregate(nums, values.reduce((a, b) => a + b, 0));
      case 'PRODUCT':
        return aggregate(nums, values.reduce((a, b) => a * b, 1));
      case 'AVERAGE':
      case 'AVG':
      case 'MEAN':
        if (!values.length) return err('#DIV/0!');
        return aggregate(nums, values.reduce((a, b) => a + b, 0) / values.length);
      case 'MIN':
        return values.length ? aggregate(nums, Math.min(...values)) : { k: 'num', v: 0, dec: 0 };
      case 'MAX':
        return values.length ? aggregate(nums, Math.max(...values)) : { k: 'num', v: 0, dec: 0 };
      case 'MEDIAN': {
        if (!values.length) return err('#NUM!');
        const s = [...values].sort((a, b) => a - b);
        const mid = Math.floor(s.length / 2);
        return aggregate(nums, s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2);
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
        return name.startsWith('STDEV') ? aggregate(nums, result) : num(result, 0);
      }
    }
    return err('#NAME?');
  };

  const evalNode = (n: Node, row: number): Val => {
    switch (n.t) {
      case 'num':
        return { k: 'num', v: n.v, dec: n.dec };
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
      case 'unary': {
        const x = toNum(evalNode(n.e, row));
        if (typeof x === 'string') return err(x);
        return n.op === '-' ? { ...x, v: -x.v } : x;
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
          return { k: 'str', v: valueText(l, dec) + valueText(r, dec) };
        }
        if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) {
          if (l.k === 'err') return l;
          if (r.k === 'err') return r;
          return { k: 'num', v: compare(l, r, n.op) ? 1 : 0, dec: 0 };
        }
        const a = toNum(l);
        if (typeof a === 'string') return err(a);
        const b = toNum(r);
        if (typeof b === 'string') return err(b);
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

  // 6. Write results back into the cells.
  const changedRows = new Set<number>();
  const sortedTargets = [...formulas.entries()]
    .map(([k, f]) => {
      const [r, c] = k.split(':').map(Number) as [number, number];
      return { r, c, f };
    })
    .sort((a, b) => a.r - b.r || a.c - b.c);
  for (const { r, c, f } of sortedTargets) {
    const v = cell(r, c);
    const row = rows[r]!;
    while (row.length <= c) row.push('');
    const old = row[c]!;
    const text = renderValue(v, old, f.fmt, dec, thousands);
    if (v.k === 'err') {
      diagnostics.push({
        line: table.start + r + 2,
        severity: 'error',
        message: `${colName(c)}${r + 1}: ${v.code}`,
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
      rows[r]![c] = open + '#ERROR!' + close;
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
  return { rows, changedRows, summaryRows, dec, hoisted, cellFormulas: cellFormulaInfo, diagnostics };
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

function valueText(v: Val, dec: DecimalSep): string {
  switch (v.k) {
    case 'num':
      return formatNumber(v.v, { prefix: '', suffix: '', thousands: '', decimals: null, percent: false, negSign: '-' }, dec);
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
  override: FormatOverride | null,
  dec: DecimalSep,
  defaultThousands = '',
): string {
  const { inner, open, close } = unwrap(oldText);
  let body: string;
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
