# markdown-calc Pandoc filter

A [Pandoc](https://pandoc.org) Lua filter that recalculates markdown-calc formulas and charts in the
Markdown input before conversion, so PDF, Word and HTML reports always show up-to-date numbers.

```sh
npm install -g markdown-calc
pandoc -f gfm --lua-filter markdown-calc.lua report.md -o report.pdf
```

| Environment variable | |
|---|---|
| `MARKDOWN_CALC_COMMAND` | Command that runs the markdown-calc CLI (default `markdown-calc`), e.g. `npx --yes markdown-calc` |
| `MARKDOWN_CALC_LOCALE`, `MARKDOWN_CALC_TODAY`, `MARKDOWN_CALC_DECIMAL` | Engine options |
| `MARKDOWN_CALC_CHECK=1` | Fail instead of recalculating when a document is out of date (for CI) |

The filter reads the input files given to Pandoc (not standard input) and replaces the document
with the recalculated one, read as GitHub Flavored Markdown with front matter (`.qmd`/`.Rmd` files
and Quarto as Pandoc's Markdown; `MARKDOWN_CALC_READER` overrides it). Metadata from the command line is
kept. Charts stay Mermaid code blocks; add a Mermaid filter such as
`mermaid-filter` to draw them. Tested with Pandoc 3.1 and newer (`test/run.sh`).

## Quarto

The same filter is packaged as a Quarto extension in `_extensions/markdown-calc` (Quarto 1.4+). Copy
the folder into your project's `_extensions/` and add it to the document:

```yaml
---
title: Report
filters:
  - markdown-calc
---
```

Quarto features such as callouts and cross-references are kept (`test/quarto/run.sh`).
