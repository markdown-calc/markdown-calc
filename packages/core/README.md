# markdown-calc

Spreadsheet formulas and Mermaid charts for plain Markdown tables: the core library and CLI.

Write formulas in an HTML comment below a table. markdown-calc writes the results into the
table, so the file shows the right numbers everywhere: on GitHub, in Pandoc, Obsidian, VS Code
and any other Markdown tool.

```markdown
| Item      | Qty | Price | Total |
|-----------|----:|------:|------:|
| Coffee    |   3 |  4.50 | 13.50 |
| Bun       |   2 |  3.00 |  6.00 |
| **Total** |   5 |       | 19.50 |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
-->
```

## CLI

Requires Node.js 22.18 or newer.

```sh
npx markdown-calc --write report.md     # recalculate in place
npx markdown-calc --check docs/*.md     # in CI: fail if a file is out of date or has errors
npx markdown-calc report.md             # print the recalculated document
```

Options: `--locale fi-FI` (number and date formats), `--decimal ,` (decimal separator when a
table does not reveal it), `--today 2026-11-30` (value of `TODAY()`), `--quiet`. Run
`markdown-calc --help` for the full list.

## Library

```js
import { processMarkdown } from 'markdown-calc';

const result = processMarkdown(source, { locale: 'en-US' });
result.output;      // the recalculated Markdown
result.changed;     // whether anything changed
result.diagnostics; // formula errors and warnings with line numbers
```

The package has no runtime dependencies and runs in Node.js and browsers.

## More

* [Project README](https://github.com/markdown-calc/markdown-calc#readme): editors (VS Code,
  Obsidian, language server), site generators and Pandoc
* [Specification](https://github.com/markdown-calc/markdown-calc/blob/main/SPEC.md): the format,
  references, functions, numbers, dates and charts
* [Playground](https://markdown-calc.github.io/markdown-calc/playground/)

MIT licensed.
