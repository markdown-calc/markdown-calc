/**
 * Editor-independent helpers for the extension. Nothing here imports `vscode`,
 * so it can be unit-tested with plain Node.
 */
import { colName, displayWidth, type FormulaCell, type TableInfo } from 'mdcalc';

export interface TextEdit {
  /** Offset in the old text where the replaced span starts. */
  start: number;
  /** Offset in the old text where the replaced span ends (exclusive). */
  end: number;
  text: string;
}

/**
 * The smallest single replacement that turns `oldText` into `newText`
 * (common prefix and suffix are kept), so cursors, folding and undo stay sensible.
 * Returns null when the texts are equal.
 */
export function minimalEdit(oldText: string, newText: string): TextEdit | null {
  if (oldText === newText) return null;
  let start = 0;
  const max = Math.min(oldText.length, newText.length);
  while (start < max && oldText.charCodeAt(start) === newText.charCodeAt(start)) start++;
  // Do not split a surrogate pair or a CRLF.
  if (start > 0 && isHighSurrogate(oldText.charCodeAt(start - 1))) start--;
  if (start > 0 && oldText[start - 1] === '\r') start--;
  let endOld = oldText.length;
  let endNew = newText.length;
  while (endOld > start && endNew > start && oldText.charCodeAt(endOld - 1) === newText.charCodeAt(endNew - 1)) {
    endOld--;
    endNew--;
  }
  if (endOld < oldText.length && isLowSurrogate(oldText.charCodeAt(endOld))) {
    endOld++;
    endNew++;
  }
  if (endOld < oldText.length && oldText[endOld] === '\n' && oldText[endOld - 1] === '\r') {
    endOld++;
    endNew++;
  }
  return { start, end: endOld, text: newText.slice(start, endNew) };
}

function isHighSurrogate(c: number): boolean {
  return c >= 0xd800 && c <= 0xdbff;
}

function isLowSurrogate(c: number): boolean {
  return c >= 0xdc00 && c <= 0xdfff;
}

/**
 * Index of the table cell under `character` in a table row line, or -1 when the
 * position is on a pipe or outside the cells. Handles optional outer pipes and `\|`.
 */
export function cellIndexAt(line: string, character: number): number {
  const pipes: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && line[i + 1] === '|') {
      i++;
      continue;
    }
    if (line[i] === '|') pipes.push(i);
  }
  const trimmed = line.trim();
  const leading = trimmed.startsWith('|');
  const firstNonSpace = line.length - line.trimStart().length;
  const lastNonSpace = line.trimEnd().length - 1;
  if (pipes.includes(character) || character < firstNonSpace || character > lastNonSpace + 1) return -1;
  let idx = pipes.filter((p) => p < character).length;
  if (leading) idx--;
  return idx < 0 ? -1 : idx;
}

/** The formula behind the cell at a document position, if any. */
export function formulaAt(cells: FormulaCell[], line: number, lineText: string, character: number): FormulaCell | undefined {
  const col = cellIndexAt(lineText, character);
  if (col < 0) return undefined;
  return cells.find((c) => c.line === line && c.col === col);
}

// ---------------------------------------------------------------------------
// Formula grid: column letters above a table and row numbers on its left.

const NBSP = '\u00a0';

/** Character ranges of the cells in a table row (the text between pipes). */
export function cellSpans(line: string): { start: number; end: number }[] {
  const pipes: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && line[i + 1] === '|') {
      i++;
      continue;
    }
    if (line[i] === '|') pipes.push(i);
  }
  const first = line.length - line.trimStart().length;
  const last = line.trimEnd().length;
  const bounds = [...pipes];
  if (!line.trimStart().startsWith('|')) bounds.unshift(first - 1);
  if (!line.trimEnd().endsWith('|') || line.trimEnd().endsWith('\\|')) bounds.push(last);
  const spans: { start: number; end: number }[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) spans.push({ start: bounds[i]! + 1, end: bounds[i + 1]! });
  return spans;
}

export interface RowLabel {
  line: number;
  text: string;
  summary: boolean;
}

export interface ColumnLetters {
  /** Letters drawn on the blank line above the table. */
  above?: { line: number; text: string };
  /** Fallback when there is no blank line above: letters drawn over the delimiter row. */
  delimiter?: { line: number; character: number; letter: string }[];
}

export interface Grid {
  rows: RowLabel[];
  columns: ColumnLetters;
}

/**
 * Computes the formula grid for a table: spreadsheet row numbers for every table line
 * (the delimiter row gets an empty label so that all lines shift equally) and the column
 * letters centred over each column of the header row.
 */
export function gridFor(table: TableInfo, lines: string[]): Grid {
  const rowCount = table.end - table.start - 1; // header + body rows
  const width = String(rowCount).length;
  const label = (s: string) => s.padStart(width, NBSP) + NBSP;
  const summary = new Set(table.summaryRows);
  const rows: RowLabel[] = [];
  for (let line = table.start; line < table.end; line++) {
    const offset = line - table.start;
    if (offset === 1) {
      rows.push({ line, text: label(''), summary: false });
      continue;
    }
    const row = offset === 0 ? 1 : offset; // body line k (k >= 2) is spreadsheet row k
    rows.push({ line, text: label(String(row)), summary: summary.has(row - 1) });
  }

  const header = lines[table.start] ?? '';
  const spans = cellSpans(header).slice(0, table.columns);
  const visual = (i: number) => displayWidth(header.slice(0, i));
  const columns: ColumnLetters = {};
  const above = table.start - 1;
  if (above >= 0 && (lines[above] ?? '').trim() === '') {
    let text = label('');
    let col = 0;
    spans.forEach((sp, i) => {
      const letter = colName(i);
      const start = visual(sp.start);
      const end = visual(sp.end);
      const pos = start + Math.max(0, Math.floor((end - start - letter.length) / 2));
      if (pos < col) return;
      text += NBSP.repeat(pos - col) + letter;
      col = pos + letter.length;
    });
    columns.above = { line: above, text };
  } else {
    const delimLine = table.start + 1;
    const delim = lines[delimLine] ?? '';
    columns.delimiter = cellSpans(delim)
      .slice(0, table.columns)
      .flatMap((sp, i) => {
        const letter = colName(i);
        const cell = delim.slice(sp.start, sp.end);
        // Overlay the letter on dashes only, centred in the cell.
        const dashes = [...cell.matchAll(/-+/g)].sort((a, b) => b[0].length - a[0].length)[0];
        if (!dashes || dashes[0].length < letter.length) return [];
        const offset = dashes.index! + Math.floor((dashes[0].length - letter.length) / 2);
        return [{ line: delimLine, character: sp.start + offset, letter }];
      });
  }
  return { rows, columns };
}

/** Names of other tables a formula refers to (`rates!B2`, `'Monthly hours'!C3`), in order of appearance. */
export function referencedTables(formula: string): string[] {
  const names: string[] = [];
  const re = /(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\p{N}_-]*))!(?!=)/gu;
  for (const m of formula.replace(/"[^"]*"/g, '""').matchAll(re)) {
    const name = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]!;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}
