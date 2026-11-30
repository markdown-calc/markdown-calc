import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activeParameter,
  callAt,
  formulaContext,
  functionInfo,
  functionList,
  parseParameters,
  resolveLanguage,
  searchFunctions,
  suggestFunctions,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from '../src/index.ts';
import { FUNCTION_DOCS } from '../src/functions.ts';

/** Context at the ‸ marker of a document; the marker is removed. */
function at(doc: string) {
  const offset = doc.indexOf('‸');
  return formulaContext(doc.replace('‸', ''), offset);
}

const TABLE = '| Item | **Qty** | Price |\n|---|---|---|\n| Coffee | 3 | 4.50 |\n';

test('formula context in a multi-line calc block', () => {
  const c = at(`${TABLE}<!-- calc\nC4 = S‸\n-->\n`);
  assert.equal(c?.kind, 'function');
  assert.equal(c?.prefix, 'S');
  assert.deepEqual(c?.headers, ['Item', 'Qty', 'Price']);
  assert.equal(at(`${TABLE}<!-- calc\nC4 = SUM(B:B) + RO‸UND\n-->\n`)?.prefix, 'RO');
  assert.equal(at(`${TABLE}<!-- calc\nC4 = ‸\n-->\n`)?.prefix, '');
});

test('formula context after the second statement of a line and in the one-line form', () => {
  assert.equal(at(`${TABLE}<!-- calc: B4 = 1; C4 = AV‸ -->\n`)?.prefix, 'AV');
  assert.equal(at(`${TABLE}<!-- calc\nB4 = IF(A2 > 1; 2; 3); C4 = CO‸\n-->\n`)?.prefix, 'CO');
});

test('no formula context on targets, attributes, formats, strings and outside calc blocks', () => {
  assert.equal(at(`${TABLE}<!-- calc\nC‸4 = 1\n-->\n`), null, 'target');
  assert.equal(at(`${TABLE}<!-- calc name=sa‸les\nC4 = 1\n-->\n`), null, 'attribute line');
  assert.equal(at(`${TABLE}<!-- calc\nC4 = A2 / 3 :: 0.0‸\n-->\n`), null, 'format');
  assert.equal(at(`${TABLE}<!-- calc\nC4 = COUNTIF(A:A, "S‸\n-->\n`), null, 'string');
  assert.equal(at(`${TABLE}<!-- calc\nC4 = 1\n-->\nSome te‸xt\n`), null, 'after the block');
  assert.equal(at(`Plain pa‸ragraph\n`), null, 'prose');
  assert.equal(at(`${TABLE}<!-- calc\nC4 = rates!B‸\n-->\n`), null, 'reference to another table');
  assert.equal(at(`${TABLE}<!-- calc\nC4 = B2‸\n-->\n`), null, 'cell reference');
});

test('column names inside brackets', () => {
  const c = at(`${TABLE}<!-- calc\nC4 = SUM([Pr‸\n-->\n`);
  assert.equal(c?.kind, 'column');
  assert.equal(c?.prefix, 'Pr');
  assert.deepEqual(c?.headers, ['Item', 'Qty', 'Price']);
});

test('formula context in a cell that starts with =', () => {
  const c = at('| a | b |\n|---|---|\n| 1 | =RO‸ |\n');
  assert.equal(c?.kind, 'function');
  assert.equal(c?.prefix, 'RO');
  assert.deepEqual(c?.headers, ['a', 'b']);
  assert.equal(at('| a | b |\n|---|---|\n| 1 | **=SU‸** |\n')?.prefix, 'SU');
  assert.equal(at('| a | b |\n|---|---|\n| 1 | SU‸ |\n'), null, 'not a formula cell');
});

test('prefix start points at the typed word', () => {
  const doc = `${TABLE}<!-- calc\nC4 = SU‸\n-->\n`;
  const c = at(doc)!;
  assert.equal(doc.replace('‸', '').slice(c.prefixStart, c.prefixStart + 2), 'SU');
});

