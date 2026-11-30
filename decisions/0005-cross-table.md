# 0005. References between tables

* Status: Accepted
* Date: 2026-11-30

## Context

Reports combine tables: rates and hours give pay.

## Decision

Tables are named with `name=` in their calc block and referenced as `table!B2`. A bare column of another table (`rates![Rate]`) is that table's data rows. All tables are parsed before any formula is computed, so references may point down the document; cycles across tables give `#CYCLE!`. References stay inside one document. Rows are not created automatically.

## Alternatives considered

* "Same row" semantics for columns of another table: meaningless between tables.
* References between files: every file could no longer be processed and checked on its own.
* Spilling rows (Excel's `UNIQUE`): the tool would add and delete rows, a much larger change.

## Consequences

Lookup functions (`XLOOKUP`, `SUMIF` over another table) cover joins. The collecting table lists its rows itself.
