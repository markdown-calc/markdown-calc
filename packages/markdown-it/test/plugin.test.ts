import { test } from 'node:test';
import assert from 'node:assert/strict';
import MarkdownIt from 'markdown-it';
import markdownCalc, { type MarkdownCalcEnv } from '../src/index.ts';

const SOURCE = '| a | b |\n|---|---|\n| 2 | |\n| 0 | |\n<!-- calc: B = 10 / A -->\n\n<!-- chart y=B -->\n';

test('renders recalculated tables', () => {
  const env: { markdownCalc?: MarkdownCalcEnv } = {};
  const html = new MarkdownIt().use(markdownCalc).render(SOURCE, env);
  assert.match(html, /<td>2<\/td>\s*<td>5<\/td>/);
  assert.match(html, /<td>#DIV\/0!<\/td>/);
  assert.match(html, /language-mermaid/);
  assert.equal(env.markdownCalc?.changed, true);
  assert.deepEqual(
    env.markdownCalc?.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message),
    ['B3: #DIV/0!'],
  );
});

test('passes options to the engine and reports diagnostics', () => {
  const seen: string[] = [];
  const md = new MarkdownIt().use(markdownCalc, {
    locale: 'fi-FI',
    onDiagnostics: (d) => seen.push(...d.map((x) => x.message)),
  });
  const html = md.render('| a | b |\n|---|---|\n| 1 | |\n<!-- calc: B = A / 4 -->\n', {});
  assert.match(html, /<td>0,25<\/td>/);
  assert.deepEqual(seen, []);
});

test('documents without calc blocks are unchanged', () => {
  const plain = '# Title\n\n| a |\n|---|\n| =1 |\n';
  assert.equal(new MarkdownIt().use(markdownCalc).render('# Title\n'), new MarkdownIt().render('# Title\n'));
  assert.match(new MarkdownIt().use(markdownCalc).render(plain), /<td>1<\/td>/); // `=` cells are formulas
});
