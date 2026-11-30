import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processMarkdown } from '../src/index.ts';

const md = (s: string) => s.replace(/^\n/, '');

test('leaves tables without calc blocks untouched', () => {
  const src = md(`
| a | b |
|--|--|
| 1 |   2 |
`);
  const res = processMarkdown(src);
  assert.equal(res.output, src);
  assert.equal(res.changed, false);
});

test('ignores tables inside fenced code', () => {
  const src = md(`
~~~
| a | b |
|---|---|
| 1 | =A2 |
~~~
`);
  assert.equal(processMarkdown(src).output, src);
});

test('preserves CRLF line endings', () => {
  const src = '| a | b |\r\n|---|---|\r\n| 2 | |\r\n<!-- calc: B = A * 2 -->\r\n';
  const res = processMarkdown(src);
  assert.equal(res.output, '| a | b |\r\n|---|---|\r\n| 2 | 4 |\r\n<!-- calc: B = A * 2 -->\r\n');
});

test('reports syntax errors with line numbers', () => {
  const src = md(`
| a | b |
|---|---|
| 2 |   |
<!-- calc
B = A *
-->
`);
  const res = processMarkdown(src);
  assert.equal(res.diagnostics.length, 1);
  assert.equal(res.diagnostics[0]!.line, 5);
  assert.equal(res.diagnostics[0]!.severity, 'error');
  assert.match(res.diagnostics[0]!.message, /end of formula/);
});

test('reports error values', () => {
  const src = md(`
| a | b |
|---|---|
| 0 |   |
<!-- calc: B = 1 / A -->
`);
  const res = processMarkdown(src);
  assert.match(res.output, /\| 0 \| #DIV\/0! \|/);
  assert.equal(res.diagnostics[0]!.message, 'B2: #DIV/0!');
  assert.equal(res.diagnostics[0]!.line, 3);
});

test('detects reference cycles', () => {
  const src = md(`
| a | b |
|---|---|
|   |   |
<!-- calc: A2 = B2 + 1; B2 = A2 + 1 -->
`);
  const res = processMarkdown(src);
  assert.match(res.output, /#CYCLE!/);
});

test('decimal option applies when a table has no decimals to detect', () => {
  const src = md(`
| a | b |
|---|---|
| 1 |   |
<!-- calc: B = A / 4 -->
`);
  assert.match(processMarkdown(src, { decimal: ',' }).output, /\| 1 \| 0,25 \|/);
  assert.match(processMarkdown(src).output, /\| 1 \| 0.25 \|/);
});

test('chart binds to a named table', () => {
  const src = md(`
| x | y |
|---|---|
| a | 1 |
<!-- calc name=first -->

| x | y |
|---|---|
| b | 2 |

<!-- chart table=first type=pie -->
`);
  const out = processMarkdown(src).output;
  assert.match(out, /"a" : 1/);
  assert.doesNotMatch(out, /"b"/);
});

test('deprecated aliases warn, namespaced names parse', () => {
  const src = md(`
| a | b | c |
|---|---|---|
| 1 | | |
| 3 | | |
<!-- calc
B2 = AVG(A2:A3)
C2 = COM.MICROSOFT.XLOOKUP(3, A2:A3, A2:A3)
-->
`);
  const res = processMarkdown(src);
  assert.match(res.output, /\| 1 \| 2 \| 3 \|/);
  assert.deepEqual(
    res.diagnostics.map((d) => [d.severity, d.message.split(':')[0]]),
    [['warning', 'AVG() is deprecated; use AVERAGE()']],
  );
  const unknown = processMarkdown('| a |\n|---|\n| |\n<!-- calc: A2 = MARKDOWNCALC.NOPE(1) -->\n');
  assert.match(unknown.diagnostics[0]!.message, /Unknown function MARKDOWNCALC\.NOPE\(\)/);
});

test('logical results are written as TRUE and FALSE', () => {
  const src = md(`
| x | big | flag | n | count |
|---|---|---|---|---|
| 4 | | | | |
| 1 | | | | |
| 7 | | TRUE | | |
<!-- calc
B = A > 3
C2 = AND(A2 > 3, A3 < 2)
C3 = IF(A3 > 5, 1)
D = B + 0
E2 = B2 + B4
E3 = A2 > 3 :: 0
E4 = IF(C4, "yes", "no")
-->
`);
  const rows = processMarkdown(src).output.split('\n').slice(2, 5);
  assert.deepEqual(rows, [
    '| 4 | TRUE | TRUE | 1 | 2 |',
    '| 1 | FALSE | FALSE | 0 | 1 |',
    '| 7 | TRUE | TRUE | 1 | yes |',
  ]);
});
