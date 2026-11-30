import {
  columnResolver,
  findCalcBlock,
  newDocContext,
  prepareTable,
  tableDecimal,
  tableLocale,
  type PreparedTable,
  type CalcBlock,
  type CalcOptions,
  type Diagnostic,
} from './calc.ts';
import { findChartDirectives, renderChart, type ChartTable } from './chart.ts';
import { findTables, renderTable } from './table.ts';
import { detectDecimal } from './number.ts';
import { unwrap } from './text.ts';

export type { Diagnostic } from './calc.ts';
export type { DecimalSep } from './number.ts';
export { parseNumber, formatNumber } from './number.ts';
export { splitRow } from './table.ts';
export { minimalEdit, type TextEdit } from './edit.ts';
export { CATEGORY_TITLES, FUNCTION_DOCS, FUNCTION_NAMES, type FunctionDoc } from './functions.ts';
export { cellSpans, gridFor, type ColumnLetters, type Grid, type RowLabel } from './grid.ts';
export { displayWidth } from './text.ts';
export { colName } from './formula.ts';
export {
  activeParameter,
  callAt,
  formulaContext,
  functionInfo,
  functionList,
  parseParameters,
  resolveLanguage,
  searchFunctions,
  suggestFunctions,
  SUPPORTED_LANGUAGES,
  type CallContext,
  type FormulaContext,
  type FunctionInfo,
  type Language,
  type Parameter,
} from './assist.ts';
export { TRANSLATIONS } from './functions.i18n.ts';

export interface Options extends CalcOptions {}

/** A formula-computed cell, located in the input document. */
export interface FormulaCell {
  /** 0-based line of the table row in the input. */
  line: number;
  /** 0-based column index within the row. */
  col: number;
  ref: string;
  formula: string;
  formulaLine: number;
}

/** A calc block or chart directive in the input, for editor code lenses. */
export interface Region {
  kind: 'calc' | 'chart';
  /** 0-based first line. */
  line: number;
}

/** A table in the input document. */
export interface TableInfo {
  /** 0-based line of the header row. */
  start: number;
  /** 0-based line after the last row. */
  end: number;
  /** Number of columns (from the delimiter row). */
  columns: number;
  /** The table has a `<!-- calc -->` block. */
  hasCalc: boolean;
  /** 0-based table rows (0 = header) that are summary rows. */
  summaryRows: number[];
  /** Name from the calc block's `name=` attribute. */
  name?: string;
}

export interface Result {
  output: string;
  changed: boolean;
  diagnostics: Diagnostic[];
  formulaCells: FormulaCell[];
  regions: Region[];
  tables: TableInfo[];
}

interface Edit {
  start: number;
  end: number;
  lines: string[];
}

/** Marks lines that belong to fenced code blocks (including the fence lines). */
function fenceMask(lines: string[]): boolean[] {
  const mask = new Array<boolean>(lines.length).fill(false);
  let open: { ch: string; len: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i]!);
    if (open) {
      mask[i] = true;
      if (m && m[1]![0] === open.ch && m[1]!.length >= open.len && m[2]!.trim() === '') open = null;
    } else if (m && !(m[1]![0] === '`' && m[2]!.includes('`'))) {
      mask[i] = true;
      open = { ch: m[1]![0]!, len: m[1]!.length };
    }
  }
  return mask;
}

/**
 * Reads document defaults from YAML front matter:
 *
 *     ---
 *     markdown-calc:
 *       decimal: ","
 *       thousands: space
 *     ---
 *
 * The flow form `markdown-calc: { decimal: ",", thousands: space }` works too.
 * Returns the defaults and the number of front matter lines.
 */
