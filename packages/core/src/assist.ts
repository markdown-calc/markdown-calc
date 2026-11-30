/**
 * Formula assistance for editors: where the cursor is in a formula, which functions to suggest
 * and in what order, the parameters of a function and the argument the cursor is in. Editor
 * integrations (VS Code, the language server, Obsidian) build completion, inline suggestions,
 * signature help and function search on these; nothing here depends on an editor.
 */
import { CATEGORY_TITLES, FUNCTION_DOCS, type FunctionCategory, type FunctionDoc } from './functions.ts';
import { categoryTitle, functionSummary, type Language, resolveLanguage } from './functions.i18n.ts';
import { splitRow } from './table.ts';

export interface Parameter {
  /** Name as shown in the signature, without brackets: `range`, `criterion`. */
  name: string;
  optional: boolean;
  /** True for the `...` placeholder of a variable number of arguments. */
  rest: boolean;
}

export interface FunctionInfo {
  name: string;
  /** Signature of this function, e.g. `SUMIF(range, criterion, [sum_range])`. */
  signature: string;
  parameters: Parameter[];
  /** Summary in the requested language (English if there is no translation). */
  summary: string;
  category: FunctionCategory;
  categoryTitle: string;
  /** False for functions that OpenFormula does not define (XLOOKUP). */
  openFormula: boolean;
  /** Position in the suggestion order: commonly used functions first. */
  rank: number;
}

/** Commonly used functions, suggested first. The others follow in registry order. */
const POPULAR = [
  'SUM',
  'IF',
  'AVERAGE',
  'COUNT',
  'ROUND',
  'MIN',
  'MAX',
  'IFERROR',
  'SUMIF',
  'COUNTIF',
  'XLOOKUP',
  'TODAY',
  'DATE',
  'AND',
  'OR',
  'COUNTA',
  'SUMIFS',
  'COUNTIFS',
  'VLOOKUP',
  'TEXT',
];

/** Signature of `name` taken from the registry row's syntax (`MIN(...)`, `MAX(...)`). */
function signatureFor(doc: FunctionDoc, name: string): string {
  for (const m of doc.syntax.matchAll(/`([A-Z][A-Z0-9.]*)\(([^`]*)\)`/g)) {
    if (m[1] === name) return `${name}(${m[2]})`;
  }
  return `${name}()`;
}

/** Parameters of a signature such as `SUMIF(range, criterion, [sum_range])`. */
export function parseParameters(signature: string): Parameter[] {
  const inner = signature.slice(signature.indexOf('(') + 1, signature.lastIndexOf(')')).trim();
  if (!inner) return [];
  return inner.split(',').map((raw) => {
    const p = raw.trim();
    if (p === '...') return { name: '...', optional: true, rest: true };
    const optional = p.startsWith('[') && p.endsWith(']');
    return { name: optional ? p.slice(1, -1) : p, optional, rest: false };
  });
}

const cache = new Map<Language, FunctionInfo[]>();

/** All functions with their documentation in `language` (a BCP 47 tag such as `fi-FI`). */
export function functionList(language = 'en'): FunctionInfo[] {
  const lang = resolveLanguage(language);
  const hit = cache.get(lang);
  if (hit) return hit;
  const list: FunctionInfo[] = [];
  let order = 0;
  for (const doc of FUNCTION_DOCS) {
    for (const name of doc.names) {
      const signature = signatureFor(doc, name);
      const popular = POPULAR.indexOf(name);
      list.push({
        name,
        signature,
        parameters: parseParameters(signature),
        summary: functionSummary(doc, lang),
        category: doc.category,
        categoryTitle: categoryTitle(doc.category, lang) ?? CATEGORY_TITLES[doc.category],
        openFormula: doc.openFormula !== false,
        rank: popular >= 0 ? popular : POPULAR.length + order,
      });
      order++;
    }
  }
  cache.set(lang, list);
  return list;
}

/** The function called `name` (case-insensitive), if it exists. */
export function functionInfo(name: string, language = 'en'): FunctionInfo | undefined {
  const upper = name.toUpperCase();
  return functionList(language).find((f) => f.name === upper);
}

/**
 * Functions for a typed prefix, best first: names starting with the prefix (popular ones
 * first), then names containing it (`LOOK` finds XLOOKUP and VLOOKUP). An empty prefix lists
 * every function.
 */
export function suggestFunctions(prefix: string, language = 'en'): FunctionInfo[] {
  const p = prefix.toUpperCase();
  const all = functionList(language);
  const starts = all.filter((f) => f.name.startsWith(p)).sort((a, b) => a.rank - b.rank);
  if (!p) return starts;
  const contains = all.filter((f) => !f.name.startsWith(p) && f.name.includes(p)).sort((a, b) => a.rank - b.rank);
  return [...starts, ...contains];
}

/**
 * Functions matching a search: every word must occur in the name, the signature, the category
 * or the summary (in the given language and in English, so English terms always work).
 */
export function searchFunctions(query: string, language = 'en'): FunctionInfo[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const english = new Map(functionList('en').map((f) => [f.name, f]));
  const scored = functionList(language).flatMap((f) => {
    const en = english.get(f.name)!;
    const hay = [f.name, f.signature, f.categoryTitle, f.summary, en.categoryTitle, en.summary].join(' ').toLowerCase();
    if (!words.every((w) => hay.includes(w))) return [];
    const name = f.name.toLowerCase();
    const score = words.some((w) => name.startsWith(w)) ? 0 : words.some((w) => name.includes(w)) ? 1 : 2;
    return [{ f, score }];
  });
  return scored.sort((a, b) => a.score - b.score || a.f.rank - b.f.rank).map((s) => s.f);
}

// ---------------------------------------------------------------------------
// Where the cursor is

export interface FormulaContext {
  /** `function`: a name may be typed here; `column`: inside `[...]` of a column name. */
  kind: 'function' | 'column';
  /** The word typed so far (letters of a function name, or the text after `[`). */
  prefix: string;
  /** Offset in the document where the prefix starts (the replace range is prefix start … cursor). */
  prefixStart: number;
  /** The expression from its start up to the cursor, for signature help. */
  expression: string;
  /** Header names of the table the formula belongs to (Markdown emphasis removed). */
  headers: string[];
}

const CALC_START = /^\s{0,3}<!--\s*calc\b/i;

/** Lines of the table that ends right before line `end` (one blank line allowed), as [start, end). */
function tableAbove(lines: string[], end: number): [number, number] | null {
  let e = end;
  if (e > 0 && lines[e - 1]!.trim() === '') e--;
  let s = e;
  while (s > 0 && lines[s - 1]!.includes('|')) s--;
  return s < e ? [s, e] : null;
}

function headersOf(lines: string[], start: number): string[] {
  return splitRow(lines[start] ?? '')
    .map((h) => h.replace(/[*_`]/g, '').trim())
    .filter(Boolean);
}

