/**
 * Formula language: lexer and recursive-descent parser.
 *
 * Rows are numbered like a spreadsheet: row 1 is the header row, row 2 the first body row.
 * Internally rows and columns are 0-based (header = row 0, column A = 0).
 */

import { FUNCTION_NAMES } from './functions.ts';

export type Node =
  | { t: 'num'; v: number; dec: number; logical?: boolean }
  | { t: 'str'; v: string }
  | { t: 'cell'; col: number; row: number }
  | { t: 'col'; col: number }
  | { t: 'range'; c1: number; r1: number; c2: number; r2: number }
  | { t: 'colrange'; c1: number; c2: number }
  | { t: 'rowrange'; c1: number; c2: number }
  | { t: 'unary'; op: '-' | '+'; e: Node }
  | { t: 'pct'; e: Node }
  | { t: 'bin'; op: string; l: Node; r: Node }
  | { t: 'call'; name: string; args: Node[] }
  /** Reference into another table: `rates!B2`, `rates!B2:B5`, `rates![Rate]` (data rows), `rates!B:C`. */
  | { t: 'xref'; table: string; ref: Node };

/** Assignment target. Without rows it is a column formula (applies to data rows). */
export interface Target {
  c1: number;
  c2: number;
  r1?: number;
  r2?: number;
}

export type ColumnResolver = (name: string) => number | undefined;

/** Looks up another table of the document by name; returns its column resolver. */
export type TableResolver = (name: string) => ColumnResolver | undefined;

export class FormulaSyntaxError extends Error {}

/** Column index meaning "the column of the cell being calculated" (`@2`, `@:@`). */
export const THIS_COLUMN = -1;

export { DEPRECATED_FUNCTIONS } from './functions.ts';
/** Every function name the parser accepts (see functions.ts). */
export const FUNCTIONS = FUNCTION_NAMES;

export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function colName(i: number): string {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

type TokKind = 'num' | 'str' | 'id' | 'name' | 'table' | 'op' | 'eof';
interface Tok {
  k: TokKind;
  v: string;
  pos: number;
}

const OPS2 = ['<=', '>=', '<>', '!=', '=='];
const OPS1 = '+-*/^%(),;:<>=&@';

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const rest = src.slice(i);
    const num = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?/.exec(rest);
    if (num) {
      toks.push({ k: 'num', v: num[0], pos: i });
      i += num[0].length;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let v = '';
      for (;;) {
        if (j >= src.length) throw new FormulaSyntaxError('Unterminated string');
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            v += '"';
            j += 2;
            continue;
          }
          break;
        }
        v += src[j];
        j++;
      }
      toks.push({ k: 'str', v, pos: i });
      i = j + 1;
      continue;
    }
    if (ch === '[') {
      const j = src.indexOf(']', i);
      if (j < 0) throw new FormulaSyntaxError('Unterminated column name, missing ]');
      toks.push({ k: 'name', v: src.slice(i + 1, j).trim(), pos: i });
      i = j + 1;
      continue;
    }
    if (ch === "'") {
      // 'Quoted table name'!B2 ('' inside the name is a quote)
      let j = i + 1;
      let v = '';
      for (;;) {
        if (j >= src.length) throw new FormulaSyntaxError("Unterminated table name, missing '");
        if (src[j] === "'") {
          if (src[j + 1] === "'") {
            v += "'";
            j += 2;
            continue;
          }
          break;
        }
        v += src[j];
        j++;
      }
      if (src[j + 1] !== '!') throw new FormulaSyntaxError(`Expected ! after table name '${v}'`);
      toks.push({ k: 'table', v, pos: i });
      i = j + 2;
      continue;
    }
    // Absolute references from spreadsheets ($A$1, A$1, $A1, $A): the $ signs are ignored.
    // Namespaced function names: MARKDOWNCALC.NAME (markdown-calc's own), COM.MICROSOFT.NAME (ODF files).
    const dotted = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+(?=\s*\()/.exec(rest);
    if (dotted) {
      toks.push({ k: 'id', v: dotted[0], pos: i });
      i += dotted[0].length;
      continue;
    }
    const absolute = /^(?:\$([A-Za-z]{1,3})\$?(\d*)|([A-Za-z]{1,3})\$(\d+))(?![\p{L}\p{N}_(])/u.exec(rest);
    if (absolute) {
      toks.push({ k: 'id', v: (absolute[1] ?? absolute[3]!) + (absolute[2] ?? absolute[4] ?? ''), pos: i });
      i += absolute[0].length;
      continue;
    }
    const table = /^([\p{L}_][\p{L}\p{N}_-]*)!(?!=)/u.exec(rest);
    if (table) {
      toks.push({ k: 'table', v: table[1]!, pos: i });
      i += table[0].length;
      continue;
    }
    const id = /^[\p{L}_][\p{L}\p{N}_]*@?/u.exec(rest);
    if (id) {
      toks.push({ k: 'id', v: id[0], pos: i });
      i += id[0].length;
      continue;
    }
    const two = rest.slice(0, 2);
    if (OPS2.includes(two)) {
      toks.push({ k: 'op', v: two, pos: i });
      i += 2;
      continue;
    }
    if (OPS1.includes(ch)) {
      toks.push({ k: 'op', v: ch, pos: i });
      i++;
      continue;
    }
    throw new FormulaSyntaxError(`Unexpected character '${ch}'`);
  }
  toks.push({ k: 'eof', v: '', pos: src.length });
  return toks;
}

