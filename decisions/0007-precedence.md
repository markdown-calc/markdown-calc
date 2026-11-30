# 0007. Operator precedence and formula syntax as in OpenFormula

* Status: Accepted
* Date: 2026-11-30

## Context

The first implementation evaluated `-2^2` as -4, `2^3^2` as 512 and gave `#VALUE!` for `"a"&1+2`, unlike every spreadsheet.

## Decision

Precedence from lowest: comparison, `&`, `+ -`, `* /`, `^` (left-associative), prefix `+ -`, postfix `%`. Arguments may be separated by `,` or `;`; `$` signs and `TRUE()`/`FALSE()` are accepted.

## Alternatives considered

* Mathematical convention (`-2^2 = -4`): contradicts every spreadsheet users compare with.

## Consequences

Results match LibreOffice and Excel; formulas can be pasted from them.
