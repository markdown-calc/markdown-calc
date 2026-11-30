# remark-mdcalc

[remark](https://github.com/remarkjs/remark) (unified) plugin for
[mdcalc](../../README.md): spreadsheet formulas and charts in plain Markdown tables. For
Docusaurus, Astro, Next.js/MDX and other unified pipelines.

```js
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMdcalc from 'remark-mdcalc';

unified().use(remarkParse).use(remarkGfm).use(remarkMdcalc, { mode: 'recalculate' }); // …
```

| Option | Default | |
|---|---|---|
| `mode` | `"recalculate"` | `"recalculate"` computes formulas and charts before the rest of the pipeline; `"check"` fails the build if a document is out of date |
| `failOnError` | `false` | Fail the build on formula errors (they are always reported as file messages) |
| `locale`, `decimal`, `today` | | Engine options |

Supports unified 10 and 11.
