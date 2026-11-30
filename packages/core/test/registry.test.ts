/** The function registry is complete, every function is tested, and generated docs are current. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DEPRECATED_FUNCTIONS, FUNCTION_DOCS, FUNCTION_NAMES } from '../src/functions.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('every function is documented once', () => {
  const documented = FUNCTION_DOCS.flatMap((d) => d.names);
  assert.equal(new Set(documented).size, documented.length, 'a function is documented twice');
  for (const name of FUNCTION_NAMES) {
    assert.ok(documented.includes(name) || name in DEPRECATED_FUNCTIONS, `${name} has no documentation row`);
  }
});

test('every function is exercised by tests, the compatibility cases or SPEC.md examples', () => {
  const testDir = new URL('./', import.meta.url);
  const sources = [
    ...readdirSync(testDir)
      .filter((f) => f.endsWith('.test.ts') && f !== 'registry.test.ts')
      .map((f) => read(f)),
    read('compat/cases.txt'),
    read('../../../SPEC.md'),
  ].join('\n');
  const untested = FUNCTION_DOCS.flatMap((d) => d.names).filter((n) => !new RegExp(`\\b${n}\\(`).test(sources));
  assert.deepEqual(untested, []);
});

test('generated documentation is up to date', () => {
  const script = new URL('../../../scripts/generate-docs.ts', import.meta.url);
  const res = spawnSync(process.execPath, [fileURLToPath(script), '--check'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
});
