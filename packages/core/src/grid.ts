/**
 * Formula grid: spreadsheet row numbers and column letters for a table, for editors that show
 * them next to the source (VS Code decorations, language server inlay hints).
 */
import { colName } from './formula.ts';
import { displayWidth } from './text.ts';
import type { TableInfo } from './index.ts';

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
