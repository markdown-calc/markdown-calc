# Architecture decision records

Decisions that shaped the format and the reference implementation, with their reasons and the
alternatives that were rejected. A change to one of these decisions needs a new record that
supersedes it.

| No. | Decision | Status |
|---|---|---|
| 0001 | [Results are written back into the Markdown file](0001-write-back.md) | Accepted |
| 0002 | [Formulas live in an HTML comment below the table](0002-formulas-in-comments.md) | Accepted |
| 0003 | [A1 references, header names and Excel-style table references](0003-references.md) | Accepted |
| 0004 | [Summary rows and data rows](0004-summary-rows.md) | Accepted |
| 0005 | [References between tables](0005-cross-table.md) | Accepted |
| 0006 | [Function names and semantics follow OpenFormula, then Excel](0006-openformula-functions.md) | Accepted |
| 0007 | [Operator precedence and formula syntax as in OpenFormula](0007-precedence.md) | Accepted |
| 0008 | [Dates are day numbers counted from 1899-12-30](0008-date-serials.md) | Accepted |
| 0009 | [The left operand decides when times and durations are combined](0009-temporal-arithmetic.md) | Accepted |
| 0010 | [TODAY() and NOW() use a fixed date](0010-today.md) | Accepted |
| 0011 | [WEEKDAY does not depend on the locale](0011-weekday.md) | Accepted |
| 0012 | [Order of precedence for number and date settings](0012-number-settings.md) | Accepted |
| 0013 | [Text comparisons ignore case; criteria accept wildcards](0013-text-comparison.md) | Accepted |
| 0014 | [Logical results are written as TRUE and FALSE](0014-logical-output.md) | Accepted |
| 0015 | [Charts are written as Mermaid](0015-mermaid.md) | Accepted |
| 0016 | [The project is named markdown-calc](0016-project-name.md) | Accepted |

New records use the same sections: Context, Decision, Alternatives considered, Consequences.