type RefNode = { t: 'cell'; col: number; row: number } | { t: 'col'; col: number; at?: boolean };

class Parser {
  toks: Tok[];
  i = 0;
  resolve: ColumnResolver;
  tables: TableResolver;

  constructor(src: string, resolve: ColumnResolver, tables: TableResolver = () => undefined) {
    this.toks = lex(src);
    this.resolve = resolve;
    this.tables = tables;
  }

  peek(): Tok {
    return this.toks[this.i]!;
  }

  next(): Tok {
    return this.toks[this.i++]!;
  }

  isOp(...vs: string[]): boolean {
    const t = this.peek();
    return t.k === 'op' && vs.includes(t.v);
  }

  expectOp(v: string): void {
    const t = this.next();
    if (t.k !== 'op' || t.v !== v) throw new FormulaSyntaxError(`Expected '${v}'${describe(t)}`);
  }

  expectEnd(): void {
    const t = this.peek();
    if (t.k === 'eof') return;
    const prev = this.toks[this.i - 1];
    const next = this.toks[this.i + 1];
    if (t.v === ',' && prev?.k === 'num' && next?.k === 'num') {
      throw new FormulaSyntaxError("Unexpected ',' (numbers in formulas use '.' as the decimal point)");
    }
    throw new FormulaSyntaxError(`Unexpected '${t.v}'`);
  }

  // Precedence, lowest first, as in OpenFormula and Excel:
  // comparison, &, + -, * /, ^ (left-associative), prefix + -, postfix %.
  // So -2^2 is 4, 2^3^2 is 64 and "a"&1+2 is "a3".
  expr(): Node {
    let l = this.concat();
    while (this.isOp('=', '==', '<>', '!=', '<', '>', '<=', '>=')) {
      let op = this.next().v;
      if (op === '==') op = '=';
      if (op === '!=') op = '<>';
      l = { t: 'bin', op, l, r: this.concat() };
    }
    return l;
  }

  concat(): Node {
    let l = this.add();
    while (this.isOp('&')) {
      this.next();
      l = { t: 'bin', op: '&', l, r: this.add() };
    }
    return l;
  }

  add(): Node {
    let l = this.mul();
    while (this.isOp('+', '-')) {
      const op = this.next().v;
      l = { t: 'bin', op, l, r: this.mul() };
    }
    return l;
  }

  mul(): Node {
    let l = this.pow();
    while (this.isOp('*', '/')) {
      const op = this.next().v;
      l = { t: 'bin', op, l, r: this.pow() };
    }
    return l;
  }

  pow(): Node {
    let l = this.unary();
    while (this.isOp('^')) {
      this.next();
      l = { t: 'bin', op: '^', l, r: this.unary() };
    }
    return l;
  }

