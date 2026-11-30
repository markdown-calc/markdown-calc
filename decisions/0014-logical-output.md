# 0014. Logical results are written as 1 and 0

* Status: Open
* Date: 2026-11-30

## Context

Comparisons and `AND`/`OR`/`NOT` produce logical values. Spreadsheets show them as TRUE/FALSE.

## Decision

Logical results are numbers 1 and 0 and are written as such. **Status: open.** Writing TRUE/FALSE (as spreadsheets do) is under consideration before version 1.0; it would change the output of existing documents.

## Alternatives considered

* TRUE/FALSE: matches spreadsheets; needs a decision on localisation.

## Consequences

Values are the same as in spreadsheets; only the display differs.
