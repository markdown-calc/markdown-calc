import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processMarkdown } from 'markdown-calc';
import { cellIndexAt, cellSpans, formulaAt, gridFor, minimalEdit, referencedTables } from '../src/logic.ts';

function apply(text: string, e: ReturnType<typeof minimalEdit>): string {
  return e ? text.slice(0, e.start) + e.text + text.slice(e.end) : text;
}

test('minimalEdit returns null for equal texts', () => {
  assert.equal(minimalEdit('abc', 'abc'), null);
});

test('minimalEdit replaces only the changed span', () => {
  const a = 'line 1\n| 2 |   |\nline 3\n';
  const b = 'line 1\n| 2 | 4 |\nline 3\n';
  const e = minimalEdit(a, b)!;
  assert.equal(apply(a, e), b);
  assert.ok(e.end - e.start <= 3, `span too large: ${JSON.stringify(e)}`);
});

test('minimalEdit handles insertions, deletions and CRLF', () => {
  for (const [a, b] of [
    ['abc', 'abXc'],
    ['abXc', 'abc'],
    ['', 'new'],
    ['old', ''],
    ['a\r\nb\r\n', 'a\r\nc\r\nb\r\n'],
    ['x😀y', 'x😁y'],
  ] as const) {
    assert.equal(apply(a, minimalEdit(a, b)), b, `${a} -> ${b}`);
  }
});

test('minimalEdit does not split surrogate pairs', () => {
  const e = minimalEdit('x😀y', 'x😁y')!;
  assert.equal(e.start, 1);
  assert.equal(e.text, '😁');
});

test('cellIndexAt finds the cell under the cursor', () => {
  const line = '| Coffee | 3 | 13,50 |';
  assert.equal(cellIndexAt(line, 2), 0);
  assert.equal(cellIndexAt(line, 10), 1);
  assert.equal(cellIndexAt(line, 15), 2);
  assert.equal(cellIndexAt(line, 0), -1); // on a pipe
  assert.equal(cellIndexAt('a | b\\|c | d', 6), 1);
  assert.equal(cellIndexAt('a | b | c', 0), 0);
  assert.equal(cellIndexAt('  | a | b |', 0), -1);
});

test('formulaAt maps a position to its formula', () => {
  const src = '| a | b |\n|---|---|\n| 2 | 4 |\n<!-- calc: B = A * 2 -->\n';
  const res = processMarkdown(src);
  const lines = src.split('\n');
  const hit = formulaAt(res.formulaCells, 2, lines[2]!, 6);
  assert.equal(hit?.ref, 'B2');
  assert.equal(hit?.formula, 'B = A * 2');
  assert.equal(formulaAt(res.formulaCells, 2, lines[2]!, 2), undefined);
});

const NB = ' ';
const show = (s: string) => s.replaceAll(NB, '·');

test('cellSpans finds the text between pipes', () => {
  assert.deepEqual(cellSpans('| ab | c |'), [
    { start: 1, end: 5 },
    { start: 6, end: 9 },
  ]);
  assert.deepEqual(cellSpans('ab | c'), [
    { start: 0, end: 3 },
    { start: 4, end: 6 },
  ]);
  assert.deepEqual(cellSpans('| a\\|b | c |').length, 2);
});

test('gridFor numbers rows and centres column letters on the blank line above', () => {
  const src = [
    'Intro',
    '',
    '| Item   | Qty | Total |',
    '|--------|----:|------:|',
    '| Coffee |   3 |       |',
    '| Bun    |   2 |       |',
    '| Sum    |     |       |',
    '<!-- calc',
    'C = B * 2',
    'C4 = SUM(C:C)',
    '-->',
    '',
  ].join('\n');
  const res = processMarkdown(src);
  const table = res.tables[0]!;
  assert.equal(table.hasCalc, true);
  const grid = gridFor(table, src.split('\n'));
  assert.deepEqual(
    grid.rows.map((r) => [r.line, show(r.text), r.summary]),
    [
      [2, '1·', false],
      [3, '··', false],
      [4, '2·', false],
      [5, '3·', false],
      [6, '4·', true],
    ],
  );
  // Gutter (2) + letters centred over "| Item   | Qty | Total |".
  assert.equal(show(grid.columns.above!.text), '··' + '····A' + '·······B' + '······C');
  assert.equal(grid.columns.above!.line, 1);
  assert.equal(grid.columns.delimiter, undefined);
  const header = src.split('\n')[2]!;
  const lettersLine = grid.columns.above!.text.slice(2);
  for (const [letter, name] of [
    ['A', 'Item'],
    ['B', 'Qty'],
    ['C', 'Total'],
  ] as const) {
    const cellStart = header.lastIndexOf('|', header.indexOf(name));
    const cellEnd = header.indexOf('|', header.indexOf(name));
    const pos = lettersLine.indexOf(letter);
    assert.ok(pos > cellStart && pos < cellEnd, `${letter} at ${pos} not inside ${cellStart}..${cellEnd}`);
  }
});

test('gridFor falls back to the delimiter row without a blank line above', () => {
  const src = '# Title\n| a | bb |\n|---|---:|\n| 1 | |\n<!-- calc: B = A -->\n';
  const res = processMarkdown(src);
  const grid = gridFor(res.tables[0]!, src.split('\n'));
  assert.equal(grid.columns.above, undefined);
  assert.deepEqual(grid.columns.delimiter, [
    { line: 2, character: 2, letter: 'A' },
    { line: 2, character: 6, letter: 'B' },
  ]);
  const delim = src.split('\n')[2]!;
  assert.equal(delim[2], '-');
  assert.equal(delim[6], '-');
});

test('row labels are padded to the widest row number', () => {
  const body = Array.from({ length: 10 }, (_, i) => `| ${i} | |`);
  const src = ['', '| a | b |', '|---|---|', ...body, '<!-- calc: B = A -->', ''].join('\n');
  const grid = gridFor(processMarkdown(src).tables[0]!, src.split('\n'));
  assert.equal(show(grid.rows[0]!.text), '·1·');
  assert.equal(show(grid.rows.at(-1)!.text), '11·');
});

test('referencedTables lists other tables in a formula', () => {
  assert.deepEqual(referencedTables('B = SUMIF(hours![Person], A, hours![Hours]) * rates!B2'), ['hours', 'rates']);
  assert.deepEqual(referencedTables("C = 'Monthly hours'!C3 + 'It''s'!A1"), ['Monthly hours', "It's"]);
  assert.deepEqual(referencedTables('D = IF(A != B, "x!y", 0)'), []);
});
