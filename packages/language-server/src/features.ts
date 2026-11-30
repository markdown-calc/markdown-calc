/**
 * Language features computed from a document's text, independent of the LSP connection so that
 * they can be tested directly. Positions are LSP positions (0-based line, UTF-16 character).
 */
import {
  FUNCTION_DOCS,
  type DecimalSep,
  type Result,
  gridFor,
  minimalEdit,
  processMarkdown,
  splitRow,
} from 'markdown-calc';
import {
  type CodeLens,
  CompletionItemKind,
  type CompletionItem,
  type Diagnostic,
  DiagnosticSeverity,
  type Hover,
  type InlayHint,
  type Location,
  MarkupKind,
  type Position,
  type Range,
  type TextEdit,
} from 'vscode-languageserver';

export interface Settings {
  locale: string;
  today: string;
  decimal: DecimalSep;
  /** Inlay hints with row numbers and column letters on tables with a calc block. */
  grid: boolean;
}

export const DEFAULT_SETTINGS: Settings = { locale: '', today: '', decimal: '.', grid: true };

export const RECALCULATE_COMMAND = 'markdown-calc.recalculate';

export function analyze(text: string, settings: Settings): Result {
  return processMarkdown(text, {
    decimal: settings.decimal,
    ...(settings.locale ? { locale: settings.locale } : {}),
    ...(settings.today ? { today: settings.today } : {}),
  });
}

/** Converts between offsets and positions of one text. */
export class Lines {
  readonly text: string;
  readonly starts: number[];

  constructor(text: string) {
    this.text = text;
    this.starts = [0];
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') this.starts.push(i + 1);
  }

  position(offset: number): Position {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo, character: offset - this.starts[lo]! };
  }

  line(n: number): string {
    const start = this.starts[n] ?? this.text.length;
    const end = this.starts[n + 1] ?? this.text.length + 1;
    return this.text.slice(start, end - 1).replace(/\r$/, '');
  }

  lineRange(n: number): Range {
    return { start: { line: n, character: 0 }, end: { line: n, character: this.line(n).length } };
  }
}

export function diagnostics(result: Result, lines: Lines): Diagnostic[] {
  return result.diagnostics.map((d) => {
    const line = d.line - 1;
    const text = lines.line(line);
    const indent = text.length - text.trimStart().length;
    return {
      range: { start: { line, character: indent }, end: { line, character: text.length } },
      severity: d.severity === 'error' ? DiagnosticSeverity.Error : DiagnosticSeverity.Warning,
      source: 'markdown-calc',
      message: d.message,
    };
  });
}

/** The edit that recalculates the document (empty if it is up to date). */
export function recalculate(text: string, result: Result): TextEdit[] {
  const edit = minimalEdit(text, result.output);
  if (!edit) return [];
  const lines = new Lines(text);
  return [{ range: { start: lines.position(edit.start), end: lines.position(edit.end) }, newText: edit.text }];
}

/** Index of the table cell under `character` in a table row, or -1. */
function cellIndexAt(line: string, character: number): number {
  let index = line.trimStart().startsWith('|') ? -1 : 0;
  for (let i = 0; i < character && i < line.length; i++) {
    if (line[i] === '\\') i++;
    else if (line[i] === '|') index++;
  }
  return line[character] === '|' ? -1 : index;
}

export function hover(result: Result, lines: Lines, position: Position): Hover | null {
  const text = lines.line(position.line);
  const col = cellIndexAt(text, position.character);
  const cell = result.formulaCells.find((c) => c.line === position.line && c.col === col);
  if (!cell) return null;
  const uses = referencedTables(cell.formula)
    .map((name) => {
      const t = result.tables.find((x) => x.name === name);
      return t ? `\`${name}\` (line ${t.start + 1})` : `\`${name}\` (not found)`;
    })
    .join(', ');
  return {
    contents: {
      kind: MarkupKind.Markdown,
      value: `**markdown-calc** · cell \`${cell.ref}\`\n\n\`\`\`text\n${cell.formula}\n\`\`\`\nDefined on line ${cell.formulaLine + 1}.${uses ? `\n\nUses ${uses}.` : ''}`,
    },
  };
}

