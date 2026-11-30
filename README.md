# markdown-calc

Spreadsheet formulas and charts for plain Markdown tables.

Write formulas in an HTML comment below a table. `markdown-calc` computes the results, **writes them
into the table** and generates [Mermaid](https://mermaid.js.org/) charts from the data. The
file stays ordinary GitHub Flavored Markdown, so the report shows the right numbers on GitHub,
GitLab, in Pandoc, Obsidian, VS Code or anywhere else, with or without markdown-calc installed.

```markdown
| Product   | Qty |  Price | Total |
|-----------|----:|-------:|------:|
| Coffee    |   3 | 4,50 € |       |
| Bun       |   2 | 3,00 € |       |
| **Total** |     |        |       |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
-->

<!-- chart x=Product y=Total title="Sales" -->
```

After `markdown-calc --write report.md`:

````markdown
| Product   | Qty |  Price |   Total |
|-----------|----:|-------:|--------:|
| Coffee    |   3 | 4,50 € | 13,50 € |
| Bun       |   2 | 3,00 € |  6,00 € |
| **Total** |   5 |        | 19,50 € |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
-->

<!-- chart x=Product y=Total title="Sales" -->
```mermaid
xychart-beta
  title "Sales"
  x-axis "Product" ["Coffee", "Bun"]
  y-axis "Total" 0 --> 15
  bar [13.5, 6]
```
````

Try it in the browser: the [project site](https://markdown-calc.github.io/markdown-calc/) has a
playground that shows the input, the recalculated Markdown and a preview with charts, the
specification and a function directory.

## Why

There are many spreadsheet plugins for Markdown tables, but each one is tied to a single
editor (Obsidian, Joplin, Emacs, VS Code), uses its own syntax, and often shows the formula
instead of the value anywhere else. markdown-calc aims to be the shared, editor-independent part:

* **A specification** with conformance examples: [SPEC.md](SPEC.md).
* **A core library** (TypeScript, MIT, no runtime dependencies) that editors and site
  generators can embed.
* **A CLI** for writing, pre-commit hooks and CI (`markdown-calc --check`).
* **Write-back:** values live in the file, so nothing depends on a renderer.

## Formulas in brief

| Statement | Meaning |
|---|---|
| `D = B * C` | Column formula, applied to every data row |
| `[Total] = [Qty] * [Price]` | The same with header names |
| `D5 = SUM(D2:D4)` | Cell formula; a row with an aggregate becomes a *summary row* |
| `B5 = AVERAGE(B:B)` | `B:B` = the data rows of column B (summary rows excluded) |
| `E = B / SUM(B2:B4) :: 0.0 %` | Explicit number format |

| `F = SUM(B@:E@)` | Row total: `B@` is column B on the row being calculated |
| `B6:E6 = SUM(@:@)` | Column totals: `@` is the column being calculated |
| `C9 = SUMIF(B2:B8, "Done", C2:C8)` | Conditional sum (criteria `">10"`, `"<>x"`, `"A*"`, …) |
| `D = C - B` | Days between two dates; `C - B` on clock times gives a duration |
| `E = B :: dddd d.m.yyyy` | Date pattern with locale month and weekday names |
| `C = XLOOKUP(A, rates![Person], rates![Rate])` | Value from another table (`<!-- calc name=rates -->`) |

Functions:

<!-- generated: function-list -->
* Aggregates: `SUM`, `AVERAGE`, `MIN`, `MAX`, `MEDIAN`, `COUNT`, `COUNTA`, `COUNTBLANK`, `PRODUCT`, `SUMPRODUCT`, `STDEV`, `VAR`, `STDEVP`, `VARP`
* Conditional: `SUMIF`, `COUNTIF`, `AVERAGEIF`, `SUMIFS`, `COUNTIFS`, `AVERAGEIFS`
* Rounding and math: `ROUND`, `ROUNDUP`, `ROUNDDOWN`, `TRUNC`, `INT`, `CEILING`, `FLOOR`, `MOD`, `POWER`, `SQRT`, `SIGN`, `ABS`
* Logic: `IF`, `IFERROR`, `AND`, `OR`, `NOT`
* Dates and times: `DATE`, `TIME`, `TODAY`, `NOW`, `YEAR`, `MONTH`, `DAY`, `HOUR`, `MINUTE`, `SECOND`, `WEEKDAY`, `ISOWEEKNUM`, `EDATE`, `EOMONTH`, `DAYS`, `DATEDIF`, `NETWORKDAYS`, `WORKDAY`
* Lookup: `XLOOKUP`, `VLOOKUP`, `INDEX`, `MATCH`
* Text: `TEXT`
<!-- /generated -->

Operators: `+ - * / ^ %`, comparisons, `&`, with the precedence of Excel and LibreOffice.
Arguments may be separated by `,` or `;` and `$` signs are ignored, so formulas can be pasted
from a spreadsheet. Functions follow OpenFormula, the formula standard of OpenDocument; see
[SPEC.md §10.1](SPEC.md#101-openformula-and-libreoffice-calc).

You can also type `=SUM(B2:B4)` straight into a cell; markdown-calc moves the formula into the calc
block and writes the result in its place.

Numbers such as `1 234,50 €`, `$1,234.50`, `24 %` and `5 pcs` are understood, and results keep
the cell's currency, unit, emphasis and grouping.

The decimal separator of a table is chosen in this order:

1. `<!-- calc decimal=, -->`: the calc block attribute,
2. front matter for the whole document,
3. the locale (`locale=fi-FI`, see [Dates and times](#dates-and-times)),
4. detected from the table's numbers (`4,50` → comma),
5. the tool default (`--decimal` in the CLI, `markdown-calc.decimal` in VS Code, otherwise `.`).

```yaml
---
markdown-calc:
  decimal: ","
  thousands: space
---
```

Numbers *inside formulas* always use `.` (`B * 1.24`), because `,` separates function
arguments.

## Dates and times

Cells such as `2026-11-30`, `30.11.2026`, `11/30/2026`, `14:30`, `2:30 PM` and `37:30` are
dates, times and durations. They work with ordinary arithmetic (`End - Start` is a number of
days, `Out - In` a duration) and are written back in the table's style or with a pattern such
as `:: dddd d. mmmm yyyy`.

A **locale** sets number formats, the order of slash dates, dotted times (`14.30`), default
patterns and month and weekday names, from the Unicode CLDR data built into Node.js:

```markdown
<!-- calc locale=fi-FI
D = C - B
E = B :: dddd d. mmmm yyyy      → maanantai 30. marraskuuta 2026
-->
```

`TODAY()` and `NOW()` use a fixed date (`today=2026-11-30` in the calc block or front matter,
or `--today`) so that the file does not change from day to day. `WEEKDAY` numbers days exactly
like Excel (default Sunday = 1; `WEEKDAY(d, 2)` makes Monday 1). See
[SPEC.md §6](SPEC.md#6-dates-and-times).

## References between tables

A table named in its calc block (`<!-- calc name=rates -->`, which is all a data-only table
needs) can be read from any other table in the document with `rates!B2`, `rates!B2:C5` or
`rates![Rate]` (the data rows of a column). Lookups join rows by a key:

```markdown
<!-- calc
B = SUMIF(hours![Person], A, hours![Hours])      ← hours per person from time entries
C = XLOOKUP(A, rates![Person], rates![Rate], 0)  ← the person's rate
D = B * 24 * C
-->
```

Tables may refer to tables above or below them; cycles across tables are reported as
`#CYCLE!`. See [SPEC.md §2.3](SPEC.md#23-referring-to-other-tables) and
[examples/11-cross-table-references.md](examples/11-cross-table-references.md).

## Charts

```markdown
<!-- chart type=bar x=Month bar=Sales line=Costs title="Q1" ylabel="€" -->
<!-- chart type=pie x=Category y=Hours showdata=true -->
```

Charts plot the nearest table above (or `table=name`), skip summary rows, and are regenerated
on every run. Durations are plotted in hours. See [SPEC.md §8](SPEC.md#8-charts) for all
attributes.

## Other editors (language server)

[packages/language-server](packages/language-server) is a Language Server Protocol server with
diagnostics, recalculation as formatting, hovers, code lenses, the formula grid as inlay hints,
completion and go to definition. Its README has setup snippets for Neovim, Emacs, Helix, Zed,
Sublime Text and JetBrains IDEs; Neovim and Emacs are tested in CI.

## Obsidian

The plugin in [packages/obsidian](packages/obsidian) recalculates notes on command or after a
pause in typing and shows formula errors in the status bar. Obsidian draws the charts.

## VS Code

The extension in [packages/vscode](packages/vscode) recalculates on save, shows the formula
of a cell on hover, lists formula errors in the Problems panel, adds a code lens to each calc
block and draws a formula grid (row numbers and column letters A, B, C…) around tables that
have a calc block. Build and install it locally:

```sh
npm run package -w packages/vscode
code --install-extension packages/vscode/markdown-calc-vscode.vsix
```

## CLI

```sh
markdown-calc report.md                 # print the recalculated file
markdown-calc --write docs/*.md         # update files in place
markdown-calc --check docs/*.md         # CI: exit 1 if out of date or a formula has errors
markdown-calc --decimal , report.md     # default decimal separator when a table doesn't show one
markdown-calc --locale fi-FI report.md  # default locale for number and date formats
markdown-calc --today 2026-11-30 a.md   # value of TODAY() and NOW() (or "now")
```

Diagnostics are printed as `file:line: error: message`.

## Site generators and reports

* **markdown-it** (VitePress, Eleventy, HedgeDoc): [markdown-it-markdown-calc](packages/markdown-it).
* **remark / unified** (Docusaurus, Astro, MDX): [remark-markdown-calc](packages/remark), which can also
  fail a build when a document is out of date.
* **Pandoc** (PDF, Word): the [Lua filter](packages/pandoc) recalculates during conversion, or
  recalculate first with the CLI. Charts need a Mermaid filter such as `mermaid-filter`.

  ```sh
  pandoc -f gfm --lua-filter packages/pandoc/markdown-calc.lua report.md -o report.pdf   # also a Quarto extension
  markdown-calc report.md | pandoc -f gfm -o report.docx
  ```

## Continuous integration

Check in CI that every document is up to date and free of formula errors, with errors shown as
pull request annotations:

```yaml
# .github/workflows/docs.yml
on: [push, pull_request]
jobs:
  markdown-calc:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: markdown-calc/markdown-calc@v0
        with:
          files: '**/*.md'    # also: locale, decimal, today, write
```

Or as a [pre-commit](https://pre-commit.com) hook:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/markdown-calc/markdown-calc
    rev: v0.2.0
    hooks:
      - id: markdown-calc-check     # or markdown-calc-write to recalculate on commit
```

## Library

```ts
import { processMarkdown } from 'markdown-calc';

const { output, changed, diagnostics } = processMarkdown(markdown, { decimal: ',' });
```

## Repository layout

```text
SPEC.md               specification; its examples are the conformance tests
packages/core/        markdown-calc: library + CLI (npm package "markdown-calc", no runtime dependencies)
packages/vscode/      VS Code extension; bundles the core with esbuild
examples/             sample reports
```

The extension only depends on the core's public API (`processMarkdown`), so other
integrations (Obsidian, remark, Pandoc) can be added as sibling packages.

## Development

Requires Node.js 22.18 or newer (TypeScript runs natively, no build step needed in development).

```sh
npm install
npm test              # core unit tests + SPEC.md examples + extension tests
npm run test:compat   # compare about 120 formulas with LibreOffice Calc (needs soffice; skipped otherwise)
npm run typecheck
npm run build         # core dist/ and extension bundle
node packages/core/src/cli.ts examples/report.md
```

## Roadmap

* [x] Core: parser, formula engine, number formats, write-back, CLI
* [x] Mermaid charts (bar, line, pie)
* [x] VS Code extension: recalculate on save, hover to see formulas, diagnostics
* [x] Conditional and statistical functions, this-row / this-column ranges, front matter defaults
* [x] Dates, times and durations with locale formats
* [ ] Publish to npm and the VS Code Marketplace
* [ ] Read Advanced Tables / Org-mode `TBLFM` formulas
* [x] References between tables and lookup functions
* [ ] remark / markdown-it plugins, Obsidian plugin, Pandoc filter
* [ ] Tables inside lists and block quotes

## License

MIT for everything: the specification, the code, the documentation and the examples
([LICENSE](LICENSE)). Implement the format, copy the specification text or the examples into
your own project, or merge them into a larger one; just keep the copyright notice.
