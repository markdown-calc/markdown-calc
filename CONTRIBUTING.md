# Contributing to markdown-calc

Thank you for helping! markdown-calc is both a **format** (described in [SPEC.md](SPEC.md)) and its
reference implementation. Changes to either are welcome; this guide explains how to make them so
that they can be reviewed and merged quickly.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Please report
security issues privately as described in [SECURITY.md](SECURITY.md).

## Getting started

Requirements: Node.js 22.18 or newer. LibreOffice is optional (for the compatibility test).

```sh
npm ci
npm run check        # everything CI checks: lint, format, typecheck, tests, documentation
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests, every example in SPEC.md, the example documents, extension tests |
| `npm run lint` | Biome (TypeScript, JSON) and markdownlint (documentation) |
| `npm run format` | Formats code with Biome (Markdown tables are formatted by markdown-calc itself) |
| `npm run typecheck` | TypeScript type checking |
| `npm run coverage` | Core test coverage (minimum 90 % of lines) |
| `npm run docs:generate` | Writes the generated parts of SPEC.md and README.md (function tables) |
| `npm run site` | Builds the GitHub Pages site into `site/` |
| `npm run check:docs` | Checks the generated parts and runs `markdown-calc --check` on README, SPEC and the examples |
| `npm run test:compat` | Evaluates about 120 formulas in markdown-calc and LibreOffice Calc (needs `soffice`) |
| `npm run test:vscode -w packages/vscode` | Runs the extension in a real VS Code (`VSCODE_VERSION=1.90.0`, `stable` or `insiders`) |
| `npm run demo -w packages/vscode` | Re-records the README animations (`packages/vscode/images/*.gif`) in a real VS Code; needs Docker. Run it when a feature they show changes. |
| `npm run test:obsidian -w packages/obsidian` | Runs the plugin in real Obsidian versions (`OBSIDIAN_VERSIONS=earliest/earliest,latest/latest`) |
| `node packages/core/src/cli.ts file.md` | Runs the CLI from source |

TypeScript runs natively in Node.js; there is no build step for development.

## Repository layout

```text
SPEC.md                  the format; its examples are the conformance tests
packages/core/           library and CLI ("markdown-calc" on npm), no runtime dependencies
  src/functions.ts       function registry (names and documentation)
  src/formula.ts         formula lexer and parser
  src/calc.ts            evaluation of calc blocks, functions, writing results
  src/datetime.ts        dates, times, durations, locales
  src/chart.ts           Mermaid charts
  src/table.ts           GFM table parsing and rendering
  test/compat/           LibreOffice compatibility test and its cases
packages/vscode/         VS Code extension (bundles the core)
packages/playground/     browser playground, published to GitHub Pages
packages/obsidian/       Obsidian plugin (end-to-end tests in real Obsidian versions)
packages/language-server/ language server (protocol tests; Neovim and Emacs tests)
packages/markdown-it/    markdown-it plugin
packages/remark/         remark (unified) plugin
packages/pandoc/         Pandoc Lua filter (test/run.sh needs pandoc and node)
examples/                example documents (kept up to date by a test)
decisions/               architecture decision records
scripts/                 documentation generator
.github/workflows/       CI, compatibility, editor matrix, CodeQL, release
```

## Kinds of contributions

### Fixing a bug

1. Add a failing test that shows the bug: a SPEC.md example if the specified behaviour is wrong,
   otherwise a unit test in `packages/core/test/`.
2. Fix it, run `npm run check`.

### Adding or changing a function

Function names, arguments, defaults and results follow
[OpenFormula](https://docs.oasis-open.org/office/OpenDocument/v1.3/os/part4-formula/OpenDocument-v1.3-os-part4-formula.html)
first and Excel second. Open a *Function request* issue first if the function is not in either.

1. Add a row to the function registry, `packages/core/src/functions.ts` (names, signature,
   summary, category). The parser accepts the function from then on.
2. Implement it in `packages/core/src/calc.ts`.
3. Run `npm run docs:generate`: it writes the function tables of SPEC.md and the list in
   README.md from the registry. CI fails if they are out of date.
4. Add unit tests (`packages/core/test/functions.test.ts` or a topic test file). A test checks that
   every function in the registry is used by a test, a compatibility case or a SPEC.md example.
5. Add cases to `packages/core/test/compat/cases.txt` and run `npm run test:compat` if you have
   LibreOffice; CI runs it otherwise. A deliberate difference from LibreOffice needs a
   `formula || odf-formula` line and an explanation in SPEC.md section 10.1.

Functions that exist only in markdown-calc use the namespace `MARKDOWNCALC.NAME`. New short aliases are not
added.

### Changing the format

Discuss larger changes first (GitHub Discussions, *Spec feedback*, or a *Specification proposal*
issue). A format change is a pull request with:

* the SPEC.md text and examples (examples are tests: input, `.`, expected output);
* the implementation;
* a note on compatibility with existing documents;
* for decisions that change semantics, an architecture decision record.

### Editor and tool integrations

Every integration (editor plugin, language server client, site generator plugin) ships with
automated tests in the editor version matrix, `.github/workflows/editors.yml`: the oldest
supported version, the latest stable release and, where available, a pre-release. Editors that
cannot be tested automatically get a manual verification checklist under `.github/`.

## Code style

* TypeScript with `strict` and `noUncheckedIndexedAccess`; Biome formats and lints
  (`npm run format`, `npm run lint`).
* No runtime dependencies in the core.
* Comments explain *why*, in English.

## Commits and pull requests

* Write commit messages in English: a short summary line, a blank line, and the reasons.
* Keep pull requests focused; fill in the checklist of the pull request template.
* All CI checks must pass before merging.
