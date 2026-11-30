import { displayWidth } from './text.ts';

export type Align = 'left' | 'right' | 'center' | null;

export interface Table {
  /** Line index of the header row. */
  start: number;
  /** Line index after the last row (exclusive). */
  end: number;
  indent: string;
  /** rows[0] is the header row; the delimiter row is not included. */
  rows: string[][];
  align: Align[];
  leadingPipe: boolean;
  trailingPipe: boolean;
  /** Columns were padded so that all pipes line up. */
  aligned: boolean;
  /** Delimiter row has spaces around cells (`| --- |`) rather than (`|-----|`). */
  delimPadded: boolean;
  lines: string[];
}

/** Splits a table row into trimmed cells, honouring `\|` escapes. */
export function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '\\|';
      i++;
      continue;
    }
    if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function isDelimiterRow(line: string): boolean {
  const s = line.trim();
  return s.includes('|') && /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/.test(s);
}

function parseAlign(cell: string): Align {
  const l = cell.startsWith(':');
  const r = cell.endsWith(':');
  if (l && r) return 'center';
  if (r) return 'right';
  if (l) return 'left';
  return null;
}

function pipePositions(line: string): number[] {
  const out: number[] = [];
  let col = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '\\' && line[i + 1] === '|') {
      col += 2;
      i++;
      continue;
    }
    if (ch === '|') out.push(col);
    col += displayWidth(ch);
  }
  return out;
}

const BLOCK_START = /^\s{0,3}(#|>|```|~~~|<!--)/;

/** Finds GFM pipe tables outside fenced code blocks. */
export function findTables(lines: string[], inFence: boolean[]): Table[] {
  const tables: Table[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (inFence[i] || inFence[i + 1]) continue;
    const h = lines[i]!;
    if (!h.includes('|') || /^( {4,}|\t)/.test(h)) continue;
    const d = lines[i + 1]!;
    if (!isDelimiterRow(d)) continue;
    const header = splitRow(h);
    const delim = splitRow(d);
    if (header.length !== delim.length) continue;
    let j = i + 2;
    while (
      j < lines.length &&
      !inFence[j] &&
      lines[j]!.trim() !== '' &&
      lines[j]!.includes('|') &&
      !BLOCK_START.test(lines[j]!)
    ) {
      j++;
    }
    const tableLines = lines.slice(i, j);
    const rows = [header, ...tableLines.slice(2).map(splitRow)];
    const positions = tableLines.map(pipePositions);
    const first = JSON.stringify(positions[0]);
    const trimmedHeader = h.trim();
    tables.push({
      start: i,
      end: j,
      indent: /^ */.exec(h)![0],
      rows,
      align: delim.map(parseAlign),
      leadingPipe: trimmedHeader.startsWith('|'),
      trailingPipe: trimmedHeader.endsWith('|') && !trimmedHeader.endsWith('\\|'),
      delimPadded: /(^|\|)\s+[:-]/.test(d.trim()),
      aligned: positions.every((p) => JSON.stringify(p) === first) && positions[0]!.length >= 2,
      lines: tableLines,
    });
    i = j - 1;
  }
  return tables;
}

function pad(cell: string, width: number, align: Align): string {
  const diff = Math.max(0, width - displayWidth(cell));
  if (align === 'right') return ' '.repeat(diff) + cell;
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    return ' '.repeat(left) + cell + ' '.repeat(diff - left);
  }
  return cell + ' '.repeat(diff);
}

function joinRow(parts: string[], t: Table): string {
  let s = parts.map((c) => (c === '' ? ' ' : ` ${c} `)).join('|');
  s = t.leadingPipe ? `|${s}` : s.trimStart();
  s = t.trailingPipe ? `${s}|` : s.trimEnd();
  return (t.indent + s).trimEnd();
}

function delimiterCell(width: number, align: Align): string {
  switch (align) {
    case 'left':
      return `:${'-'.repeat(width - 1)}`;
    case 'right':
      return `${'-'.repeat(width - 1)}:`;
    case 'center':
      return `:${'-'.repeat(width - 2)}:`;
    default:
      return '-'.repeat(width);
  }
}

/**
 * Renders the table back to lines. Aligned tables are re-padded as a whole;
 * compact tables only get their changed rows rewritten, to keep diffs small.
 */
export function renderTable(t: Table, changedRows: Set<number>): string[] {
  if (changedRows.size === 0) return t.lines;
  if (!t.aligned) {
    return t.lines.map((line, idx) => {
      if (idx === 1) return line;
      const r = idx === 0 ? 0 : idx - 1;
      return changedRows.has(r) ? joinRow(t.rows[r]!, t) : line;
    });
  }
  const ncols = Math.max(...t.rows.map((r) => r.length));
  const widths: number[] = [];
  for (let c = 0; c < ncols; c++) {
    let w = t.delimPadded ? 3 : 1;
    for (const r of t.rows) w = Math.max(w, displayWidth(r[c] ?? ''));
    widths.push(w);
  }
  const renderCells = (cells: string[]) => {
    const full =
      cells.length < t.align.length ? [...cells, ...Array<string>(t.align.length - cells.length).fill('')] : cells;
    return full.map((c, i) => pad(c, widths[i]!, t.align[i] ?? null));
  };
  const header = joinRow(renderCells(t.rows[0]!), t);
  let delim: string;
  if (t.delimPadded) {
    delim = joinRow(
      t.align.map((a, i) => delimiterCell(widths[i]!, a)),
      t,
    );
  } else {
    const cells = t.align.map((a, i) => delimiterCell(widths[i]! + 2, a));
    delim = t.indent + (t.leadingPipe ? '|' : '') + cells.join('|') + (t.trailingPipe ? '|' : '');
  }
  return [header, delim, ...t.rows.slice(1).map((r) => joinRow(renderCells(r), t))];
}
