/** Obsidian-independent parts of the plugin, testable without Obsidian. */
import {
  cellSpans,
  colName,
  gridFor,
  minimalEdit,
  processMarkdown,
  type DecimalSep,
  type Result,
  type TextEdit,
} from 'markdown-calc';

export interface MarkdownCalcSettings {
  /** "pause": recalculate after a pause in typing; "command": only on the command. */
  recalculate: 'pause' | 'command';
  /** Pause in milliseconds before an automatic recalculation. */
  delay: number;
  locale: string;
  today: string;
  decimal: DecimalSep;
  /** Show row numbers and column letters on tables with a calc block (reading view, source mode). */
  grid: boolean;
}

export const DEFAULT_SETTINGS: MarkdownCalcSettings = {
  recalculate: 'pause',
  delay: 1500,
  locale: '',
  today: '',
  decimal: '.',
  grid: true,
};

export function analyze(text: string, settings: MarkdownCalcSettings): Result {
  return processMarkdown(text, {
    decimal: settings.decimal,
    ...(settings.locale.trim() ? { locale: settings.locale.trim() } : {}),
    ...(settings.today.trim() ? { today: settings.today.trim() } : {}),
  });
}

/** The edit that recalculates a note, or null if it is up to date. */
export function recalculation(text: string, settings: MarkdownCalcSettings): { edit: TextEdit | null; result: Result } {
  const result = analyze(text, settings);
  return { edit: minimalEdit(text, result.output), result };
}

/**
 * Automatic recalculation waits while the cursor is on a line where the user is still writing a
 * formula: inside a calc block, or in a table cell that starts with "=".
 */
export function isEditingFormula(text: string, line: number): boolean {
  const lines = text.split('\n');
  const current = lines[line] ?? '';
  if (/\|\s*(\*\*|__|\*|_)?=/.test(current)) return true;
  // Inside a <!-- calc ... --> block?
  for (let i = line; i >= 0; i--) {
    const l = lines[i] ?? '';
    if (i < line && l.includes('-->')) return false;
    if (/<!--\s*calc\b/i.test(l)) return !(l.includes('-->') && i < line);
  }
  return false;
}

export function summary(result: Result): string {
  const errors = result.diagnostics.filter((d) => d.severity === 'error').length;
  if (errors) return `markdown-calc: ${errors} error${errors > 1 ? 's' : ''}`;
  return result.changed ? 'markdown-calc: out of date' : 'markdown-calc: up to date';
}

/** Grid labels for a rendered table: column letters, and the spreadsheet row number of each row. */
export interface TableGrid {
  columns: string[];
  /** Row numbers of the header row and the body rows, in order (1, 2, 3, ...). */
  rows: number[];
  summaryRows: Set<number>;
}

/** The grid for the table that starts at `line` (0-based), or null if it has no calc block. */
export function tableGridAt(result: Result, line: number): TableGrid | null {
  const table = result.tables.find((t) => t.start === line);
  if (!table?.hasCalc) return null;
  const columns = Array.from({ length: table.columns }, (_, i) => colName(i));
  const rows = Array.from({ length: table.end - table.start - 1 }, (_, i) => i + 1);
  return { columns, rows, summaryRows: new Set(table.summaryRows.map((r) => r + 1)) };
}

/** A grid label in the editor's source text: a row number or a column letter. */
export interface SourceLabel {
  /** 0-based line and character where the label is inserted. */
  line: number;
  character: number;
  text: string;
  kind: 'row' | 'column';
  summary: boolean;
}

/**
 * Grid labels for the source view: a row number at the start of every table line and a column
 * letter at the start of every header cell. Letters sit inside the cells, so they stay aligned
 * with proportional fonts too.
 */
export function sourceGrid(result: Result, text: string): SourceLabel[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  const labels: SourceLabel[] = [];
  for (const table of result.tables) {
    if (!table.hasCalc) continue;
    for (const row of gridFor(table, lines).rows) {
      labels.push({ line: row.line, character: 0, text: row.text, kind: 'row', summary: row.summary });
    }
    cellSpans(lines[table.start] ?? '')
      .slice(0, table.columns)
      .forEach((span, i) => {
        labels.push({ line: table.start, character: span.start, text: colName(i), kind: 'column', summary: false });
      });
  }
  return labels.sort((a, b) => a.line - b.line || a.character - b.character || (a.kind === 'row' ? -1 : 1));
}
