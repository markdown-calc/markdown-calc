# 0014. Logical results are written as TRUE and FALSE

* Status: Accepted
* Date: 2026-11-30

## Context

Comparisons, `AND`/`OR`/`NOT`, the constants `TRUE` and `FALSE` and `IF` without an else branch
produce logical values. Spreadsheets show them as TRUE and FALSE. Version 0.1 wrote them as 1
and 0, which reads as a count or an amount rather than a yes/no answer.

## Decision

Logical results are written as `TRUE` and `FALSE`. Their values stay the numbers 1 and 0, as in
LibreOffice Calc and OpenFormula's "logical is a number" model: arithmetic, `SUM` and `&` see 1
and 0. A cell whose text is `TRUE` or `FALSE` (any case) is read as a logical value. An explicit
format (`:: 0`) writes a logical result as a number.

The words are not localised, like function names: a document reads the same in every locale,
and `TRUE`/`FALSE` are also the formula constants.

## Alternatives considered

* 1 and 0 (version 0.1): simple, but unlike every spreadsheet.
* Localised words (`TOSI`/`EPÄTOSI` in Finnish, as Excel does): the output would depend on the
  reader's settings, and such cells could not be read back reliably.
* A separate logical type as in Excel (`SUM` skips logical values in ranges, `"x" & TRUE` is
  `xTRUE`): would differ from LibreOffice, which the compatibility test follows.

## Consequences

Documents whose comparisons were written as 1 and 0 change on the next recalculation. Values are
unchanged, so formulas that use them give the same results. The LibreOffice comparison checks the
written TRUE/FALSE text as well.