/** Scans an expression prefix: is the end inside a string or a `[name]`, and where does that start? */
function scan(expr: string): { inString: boolean; nameStart: number } {
  let inString = false;
  let nameStart = -1;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (inString) {
      if (ch === '"') inString = false;
    } else if (nameStart >= 0) {
      if (ch === ']') nameStart = -1;
    } else if (ch === '"') inString = true;
    else if (ch === '[') nameStart = i + 1;
  }
  return { inString, nameStart };
}

/** Offset of the assignment `=` in a statement (not <=, >=, ==, !=, <>), or -1. */
function assignmentIndex(stmt: string): number {
  let inString = false;
  let inName = false;
  for (let i = 0; i < stmt.length; i++) {
    const ch = stmt[i];
    if (inString) {
      if (ch === '"') inString = false;
    } else if (inName) {
      if (ch === ']') inName = false;
    } else if (ch === '"') inString = true;
    else if (ch === '[') inName = true;
    else if (ch === '=') {
      const prev = stmt[i - 1] ?? '';
      const next = stmt[i + 1] ?? '';
      if (!'<>!='.includes(prev) && next !== '=') return i;
    }
  }
  return -1;
}

/** Start of the current statement in a calc block body: after the last newline or top-level `;`. */
function statementStart(body: string): number {
  let start = 0;
  let depth = 0;
  let inString = false;
  let inName = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (ch === '"') inString = false;
      continue;
    }
    if (inName) {
      if (ch === ']') inName = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '[') inName = true;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === '\n' || (ch === ';' && depth <= 0)) {
      start = i + 1;
      if (ch === '\n') depth = 0;
    }
  }
  return start;
}

/**
 * The formula context at `offset` in a Markdown document, or null when the cursor is not where
 * a formula expression is written: the right-hand side of a statement in a `<!-- calc -->`
 * block (not its target, attributes or `:: format`), or a table cell that starts with `=`.
 */
