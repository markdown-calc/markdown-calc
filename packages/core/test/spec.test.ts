/**
 * Runs the numbered examples in SPEC.md, in the style of the CommonMark spec:
 *
 * ```````````````````````````````` example
 * input markdown
 * .
 * expected output
 * ````````````````````````````````
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { processMarkdown } from '../src/index.ts';

const FENCE = '`'.repeat(32);
const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
const lines = spec.split('\n');

let n = 0;
let section = '';
for (let i = 0; i < lines.length; i++) {
  const line = lines[i]!;
  if (/^#{2,3} /.test(line)) section = line.replace(/^#+ /, '');
  if (line !== `${FENCE} example`) continue;
  const start = i + 1;
  let end = start;
  while (lines[end] !== FENCE) end++;
  const body = lines.slice(start, end);
  const sep = body.indexOf('.');
  const input = `${body.slice(0, sep).join('\n').replace(/→/g, '\t')}\n`;
  const expected = `${body
    .slice(sep + 1)
    .join('\n')
    .replace(/→/g, '\t')}\n`;
  n++;
  const num = n;
  const startLine = start;
  test(`SPEC example ${num} (line ${startLine}, ${section})`, () => {
    const first = processMarkdown(input);
    assert.equal(first.output, expected);
    // Idempotency: running again on the output changes nothing.
    assert.equal(processMarkdown(first.output).output, first.output);
  });
  i = end;
}

test('SPEC.md contains examples', () => {
  assert.ok(n > 10, `found only ${n} examples`);
});
