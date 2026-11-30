# 0004. Summary rows and data rows

* Status: Accepted
* Date: 2026-11-30

## Context

Reports have total and average rows below the data. A column formula such as `D = B * C` must not be applied to them, and `SUM(D:D)` must not count them.

## Decision

A row is a summary row if a formula targeting it aggregates over a range spanning several rows of the table, or refers to a cell of another summary row. Column formulas apply to data rows only, and `B:B` means the data rows of column B. Charts plot data rows only.

## Alternatives considered

* Explicit markers for total rows: extra syntax in every table.
* Bold first cell as a marker: fragile and language dependent.
* `B:B` meaning the whole column (as in spreadsheets): totals would count themselves.

## Consequences

Typical report tables need no extra syntax. The rule is documented in SPEC.md section 2.2. A literal value typed in a row below the data is still a data row, which can surprise users; examples show how to use explicit ranges then.
