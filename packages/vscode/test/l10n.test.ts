/** Every user-visible string of the extension is translated in every bundled language. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p)) as Record<string, string>;

test('manifest strings: every %key% has an English text and a translation in each language', () => {
  const keys = [...read('package.json').matchAll(/"%([\w.]+)%"/g)].map((m) => m[1]!);
  const en = json('package.nls.json');
  for (const k of keys) assert.ok(en[k], `package.nls.json: ${k}`);
  const files = readdirSync(new URL('..', import.meta.url)).filter((f) => /^package\.nls\.\w+\.json$/.test(f));
  assert.deepEqual(files.sort(), ['package.nls.de.json', 'package.nls.fi.json', 'package.nls.sv.json']);
  for (const f of files) assert.deepEqual(Object.keys(json(f)).sort(), Object.keys(en).sort(), f);
});

test('runtime strings: every vscode.l10n.t text is in each bundle', () => {
  const src = readdirSync(new URL('../src', import.meta.url))
    .map((f) => read(`src/${f}`))
    .join('\n');
  const texts = [...src.matchAll(/l10n\.t\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
  assert.ok(texts.length >= 5);
  for (const lang of ['fi', 'sv', 'de']) {
    const bundle = json(`l10n/bundle.l10n.${lang}.json`);
    assert.deepEqual(Object.keys(bundle).sort(), [...new Set(texts)].sort(), lang);
  }
});