/** Names of other tables a formula refers to (`rates!B2`, `'Monthly hours'!C3`). */
export function referencedTables(formula: string): string[] {
  const names: string[] = [];
  const re = /(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\p{N}_-]*))!(?!=)/gu;
  for (const m of formula.replace(/"[^"]*"/g, '""').matchAll(re)) {
    const name = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]!;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

export function codeLenses(result: Result, lines: Lines, uri: string): CodeLens[] {
  return result.regions.map((r) => ({
    range: lines.lineRange(r.line),
    command: {
      title: result.changed ? 'Recalculate (out of date)' : 'Up to date',
      command: RECALCULATE_COMMAND,
      arguments: [uri],
    },
  }));
}

/** Row numbers before table rows and column letters on the blank line above the table. */
export function inlayHints(result: Result, lines: Lines, range: Range): InlayHint[] {
  const hints: InlayHint[] = [];
  const all = lines.text.split('\n').map((l) => l.replace(/\r$/, ''));
  for (const table of result.tables) {
    if (!table.hasCalc || table.end <= range.start.line || table.start > range.end.line + 1) continue;
    const grid = gridFor(table, all);
    for (const row of grid.rows) {
      hints.push({ position: { line: row.line, character: 0 }, label: row.text, paddingRight: false });
    }
    if (grid.columns.above) {
      hints.push({ position: { line: grid.columns.above.line, character: 0 }, label: grid.columns.above.text });
    }
  }
  return hints;
}

/** Is the position inside a calc block or a cell formula, where completion makes sense? */
function inFormula(lines: Lines, position: Position, result: Result): boolean {
  const before = lines.line(position.line).slice(0, position.character);
  if (/\|\s*(\*\*|__|\*|_)?=[^|]*$/.test(before)) return true;
  return result.regions.some((r) => {
    if (r.kind !== 'calc' || r.line > position.line) return false;
    for (let l = r.line; l <= position.line; l++) {
      if (l < position.line && lines.line(l).includes('-->')) return false;
    }
    return true;
  });
}

export function completion(result: Result, lines: Lines, position: Position): CompletionItem[] {
  if (!inFormula(lines, position, result)) return [];
  const items: CompletionItem[] = FUNCTION_DOCS.flatMap((doc) =>
    doc.names.map((name) => ({
      label: name,
      kind: CompletionItemKind.Function,
      detail: doc.syntax.replace(/`/g, ''),
      documentation: { kind: MarkupKind.Markdown, value: doc.summary },
      insertText: `${name}(`,
    })),
  );
  // Header names of the table that the calc block belongs to.
  const table = [...result.tables].reverse().find((t) => t.start < position.line);
  if (table) {
    for (const header of splitRow(lines.line(table.start))) {
      const name = header.replace(/[*_`]/g, '').trim();
      if (name) items.push({ label: `[${name}]`, kind: CompletionItemKind.Field, detail: 'column' });
    }
  }
  for (const t of result.tables) {
    if (t.name)
      items.push({ label: `${t.name}!`, kind: CompletionItemKind.Module, detail: `table on line ${t.start + 1}` });
  }
  return items;
}

/** Location of the table named under the cursor (`rates!B2`). */
export function definition(result: Result, lines: Lines, uri: string, position: Position): Location | null {
  const text = lines.line(position.line);
  const re = /(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\p{N}_-]*))!(?!=)/gu;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    if (position.character < start || position.character > start + m[0].length) continue;
    const name = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]!;
    const table = result.tables.find((t) => t.name === name);
    if (table) return { uri, range: lines.lineRange(table.start) };
  }
  return null;
}
