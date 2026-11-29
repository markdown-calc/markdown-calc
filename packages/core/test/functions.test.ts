import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processMarkdown } from '../src/index.ts';

/**
 * Evaluates `formula` in cell C2 of a table whose column A holds the given values
 * (rows 2..n+1) and column B the labels, and returns the text written into C2.
 */
function calc(formula: string, values: string[] = ['4', '1', '10', 'x', ''], labels: string[] = []): string {
  const rows = values.map((v, i) => `| ${v} | ${labels[i] ?? ''} | |`);
  const src = ['| a | b | c |', '|---|---|---|', ...rows, `<!-- calc: C2 = ${formula} -->`, ''].join('\n');
  const out = processMarkdown(src).output.split('\n');
  const cells = out[2]!.split('|').map((c) => c.trim());
  return cells[3]!;
}

const cases: [string, string, string[]?, string[]?][] = [
  // Precedence as in OpenFormula and Excel
  ['-2^2', '4'],
  ['2^3^2', '64'],
  ['2^-1', '0.5'],
  ['"a"&1+2', 'a3'],
  ['1+2&"x"', '3x'],
  // Spreadsheet syntax: ; separators, $ absolute references, TRUE()
  ['SUM($A$2;A3)', '5'],
  ['SUM(A$2:$A4)', '15'],
  ['IF(A2>3;"big";"small")', 'big'],
  ['TRUE()+FALSE()+TRUE', '2'],
  ['SUM(A2:A6)', '15'],
  ['AVERAGE(A2:A6)', '5'],
  ['COUNT(A2:A6)', '3'],
  ['COUNTA(A2:A6)', '4'],
  ['COUNTBLANK(A2:A6)', '1'],
  ['STDEV(A2:A6)', '4.58'],
  ['STDEVP(A2:A6)', '3.74'],
  ['VAR(A2:A6)', '21'],
  ['VARP(A2:A6)', '14'],
  ['MEDIAN(A2:A6)', '4'],
  ['PRODUCT(A2:A6)', '40'],
  ['SUMPRODUCT(A2:A4, A2:A4)', '117'],
  ['ROUNDUP(2.141, 2)', '2.15'],
  ['ROUNDDOWN(-2.149, 2)', '-2.14'],
  ['TRUNC(2.99)', '2'],
  ['INT(-2.5)', '-3'],
  ['CEILING(4.2)', '5'],
  ['CEILING(23, 5)', '25'],
  ['FLOOR(23, 5)', '20'],
  ['MOD(10, 3)', '1'],
  ['MOD(-1, 3)', '2'],
  ['POWER(2, 10)', '1024'],
  ['SQRT(16)', '4'],
  ['SQRT(-1)', '#NUM!'],
  ['SIGN(-4)', '-1'],
  ['IFERROR(1 / 0, 99)', '99'],
  ['IFERROR(5, 99)', '5'],
  ['SUMIF(A2:A6, ">3")', '14'],
  ['SUMIF(A2:A6, "<=4")', '5'],
  ['COUNTIF(A2:A6, "<>4")', '4'],
  ['COUNTIF(A2:A6, "")', '1'],
  ['COUNTIF(A2:A6, "<>")', '4'],
  ['COUNTIF(B2:B6, "do*")', '3', ['4', '1', '10', 'x', ''], ['Done', 'done', 'open', 'Doing?', '']],
  ['COUNTIF(B2:B6, "do??")', '2', ['4', '1', '10', 'x', ''], ['Done', 'done', 'open', 'Doing', '']],
  ['SUMIF(B2:B6, "Done", A2:A6)', '5', ['4', '1', '10', 'x', ''], ['Done', 'done', 'open', '', '']],
  ['AVERAGEIF(A2:A6, ">0")', '5'],
  ['AVERAGEIF(A2:A6, ">100")', '#DIV/0!'],
  ['SUMIFS(A2:A6, A2:A6, ">1", B2:B6, "y")', '10', ['4', '1', '10', 'x', ''], ['n', 'y', 'y', 'y', '']],
  ['COUNTIFS(A2:A6, ">1", B2:B6, "y")', '1', ['4', '1', '10', 'x', ''], ['n', 'y', 'y', 'y', '']],
  ['AVERAGEIFS(A2:A6, B2:B6, "y")', '5.5', ['4', '1', '10', 'x', ''], ['n', 'y', 'y', 'y', '']],
  ['SUMIF(A2:A3, ">1", A2:A6)', '#VALUE!'],
];

for (const [formula, expected, values, labels] of cases) {
  test(formula, () => {
    assert.equal(calc(formula, values, labels), expected);
  });
}

test('decimal comma in criteria follows the table', () => {
  assert.equal(calc('COUNTIF(A2:A4, ">2,5")', ['2,4', '2,6', '3,0']), '2');
});

test('this-row and this-column references', () => {
  const src = [
    '| n | x | y | sum |',
    '|---|---|---|---|',
    '| a | 1 | 2 | |',
    '| b | 3 | 4 | |',
    '| t | | | |',
    '<!-- calc',
    'D = SUM(B@:C@)',
    'B4:C4 = SUM(@:@)',
    'D4 = [@x] + [@y]',
    '-->',
    '',
  ].join('\n');
  const out = processMarkdown(src).output;
  assert.match(out, /\| a \| 1 \| 2 \| 3 \|/);
  assert.match(out, /\| t \| 4 \| 6 \| 10 \|/);
});
