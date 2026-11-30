/** Keeps the example reports honest: they must be up to date and free of errors. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { processMarkdown } from '../src/index.ts';

const dir = new URL('../../../examples/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');

for (const file of files) {
  test(`examples/${file} is up to date`, () => {
    const src = readFileSync(new URL(file, dir), 'utf8');
    const res = processMarkdown(src);
    assert.equal(res.output, src, `run: node packages/core/src/cli.ts --write examples/${file}`);
    const errors = res.diagnostics.filter((d) => d.severity === 'error');
    if (file === '08-errors.md') assert.ok(errors.length > 0, 'the error example should show errors');
    else assert.deepEqual(errors, []);
  });
}

test('examples exist', () => {
  assert.ok(files.length >= 10);
});
