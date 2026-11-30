/**
 * Builds the GitHub Pages site into site/:
 *
 *   /               landing page
 *   /spec/          SPEC.md as HTML
 *   /functions/     function directory, generated from the function registry
 *   /playground/    the browser playground (packages/playground, built first)
 *   /spec.json      the conformance suite
 *
 *   npm run build -w packages/playground && node scripts/build-site.ts
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { CATEGORY_TITLES, FUNCTION_DOCS, type FunctionCategory } from '../packages/core/src/functions.ts';

const root = new URL('../', import.meta.url);
const out = new URL('site/', root);
const repo = 'https://github.com/markdown-calc/markdown-calc';

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** GitHub-style heading anchors, so links such as SPEC.md#8-charts keep working. */
function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
}

const markdown = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      return `<h${depth} id="${slug(text)}">${text}</h${depth}>\n`;
    },
  },
});

const STYLE = `
:root { --bg:#fff; --fg:#1f2328; --muted:#59636e; --border:#d1d9e0; --panel:#f6f8fa; --accent:#0969da; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --bg:#0d1117; --fg:#e6edf3; --muted:#9198a1; --border:#3d444d; --panel:#151b23; --accent:#4493f8; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
header.top { border-bottom: 1px solid var(--border); padding: 12px 24px; display: flex; gap: 20px; align-items: baseline; flex-wrap: wrap; }
header.top a { color: var(--fg); text-decoration: none; }
header.top .brand { font-weight: 700; font-size: 18px; margin-right: 12px; }
main { max-width: 960px; margin: 0 auto; padding: 16px 24px 64px; }
a { color: var(--accent); }
code { background: var(--panel); padding: 1px 5px; border-radius: 4px; font-size: 90%; }
pre { background: var(--panel); padding: 12px; border-radius: 6px; overflow-x: auto; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; margin: 12px 0; display: block; overflow-x: auto; }
th, td { border: 1px solid var(--border); padding: 4px 10px; vertical-align: top; }
th { background: var(--panel); }
.hero { padding: 24px 0 8px; }
.hero h1 { font-size: 36px; margin: 0 0 8px; }
.hero p { font-size: 19px; color: var(--muted); margin: 0 0 16px; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin: 24px 0; }
.card { border: 1px solid var(--border); border-radius: 8px; padding: 16px; text-decoration: none; color: var(--fg); }
.card strong { display: block; color: var(--accent); margin-bottom: 4px; }
.tag { font-size: 12px; color: var(--muted); border: 1px solid var(--border); border-radius: 10px; padding: 0 6px; margin-left: 6px; }
@media (max-width: 640px) { main, header.top { padding-left: 16px; padding-right: 16px; } .hero h1 { font-size: 28px; } }
`;

function page(title: string, body: string, base: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<header class="top">
  <a class="brand" href="${base}">markdown-calc</a>
  <a href="${base}playground/">Playground</a>
  <a href="${base}spec/">Specification</a>
  <a href="${base}functions/">Functions</a>
  <a href="${repo}">GitHub</a>
</header>
<main>
${body}
</main>
</body>
</html>
`;
}

function landing(): string {
  const example = `| Item      | Qty | Price | Total |
|-----------|----:|------:|------:|
| Coffee    |   3 |  4.50 | 13.50 |
| Bun       |   2 |  3.00 |  6.00 |
| **Total** |   5 |       | 19.50 |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
-->`;
  return page(
    'markdown-calc: spreadsheet formulas for Markdown tables',
    `<section class="hero">
<h1>Spreadsheet formulas for plain Markdown tables</h1>
<p>Write formulas in a comment below a table. markdown-calc writes the results into the table and draws
charts with Mermaid, so the file shows the right numbers on GitHub, in Pandoc, Obsidian, VS Code
and everywhere else.</p>
</section>
<pre><code>${escapeHtml(example)}</code></pre>
<div class="cards">
  <a class="card" href="playground/"><strong>Try it in the browser</strong>Edit a table and see the recalculated Markdown, the preview and the charts.</a>
  <a class="card" href="spec/"><strong>Read the specification</strong>The format, with examples that double as a conformance suite.</a>
  <a class="card" href="functions/"><strong>Browse the functions</strong>${FUNCTION_DOCS.flatMap((d) => d.names).length} functions following OpenFormula and Excel.</a>
  <a class="card" href="${repo}"><strong>Use it</strong>CLI, VS Code, Obsidian, a language server for other editors, markdown-it and remark plugins.</a>
</div>
<h2>Install</h2>
<pre><code>npx markdown-calc --write report.md      # recalculate
npx markdown-calc --check docs/*.md      # in CI</code></pre>`,
    './',
  );
}

function functions(): string {
  const order: FunctionCategory[] = ['aggregate', 'conditional', 'math', 'logic', 'date', 'lookup', 'text'];
  const inline = (s: string) => markdown.parseInline(s) as string;
  const sections = order.map((c) => {
    const rows = FUNCTION_DOCS.filter((d) => d.category === c)
      .map(
        (d) =>
          `<tr><td>${inline(d.syntax)}${d.openFormula === false ? '<span class="tag">Excel</span>' : ''}</td><td>${inline(d.summary)}</td></tr>`,
      )
      .join('\n');
    return `<h2 id="${c}">${CATEGORY_TITLES[c]}</h2>\n<table><thead><tr><th>Function</th><th>Result</th></tr></thead><tbody>\n${rows}\n</tbody></table>`;
  });
  return page(
    'markdown-calc functions',
    `<h1>Functions</h1>
<p>Function names, arguments and defaults follow OpenFormula (OpenDocument 1.3 part 4), the formula
language of LibreOffice Calc, and Excel. Functions marked <span class="tag">Excel</span> are not in
OpenFormula. Names are case-insensitive. See the <a href="../spec/">specification</a> for
references, dates and number formats.</p>
${sections.join('\n')}`,
    '../',
  );
}

function spec(): string {
  const text = readFileSync(new URL('SPEC.md', root), 'utf8')
    // Links to repository files point to GitHub.
    .replace(/\]\((?!https?:|#)([^)]+)\)/g, `](${repo}/blob/main/$1)`);
  return page('markdown-calc specification', markdown.parse(text) as string, '../');
}

const playground = new URL('packages/playground/dist/', root);
if (!existsSync(new URL('index.html', playground))) {
  throw new Error('Build the playground first: npm run build -w packages/playground');
}
rmSync(out, { recursive: true, force: true });
for (const dir of ['', 'spec/', 'functions/', 'playground/']) mkdirSync(new URL(dir, out), { recursive: true });
writeFileSync(new URL('index.html', out), landing());
writeFileSync(new URL('spec/index.html', out), spec());
writeFileSync(new URL('functions/index.html', out), functions());
cpSync(playground, new URL('playground/', out), { recursive: true });
execFileSync(process.execPath, [
  fileURLToPath(new URL('scripts/export-spec.ts', root)),
  fileURLToPath(new URL('spec.json', out)),
]);
console.log('built site/');