test('suggestions: popular functions first, then names containing the prefix', () => {
  const names = (p: string) => suggestFunctions(p).map((f) => f.name);
  assert.equal(names('S')[0], 'SUM');
  assert.deepEqual(names('SUMI'), ['SUMIF', 'SUMIFS']);
  assert.deepEqual(names('LOOK'), ['XLOOKUP', 'VLOOKUP']);
  assert.equal(names('').length, functionList().length);
  assert.equal(names('i')[0], 'IF', 'case-insensitive');
});

test('search finds functions by name, summary and category, in English and the chosen language', () => {
  assert.equal(searchFunctions('round')[0]!.name, 'ROUND');
  assert.ok(searchFunctions('working days').some((f) => f.name === 'NETWORKDAYS'));
  assert.ok(searchFunctions('keskiarvo', 'fi').some((f) => f.name === 'AVERAGE'));
  assert.ok(
    searchFunctions('average', 'fi').some((f) => f.name === 'AVERAGE'),
    'English works in every language',
  );
  assert.deepEqual(searchFunctions('no such function'), []);
});

test('every function has a signature and parameters', () => {
  for (const f of functionList()) {
    assert.match(f.signature, new RegExp(`^${f.name.replace('.', '\\.')}\\(.*\\)$`), f.name);
  }
  assert.deepEqual(functionInfo('sumif')?.parameters, [
    { name: 'range', optional: false, rest: false },
    { name: 'criterion', optional: false, rest: false },
    { name: 'sum_range', optional: true, rest: false },
  ]);
  assert.equal(functionInfo('MAX')?.signature, 'MAX(...)');
  assert.deepEqual(parseParameters('TODAY()'), []);
  assert.equal(functionInfo('NOPE'), undefined);
});

test('call context and active parameter', () => {
  assert.deepEqual(callAt('IF(A2 > 3, '), { name: 'IF', argument: 1 });
  assert.deepEqual(callAt('IF(A2 > 3; SUM(B2:B4; '), { name: 'SUM', argument: 1 });
  assert.deepEqual(callAt('ROUND(SUM(B:B), '), { name: 'ROUND', argument: 1 });
  assert.deepEqual(callAt('COUNTIF([a, b], "x,y'), { name: 'COUNTIF', argument: 1 }, 'commas in names and strings');
  assert.deepEqual(callAt('com.microsoft.xlookup(1'), { name: 'XLOOKUP', argument: 0 });
  assert.equal(callAt('SUM(1) + '), null);
  const sumifs = functionInfo('SUMIFS')!.parameters;
  assert.equal(activeParameter(sumifs, 1), 1);
  assert.equal(activeParameter(sumifs, 5), 3, 'the ... placeholder repeats');
  assert.equal(activeParameter(functionInfo('ROUND')!.parameters, 4), 1);
});

test('languages: tags resolve, every translation is complete and keeps the code spans', () => {
  assert.equal(resolveLanguage('fi-FI'), 'fi');
  assert.equal(resolveLanguage('de'), 'de');
  assert.equal(resolveLanguage('pt-BR'), 'en');
  assert.equal(resolveLanguage(undefined), 'en');
  const code = (s: string) => [...s.matchAll(/`[^`]*`/g)].map((m) => m[0]).sort();
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang === 'en') continue;
    const t = TRANSLATIONS[lang];
    const keys = FUNCTION_DOCS.map((d) => d.names[0]!);
    assert.deepEqual(Object.keys(t.summaries).sort(), [...keys].sort(), `${lang}: one summary per registry row`);
    for (const d of FUNCTION_DOCS) {
      assert.deepEqual(code(t.summaries[d.names[0]!]!), code(d.summary), `${lang} ${d.names[0]}: code spans`);
    }
  }
  assert.equal(functionInfo('SUM', 'fi')?.summary, 'Summa.');
  assert.equal(functionInfo('SUM', 'fi')?.categoryTitle, 'Koostefunktiot');
  assert.equal(functionInfo('SUM', 'xx')?.summary, 'Sum.');
});