  unary(): Node {
    if (this.isOp('-', '+')) {
      const op = this.next().v as '-' | '+';
      return { t: 'unary', op, e: this.unary() };
    }
    return this.postfix();
  }

  postfix(): Node {
    let e = this.primary();
    while (this.isOp('%')) {
      this.next();
      e = { t: 'pct', e };
    }
    return e;
  }

  primary(): Node {
    const t = this.peek();
    if (t.k === 'num') {
      this.next();
      const frac = /\.(\d+)/.exec(t.v);
      return { t: 'num', v: Number(t.v), dec: frac ? frac[1]!.length : 0 };
    }
    if (t.k === 'str') {
      this.next();
      return { t: 'str', v: t.v };
    }
    if (this.isOp('(')) {
      this.next();
      const e = this.expr();
      this.expectOp(')');
      return e;
    }
    if (
      t.k === 'id' &&
      /^(TRUE|FALSE)$/i.test(t.v) &&
      this.toks[this.i + 1]?.v === '(' &&
      this.toks[this.i + 2]?.v === ')'
    ) {
      // OpenFormula writes the logical constants as functions: TRUE(), FALSE().
      this.i += 3;
      return { t: 'num', v: t.v.toUpperCase() === 'TRUE' ? 1 : 0, dec: 0, logical: true };
    }
    if (t.k === 'id' && this.toks[this.i + 1]?.k === 'op' && this.toks[this.i + 1]?.v === '(') {
      const name = t.v.toUpperCase();
      // OpenDocument files store Excel-only functions as COM.MICROSOFT.NAME.
      const plain = name.startsWith('COM.MICROSOFT.') ? name.slice('COM.MICROSOFT.'.length) : name;
      if (!FUNCTIONS.has(plain)) throw new FormulaSyntaxError(`Unknown function ${t.v}()`);
      this.next();
      this.next();
      const args: Node[] = [];
      if (!this.isOp(')')) {
        args.push(this.expr());
        while (this.isOp(',', ';')) {
          this.next();
          args.push(this.expr());
        }
      }
      this.expectOp(')');
      return { t: 'call', name: plain, args };
    }
    if (t.k === 'id' && /^(TRUE|FALSE)$/i.test(t.v)) {
      this.next();
      return { t: 'num', v: t.v.toUpperCase() === 'TRUE' ? 1 : 0, dec: 0, logical: true };
    }
    if (t.k === 'table') {
      this.next();
      const resolver = this.tables(t.v);
      if (!resolver)
        throw new FormulaSyntaxError(
          `Unknown table '${t.v}' (name a table with <!-- calc name=${/^[\w-]+$/.test(t.v) ? t.v : 'x'} -->)`,
        );
      if (this.isOp('@')) throw new FormulaSyntaxError(`'@' cannot be used with another table (${t.v}!)`);
      const own = this.resolve;
      this.resolve = resolver;
      let ref: Node;
      try {
        ref = this.rangeOrRef();
      } finally {
        this.resolve = own;
      }
      if ((ref.t === 'col' && (ref as RefNode & { at?: boolean }).at) || ref.t === 'rowrange') {
        throw new FormulaSyntaxError(`'@' cannot be used with another table (${t.v}!)`);
      }
      // A bare column of another table means its data rows.
      if (ref.t === 'col') ref = { t: 'colrange', c1: ref.col, c2: ref.col };
      return { t: 'xref', table: t.v, ref };
    }
    if (t.k === 'id' || t.k === 'name' || this.isOp('@')) {
      const n = this.rangeOrRef();
      return n.t === 'col' ? { t: 'col', col: n.col } : n;
    }
    throw new FormulaSyntaxError(t.k === 'eof' ? 'Unexpected end of formula' : `Unexpected '${t.v}'`);
  }

