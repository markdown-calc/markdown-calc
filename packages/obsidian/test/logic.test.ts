import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  analyze,
  isEditingFormula,
  recalculation,
  sourceGrid,
  summary,
  tableGridAt,
} from '../src/logic.ts';

const NOTE = '| a | b |\n|---|---|\n| 2 | |\n<!-- calc: B = A * 2 -->\n';

test('recalculation returns the minimal edit and the result', () => {
  const { edit, result } = recalculation(NOTE, DEFAULT_SETTINGS);
  assert.ok(edit);
  const after = NOTE.slice(0, edit.start) + edit.text + NOTE.slice(edit.end);
  assert.equal(after, result.output);
  assert.match(after, /\| 2 \| 4 \|/);
  assert.equal(recalculation(after, DEFAULT_SETTINGS).edit, null);
});

test('settings reach the engine', () => {
  const note = '| d | day |\n|---|---|\n| | |\n<!-- calc\nA2 = TODAY()\nB2 = A2 :: dddd\n-->\n';
  const { result } = recalculation(note, { ...DEFAULT_SETTINGS, locale: 'fi-FI', today: '2026-11-30' });
  assert.match(result.output, /\| 30\.11\.2026 \| maanantai \|/);
});

test('automatic recalculation waits while a formula is being written', () => {
  const text = [
    '| a | b |', // 0
    '|---|---|', // 1
    '| 1 | =SU |', // 2: formula cell being typed
    '<!-- calc', // 3
    'B = A * 2', // 4
    '-->', // 5
    'Text after', // 6
    '<!-- calc: B = A -->', // 7
  ].join('\n');
  assert.equal(isEditingFormula(text, 2), true);
  assert.equal(isEditingFormula(text, 4), true);
  assert.equal(isEditingFormula(text, 5), true);
  assert.equal(isEditingFormula(text, 6), false);
  assert.equal(isEditingFormula(text, 7), true);
  assert.equal(isEditingFormula(text, 0), false);
});

test('status text', () => {
  assert.equal(summary(recalculation(NOTE, DEFAULT_SETTINGS).result), 'markdown-calc: out of date');
  const bad = recalculation('| a |\n|---|\n| |\n<!-- calc: A2 = 1 / 0 -->\n', DEFAULT_SETTINGS).result;
  assert.equal(summary(bad), 'markdown-calc: 1 error');
});

const GRID_NOTE = [
  'Intro',
  '',
  '| a | b |',
  '|---|---|',
  '| 1 | |',
  '| 2 | |',
  '| s | |',
  '<!-- calc',
  'B = A',
  'B4 = SUM(B:B)',
  '-->',
  '',
  '| x |',
  '|---|',
  '| 1 |',
  '',
].join('\n');

test('grid for a table with a calc block', () => {
  const text = GRID_NOTE;
  const result = analyze(text, DEFAULT_SETTINGS);
  const grid = tableGridAt(result, 2);
  assert.deepEqual(grid?.columns, ['A', 'B']);
  assert.deepEqual(grid?.rows, [1, 2, 3, 4]);
  assert.deepEqual([...(grid?.summaryRows ?? [])], [4]);
  assert.equal(tableGridAt(result, 12), null); // no calc block
});

test('source grid: row numbers before table lines, letters in header cells', () => {
  const labels = sourceGrid(analyze(GRID_NOTE, DEFAULT_SETTINGS), GRID_NOTE);
  const show = labels.map((l) => `${l.line}:${l.character}:${l.kind}:${l.text.trim()}${l.summary ? '*' : ''}`);
  assert.deepEqual(show, [
    '2:0:row:1',
    '2:1:column:A',
    '2:5:column:B',
    '3:0:row:',
    '4:0:row:2',
    '5:0:row:3',
    '6:0:row:4*',
  ]);
});
