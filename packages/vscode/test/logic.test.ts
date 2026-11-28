import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processMarkdown } from 'mdcalc';
import { cellIndexAt, formulaAt, minimalEdit } from '../src/logic.ts';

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
