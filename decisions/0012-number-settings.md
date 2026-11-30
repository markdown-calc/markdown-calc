# 0012. Order of precedence for number and date settings

* Status: Accepted
* Date: 2026-11-30

## Context

The decimal separator, thousands separator and locale can come from several places, and tables often reveal their convention themselves.

## Decision

Decimal separator: calc block attribute, front matter, the locale, the table's own numbers, the other tables of the document, the tool default. Thousands separator and locale: calc block, front matter, tool option. Inside formulas numbers always use `.`.

## Alternatives considered

* Detection only: ambiguous for tables with integers only.
* Settings only: every table would need configuration.

## Consequences

Most documents need no settings; explicit settings always win.
