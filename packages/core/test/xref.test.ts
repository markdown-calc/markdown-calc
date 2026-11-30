import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processMarkdown } from '../src/index.ts';
import { FormulaSyntaxError, parseExpression } from '../src/formula.ts';

const md = (...lines: string[]) => `${lines.join('\n')}\n`;

/** Body cells of the n-th table in the output. */
function table(out: string, n: number): string[][] {
  const tables: string[][][] = [];
  let cur: string[][] | null = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('|')) {
      if (!cur) {
        cur = [];
        tables.push(cur);
      }
      if (!/^\|[-:| ]+\|$/.test(line))
        cur.push(
          line
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim()),
        );
    } else cur = null;
  }
  return tables[n]!.slice(1);
}

const RATES = md(
  '| Person | Rate |',
  '|---|---:|',
  '| Anna | 32.00 |',
  '| Erik | 28.50 |',
  '<!-- calc name=rates -->',
  '',
);

test('parses table-qualified references', () => {
  const tables = (name: string) =>
    name === 'rates' || name === 'Monthly hours' ? (h: string) => (h === 'Rate' ? 1 : undefined) : undefined;
  const own = () => undefined;
  assert.deepEqual(parseExpression('rates!B2', own, tables), {
    t: 'xref',
    table: 'rates',
    ref: { t: 'cell', col: 1, row: 1 },
  });
  assert.deepEqual(parseExpression('rates![Rate]', own, tables), {
    t: 'xref',
    table: 'rates',
    ref: { t: 'colrange', c1: 1, c2: 1 },
  });
  assert.deepEqual(parseExpression("'Monthly hours'!A2:B3", own, tables).t, 'xref');
  assert.throws(() => parseExpression('nope!B2', own, tables), /Unknown table 'nope'/);
  assert.throws(() => parseExpression('rates!B@', own, tables), FormulaSyntaxError);
  // `!=` is still "not equal"
  assert.equal(parseExpression('A!=B', () => undefined).t, 'bin');
});

test('reads single cells of another table', () => {
  const out = processMarkdown(
    RATES + md('| x | y |', '|---|---|', '| 2 | |', '<!-- calc: B2 = A2 * rates!B3 -->'),
  ).output;
  assert.deepEqual(table(out, 1)[0], ['2', '57.00']);
});

test('a bare column of another table is its data rows', () => {
  const src =
    md(
      '| n | v |',
      '|---|---|',
      '| a | 1 |',
      '| b | 2 |',
      '| sum | |',
      '<!-- calc name=t',
      'B4 = SUM(B:B)',
      '-->',
      '',
    ) + md('| x |', '|---|', '| |', '<!-- calc: A2 = SUM(t!B) + COUNT(t![v]) -->');
  // t!B covers rows 2-3 only (row 4 is a summary row): 1 + 2 + 2 values
  assert.deepEqual(table(processMarkdown(src).output, 1)[0], ['5']);
});

test('tables can refer to tables further down', () => {
  const src =
    md('| x |', '|---|', '| |', '<!-- calc: A2 = later!A2 * 2 -->', '') +
    md('| a |', '|---|', '| 21 |', '<!-- calc name=later -->');
  assert.deepEqual(table(processMarkdown(src).output, 0)[0], ['42']);
});

test('formulas in other tables are computed first', () => {
  const src =
    md('| a | b |', '|---|---|', '| 3 | |', '<!-- calc name=src', 'B = A * 10', '-->', '') +
    md('| x |', '|---|', '| |', '<!-- calc: A2 = src!B2 + 1 -->');
  assert.deepEqual(table(processMarkdown(src).output, 1)[0], ['31']);
});

