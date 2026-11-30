# 0011. WEEKDAY does not depend on the locale

* Status: Accepted
* Date: 2026-11-30

## Context

Locales start the week on different days, and programming languages number weekdays differently.

## Decision

`WEEKDAY(date, [type])` follows Excel exactly: the default type 1 is Sunday = 1; types 2, 3 and 11–17 select other numberings. The locale only affects names (`:: dddd`).

## Alternatives considered

* Locale-dependent default: the same formula would give different numbers in different documents.

## Consequences

Formulas are portable; Finnish and other Monday-first users write `WEEKDAY(d, 2)`, as in spreadsheets.
