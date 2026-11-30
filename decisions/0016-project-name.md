# 0016. The project is named markdown-calc

* Status: Accepted
* Date: 2026-11-30

## Context

The project was developed as `mdcalc`. Before the first release it turned out that the GitHub
account `mdcalc` is taken, so `mdcalc.github.io` cannot be the project site, and that MDCalc is
a well-known medical calculator service that dominates search results for the name. The name
also appears in the format: the front matter key and the namespace of extension functions.

## Decision

The project, the GitHub organisation, the npm packages, the CLI and the editor integrations are
named `markdown-calc`:

| Was | Now |
|---|---|
| npm `mdcalc`, CLI `mdcalc` | `markdown-calc` |
| `mdcalc-language-server`, `markdown-it-mdcalc`, `remark-mdcalc` | `markdown-calc-language-server`, `markdown-it-markdown-calc`, `remark-markdown-calc` |
| Front matter key `mdcalc:` | `markdown-calc:` |
| Function namespace `MDCALC.` | `MARKDOWNCALC.` (a function name cannot contain `-`) |
| Settings, commands and plugin ids `mdcalc…` | `markdown-calc…` |
| Environment variables `MDCALC_…` | `MARKDOWN_CALC_…` |

The `<!-- calc -->` and `<!-- chart -->` directives do not contain the name and are unchanged.

## Alternatives considered

* Keep `mdcalc` with another organisation name: the package, CLI and format would still share a
  name with an unrelated product.
* A new coined name (e.g. `calcdown`): shorter, but says less about what the project is.

## Consequences

Nothing had been published, so no users are affected. Documents written for version 0.1 with an
`mdcalc:` front matter key must rename it.
