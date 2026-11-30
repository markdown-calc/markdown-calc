# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the packages use
[Semantic Versioning](https://semver.org/). Changes to the format itself are also listed in
[SPEC.md](SPEC.md).

The VS Code extension has its own changelog in
[packages/vscode/CHANGELOG.md](packages/vscode/CHANGELOG.md).

## [Unreleased]

### Added

* Formula assistance API for editors (`formulaContext`, `suggestFunctions`, `searchFunctions`,
  `functionInfo`, `callAt`) and function descriptions in Finnish, Swedish and German. The VS Code
  extension uses it for function suggestions, parameter hints and a function browser.
* Spreadsheet formulas in `<!-- calc -->` blocks with write-back of results; Mermaid charts from
  `<!-- chart -->` directives.
* Functions following OpenFormula: aggregates, conditional sums, rounding, logic, dates and times,
  lookups (`XLOOKUP`, `VLOOKUP`, `INDEX`, `MATCH`) and `TEXT`.
* References between tables (`rates!B2`), locales, front matter defaults.
* CLI (`markdown-calc --write`, `--check`, `--locale`, `--today`).
* Compatibility test against LibreOffice Calc (`npm run test:compat`).
* Quality checks: Biome lint and format, markdownlint, coverage, GitHub Actions workflows for CI,
  OpenFormula compatibility, editor version matrix (VS Code 1.90.0, stable, insiders), CodeQL,
  GitHub Pages and releases.
* Function registry (`packages/core/src/functions.ts`) from which the function tables of SPEC.md
  and README.md are generated (`npm run docs:generate`).
* Function namespaces: `MARKDOWNCALC.NAME` for markdown-calc's own functions; `COM.MICROSOFT.XLOOKUP` (the
  spelling of OpenDocument files) is accepted.
* Language server (`packages/language-server`): diagnostics, recalculation as formatting and code
  action, hovers, code lenses, the formula grid as inlay hints, completion and go to definition;
  tested in Neovim 0.10/0.11 and Emacs 29/30.
* Pandoc Lua filter and Quarto extension (`packages/pandoc`), tested with Pandoc 3.1 and 3.14 and
  Quarto 1.4 and 1.10.
* markdown-it and remark plugins (`packages/markdown-it`, `packages/remark`), tested against
  markdown-it 13–15 and unified 10–11.
* Obsidian plugin (`packages/obsidian`) with end-to-end tests in real Obsidian versions.
* Project site for GitHub Pages: landing page, specification, function directory (generated from
  the registry), playground and `spec.json`.
* Browser playground with shareable links, a GitHub Action (`markdown-calc --check` with annotations) and
  pre-commit hooks.
* SPEC.md 0.2: conformance levels, conventions (BCP 14), grammar and registries; `npm run
  spec:json` exports the conformance suite.
* Decision records in `decisions/`, ARCHITECTURE, GOVERNANCE (draft), RELEASING, CONTRIBUTING,
  SECURITY and Code of Conduct.

### Changed

* The project is renamed from `mdcalc` to `markdown-calc`: packages, CLI, the front matter key
  `markdown-calc:`, the function namespace `MARKDOWNCALC.` and editor settings (ADR 0016).
* Bar charts start their y axis at zero with a rounded maximum (Mermaid started it near the
  smallest value, which hid small bars).
* Logical results (comparisons, `AND`, `OR`, `NOT`, `TRUE`, `FALSE`) are written as `TRUE` and
  `FALSE` instead of 1 and 0; their values are still 1 and 0 (ADR 0014). Cells containing
  `TRUE` or `FALSE` are read as logical values.

### Deprecated

* `AVG()` and `MEAN()`: use `AVERAGE()`. They still work and give a warning.
