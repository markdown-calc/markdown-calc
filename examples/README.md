# Examples

Every file is plain Markdown: the numbers in the tables and the Mermaid blocks of the charts
have already been calculated and written into the file. The formulas are in the
`<!-- calc -->` comment below each table, visible only in the source.

| File | Contents |
|---|---|
| [01-basics.md](01-basics.md) | Column formulas, summary rows, header names, one-line form, `=` formula in a cell, range formula |
| [02-number-formats.md](02-number-formats.md) | Decimal comma and point, currencies, percentages, thousands separators, `::` formats, rounding functions |
| [03-statistics.md](03-statistics.md) | `AVERAGE`, `MEDIAN`, `MIN`, `MAX`, `STDEV`, `VAR`, `COUNT`, `COUNTA`, `COUNTBLANK`, weighted average with `SUMPRODUCT`, line chart |
| [04-conditionals.md](04-conditionals.md) | `IF`, `AND`, `OR`, `IFERROR`, `SUMIF`, `COUNTIF`, `AVERAGEIF`, `SUMIFS`, `COUNTIFS`, `AVERAGEIFS`, wildcards |
| [05-row-and-column-totals.md](05-row-and-column-totals.md) | Row totals `B@:E@`, column totals `@:@`, `[@Name]`, a budget with bar and pie charts |
| [06-charts.md](06-charts.md) | Every chart type and attribute: bar, line, combined, horizontal, pie, `rows`, `table=` |
| [07-front-matter.md](07-front-matter.md) | Document defaults in front matter and a per-table override |
| [08-errors.md](08-errors.md) | Error codes `#DIV/0!`, `#VALUE!`, `#REF!`, `#CYCLE!`, `#NUM!` and `IFERROR` |
| [09-invoice.md](09-invoice.md) | A practical invoice: VAT rates, per-row rounding, VAT breakdown, instalments |
| [10-dates-and-times.md](10-dates-and-times.md) | Dates, times and durations: schedules with working days and holidays, weekday names and numbers, ISO weeks, a timesheet, Finnish and US formats, `TODAY()` fixed in front matter |
| [11-cross-table-references.md](11-cross-table-references.md) | References between tables: payroll from rates and time entries (`SUMIF`, `XLOOKUP`), hours by project (`SUMIFS`), tax brackets (`VLOOKUP`, `MATCH`), `INDEX`/`MATCH` |
| [report.md](report.md) | A monthly report: sales, costs and result with charts |

Change a number and run:

```sh
node packages/core/src/cli.ts --write examples/01-basics.md
```

In VS Code the same happens on save when the markdown-calc extension is installed.

`npm test` checks that every example is up to date and free of errors (except the deliberate
ones in `08-errors.md`).
