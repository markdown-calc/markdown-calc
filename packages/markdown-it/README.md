# markdown-it-mdcalc

[markdown-it](https://github.com/markdown-it/markdown-it) plugin for
[mdcalc](../../README.md): spreadsheet formulas and charts in plain Markdown tables. It
recalculates the source before markdown-it parses it, so rendered pages (VitePress, Eleventy,
HedgeDoc, …) always show up-to-date numbers.

```js
import MarkdownIt from 'markdown-it';
import mdcalc from 'markdown-it-mdcalc';

const md = new MarkdownIt().use(mdcalc, { locale: 'fi-FI' });
const env = {};
const html = md.render(source, env);
env.mdcalc.diagnostics; // formula errors and warnings
```

Options are those of the mdcalc engine (`locale`, `decimal`, `today`) plus `onDiagnostics(list,
env)`. Charts are rendered as fenced `mermaid` code; add a Mermaid plugin or the Mermaid client
script to draw them. Supports markdown-it 13 and newer.
