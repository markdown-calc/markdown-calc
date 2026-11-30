import { test } from 'node:test';
import assert from 'node:assert/strict';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import remarkMarkdownCalc from '../src/index.ts';

const SOURCE = '| a | b |\n|---|---|\n| 2 | |\n<!-- calc: B = A * 3 -->\n';

const pipeline = (options = {}) =>
  unified().use(remarkParse).use(remarkGfm).use(remarkMarkdownCalc, options).use(remarkStringify);

test('recalculates before the rest of the pipeline', async () => {
  const file = await pipeline().process(SOURCE);
  assert.match(String(file), /\| 2 \| 6 \|/);
});

test('check mode fails on an out-of-date document', async () => {
  await assert.rejects(pipeline({ mode: 'check' }).process(SOURCE), /out of date/);
  const upToDate = '| a | b |\n|---|---|\n| 2 | 6 |\n<!-- calc: B = A * 3 -->\n';
  const file = await pipeline({ mode: 'check' }).process(upToDate);
  assert.equal(file.messages.length, 0);
});

test('formula errors become file messages, or fail the build', async () => {
  const bad = '| a | b |\n|---|---|\n| 0 | |\n<!-- calc: B = 1 / A -->\n';
  const file = await pipeline().process(bad);
  assert.deepEqual(
    file.messages.map((m) => [m.reason, m.line]),
    [['markdown-calc: B2: #DIV/0!', 3]],
  );
  await assert.rejects(pipeline({ failOnError: true }).process(bad), /formula errors|#DIV\/0!/);
});
