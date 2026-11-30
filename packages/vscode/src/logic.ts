/**
 * Editor-independent helpers for the extension. Nothing here imports `vscode`,
 * so it can be unit-tested with plain Node.
 */
import type { FormulaCell } from 'markdown-calc';

export { minimalEdit, type TextEdit } from 'markdown-calc';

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
export function formulaAt(
  cells: FormulaCell[],
  line: number,
  lineText: string,
  character: number,
): FormulaCell | undefined {
  const col = cellIndexAt(lineText, character);
  if (col < 0) return undefined;
  return cells.find((c) => c.line === line && c.col === col);
}

export { cellSpans, gridFor, type ColumnLetters, type Grid, type RowLabel } from 'markdown-calc';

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
