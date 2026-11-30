/**
 * Smallest single text replacement between two versions of a document. Editor integrations use
 * it to apply recalculated output without replacing the whole document, so cursors, folding and
 * undo stay sensible.
 */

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