export function readFrontMatter(lines: string[]): { defaults: Record<string, string>; end: number } {
  const defaults: Record<string, string> = {};
  if (lines[0]?.trim() !== '---') return { defaults, end: 0 };
  let end = 1;
  while (end < lines.length && !/^(---|\.\.\.)\s*$/.test(lines[end]!)) end++;
  if (end >= lines.length) return { defaults, end: 0 };
  const unquote = (v: string) => v.trim().replace(/^(["'])(.*)\1$/, '$2');
  for (let i = 1; i < end; i++) {
    const m = /^markdown-calc\s*:\s*(.*)$/.exec(lines[i]!);
    if (!m) continue;
    const inline = m[1]!.trim();
    if (inline.startsWith('{')) {
      for (const kv of inline.matchAll(/([\w-]+)\s*:\s*("[^"]*"|'[^']*'|[^,}]+)/g)) {
        defaults[kv[1]!.toLowerCase()] = unquote(kv[2]!);
      }
    } else {
      for (let j = i + 1; j < end && /^\s+\S/.test(lines[j]!); j++) {
        const kv = /^\s+([\w-]+)\s*:\s*(.*?)\s*(#.*)?$/.exec(lines[j]!);
        if (kv) defaults[kv[1]!.toLowerCase()] = unquote(kv[2]!);
      }
    }
  }
  return { defaults, end: end + 1 };
}

function appendToBlock(block: CalcBlock, add: string[]): string[] {
  const lines = [...block.lines];
  const last = lines.length - 1;
  if (lines[last]!.trim() === '-->' && last > 0) {
    lines.splice(last, 0, ...add);
    return lines;
  }
  lines[last] = lines[last]!.replace(/\s*-->\s*$/, '');
  if (lines[last]!.trim() === '') lines.pop();
  return [...lines, ...add, '-->'];
}

/**
 * Recalculates every table that has a `<!-- calc -->` block (or `=formula` cells)
 * and regenerates every `<!-- chart -->` Mermaid block.
 */
export function processMarkdown(src: string, opts: Options = {}): Result {
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const lines = src.split(/\r?\n/);
  const inFence = fenceMask(lines);
  const front = readFrontMatter(lines);
  for (let i = 0; i < front.end; i++) inFence[i] = true;
  opts = { ...opts, defaults: { ...opts.defaults, ...front.defaults } };
  const tables = findTables(lines, inFence);
  const diagnostics: Diagnostic[] = [];
  const edits: Edit[] = [];
  const skip = [...inFence];

  const chartTables: { start: number; name?: string; data: ChartTable }[] = [];
  const formulaCells: FormulaCell[] = [];
  const regions: Region[] = [];
  const tableInfos: TableInfo[] = [];

  const documentDecimal = detectDecimal(tables.flatMap((t) => t.rows.slice(1).flat()).map((c) => unwrap(c).inner));
  if (documentDecimal) opts = { ...opts, documentDecimal };

  // Pass 1: tables, their calc blocks and names (so formulas can refer to any table).
  const doc = newDocContext();
  const entries = tables.map((table) => {
    for (let i = table.start; i < table.end; i++) skip[i] = true;
    const block = findCalcBlock(lines, table.end, inFence);
    if (block) for (let i = block.start; i < block.end; i++) skip[i] = true;
    const hasFormulaCells = table.rows.slice(1).some((r) => r.some((c) => /^(\*\*|__|\*|_)?=[^=]/.test(c.trim())));
    let name = block?.attrs.name;
    if (name !== undefined && block) {
      if (doc.headers.has(name)) {
        diagnostics.push({ line: block.start + 1, severity: 'error', message: `Duplicate table name '${name}'` });
        name = undefined;
      } else {
        doc.headers.set(name, columnResolver(table.rows[0]!));
      }
    }
    return { table, block, hasFormulaCells, name, prepared: undefined as PreparedTable | undefined };
  });

  // Pass 2: parse every table's formulas before computing anything.
  entries.forEach((e, i) => {
    if (!e.block && !e.hasFormulaCells) return;
    e.prepared = prepareTable(e.table, e.block, opts, doc, i);
    if (e.name) doc.tables.set(e.name, e.prepared);
  });

  // Pass 3: compute and write back, in document order.
  for (const { table, block, hasFormulaCells, prepared } of entries) {
    const info: TableInfo = {
      start: table.start,
      end: table.end,
      columns: table.align.length,
      hasCalc: !!block,
      summaryRows: [],
      ...(block?.attrs.name ? { name: block.attrs.name } : {}),
    };
    tableInfos.push(info);
    if (!prepared || (!block && !hasFormulaCells)) {
      chartTables.push({
        start: table.start,
        data: {
          rows: table.rows,
          summaryRows: new Set(),
          dec: tableDecimal(table, {}, opts),
          temporal: { loc: tableLocale({}, opts).loc, slashOrder: null },
        },
      });
      continue;
    }

    const res = prepared.finish();
    diagnostics.push(...res.diagnostics);
    info.summaryRows = [...res.summaryRows].sort((a, b) => a - b);
    if (block) regions.push({ kind: 'calc', line: block.start });
    for (const f of res.cellFormulas) {
      // Body row r is on line start + 1 + r (the delimiter row sits between header and body).
      if (f.row + 1 < table.end - table.start) {
        formulaCells.push({
          line: table.start + 1 + f.row,
          col: f.col,
          ref: f.ref,
          formula: f.formula,
          formulaLine: f.formulaLine,
        });
      }
    }
    chartTables.push({
      start: table.start,
      name: block?.attrs.name,
      data: { rows: res.rows, summaryRows: res.summaryRows, dec: res.dec, temporal: res.temporal },
    });

    const newTable = renderTable({ ...table, rows: res.rows }, res.changedRows);
    if (res.hoisted.length) {
      if (block) {
        edits.push({
          start: table.start,
          end: block.end,
          lines: [...newTable, ...lines.slice(table.end, block.start), ...appendToBlock(block, res.hoisted)],
        });
      } else {
        edits.push({
          start: table.start,
          end: table.end,
          lines: [...newTable, `${table.indent}<!-- calc`, ...res.hoisted, '-->'],
        });
      }
    } else if (res.changedRows.size) {
      edits.push({ start: table.start, end: table.end, lines: newTable });
    }
  }

  for (const d of findChartDirectives(lines, skip)) {
    regions.push({ kind: 'chart', line: d.line });
    const named = d.attrs.table;
    const target = named
      ? chartTables.find((t) => t.name === named)
      : [...chartTables].reverse().find((t) => t.start < d.line);
    if (named && !target) {
      diagnostics.push({ line: d.line + 1, severity: 'error', message: `chart: no table named '${named}'` });
      continue;
    }
    const { lines: chart, diagnostics: diag } = renderChart(d, target?.data);
    diagnostics.push(...diag);
    if (!chart.length) continue;
    if (d.block) {
      edits.push({ start: d.block.start, end: d.block.end, lines: chart });
    } else {
      edits.push({ start: d.line + 1, end: d.line + 1, lines: chart });
    }
  }

  edits.sort((a, b) => b.start - a.start);
  const out = [...lines];
  for (const e of edits) out.splice(e.start, e.end - e.start, ...e.lines);
  const output = out.join(eol);
  diagnostics.sort((a, b) => a.line - b.line);
  regions.sort((a, b) => a.line - b.line);
  return { output, changed: output !== src, diagnostics, formulaCells, regions, tables: tableInfos };
}
