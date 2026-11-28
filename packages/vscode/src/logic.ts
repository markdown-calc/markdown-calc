/**
 * Editor-independent helpers for the extension. Nothing here imports `vscode`,
 * so it can be unit-tested with plain Node.
 */
import type { FormulaCell } from 'mdcalc';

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
