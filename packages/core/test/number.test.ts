import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectDecimal, formatNumber, parseFormatPattern, parseNumber, roundTo } from '../src/number.ts';

test('parses plain and decorated numbers', () => {
  assert.equal(parseNumber('42', '.')?.value, 42);
  assert.equal(parseNumber('-3.5', '.')?.value, -3.5);
  assert.equal(parseNumber('−3,5', ',')?.value, -3.5);
  assert.equal(parseNumber('1 234,50 €', ',')?.value, 1234.5);
  assert.equal(parseNumber('1.234,50', ',')?.value, 1234.5);
  assert.equal(parseNumber('$1,234.50', '.')?.value, 1234.5);
  assert.equal(parseNumber('5 pcs', ',')?.value, 5);
  assert.equal(parseNumber('24 %', ',')?.value, 0.24);
  assert.equal(parseNumber('12.5%', '.')?.value, 0.125);
});

test('rejects things that are not numbers', () => {
  for (const s of ['', 'abc', 'Q1', '2026-01-05', '1e3', '1,5', '1 2026', 'v1.2.3', '5.']) {
    assert.equal(parseNumber(s, '.'), null, s);
  }
  assert.equal(parseNumber('4.50', ','), null);
});

test('remembers the format of a parsed number', () => {
  const p = parseNumber('1 234,50 €', ',')!;
  assert.deepEqual(p.format, {
    prefix: '',
    suffix: ' €',
    thousands: ' ',
    decimals: 2,
    percent: false,
    negSign: '-',
  });
});

test('formats numbers', () => {
  const base = { prefix: '', suffix: '', thousands: '', decimals: 2, percent: false, negSign: '-' };
  assert.equal(formatNumber(1234.5, base, '.'), '1234.50');
  assert.equal(formatNumber(1234.5, { ...base, thousands: ' ', suffix: ' €' }, ','), '1 234,50 €');
  assert.equal(formatNumber(-0.001, base, '.'), '0.00');
  assert.equal(formatNumber(0.245, { ...base, decimals: 1, percent: true, suffix: ' %' }, ','), '24,5 %');
  assert.equal(formatNumber(0.1 + 0.2, { ...base, decimals: null }, '.'), '0.3');
  assert.equal(formatNumber(1.005, base, '.'), '1.01');
});

test('rounds half away from zero', () => {
  assert.equal(roundTo(2.5, 0), 3);
  assert.equal(roundTo(-2.5, 0), -3);
  assert.equal(roundTo(1.005, 2), 1.01);
});

test('parses format patterns', () => {
  assert.deepEqual(parseFormatPattern('2'), { kind: 'decimals', decimals: 2 });
  const f = parseFormatPattern('# ##0,00 €');
  assert.equal(f?.kind, 'full');
  if (f?.kind === 'full') {
    assert.equal(f.format.decimals, 2);
    assert.equal(f.format.thousands, ' ');
    assert.equal(f.format.suffix, ' €');
  }
  const g = parseFormatPattern('#,##0');
  if (g?.kind === 'full') {
    assert.equal(g.format.decimals, 0);
    assert.equal(g.format.thousands, ',');
  }
  const pct = parseFormatPattern('0.0 %');
  if (pct?.kind === 'full') {
    assert.equal(pct.format.percent, true);
    assert.equal(pct.format.decimals, 1);
  }
});

test('detects the decimal separator', () => {
  assert.equal(detectDecimal(['4,50', '3', '2,20']), ',');
  assert.equal(detectDecimal(['4.50', '3']), '.');
  assert.equal(detectDecimal(['4', '3']), null);
});
