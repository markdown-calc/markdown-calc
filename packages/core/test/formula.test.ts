import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FormulaSyntaxError, colIndex, colName, parseExpression, parseTarget } from '../src/formula.ts';

const resolve = (name: string) => (['product', 'qty', 'price'] as const).indexOf(name.toLowerCase() as never);
const r = (n: string) => {
  const i = resolve(n);
  return i < 0 ? undefined : i;
};

test('column letters', () => {
  assert.equal(colIndex('A'), 0);
  assert.equal(colIndex('Z'), 25);
  assert.equal(colIndex('AA'), 26);
  assert.equal(colName(0), 'A');
  assert.equal(colName(27), 'AB');
});

test('precedence', () => {
  const e = parseExpression('1 + 2 * 3 ^ 2', r);
  assert.equal(e.t, 'bin');
  assert.deepEqual(e, {
    t: 'bin',
    op: '+',
    l: { t: 'num', v: 1, dec: 0 },
    r: {
      t: 'bin',
      op: '*',
      l: { t: 'num', v: 2, dec: 0 },
      r: { t: 'bin', op: '^', l: { t: 'num', v: 3, dec: 0 }, r: { t: 'num', v: 2, dec: 0 } },
    },
  });
});

test('references and ranges', () => {
  assert.deepEqual(parseExpression('B2', r), { t: 'cell', col: 1, row: 1 });
  assert.deepEqual(parseExpression('b', r), { t: 'col', col: 1 });
  assert.deepEqual(parseExpression('[Price]', r), { t: 'col', col: 2 });
  assert.deepEqual(parseExpression('B4:B2', r), { t: 'range', c1: 1, c2: 1, r1: 1, r2: 3 });
  assert.deepEqual(parseExpression('[Qty]:[Price]', r), { t: 'colrange', c1: 1, c2: 2 });
});

test('functions and strings', () => {
  const e = parseExpression('IF(B2 > 10, "iso", "pieni")', r);
  assert.equal(e.t, 'call');
  assert.throws(() => parseExpression('FOO(1)', r), FormulaSyntaxError);
  assert.throws(() => parseExpression('[Nope]', r), FormulaSyntaxError);
  assert.throws(() => parseExpression('1 +', r), FormulaSyntaxError);
  assert.throws(() => parseExpression('B2:C', r), FormulaSyntaxError);
});

test('targets', () => {
  assert.deepEqual(parseTarget('D', r), { c1: 3, c2: 3 });
  assert.deepEqual(parseTarget('D4', r), { c1: 3, c2: 3, r1: 3, r2: 3 });
  assert.deepEqual(parseTarget('D2:D3', r), { c1: 3, c2: 3, r1: 1, r2: 2 });
  assert.throws(() => parseTarget('D1', r), FormulaSyntaxError);
  assert.throws(() => parseTarget('D + 1', r), FormulaSyntaxError);
});
