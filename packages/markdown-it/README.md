# markdown-it-markdown-calc

[markdown-it](https://github.com/markdown-it/markdown-it) plugin for
[markdown-calc](../../README.md): spreadsheet formulas and charts in plain Markdown tables. It
recalculates the source before markdown-it parses it, so rendered pages (VitePress, Eleventy,
HedgeDoc, …) always show up-to-date numbers.

```js
import MarkdownIt from 'markdown-it';
import markdownCalc from 'markdown-it-markdown-calc';

const md = new MarkdownIt().use(markdownCalc, { locale: 'fi-FI' });
const env = {};
const html = md.render(source, env);
env.markdownCalc.diagnostics; // formula errors and warnings
```

Options are those of the markdown-calc engine (`locale`, `decimal`, `today`) plus `onDiagnostics(list,
env)`. Charts are rendered as fenced `mermaid` code; add a Mermaid plugin or the Mermaid client
script to draw them. Supports markdown-it 13 and newer.