test('cycles across tables are detected', () => {
  const src =
    md('| a |', '|---|', '| |', '<!-- calc name=one', 'A2 = two!A2 + 1', '-->', '') +
    md('| a |', '|---|', '| |', '<!-- calc name=two', 'A2 = one!A2 + 1', '-->');
  const res = processMarkdown(src);
  assert.match(res.output, /#CYCLE!/);
  assert.equal(res.diagnostics.filter((d) => d.message.includes('#CYCLE!')).length, 2);
});

test('unknown and duplicate table names are reported', () => {
  const res = processMarkdown(
    md('| a |', '|---|', '| 1 |', '<!-- calc name=t -->', '') +
      md('| a |', '|---|', '| 2 |', '<!-- calc name=t -->', '') +
      md('| x |', '|---|', '| |', '<!-- calc: A2 = missing!A2 -->'),
  );
  const messages = res.diagnostics.map((d) => d.message);
  assert.ok(messages.some((m) => m.includes("Duplicate table name 't'")));
  assert.ok(messages.some((m) => m.includes("Unknown table 'missing'")));
});

test('payroll: SUMIF over another table and XLOOKUP', () => {
  const src =
    RATES +
    md(
      '| Date | Person | Hours |',
      '|---|---|---:|',
      '| 2026-11-02 | Anna | 7:30 |',
      '| 2026-11-02 | Erik | 8:00 |',
      '| 2026-11-03 | Anna | 6:45 |',
      '<!-- calc name=hours -->',
      '',
    ) +
    md(
      '| Person | Hours | Rate | Pay |',
      '|---|---:|---:|---:|',
      '| Anna | | | |',
      '| Erik | | | |',
      '| Maria | | | |',
      '| Total | | | |',
      '<!-- calc',
      'B = SUMIF(hours![Person], A, hours![Hours])',
      'C = XLOOKUP(A, rates![Person], rates![Rate], 0)',
      'D = B * 24 * C',
      'B5 = SUM(B:B)',
      'D5 = SUM(D:D)',
      '-->',
    );
  assert.deepEqual(table(processMarkdown(src).output, 2), [
    ['Anna', '14:15', '32.00', '456.00'],
    ['Erik', '8:00', '28.50', '228.00'],
    ['Maria', '0:00', '0', '0'],
    ['Total', '22:15', '', '684.00'],
  ]);
});

const LOOKUP = md(
  '| Code | Name | Price |',
  '|---|---|---:|',
  '| A1 | Apple | 1.20 |',
  '| B2 | Banana | 0.80 |',
  '| C3 | Cherry | 4.50 |',
  '<!-- calc name=items -->',
  '',
);

function lookup(formula: string): string {
  const out = processMarkdown(LOOKUP + md('| r |', '|---|', '| |', `<!-- calc: A2 = ${formula} -->`)).output;
  return table(out, 1)[0]![0]!;
}

test('XLOOKUP', () => {
  assert.equal(lookup('XLOOKUP("B2", items!A, items!B)'), 'Banana');
  assert.equal(lookup('XLOOKUP("banana", items!B, items!C)'), '0.80'); // case-insensitive
  assert.equal(lookup('XLOOKUP("Z9", items!A, items!B)'), '#N/A');
  assert.equal(lookup('XLOOKUP("Z9", items!A, items!B, "none")'), 'none');
  assert.equal(lookup('XLOOKUP("Ch*", items!B, items!C, 0, 2)'), '4.50'); // wildcard
  assert.equal(lookup('XLOOKUP(1, items!C, items!B, 0, -1)'), 'Banana'); // next smaller
  assert.equal(lookup('XLOOKUP(1, items!C, items!B, 0, 1)'), 'Apple'); // next larger
  assert.equal(lookup('XLOOKUP("A1", items!A, items!B2:B3)'), '#VALUE!'); // sizes differ
});

test('VLOOKUP', () => {
  assert.equal(lookup('VLOOKUP("C3", items!A2:C4, 2, FALSE)'), 'Cherry');
  assert.equal(lookup('VLOOKUP("C3", items!A:C, 3, 0)'), '4.50');
  assert.equal(lookup('VLOOKUP("Z9", items!A:C, 2, FALSE)'), '#N/A');
  assert.equal(lookup('VLOOKUP("C3", items!A:C, 4, FALSE)'), '#REF!');
  // approximate (default): sorted keys, largest key <= value
  assert.equal(lookup('VLOOKUP("B9", items!A:C, 2)'), 'Banana');
});

test('INDEX and MATCH', () => {
  assert.equal(lookup('INDEX(items!B, 3)'), 'Cherry');
  assert.equal(lookup('INDEX(items!A2:C4, 2, 3)'), '0.80');
  assert.equal(lookup('INDEX(items!A2:C2, 2)'), 'Apple'); // one row: single index is the column
  assert.equal(lookup('INDEX(items!B, 9)'), '#REF!');
  assert.equal(lookup('MATCH("Banana", items!B, 0)'), '2');
  assert.equal(lookup('MATCH("ch*", items!B, 0)'), '3');
  assert.equal(lookup('MATCH("B5", items!A)'), '2'); // type 1 (default): sorted keys, largest <= value
  assert.equal(lookup('MATCH("A0", items!A)'), '#N/A');
  assert.equal(lookup('INDEX(items!B, MATCH(MAX(items!C), items!C, 0))'), 'Cherry');
});

test('lookups work inside one table too', () => {
  const src = md(
    '| k | v | find | got |',
    '|---|---|---|---|',
    '| a | 1 | b | |',
    '| b | 2 | | |',
    '<!-- calc: D2 = XLOOKUP(C2, A2:A3, B2:B3) -->',
  );
  assert.deepEqual(table(processMarkdown(src).output, 0)[0], ['a', '1', 'b', '2']);
});

test('a document-wide decimal comma applies to tables without decimals', () => {
  const src =
    md('| P | Rate |', '|---|---:|', '| A | 32,50 |', '<!-- calc name=r -->', '') +
    md('| P | Pay |', '|---|---|', '| A | |', '<!-- calc: B = XLOOKUP(A, r!A, r!B) * 2 -->');
  assert.deepEqual(table(processMarkdown(src).output, 1)[0], ['A', '65,00']);
});