  ref(): RefNode {
    if (this.isOp('@')) {
      // `@2`: row 2 of the column being calculated; `@` alone (in `@:@`): that column.
      this.next();
      const n = this.peek();
      if (n.k === 'num' && /^\d+$/.test(n.v)) {
        this.next();
        const row = Number(n.v) - 1;
        if (row < 0) throw new FormulaSyntaxError(`Invalid row in @${n.v} (rows start at 1)`);
        return { t: 'cell', col: THIS_COLUMN, row };
      }
      return { t: 'col', col: THIS_COLUMN };
    }
    const t = this.next();
    if (t.k === 'name') {
      const at = t.v.startsWith('@');
      const name = at ? t.v.slice(1).trim() : t.v;
      const col = this.resolve(name);
      if (col === undefined) throw new FormulaSyntaxError(`Unknown column [${name}]`);
      return at ? { t: 'col', col, at } : { t: 'col', col };
    }
    if (t.k === 'id') {
      const m = /^([A-Za-z]{1,3})(\d+|@)?$/.exec(t.v);
      if (!m) throw new FormulaSyntaxError(`Unknown name '${t.v}'`);
      const col = colIndex(m[1]!);
      if (m[2] === undefined) return { t: 'col', col };
      if (m[2] === '@') return { t: 'col', col, at: true };
      const row = Number(m[2]) - 1;
      if (row < 0) throw new FormulaSyntaxError(`Invalid row in ${t.v} (rows start at 1)`);
      return { t: 'cell', col, row };
    }
    throw new FormulaSyntaxError(`Expected a cell reference${describe(t)}`);
  }

  rangeOrRef(): Node {
    const a = this.ref();
    if (!this.isOp(':')) {
      if (a.t === 'col' && a.col === THIS_COLUMN)
        throw new FormulaSyntaxError("'@' must be followed by a row (@2) or be part of @:@");
      return a;
    }
    this.next();
    const b = this.ref();
    if ((a.col === THIS_COLUMN) !== (b.col === THIS_COLUMN)) {
      throw new FormulaSyntaxError('Cannot mix this-column (@) and fixed columns in one range');
    }
    if (a.t === 'cell' && b.t === 'cell') {
      return {
        t: 'range',
        c1: Math.min(a.col, b.col),
        c2: Math.max(a.col, b.col),
        r1: Math.min(a.row, b.row),
        r2: Math.max(a.row, b.row),
      };
    }
    if (a.t === 'col' && b.t === 'col' && !!a.at === !!b.at) {
      return { t: a.at ? 'rowrange' : 'colrange', c1: Math.min(a.col, b.col), c2: Math.max(a.col, b.col) };
    }
    throw new FormulaSyntaxError('A range must be cell:cell (B2:B5), column:column (B:B) or this-row cells (B@:E@)');
  }
}

function describe(t: Tok): string {
  return t.k === 'eof' ? ' at end of formula' : `, got '${t.v}'`;
}

export function parseExpression(src: string, resolve: ColumnResolver, tables?: TableResolver): Node {
  const p = new Parser(src, resolve, tables);
  const e = p.expr();
  p.expectEnd();
  return e;
}

export function parseTarget(src: string, resolve: ColumnResolver): Target {
  const p = new Parser(src, resolve);
  const n = p.rangeOrRef();
  p.expectEnd();
  let target: Target;
  switch (n.t) {
    case 'col':
      target = { c1: n.col, c2: n.col };
      break;
    case 'rowrange':
    case 'colrange':
      target = { c1: n.c1, c2: n.c2 };
      break;
    case 'cell':
      target = { c1: n.col, c2: n.col, r1: n.row, r2: n.row };
      break;
    case 'range':
      target = { c1: n.c1, c2: n.c2, r1: n.r1, r2: n.r2 };
      break;
    default:
      throw new FormulaSyntaxError('Invalid assignment target');
  }
  if (target.r1 === 0) throw new FormulaSyntaxError('Cannot assign to the header row (row 1)');
  if (target.c1 === THIS_COLUMN) throw new FormulaSyntaxError("'@' cannot be used in an assignment target");
  return target;
}

/** True if the expression aggregates down a column (spans several rows): used to detect summary rows. */
export function hasRange(n: Node): boolean {
  switch (n.t) {
    case 'range':
      return n.r1 !== n.r2;
    case 'colrange':
      return true;
    case 'unary':
    case 'pct':
      return hasRange(n.e);
    case 'bin':
      return hasRange(n.l) || hasRange(n.r);
    case 'call':
      return n.args.some(hasRange);
    default:
      return false;
  }
}
