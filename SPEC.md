# markdown-calc specification

* Version: 0.2
* Status: **Draft**. The format may still change; feedback is welcome in GitHub Discussions
  (*Spec feedback*). Changes are listed in the [changelog](CHANGELOG.md), and the reasons for the
  main decisions in the [decision records](decisions/README.md).
* License: [MIT](LICENSE), like the reference implementation. Anyone may implement the format and
  copy or adapt this text and its examples.

markdown-calc adds spreadsheet formulas and charts to [GitHub Flavored Markdown](https://github.github.com/gfm/)
pipe tables without changing Markdown syntax:

* Formulas live in an HTML comment (`<!-- calc ... -->`) directly below the table.
  Renderers hide HTML comments, so readers only see the table.
* A processor computes the results and **writes them into the table cells**.
  The file is always a valid GFM table with correct numbers, so it renders correctly on
  GitHub, GitLab, in Pandoc, Obsidian, VS Code and any other Markdown tool, with or without
  markdown-calc support.
* Charts are declared with `<!-- chart ... -->`. The processor writes a
  [Mermaid](https://mermaid.js.org/) block below the directive, which many Markdown
  renderers already display as a chart.

Processing is **idempotent**: running a processor on its own output changes nothing.

Every example in this document is a test case. The input comes before the `.` line and the
expected output after it. The examples are run by `test/spec.test.ts`; other implementations
are encouraged to use them as a conformance suite (`npm run spec:json` exports them as JSON).

## Conventions

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be interpreted as described in
[BCP 14](https://www.rfc-editor.org/info/bcp14) (RFC 2119, RFC 8174) when, and only when, they
appear in all capitals. The examples are normative: a conforming processor MUST produce the
expected output of every example in the levels it implements. A processor MUST NOT change a
document except as described here, and processing MUST be idempotent.

## Conformance levels

A processor may implement the format in levels. Each level includes the ones before it.

| Level | Sections | Content |
|---|---|---|
| **Core** | 1–5, 7, 9 | Tables, calc blocks, expressions, the functions of section 3.2 except lookups, writing results, numbers, formula cells |
| **Dates** | 6 | Dates, times, durations, locales, date functions |
| **References** | 2.3, lookup functions of 3.2 | Named tables, `table!B2`, `XLOOKUP`, `VLOOKUP`, `INDEX`, `MATCH` |
| **Charts** | 8 | Chart directives and Mermaid output |

A processor states which levels it implements, for example "markdown-calc 0.2 Core + Dates".

## 1. Tables and cell addresses

A table is a GFM pipe table outside fenced code blocks. Cells are addressed as in a
spreadsheet:

* Columns are letters: `A` is the first column, `Z` the 26th, `AA` the 27th.
* Rows are numbers: **row 1 is the header row**, row 2 the first body row.
* `B3` is column B, row 3. `B2:C5` is a rectangular range.
* A column may also be referred to by its header text in brackets: `[Unit price]`.
  Matching ignores case and Markdown emphasis.
* `B@` (or `[@Qty]`, as in Excel tables) is column B **on the row being calculated**, and
  `B@:E@` is the range from B to E on that row: `F = SUM(B@:E@)` gives row totals.
* `@3` is row 3 **of the column being calculated**, `@2:@4` a range in that column and `@:@`
  its data rows: `B6:E6 = SUM(@:@)` sums each column into row 6.

## 2. The calc block

The calc block is an HTML comment that starts with `calc`. It must follow the table directly
or after a single blank line.

```text
<!-- calc
statement
statement
-->
```

or on one line, with statements separated by `;`:

```text
<!-- calc: statement; statement -->
```

Text after `calc` on the first line of the multi-line form holds attributes:

| Attribute   | Meaning                                                                    |
|-------------|----------------------------------------------------------------------------|
| `decimal=,` | Decimal separator of the table (`,` or `.`), see 5.1.                       |
| `thousands=space` | Thousands separator for results that have none of their own (5.2). `space`, `,`, `.`, `'` or `none`. |
| `locale=fi-FI` | Locale for number and date formats (section 6.2).                        |
| `today=2026-11-30` | Value of `TODAY()` and `NOW()` (section 6.7).                           |
| `name=x`    | Name of the table, used by references from other tables (`x!B2`, section 2.3) and by `<!-- chart table=x -->`. |

Lines starting with `#` or `//` are comments.

A table without a calc block is never modified, unless it contains formula cells (section 7).

### 2.0 Document defaults

`decimal`, `thousands`, `locale` and `today` can be set for the whole document in YAML front
matter. A calc block attribute overrides the document default for its table.

```yaml
---
markdown-calc:
  locale: fi-FI
  decimal: ","
  thousands: space
  today: 2026-11-30
---
```

The flow form `markdown-calc: { decimal: ",", thousands: space }` is equivalent.

```````````````````````````````` example
---
title: Report
markdown-calc:
  decimal: ","
---

| a | b |
|---|---|
| 1 | |
| 2 | |
<!-- calc: B = A / 4 -->

| a | b |
|---|---|
| 1 | |
<!-- calc decimal=.
B = A / 4
-->
.
---
title: Report
markdown-calc:
  decimal: ","
---

| a | b |
|---|---|
| 1 | 0,25 |
| 2 | 0,5 |
<!-- calc: B = A / 4 -->

| a | b |
|---|---|
| 1 | 0.25 |
<!-- calc decimal=.
B = A / 4
-->
````````````````````````````````

### 2.1 Statements

A statement assigns a formula to a target:

```text
target = expression [:: format]
```

| Target   | Meaning                                                                       |
|----------|-------------------------------------------------------------------------------|
| `D`, `[Total]` | Column formula: applies to every **data row** of the column (2.2).     |
| `D5`     | Cell formula.                                                                 |
| `D2:D4`  | Range formula: applies to every cell in the range.                            |

Inside a column or range formula, a bare column reference such as `B` or `[Qty]` means
"this column, same row". `B2` is always the fixed cell B2.

When several statements target the same cell, a cell formula wins over column and range
formulas; otherwise the later statement wins.

### 2.2 Data rows and summary rows

A body row is a **summary row** if a cell or range formula targeting it refers to a range
spanning more than one row, for example `D5 = SUM(D2:D4)`, `B5 = AVERAGE(B:B)` or
`B5:D5 = SUM(@:@)`. A row whose formula refers to a cell in a summary row is a summary row
too (`D6 = D5 / B5`, an average computed from the totals). All other body rows are
**data rows**. (A formula over a single row, such as `F3 = SUM(B3:E3)`, does not make a summary
row.)

* Column formulas are applied to data rows only, so a "Total" row does not get the
  per-row formula.
* A column range such as `B:B` (or `[Qty]:[Qty]`) covers the data rows of that column.
* Charts plot data rows only (section 8).

```````````````````````````````` example
| Item   | Qty | Price | Total |
|--------|----:|------:|------:|
| Coffee |   3 |  4.50 |       |
| Bun    |   2 |  3.00 |       |
| Total  |     |       |       |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D2:D3)
-->
.
| Item   | Qty | Price | Total |
|--------|----:|------:|------:|
| Coffee |   3 |  4.50 | 13.50 |
| Bun    |   2 |  3.00 |  6.00 |
| Total  |   5 |       | 19.50 |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D2:D3)
-->
````````````````````````````````

Several summary rows can use the same column range; none of them is counted:

```````````````````````````````` example
| Name | Score | Double |
|---|---|---|
| a | 1 | |
| b | 2 | |
| Sum | | |
| Average | | |
<!-- calc
C = B * 2
B4 = SUM(B:B)
C4 = SUM(C:C)
B5 = AVERAGE(B:B)
-->
.
| Name | Score | Double |
|---|---|---|
| a | 1 | 2 |
| b | 2 | 4 |
| Sum | 3 | 6 |
| Average | 1.5 | |
<!-- calc
C = B * 2
B4 = SUM(B:B)
C4 = SUM(C:C)
B5 = AVERAGE(B:B)
-->
````````````````````````````````

A row computed from the totals is a summary row as well, so `SUM(D:D)` does not include it:

```````````````````````````````` example
| Project | Hours | Rate | Billed |
|---|---|---|---|
| A | 10 | 95 | |
| B | 30 | 110 | |
| Total | | | |
| Per hour | | | |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
D5 = D4 / B4
-->
.
| Project | Hours | Rate | Billed |
|---|---|---|---|
| A | 10 | 95 | 950 |
| B | 30 | 110 | 3300 |
| Total | 40 | | 4250 |
| Per hour | | | 106.25 |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
D5 = D4 / B4
-->
````````````````````````````````

Columns can be referred to by header name:

```````````````````````````````` example
| Product | Units | Unit price | Revenue |
|---|---|---|---|
| A | 10 | 2.5 | |
| B | 4 | 12 | |
<!-- calc
[Revenue] = [Units] * [Unit price]
-->
.
| Product | Units | Unit price | Revenue |
|---|---|---|---|
| A | 10 | 2.5 | 25.0 |
| B | 4 | 12 | 48 |
<!-- calc
[Revenue] = [Units] * [Unit price]
-->
````````````````````````````````

The one-line form, with a blank line between the table and the block:

```````````````````````````````` example
| a | b | sum |
|---|---|---|
| 1 | 2 |  |
|  3|4|  |

<!-- calc: C = A + B -->
.
| a | b | sum |
|---|---|---|
| 1 | 2 | 3 |
| 3 | 4 | 7 |

<!-- calc: C = A + B -->
````````````````````````````````

A range target:

```````````````````````````````` example
| x | y |
|---|---|
| 1 | |
| 2 | |
| 3 | |
<!-- calc: B2:B3 = A * 10 -->
.
| x | y |
|---|---|
| 1 | 10 |
| 2 | 20 |
| 3 | |
<!-- calc: B2:B3 = A * 10 -->
````````````````````````````````

### 2.3 Referring to other tables

A formula can read cells of any other table in the same document. The other table is named with
the `name` attribute of its calc block; a table that only holds data gets a calc block with
nothing but the name:

```text
<!-- calc name=rates -->
```

References use the Excel form `table!reference`. A name with spaces or other characters goes in
single quotes (`'Monthly hours'!C3`; a quote inside the name is written twice).

| Reference | Meaning |
|---|---|
| `rates!B2` | one cell |
| `rates!B2:C5` | a range |
| `rates!B`, `rates![Rate]` | the **data rows** of a column (section 2.2), as a range |
| `rates!B:C`, `rates![Person]:[Rate]` | the data rows of several columns |

Unlike in the table's own formulas, a bare column of another table is the whole column, not "the
same row": there is no shared row between two tables. `this-row` and `this-column` references
(`B@`, `@2`) cannot be used with another table.

* A table may refer to tables above or below it, and to their computed cells: all calc blocks of
  the document are parsed before any formula is computed.
* A circular reference through several tables gives `#CYCLE!` in each cell of the cycle.
* Ranges of other tables do not make a row a summary row (section 2.2); only ranges of the
  table's own rows do. `B5 = SUM(hours![Hours])` in a table of people is an ordinary value.
* An unknown table name is a syntax error, and a name used by two tables is an error on the
  second one (the first keeps the name).
* Each table reads its own cells with its own decimal separator and locale; results are written
  in the style of the table that shows them.
* References reach only tables of the same document, so every file can be processed and
  checked on its own.

Rows are not created automatically: the table that collects results lists its rows (for example
the people) itself, and formulas fill in the values. The lookup functions in section 3.2 join the
rows of two tables by a key:

```````````````````````````````` example
| Person | Rate |
|---|---:|
| Anna | 32.00 |
| Erik | 28.50 |
<!-- calc name=rates -->

| Date | Person | Hours |
|---|---|---:|
| 2026-11-02 | Anna | 7:30 |
| 2026-11-02 | Erik | 8:00 |
| 2026-11-03 | Anna | 6:45 |
<!-- calc name=hours -->

| Person | Hours | Rate | Pay |
|---|---:|---:|---:|
| Anna | | | |
| Erik | | | |
| Maria | | | |
| **Total** | | | |
<!-- calc
B = SUMIF(hours![Person], A, hours![Hours])
C = XLOOKUP(A, rates![Person], rates![Rate], 0)
D = B * 24 * C
B5 = SUM(B:B)
D5 = SUM(D:D)
-->
.
| Person | Rate |
|---|---:|
| Anna | 32.00 |
| Erik | 28.50 |
<!-- calc name=rates -->

| Date | Person | Hours |
|---|---|---:|
| 2026-11-02 | Anna | 7:30 |
| 2026-11-02 | Erik | 8:00 |
| 2026-11-03 | Anna | 6:45 |
<!-- calc name=hours -->

| Person | Hours | Rate | Pay |
|---|---:|---:|---:|
| Anna | 14:15 | 32.00 | 456.00 |
| Erik | 8:00 | 28.50 | 228.00 |
| Maria | 0:00 | 0 | 0 |
| **Total** | 22:15 | | 684.00 |
<!-- calc
B = SUMIF(hours![Person], A, hours![Hours])
C = XLOOKUP(A, rates![Person], rates![Rate], 0)
D = B * 24 * C
B5 = SUM(B:B)
D5 = SUM(D:D)
-->
````````````````````````````````

## 3. Expressions

| Syntax | Meaning |
|---|---|
| `12`, `0.5`, `"text"` | Number and string literals. Formula numbers always use `.` as the decimal point. |
| `TRUE`, `FALSE`, `TRUE()`, `FALSE()` | Logical constants (section 3.1). |
| `B2`, `B`, `[Qty]` | References (section 1, 2.1). `$` signs of absolute references (`$B$2`) are accepted and ignored. |
| `B2:B5`, `B:B`, `[Qty]:[Price]`, `B@:E@`, `@2:@5`, `@:@` | Ranges, only valid as function arguments. |
| `+ - * / ^` | Arithmetic. `^` is power. |
| `-x`, `x%` | Negation; percent (`x / 100`). |
| `= <> < > <= >=` | Comparison, result TRUE or FALSE. `==` and `!=` are accepted too. |
| `&` | Text concatenation. |
| `( )` | Grouping. |

Precedence from lowest, as in OpenFormula and Excel: comparison, `&`, `+ -`, `* /`, `^`,
prefix `+ -`, postfix `%`. `^` is evaluated left to right. So `-2^2` is 4, `2^3^2` is 64 and
`"a" & 1 + 2` is `a3`.

Function arguments are separated by `,` or `;` (the separator of OpenDocument files and of
spreadsheets in many locales), so formulas can be copied from LibreOffice Calc or Excel.

### 3.1 Values

A referenced cell is read as:

* **empty** if it has no text. Empty counts as 0 in arithmetic and is skipped by functions.
* **number** if its text is a number (section 5), with emphasis such as `**12**` removed.
* **logical** if its text is `TRUE` or `FALSE` (in any case).
* **text** otherwise. Text in arithmetic gives `#VALUE!`; functions skip text in ranges.

**Logical values** come from comparisons, `AND`, `OR`, `NOT`, the constants `TRUE` and `FALSE`
and `IF` without an else branch. As in LibreOffice Calc they are the numbers 1 and 0: `TRUE + 1`
is 2, `SUM` counts them and `&` joins them as `1` and `0`. A logical result is written as `TRUE`
or `FALSE`; an explicit format (section 5.3) writes it as a number. Arithmetic on logical values
gives a number.

```````````````````````````````` example
| Item | Qty | Low | Order |
|------|----:|-----|------:|
| Pens |   3 |     |       |
| Ink  |  12 |     |       |
| Pads |   0 |     |       |
<!-- calc
C = B < 5
D = C * 10
-->
.
| Item | Qty | Low   | Order |
|------|----:|-------|------:|
| Pens |   3 | TRUE  |    10 |
| Ink  |  12 | FALSE |     0 |
| Pads |   0 | TRUE  |    10 |
<!-- calc
C = B < 5
D = C * 10
-->
````````````````````````````````

### 3.2 Functions

Function names are case-insensitive.

<!-- generated: functions-general -->
| Function | Result |
|---|---|
| `SUM(...)` | Sum. |
| `AVERAGE(...)` | Arithmetic mean; `#DIV/0!` without numbers. (`AVG` and `MEAN` are deprecated aliases and give a warning.) |
| `MIN(...)`, `MAX(...)` | Minimum, maximum (0 without numbers). |
| `MEDIAN(...)` | Median. |
| `COUNT(...)` | Number of numeric values. |
| `COUNTA(...)`, `COUNTBLANK(...)` | Number of non-empty / empty cells. |
| `PRODUCT(...)` | Product. |
| `SUMPRODUCT(r1, r2, ...)` | Sum of products of equally sized ranges (non-numbers count as 0). |
| `STDEV(...)`, `VAR(...)` | Sample standard deviation and variance. |
| `STDEVP(...)`, `VARP(...)` | Population standard deviation and variance. |
| `SUMIF(range, criterion, [sum_range])` | Sum of `sum_range` (or `range`) where `range` matches. |
| `COUNTIF(range, criterion)` | Number of matching cells. |
| `AVERAGEIF(range, criterion, [avg_range])` | Average of matching values. |
| `SUMIFS(sum_range, range1, crit1, ...)` | Sum where every range matches its criterion. |
| `COUNTIFS(range1, crit1, ...)` | Count where every range matches. |
| `AVERAGEIFS(avg_range, range1, crit1, ...)` | Average where every range matches. |
| `ROUND(x, n)` | `x` rounded half away from zero to `n` decimals (default 0); shown with exactly `n` decimals. |
| `ROUNDUP(x, n)`, `ROUNDDOWN(x, n)` | Rounding away from / towards zero; shown with `n` decimals. |
| `TRUNC(x, n)`, `INT(x)` | Truncation; `INT` rounds down to an integer. |
| `CEILING(x, s)`, `FLOOR(x, s)` | Rounding up / down to a multiple of `s` (default 1), as in Excel for negative numbers. |
| `MOD(a, b)` | Remainder with the sign of `b`. |
| `POWER(a, b)`, `SQRT(x)`, `SIGN(x)` | Power, square root, sign. |
| `ABS(x)` | Absolute value. |
| `IF(cond, a, b)` | `a` if `cond` is TRUE (non-zero, non-empty), else `b` (FALSE if omitted). |
| `IFERROR(x, alt)` | `x`, or `alt` if `x` is an error. |
| `AND(...)`, `OR(...)`, `NOT(x)` | Logic, result TRUE or FALSE. |
| `XLOOKUP(value, keys, results, [if_not_found], [mode])` | The entry of `results` at the position where `keys` matches `value`; `if_not_found` (default `#N/A`) when there is none. `mode`: 0 exact (default), 2 exact with wildcards `*` and `?`, -1 exact or next smaller, 1 exact or next larger (data need not be sorted). |
| `VLOOKUP(value, range, column, [approximate])` | Searches the first column of `range` and returns the cell of the given column (1 = first). `approximate` defaults to TRUE as in Excel: the first column must be sorted ascending and the last key ≤ `value` is used; give FALSE for an exact match. |
| `INDEX(range, row, [column])` | The cell at a position (1-based) of a range; a single row or column can be indexed with one number. |
| `MATCH(value, range, [type])` | Position (1-based) of `value`: type 0 exact (wildcards allowed), 1 (default) last value ≤ `value` in ascending data, -1 last value ≥ `value` in descending data. |
| `TEXT(value, pattern)` | The value formatted with a number or date pattern (section 5.3, 6.5), as text. |
<!-- /generated -->

Lookups compare numbers (and dates) by value and text case-insensitively; a number never
matches text. The keys and results of `XLOOKUP` must have the same number of cells.

Date and time functions are listed in section 6.6.

Arguments may mix ranges and single values: `SUM(B2:B4, D2, 10)`.

A **criterion** is a number (equal to), or a string: `">10"`, `"<=5"`, `"<>0"`, `"=Done"`,
`"Done"`, `"A*"` (wildcards `*` and `?`, case-insensitive), `""` (empty) or `"<>"` (not empty).
Numbers in criteria may use the table's decimal separator, and dates may be written as in
cells: `">=2026-12-01"`.

```````````````````````````````` example
| Project | Status | Hours | Cost |
|---|---|---|---|
| Alpha | Done | 12 | 1 200,00 € |
| Beta | Open | 30 | 3 000,00 € |
| Gamma | Done | 8 | 800,00 € |
| Done hours | | | |
| Open projects | | | |
| Cost of big ones | | | |
<!-- calc
C5 = SUMIF(B2:B4, "Done", C2:C4)
C6 = COUNTIF(B:B, "open")
D7 = SUMIFS(D2:D4, C2:C4, ">10", B2:B4, "<>Open")
-->
.
| Project | Status | Hours | Cost |
|---|---|---|---|
| Alpha | Done | 12 | 1 200,00 € |
| Beta | Open | 30 | 3 000,00 € |
| Gamma | Done | 8 | 800,00 € |
| Done hours | | 20 | |
| Open projects | | 1 | |
| Cost of big ones | | | 1 200,00 € |
<!-- calc
C5 = SUMIF(B2:B4, "Done", C2:C4)
C6 = COUNTIF(B:B, "open")
D7 = SUMIFS(D2:D4, C2:C4, ">10", B2:B4, "<>Open")
-->
````````````````````````````````

Row totals with this-row ranges, and a column total under them:

```````````````````````````````` example
| Name | Q1 | Q2 | Q3 | Total |
|---|---|---|---|---|
| Ann | 10 | 12 | 9 | |
| Bob | 7 | | 11 | |
| All | | | | |
<!-- calc
E = SUM(B@:D@)
B4:D4 = SUM(@2:@3)
E4 = SUM(E:E)
-->
.
| Name | Q1 | Q2 | Q3 | Total |
|---|---|---|---|---|
| Ann | 10 | 12 | 9 | 31 |
| Bob | 7 | | 11 | 18 |
| All | 17 | 12 | 20 | 49 |
<!-- calc
E = SUM(B@:D@)
B4:D4 = SUM(@2:@3)
E4 = SUM(E:E)
-->
````````````````````````````````

```````````````````````````````` example
| Name | Points | Result |
|---|---|---|
| Ann | 12 | |
| Bob | 7 | |
<!-- calc
C = IF(B >= 10, "pass", "fail")
-->
.
| Name | Points | Result |
|---|---|---|
| Ann | 12 | pass |
| Bob | 7 | fail |
<!-- calc
C = IF(B >= 10, "pass", "fail")
-->
````````````````````````````````

```````````````````````````````` example
| a | min | max | median | count | rounded |
|---|---|---|---|---|---|
| 4 | | | | | |
| 1 | | | | | |
| 10 | | | | | |
| text | | | | | |
| | | | | | |
<!-- calc
B6 = MIN(A2:A5)
C6 = MAX(A2:A5)
D6 = MEDIAN(A2:A5)
E6 = COUNT(A2:A5)
F6 = ROUND(SUM(A2:A5) / 7, 2)
-->
.
| a | min | max | median | count | rounded |
|---|---|---|---|---|---|
| 4 | | | | | |
| 1 | | | | | |
| 10 | | | | | |
| text | | | | | |
| | 1 | 10 | 4 | 3 | 2.14 |
<!-- calc
B6 = MIN(A2:A5)
C6 = MAX(A2:A5)
D6 = MEDIAN(A2:A5)
E6 = COUNT(A2:A5)
F6 = ROUND(SUM(A2:A5) / 7, 2)
-->
````````````````````````````````

### 3.3 Errors

A failed computation writes an error code into the cell. Processors also report it as a
diagnostic.

| Code | Cause |
|---|---|
| `#DIV/0!` | Division by zero, average of nothing. |
| `#VALUE!` | Text used as a number, range used as a single value. |
| `#REF!` | Reference outside the table. |
| `#CYCLE!` | Circular reference. |
| `#NUM!` | Result is not a finite number. |
| `#N/A` | A lookup found no match. |
| `#ERROR!` | A formula cell (section 7) could not be parsed. |

```````````````````````````````` example
| a | b | a / b | a * 2 |
|---|---|---|---|
| 1 | 0 | | |
| x | 2 | | |
<!-- calc
C = A / B
D = A * 2
-->
.
| a | b | a / b | a * 2 |
|---|---|---|---|
| 1 | 0 | #DIV/0! | 2 |
| x | 2 | #VALUE! | #VALUE! |
<!-- calc
C = A / B
D = A * 2
-->
````````````````````````````````

## 4. Writing results

Only target cells are changed. Each result keeps the Markdown emphasis of the cell it replaces,
so `**0**` becomes `**42**`.

If the table's columns were padded so that the pipes line up, the whole table is re-padded
after writing, honouring column alignment (`:--`, `--:`, `:-:`) and the style of the delimiter
row. Otherwise only the changed rows are rewritten, in the compact form `| a | b |`.

```````````````````````````````` example
| Item | Amount |
|:-----|-------:|
| Rent |    950 |
| Food |    420 |
| **Total** | **0** |
<!-- calc: B4 = SUM(B2:B3) -->
.
| Item | Amount |
|:-----|-------:|
| Rent |    950 |
| Food |    420 |
| **Total** | **1370** |
<!-- calc: B4 = SUM(B2:B3) -->
````````````````````````````````

The table above was not aligned (its last row was already wider), so only the changed row was
rewritten. An aligned table is re-padded as a whole:

```````````````````````````````` example
| Item      | Amount |
| :-------- | -----: |
| Rent      |    950 |
| Food      |    420 |
| **Total** |  **0** |
<!-- calc: B4 = SUM(B2:B3) -->
.
| Item      |   Amount |
| :-------- | -------: |
| Rent      |      950 |
| Food      |      420 |
| **Total** | **1370** |
<!-- calc: B4 = SUM(B2:B3) -->
````````````````````````````````

## 5. Numbers

### 5.1 Reading numbers

A cell is a number if, after removing emphasis, it consists of:

1. an optional sign (`-`, `−`, `+`) and an optional currency symbol (`€`, `$`, `£`, …),
2. digits, optionally grouped in threes by a thousands separator,
3. an optional decimal part,
4. an optional unit suffix of up to six characters (`%`, `€`, `kg`, `pcs`, …), optionally
   after one space.

`12`, `-3.5`, `1 234,50 €`, `$1,234.50`, `24 %` and `5 pcs` are numbers. `Q1`, `2026-01-05`,
`v1.2` and `1e3` are not.

A value with a `%` suffix is divided by 100: `24 %` is 0.24.

The decimal separator of a table is `,` or `.`:

1. the `decimal` attribute of the calc block, then of the front matter;
2. otherwise the decimal separator of the table's locale (section 6.2), if one is set;
3. otherwise detected from the body cells: a cell like `4,50` votes for `,` and `4.50` for `.`;
4. otherwise detected in the same way from all tables of the document;
5. otherwise the processor default (`.`; the reference CLI has `--decimal`).

Thousands separators may be a space, a no-break space, a narrow no-break space, or the
separator that is not the decimal separator (`.` for `,` and `,` or `'` for `.`).

### 5.2 Writing numbers

Without an explicit format, a result is written:

* with the **prefix, suffix and thousands separator** of the number currently in the target
  cell, if there is one; otherwise those of the referenced values (for example `€` from a
  price column). Different units in a sum (`€` + `kg`) give no unit.
* with as many **decimals** as the referenced values have (prices `4.50` → `13.50`), but at
  least as many as the value needs, up to two (`AVERAGE(1, 2)` → `1.5`; `10 / 3` → `3.33`).
  `ROUND(x, n)` always gives `n` decimals.
* with the table's decimal separator.
* as a percentage if the target cell already holds a percentage.
* with digit grouping if the target cell or a referenced value uses it; otherwise with the
  `thousands` attribute (calc block, then front matter); otherwise with the grouping separator
  of the locale; otherwise with the first grouping separator used by any number in the table.

```````````````````````````````` example
| Item | Qty | Price | Total |
|---|---|---|---|
| A | 320 | 4,50 € | |
| B | 12 | 3,00 € | |
<!-- calc thousands=space
D = B * C
-->
.
| Item | Qty | Price | Total |
|---|---|---|---|
| A | 320 | 4,50 € | 1 440,00 € |
| B | 12 | 3,00 € | 36,00 € |
<!-- calc thousands=space
D = B * C
-->
````````````````````````````````

```````````````````````````````` example
| Expense | Amount |
|---|---|
| Rent | 1 250,00 € |
| Electricity | 89,90 € |
| **Total** | **0 €** |
<!-- calc
B4 = SUM(B2:B3)
-->
.
| Expense | Amount |
|---|---|
| Rent | 1 250,00 € |
| Electricity | 89,90 € |
| **Total** | **1 339,90 €** |
<!-- calc
B4 = SUM(B2:B3)
-->
````````````````````````````````

```````````````````````````````` example
| Item | Net | VAT | Gross | Share |
|---|---|---|---|---|
| A | 100 | 24 % | | 0 % |
| B | 300 | 14 % | | 0 % |
<!-- calc
D = B * (1 + C)
E = B / SUM(B2:B3)
-->
.
| Item | Net | VAT | Gross | Share |
|---|---|---|---|---|
| A | 100 | 24 % | 124 | 25 % |
| B | 300 | 14 % | 342 | 75 % |
<!-- calc
D = B * (1 + C)
E = B / SUM(B2:B3)
-->
````````````````````````````````

### 5.3 Explicit format

`:: format` after an expression sets the format:

* `:: 2`: two decimals, other properties as above.
* A pattern: `0.00 €`, `$0.00`, `# ##0,00`, `#,##0`, `0.0 %`. `0` and `#` are digits, the last
  `.` or `,` followed by zeros marks the decimals, a separator inside the integer part turns on
  thousands grouping. Text before and after is prefix and suffix. A `%` makes it a percentage.
  The table's decimal separator is always used for output.

```````````````````````````````` example
| x | third | gross | share |
|---|---|---|---|
| 10 | | | |
| 2500 | | | |
<!-- calc
B = A / 3 :: 1
C = A * 1.24 :: # ##0.00 €
D = A / SUM(A2:A3) :: 0.0 %
-->
.
| x | third | gross | share |
|---|---|---|---|
| 10 | 3.3 | 12.40 € | 0.4 % |
| 2500 | 833.3 | 3 100.00 € | 99.6 % |
<!-- calc
B = A / 3 :: 1
C = A * 1.24 :: # ##0.00 €
D = A / SUM(A2:A3) :: 0.0 %
-->
````````````````````````````````

## 6. Dates and times

### 6.1 Values

Dates and times are numbers of days, as in spreadsheets, with a kind that controls how they are
written and combined:

| Kind | Value | Example cell |
|---|---|---|
| date | whole days since 1899-12-30 | `2026-11-30`, `30.11.2026` |
| time | fraction of a day (0.5 = noon) | `14:30`, `2:30 PM` |
| datetime | days plus fraction | `2026-11-30T14:30`, `30.11.2026 14.30` |
| duration | days, may exceed one day or be negative | `37:30`, `-1:15` |

The day numbers are the serial numbers of Excel and LibreOffice Calc (2026-11-30 is 46356;
identical to Excel for every date from 1900-03-01), so `B * 1` on a date or `YEAR(46356)` give
the same results as there. There are no time zones: values are wall-clock dates and times.

### 6.2 Locale

The `locale` attribute (calc block, then front matter, then the processor option) is a BCP 47
tag such as `fi-FI`, `en-US` or `de-DE`. It sets, unless set more specifically:

* the decimal and thousands separators (section 5),
* the order of numeric dates written with `/` (`en-US` month first, `en-GB` day first),
* whether times may be written with a dot (`fi-FI`: `14.30`),
* the default patterns for writing dates, times and durations,
* month and weekday names.

Implementations derive these from the Unicode CLDR data (in JavaScript, `Intl`). For example:

| Locale | Date | Time | Duration | Decimal | Thousands |
|---|---|---|---|---|---|
| (none) | `yyyy-mm-dd` | `hh:mm` | `[h]:mm` | detected | detected |
| `fi-FI` | `d.m.yyyy` | `h.mm` | `[h].mm` | `,` | space |
| `en-US` | `m/d/yyyy` | `h:mm AM/PM` | `[h]:mm` | `.` | `,` |
| `en-GB` | `dd/mm/yyyy` | `h:mm` | `[h]:mm` | `.` | `,` |
| `de-DE` | `d.m.yyyy` | `h:mm` | `[h]:mm` | `,` | `.` |

### 6.3 Reading dates and times

A cell that is not a number (section 5.1) is read as a date or time if it is one of:

* an ISO date `2026-11-30`, optionally followed by `T` or a space and a time;
* a numeric date with dots or dashes, day first: `30.11.2026`, `1.2.26`; or year first
  `2026.11.30`;
* a numeric date with slashes, when the order is known from the locale or from the table
  (a part greater than 12 must be the day): `11/30/2026`, `30/11/2026`;
* a time `h:mm` or `h:mm:ss`, optionally with `AM`/`PM`; with a dot (`14.30`) only in locales
  that write times that way;
* a duration: a time whose hours are 24 or more, or that has a minus sign: `37:30`, `-0:45`.

The cell's style is remembered as a pattern for writing results (section 6.5). A two-digit day,
month or hour counts as zero-padded only if it starts with `0`: `05.02.2026` is `dd.mm.yyyy`,
but `18.12.2026` is `d.m.yyyy`, so results such as `1.2.2027` are not padded.

Two-digit years 00–29 are 2000–2029, 30–99 are 1930–1999. Invalid dates such as `31.2.2026`
are text.

### 6.4 Arithmetic

| Expression | Result |
|---|---|
| date ± number | date (number of days) |
| date − date | number of days |
| date + time | datetime |
| datetime ± number, time or duration | datetime |
| datetime − datetime, time − time | duration |
| time + time or duration, duration ± time | kind of the left operand |
| duration ± duration | duration |
| duration ÷ number | duration |
| any other `*`, `/`, `^` | plain number, so `duration * 24` gives hours |

When a clock time and a duration are combined, the **left operand decides** the kind, because
a cell such as `0:30` may be meant either way: `9:00 AM + TIME(2, 0, 0)` is the clock time
`11:00 AM`, while in a timesheet `Out - In - Break` the first subtraction gives a duration and
subtracting the break (`0:30`, read as a time) keeps it a duration. Multiplication gives a plain
number on purpose, so that `Worked * 24` is a number of hours and `Hours * Rate` an amount;
division of a duration by a number stays a duration (`Total / 5` is the average per day).

`SUM` of times and durations is a duration. `AVERAGE`, `MIN`, `MAX` and `MEDIAN` of values of
one kind keep that kind. Comparisons compare the underlying numbers.

### 6.5 Writing dates and times

A date or time result is written with the first of:

1. the pattern after `::` in the statement;
2. the pattern of the date or time already in the target cell, if it has the same kind;
3. the pattern of the value it was computed from (`B + 30` keeps the style of `B`);
4. the locale's default pattern (section 6.2).

Patterns use Excel tokens:

| Token | Meaning | Example (fi-FI / en-US) |
|---|---|---|
| `d`, `dd` | day of month, `dd` with leading zero | `5`, `05` |
| `ddd`, `dddd` | weekday name, short and long | `ma` / `Mon`, `maanantai` / `Monday` |
| `m`, `mm` | month, `mm` with leading zero | `2`, `02` |
| `mmm`, `mmmm` | month name, short and long | `marras` / `Nov`, `marraskuu` / `November` |
| `yy`, `yyyy` | year | `26`, `2026` |
| `h`, `hh` | hour (0–23, or 1–12 with `AM/PM`) | `9`, `09` |
| `m`, `mm` after `h` or before `s` | minutes | `5`, `05` |
| `ss` | seconds | `07` |
| `[h]` | elapsed hours in a duration | `37` |
| `AM/PM`, `am/pm` | half of the day | `PM` |
| `"text"`, `\x` | literal text | |

A month name next to a day number uses the grammatical form for dates where the language has one
(Finnish `30. marraskuuta`, but `marraskuu 2026`).

A date pattern on a plain number, or a number format on a date, is an error (`#VALUE!`), so
`WEEKDAY(B) :: dddd` is reported instead of printing a wrong name; write `B :: dddd`.

### 6.6 Functions

<!-- generated: functions-dates -->
| Function | Result |
|---|---|
| `DATE(y, m, d)` | Date; months and days overflow like Excel (`DATE(2026, 13, 1)` is 1 Jan 2027). |
| `TIME(h, m, s)` | Time of day (wraps at 24 hours). |
| `TODAY()`, `NOW()` | Current date / datetime (section 6.7). |
| `YEAR(d)`, `MONTH(d)`, `DAY(d)` | Parts of a date. |
| `HOUR(t)`, `MINUTE(t)`, `SECOND(t)` | Parts of a time. |
| `WEEKDAY(d, [type])` | Weekday number as in Excel: type 1 (default) Sunday = 1 … Saturday = 7; type 2 Monday = 1 … Sunday = 7; type 3 Monday = 0 … Sunday = 6; types 11–17 make Monday … Sunday day 1. |
| `ISOWEEKNUM(d)` | ISO 8601 week number. |
| `EDATE(d, n)` | The date `n` months later, clamped to the end of the month (31 Jan + 1 → 28 Feb). |
| `EOMONTH(d, n)` | Last day of the month `n` months later. |
| `DAYS(end, start)` | Number of days between two dates. |
| `DATEDIF(start, end, unit)` | Whole `"Y"` years, `"M"` months or `"D"` days; `"YM"`, `"MD"`, `"YD"` ignore the larger units. |
| `NETWORKDAYS(start, end, [holidays])` | Working days (Mon–Fri) from start to end inclusive, minus holidays (a range of dates). |
| `WORKDAY(start, n, [holidays])` | The date `n` working days after start. |
<!-- /generated -->

`TEXT(value, pattern)` (section 3.2) formats a date or time as text inside a formula.

`WEEKDAY` deliberately does not depend on the locale: the same formula gives the same number in
every document.

### 6.7 TODAY and NOW

A processor must give the same output when run twice, so `TODAY()` and `NOW()` use a fixed value:
the `today` attribute (calc block, then front matter, then the processor option, `--today` in
the reference CLI). It is an ISO date or datetime, or `now` for the system clock, in which case
the file changes from day to day. Without it, `TODAY()` and `NOW()` are `#VALUE!` errors.

### 6.8 Examples

A project schedule in Finnish formats:

```````````````````````````````` example
| Task | Start | End | Days | Workdays | Follow-up | Weekday | No. | Week |
|---|---|---|---|---|---|---|---|---|
| Design | 1.12.2026 | 18.12.2026 | | | | | | |
| Build | 7.1.2027 | 26.2.2027 | | | | | | |
<!-- calc locale=fi-FI
D = C - B
E = NETWORKDAYS(B, C)
F = EDATE(C, 1)
G = B :: dddd
H = WEEKDAY(B, 2)
I = ISOWEEKNUM(B)
-->
.
| Task | Start | End | Days | Workdays | Follow-up | Weekday | No. | Week |
|---|---|---|---|---|---|---|---|---|
| Design | 1.12.2026 | 18.12.2026 | 17 | 14 | 18.1.2027 | tiistai | 2 | 49 |
| Build | 7.1.2027 | 26.2.2027 | 50 | 37 | 26.3.2027 | torstai | 4 | 1 |
<!-- calc locale=fi-FI
D = C - B
E = NETWORKDAYS(B, C)
F = EDATE(C, 1)
G = B :: dddd
H = WEEKDAY(B, 2)
I = ISOWEEKNUM(B)
-->
````````````````````````````````

A timesheet: clock times subtract to durations, and the total runs past 24 hours:

```````````````````````````````` example
| Day | In | Out | Break | Worked |
|---|---|---|---|---|
| Mon | 8:00 | 16:30 | 0:30 | |
| Tue | 7:45 | 17:15 | 0:30 | |
| Wed | 6:00 | 18:00 | 0:00 | |
| Thu | 6:00 | 18:00 | 0:00 | |
| Total | | | | |
| Hours | | | | |
<!-- calc
E = C - B - D
E6 = SUM(E:E)
E7 = E6 * 24
-->
.
| Day | In | Out | Break | Worked |
|---|---|---|---|---|
| Mon | 8:00 | 16:30 | 0:30 | 8:00 |
| Tue | 7:45 | 17:15 | 0:30 | 9:00 |
| Wed | 6:00 | 18:00 | 0:00 | 12:00 |
| Thu | 6:00 | 18:00 | 0:00 | 12:00 |
| Total | | | | 41:00 |
| Hours | | | | 41 |
<!-- calc
E = C - B - D
E6 = SUM(E:E)
E7 = E6 * 24
-->
````````````````````````````````

US formats, names and a fixed `TODAY()` from front matter:

```````````````````````````````` example
---
markdown-calc: { locale: en-US, today: 2026-11-30 }
---

| Order | Placed | Ships | Due | Age (days) | Call at |
|---|---|---|---|---|---|
| 1001 | 11/27/2026 | | | | 9:00 AM |
| 1002 | 11/30/2026 | | | | 1:30 PM |
<!-- calc
C = WORKDAY(B, 2) :: dddd, mmmm d
D = B + 30
E = TODAY() - B
-->
.
---
markdown-calc: { locale: en-US, today: 2026-11-30 }
---

| Order | Placed | Ships | Due | Age (days) | Call at |
|---|---|---|---|---|---|
| 1001 | 11/27/2026 | Tuesday, December 1 | 12/27/2026 | 3 | 9:00 AM |
| 1002 | 11/30/2026 | Wednesday, December 2 | 12/30/2026 | 0 | 1:30 PM |
<!-- calc
C = WORKDAY(B, 2) :: dddd, mmmm d
D = B + 30
E = TODAY() - B
-->
````````````````````````````````

## 7. Formula cells

For convenience a formula can be typed straight into a cell, spreadsheet style, starting with
`=`. The processor moves it into the calc block as a cell formula (creating the block if needed)
and writes the result into the cell.

```````````````````````````````` example
| a | b | c |
|---|---|---|
| 2 | 3 | =A2*B2 |
.
| a | b | c |
|---|---|---|
| 2 | 3 | 6 |
<!-- calc
C2 = A2*B2
-->
````````````````````````````````

```````````````````````````````` example
| Item | Price |
|---|---|
| A | 4.50 |
| B | 3.00 |
| **Sum** | **=SUM(B2:B3)** |
<!-- calc
# totals
-->
.
| Item | Price |
|---|---|
| A | 4.50 |
| B | 3.00 |
| **Sum** | **7.50** |
<!-- calc
# totals
B4 = SUM(B2:B3)
-->
````````````````````````````````

## 8. Charts

A chart directive is a one-line HTML comment starting with `chart`. It plots the nearest table
above it, or the table whose calc block has `name=…` when `table=…` is given.

```text
<!-- chart type=bar x=Month y=Sales title="Sales" -->
```

| Attribute | Meaning |
|---|---|
| `type` | `bar` (default), `line` or `pie`. |
| `x` | Label column (default `A`). A letter, a header name, or `[header name]`. |
| `y` | Comma-separated value columns, drawn with `type`. Default: every numeric column except `x`. |
| `bar`, `line` | Value columns drawn as bars / lines; can be combined. |
| `title` | Chart title. |
| `xlabel`, `ylabel` | Axis titles. Defaults: the `x` header; the header of a single series. |
| `ymin`, `ymax` | Y axis range (both needed). Bar charts default to an axis from 0 (or below, for negative values) to a rounded maximum (a multiple of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × 10ⁿ), so that bars are not cut off. |
| `horizontal` | `true` for horizontal bars. |
| `rows` | `all` to include summary rows, or a row range such as `2:5`. Default: data rows. |
| `showdata` | `true` to show values in a pie chart. |

Values that are durations or times (`7:30`) are plotted in hours.
| `table` | Name of the table to plot. |

The processor writes a fenced `mermaid` block directly below the directive and replaces that
block on every run. A blank line between the directive and an existing block is kept.

```````````````````````````````` example
| Month | Sales | Costs |
|-------|------:|------:|
| Jan   |   120 |    80 |
| Feb   |   150 |    90 |
| Mar   |   170 |   100 |

<!-- chart x=Month bar=Sales line=Costs title="Q1" -->
.
| Month | Sales | Costs |
|-------|------:|------:|
| Jan   |   120 |    80 |
| Feb   |   150 |    90 |
| Mar   |   170 |   100 |

<!-- chart x=Month bar=Sales line=Costs title="Q1" -->
```mermaid
xychart-beta
  title "Q1"
  x-axis "Month" ["Jan", "Feb", "Mar"]
  y-axis 0 --> 200
  bar [120, 150, 170]
  line [80, 90, 100]
```
````````````````````````````````

Summary rows are not plotted, and an outdated chart block is replaced:

```````````````````````````````` example
| Product | Revenue |
|---|---|
| Coffee | 13,50 |
| Bun | 6,00 |
| **Total** | **0** |
<!-- calc: B4 = SUM(B2:B3) -->

<!-- chart ylabel="€" ymin=0 ymax=20 -->

```mermaid
xychart-beta
  bar [1, 2]
```
.
| Product | Revenue |
|---|---|
| Coffee | 13,50 |
| Bun | 6,00 |
| **Total** | **19,50** |
<!-- calc: B4 = SUM(B2:B3) -->

<!-- chart ylabel="€" ymin=0 ymax=20 -->

```mermaid
xychart-beta
  x-axis "Product" ["Coffee", "Bun"]
  y-axis "€" 0 --> 20
  bar [13.5, 6]
```
````````````````````````````````

```````````````````````````````` example
| Category | Hours |
|---|---|
| Development | 120 |
| Meetings | 30 |
| **Support** | 50 |

<!-- chart type=pie title=Time showdata=true -->
.
| Category | Hours |
|---|---|
| Development | 120 |
| Meetings | 30 |
| **Support** | 50 |

<!-- chart type=pie title=Time showdata=true -->
```mermaid
pie showData title Time
  "Development" : 120
  "Meetings" : 30
  "Support" : 50
```
````````````````````````````````

## 9. What is not processed

Tables and directives inside fenced code blocks are ignored, as are tables indented by four or
more spaces. Tables inside block quotes and list items are not supported in this version.

```````````````````````````````` example
~~~
| a | b |
|---|---|
| 1 | =A2 |
~~~
.
~~~
| a | b |
|---|---|
| 1 | =A2 |
~~~
````````````````````````````````

## 10. Compatibility notes

### 10.1 OpenFormula and LibreOffice Calc

Function names, arguments and their defaults follow OpenFormula (OpenDocument 1.3 part 4), the
formula language of LibreOffice Calc, and Excel. All functions except `XLOOKUP` (which
LibreOffice stores as `COM.MICROSOFT.XLOOKUP`; markdown-calc accepts that spelling too) and the deprecated
aliases `AVG` and `MEAN` are defined in OpenFormula. Functions that exist only in markdown-calc will use the
namespace `MARKDOWNCALC.NAME`. Operator precedence and date serial numbers are the same as there. The reference
implementation runs a compatibility test that evaluates about 120 formulas in both markdown-calc and
LibreOffice (`npm run test:compat`, `packages/core/test/compat/cases.txt`); they agree.

Deliberate differences:

* Text comparisons ignore case and criteria accept the wildcards `*` and `?`. LibreOffice makes
  both a document setting; these are its defaults for new documents and Excel's behaviour.
* `CEILING` and `FLOOR` follow Excel for negative numbers (LibreOffice's `CEILING.XCL` and
  `FLOOR.XCL`); OpenFormula's `CEILING` differs there.
* Logical values are numbers, as in LibreOffice: `SUM` counts them in ranges and `"x" & TRUE`
  is `x1`. Excel skips them in ranges and writes `xTRUE`.
* References to other tables use the Excel form `table!B2`; LibreOffice's default notation is
  `table.B2` (its "Excel A1" setting uses `!`).
* `B:B` means the data rows of a column (summary rows excluded), not the whole column.
* Column formulas, `[Header]` names, `B@` and `@2` references, `::` formats and the errors
  `#CYCLE!` and `#ERROR!` are markdown-calc's own; OpenFormula has no equivalents.

* Mermaid `xychart-beta` does not draw a legend, so series are told apart by type
  (bar/line) and order.
* Tools that rewrite HTML comments (for example Typora moving a comment into the table) can
  break the calc block. Keeping the block on its own lines directly below the table works in
  the common editors.
* Planned: reading Advanced Tables / Org-mode `TBLFM` formulas, reading month names in cells
  (`30 Nov 2026`), creating rows from data (like Excel's `UNIQUE`).

## Appendix A. Grammar (informative)

The grammar uses EBNF (ISO/IEC 14977 style): `{ x }` repeats, `[ x ]` is optional, `|` separates
alternatives. Keywords and function names are case-insensitive. Whitespace may appear between
tokens.

### A.1 Directives

```ebnf
calc-block    = "<!--" , ws , "calc" ,
                ( ":" , statements | [ attributes ] , newline , statements ) ,
                "-->" ;
chart         = "<!--" , ws , "chart" , attributes , "-->" ;     (* on one line *)
attributes    = { ws , attribute } ;
attribute     = attr-name , "=" , ( bare-value | '"' , text , '"' | "'" , text , "'"
                | "[" , text , "]" ) ;
statements    = statement , { ( newline | ";" ) , statement } ;
                (* ";" separates statements only outside parentheses, brackets and strings;
                   lines starting with "#" or "//" are comments *)
```

### A.2 Statements and expressions

```ebnf
statement     = target , "=" , expression , [ "::" , format ] ;
target        = cell-ref | cell-ref , ":" , cell-ref | column | column , ":" , column ;

expression    = concatenation , { comparison , concatenation } ;
comparison    = "=" | "==" | "<>" | "!=" | "<" | ">" | "<=" | ">=" ;
concatenation = additive , { "&" , additive } ;
additive      = term , { ( "+" | "-" ) , term } ;
term          = power , { ( "*" | "/" ) , power } ;
power         = unary , { "^" , unary } ;                      (* left-associative *)
unary         = ( "+" | "-" ) , unary | postfix ;
postfix       = primary , { "%" } ;
primary       = number | string | logical | call | reference | "(" , expression , ")" ;

call          = function-name , "(" , [ expression , { ( "," | ";" ) , expression } ] , ")" ;
function-name = identifier , { "." , identifier } ;            (* MARKDOWNCALC.NAME, COM.MICROSOFT.NAME *)
logical       = ( "TRUE" | "FALSE" ) , [ "(" , ")" ] ;
number        = digits , [ "." , digits ] , [ ( "e" | "E" ) , [ "+" | "-" ] , digits ] ;
string        = '"' , { character - '"' | '""' } , '"' ;
```

### A.3 References

```ebnf
reference     = [ table-prefix ] , ( range | single ) ;
table-prefix  = ( table-name | "'" , { character - "'" | "''" } , "'" ) , "!" ;
table-name    = letter , { letter | digit | "_" | "-" } ;

single        = cell-ref | column | this-row | this-column-cell ;
range         = cell-ref , ":" , cell-ref                       (* B2:C5 *)
              | column , ":" , column                           (* B:B, data rows *)
              | this-row , ":" , this-row                       (* B@:E@ *)
              | this-column-cell , ":" , this-column-cell       (* @2:@5 *)
              | "@" , ":" , "@" ;                               (* data rows of this column *)

cell-ref      = [ "$" ] , column-letters , [ "$" ] , row-number ;
column        = [ "$" ] , column-letters | "[" , header-name , "]" ;
this-row      = column-letters , "@" | "[@" , header-name , "]" ;
this-column-cell = "@" , row-number ;
column-letters = letter , [ letter , [ letter ] ] ;              (* A … ZZZ *)
row-number    = digit - "0" , { digit } ;                       (* 1 is the header row *)
```

References with a table prefix cannot use `@`, and a bare column of another table means its data
rows (section 2.3).

## Appendix B. Registries

Names that are reserved or defined by this specification. New entries are added through the
specification process.

| Registry | Entries | Defined in |
|---|---|---|
| Directives | `calc`, `chart`; reserved for future use: `table`, `import`, `format` | 2, 8 |
| Calc block attributes | `decimal`, `thousands`, `locale`, `today`, `name` | 2 |
| Front matter keys (`markdown-calc:`) | `decimal`, `thousands`, `locale`, `today` | 2.0 |
| Chart attributes | `type`, `x`, `y`, `bar`, `line`, `title`, `xlabel`, `ylabel`, `ymin`, `ymax`, `horizontal`, `rows`, `showdata`, `table` | 8 |
| Error codes | `#DIV/0!`, `#VALUE!`, `#REF!`, `#NAME?`, `#NUM!`, `#N/A` (as in spreadsheets); `#CYCLE!`, `#ERROR!` (markdown-calc) | 3.3 |
| Function namespaces | none (OpenFormula and Excel names), `COM.MICROSOFT.` (accepted alias), `MARKDOWNCALC.` (markdown-calc's own functions) | 3.2, 10.1 |
| Date and time pattern tokens | `d dd ddd dddd m mm mmm mmmm yy yyyy h hh [h] ss AM/PM am/pm` | 6.5 |