export function formulaContext(text: string, offset: number): FormulaContext | null {
  const before = text.slice(0, offset);
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  const line = before.split('\n').length - 1;
  const lineStart = before.lastIndexOf('\n') + 1;
  const column = offset - lineStart;
  const current = lines[line] ?? '';

  let expression: string | null = null;
  let expressionStart = 0;
  let headers: string[] = [];

  // 1. Inside a calc block?
  for (let k = line; k >= 0; k--) {
    const l = lines[k]!;
    const end = k === line ? column : l.length;
    if (k < line && l.includes('-->')) break;
    if (k === line && l.slice(0, end).includes('-->')) break;
    if (!CALC_START.test(l)) continue;
    const blockStart = lineStart - sumLengths(lines, k, line) + l.indexOf('<!--') + 4;
    let body = before.slice(blockStart).replace(/^\s*calc/i, '');
    if (body.startsWith(':')) {
      body = body.slice(1);
    } else {
      const nl = body.indexOf('\n');
      if (nl < 0) return null; // on the attribute line
      body = body.slice(nl + 1);
    }
    const stmtFrom = statementStart(body);
    const stmt = body.slice(stmtFrom);
    const eq = assignmentIndex(stmt);
    if (eq < 0) return null; // target side
    const rhs = stmt.slice(eq + 1);
    if (rhs.includes('::') && !scan(rhs.slice(0, rhs.indexOf('::'))).inString) return null; // format
    expression = rhs;
    expressionStart = before.length - rhs.length;
    const table = tableAbove(lines, k);
    if (table) headers = headersOf(lines, table[0]);
    break;
  }

  // 2. A table cell that starts with `=`?
  if (expression === null && current.includes('|')) {
    const left = current.slice(0, column);
    let pipe = -1;
    for (let i = 0; i < left.length; i++) {
      if (left[i] === '\\' && left[i + 1] === '|') i++;
      else if (left[i] === '|') pipe = i;
    }
    const cell = left.slice(pipe + 1);
    const m = /^\s*(?:\*\*|__|\*|_)?=/.exec(cell);
    if (!m) return null;
    expression = cell.slice(m[0].length);
    expressionStart = offset - expression.length;
    let s = line;
    while (s > 0 && lines[s - 1]!.includes('|')) s--;
    headers = headersOf(lines, s);
  }
  if (expression === null) return null;

  const { inString, nameStart } = scan(expression);
  if (inString) return null;
  if (nameStart >= 0) {
    return {
      kind: 'column',
      prefix: expression.slice(nameStart),
      prefixStart: expressionStart + nameStart,
      expression,
      headers,
    };
  }
  const word = /[A-Za-z_][A-Za-z0-9_.]*$/.exec(expression);
  const prefix = word ? word[0] : '';
  const charBefore = expression[expression.length - prefix.length - 1] ?? '';
  if (charBefore === '!' || /[0-9]/.test(prefix.slice(-1))) {
    // `rates!B2` or a cell reference such as `B2`: not a function name.
    return null;
  }
  return { kind: 'function', prefix, prefixStart: offset - prefix.length, expression, headers };
}

/** Total length of lines k … line-1 including their newlines, i.e. offset of line `line` from line `k`. */
function sumLengths(lines: string[], k: number, line: number): number {
  let n = 0;
  for (let i = k; i < line; i++) n += lines[i]!.length + 1;
  return n;
}

// ---------------------------------------------------------------------------
// Signature help

export interface CallContext {
  name: string;
  /** 0-based index of the argument the cursor is in. */
  argument: number;
}

/** The innermost function call that an expression prefix ends inside of, e.g. `IF(A2 > 3, ` → IF, 1. */
export function callAt(expression: string): CallContext | null {
  let depth = 0;
  let argument = 0;
  let inString = false;
  // Walk backwards; quotes are counted from the start, so find string spans first.
  const inStr: boolean[] = [];
  let inName = false;
  for (let i = 0; i < expression.length; i++) {
    const ch = expression[i];
    if (inString) {
      inStr[i] = true;
      if (ch === '"') inString = false;
      continue;
    }
    if (inName) {
      inStr[i] = true;
      if (ch === ']') inName = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      inStr[i] = true;
    } else if (ch === '[') {
      inName = true;
      inStr[i] = true;
    }
  }
  for (let i = expression.length - 1; i >= 0; i--) {
    if (inStr[i]) continue;
    const ch = expression[i];
    if (ch === ')') depth++;
    else if (ch === '(') {
      if (depth === 0) {
        const name = /([A-Za-z_][A-Za-z0-9_.]*)\s*$/.exec(expression.slice(0, i));
        if (!name) return null;
        const bare = name[1]!.toUpperCase().replace(/^(COM\.MICROSOFT|MARKDOWNCALC)\./, '');
        return { name: bare, argument };
      }
      depth--;
    } else if ((ch === ',' || ch === ';') && depth === 0) argument++;
  }
  return null;
}

/** Index of the parameter to highlight for argument `argument` (the `...` placeholder repeats). */
export function activeParameter(parameters: Parameter[], argument: number): number {
  if (argument < parameters.length) return argument;
  const rest = parameters.findIndex((p) => p.rest);
  return rest >= 0 ? rest : parameters.length - 1;
}

export { resolveLanguage, type Language, SUPPORTED_LANGUAGES } from './functions.i18n.ts';
