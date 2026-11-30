# 0006. Function names and semantics follow OpenFormula, then Excel

* Status: Accepted
* Date: 2026-11-30

## Context

A standard needs predictable functions, and users should not relearn familiar ones.

## Decision

Functions defined in OpenFormula (ODF 1.3 part 4) keep their names, arguments, defaults and results. Functions missing from it (`XLOOKUP`) follow Excel. Where OpenFormula and Excel differ, Excel is followed and the difference documented (`CEILING`/`FLOOR` with negative numbers, matching LibreOffice's `CEILING.XCL`). A compatibility test compares about 120 formulas with LibreOffice Calc.

## Alternatives considered

* An own function vocabulary: nothing to gain, much to learn.
* Strict OpenFormula only: `XLOOKUP` and Excel's `CEILING` behaviour are what users expect.

## Consequences

Formulas behave as in LibreOffice and Excel. Functions that exist only in markdown-calc go into an own namespace (`MARKDOWNCALC.NAME`); `AVG` and `MEAN` are legacy aliases.
