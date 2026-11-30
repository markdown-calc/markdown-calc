# Architecture

This document explains how the reference implementation is put together, for contributors and
for anyone porting the format to another language. The format itself is defined in
[SPEC.md](SPEC.md); the reasons behind the main choices are in [decisions/](decisions/README.md).

## Packages

| Package | Role |
|---|---|
| `packages/core` (`markdown-calc` on npm) | Library and CLI. No runtime dependencies; runs in Node.js and browsers. |
| `packages/vscode` | VS Code extension; bundles the core with esbuild and uses only its public API. |
| `packages/language-server` | LSP server (`markdown-calc-language-server --stdio`) for Neovim, Emacs, Helix, Zed, Sublime Text, JetBrains IDEs. |
| `packages/pandoc` | Pandoc Lua filter that runs the CLI on the input before conversion. |
| `packages/markdown-it`, `packages/remark` | Plugins for markdown-it and remark/unified pipelines (site generators). |
| `packages/obsidian` | Obsidian plugin; bundles the core; recalculates with minimal editor edits. |
| `packages/playground` | Browser playground (GitHub Pages): the core bundled for the browser, a Markdown preview without raw HTML, Mermaid charts, shareable links. |

Editor and tool integrations are separate packages that depend on the core (or, later, on a
language server built on it).

## Processing a document

`processMarkdown(text, options)` in `src/index.ts` is the whole public entry point:

```text
text ──► lines, fenced code mask, front matter (defaults)
     ──► findTables (table.ts)             GFM pipe tables outside code
     ──► pass 1: calc blocks and names     findCalcBlock, name registry (DocContext.headers)
     ──► pass 2: prepareTable (calc.ts)    parse statements of every table
     ──► pass 3: finish, in document order evaluate, write results, render the table
     ──► chart directives (chart.ts)       Mermaid blocks from the computed tables
     ──► edits applied bottom-up           output text, diagnostics, editor metadata
```

Parsing every table before computing anything (pass 2) is what allows formulas to refer to
tables further down the document. Evaluation is lazy and memoised per cell, with one shared set
of cells "being evaluated" for the whole document, so cycles are detected across tables.

The result also carries metadata for editors: the formula behind each computed cell
(`formulaCells`), calc blocks and chart directives (`regions`) and table positions with their
summary rows (`tables`).

## Modules of the core

| Module | Responsibility |
|---|---|
| `table.ts` | Finds pipe tables, splits rows (honouring `\|`), renders them back. Aligned tables are re-padded; compact tables only get their changed rows rewritten. |
| `formula.ts` | Lexer and recursive-descent parser for statements and expressions; references (`B2`, `[Name]`, `B@`, `@2`, `rates!B2`); operator precedence of OpenFormula. |
| `functions.ts` | Function registry: names and documentation. The parser's list of functions and the documentation tables are generated from it. |
| `functions.i18n.ts` | Translations of the function documentation (Finnish, Swedish, German); a test keeps them complete. |
| `assist.ts` | Formula assistance for editors: where the cursor is in a formula, ranked function suggestions, search, signatures and the argument under the cursor. |
| `calc.ts` | Calc blocks and attributes, summary rows, evaluation of expressions and functions, criteria, lookups, writing values back with formats. |
| `number.ts` | Reading and writing numbers: decimal and thousands separators, currencies, units, percentages, `::` number patterns. |
| `datetime.ts` | Calendar arithmetic (day numbers from 1899-12-30), parsing and formatting dates, times and durations, locale information from `Intl`. |
| `chart.ts` | Chart directives and Mermaid output. |
| `text.ts` | Display width, emphasis wrappers, plain text of cells. |
| `cli.ts` | The `markdown-calc` command. |

## Values

Every cell evaluates to a `Val`:

* `num`: a number with **hints** used when it is written back:
  * `dec`: decimals of the inputs (prices with 2 decimals give results with 2 decimals);
  * `unit`: prefix, suffix and thousands separator (`€`, `$`, `kg`) carried through arithmetic;
  * `kind` and `tpat`: date, time, datetime or duration, and the display pattern of the source;
  * `fixed`: exact decimals from `ROUND` and friends.
* `str`, `empty`, `err` (spreadsheet error codes).

Arithmetic combines hints (`unitAdd`, `unitMul`, `temporalArithmetic`). Writing a result
(`renderValue`) chooses the format in this order: the `::` pattern of the statement, the style
already in the target cell, the hints of the value, the defaults of the table and locale.

## Tables, rows and settings

* **Summary rows** are found from the statements before evaluation (rows aggregated over
  ranges, and rows derived from them). Column formulas and `B:B` ranges use the remaining data
  rows.
* **Settings** (decimal separator, thousands separator, locale, `today`) are resolved per table:
  calc block attribute, then front matter, then the locale, then detection from the table and
  the document, then the tool options.

## VS Code extension

`packages/vscode/src/extension.ts` wires the core into the editor:

* an `Analyzer` caches `processMarkdown` results per document version and settings;
* recalculation (save or command) replaces only the changed span (`minimalEdit` in `logic.ts`);
* diagnostics, hovers, code lenses and the formula grid (decorations) read the result metadata.

Editor-independent helpers live in `logic.ts` so that they can be tested without VS Code.

## Tests

| Layer | Where | What |
|---|---|---|
| Specification | `SPEC.md` via `test/spec.test.ts` | Every example, plus idempotency |
| Unit | `packages/core/test/*.test.ts` | Parser, numbers, dates, functions, references |
| Documents | `test/examples.test.ts`, `test/registry.test.ts` | Examples up to date; registry complete and tested; generated docs current |
| Compatibility | `test/compat/` (`npm run test:compat`) | Formulas compared with LibreOffice Calc |
| Extension, fake API | `packages/vscode/test/*.test.ts` | Extension logic against a fake `vscode` module |
| Extension, real editor | `packages/vscode/test/integration/` (`npm run test:vscode`) | The extension in real VS Code versions (CI matrix) |

## Porting the format

A port needs the parts in the table of modules above except the CLI and charts (if it does not
implement the Charts level). Start with the conformance suite (`npm run spec:json`): its examples
are tagged with conformance levels. The subtle parts, in the order they usually surprise:

1. decimal hints when writing results (`4.50 * 3` is `13.50`);
2. summary rows and data rows;
3. settings precedence and decimal detection;
4. date serial numbers and the rules for combining times and durations;
5. idempotency: the output of a run must not change on the next run.
