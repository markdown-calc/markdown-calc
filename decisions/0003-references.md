# 0003. A1 references, header names and Excel-style table references

* Status: Accepted
* Date: 2026-11-30

## Context

Users know spreadsheets. References must be easy to write by hand and survive edits to the table.

## Decision

Cells use A1 addresses with the header row as row 1 (`B2`, `B2:C5`). Columns can also be named by their header (`[Unit price]`). Other tables are referenced in the Excel form `rates!B2`. Formulas pasted from spreadsheets work: `$` is ignored, and `;` separates arguments as well as `,`.

## Alternatives considered

* Org-mode/Advanced Tables references (`@2$3`): powerful but unfamiliar.
* LibreOffice's `rates.B2`: the dot clashes with decimal numbers in prose and is less known than Excel's form.

## Consequences

Formulas look like the spreadsheets people know. Header names keep formulas readable and survive reordering of columns.
