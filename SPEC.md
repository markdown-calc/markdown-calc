# mdcalc specification

Version 0.1 (draft)

mdcalc adds spreadsheet formulas and charts to [GitHub Flavored Markdown](https://github.github.com/gfm/)
pipe tables without changing Markdown syntax:

* Formulas live in an HTML comment (`<!-- calc ... -->`) directly below the table.
  Renderers hide HTML comments, so readers only see the table.
* A processor computes the results and **writes them into the table cells**.
  The file is always a valid GFM table with correct numbers, so it renders correctly on
  GitHub, GitLab, in Pandoc, Obsidian, VS Code and any other Markdown tool, with or without
  mdcalc support.
* Charts are declared with `<!-- chart ... -->`. The processor writes a
  [Mermaid](https://mermaid.js.org/) block below the directive, which many Markdown
  renderers already display as a chart.

Processing is **idempotent**: running a processor on its own output changes nothing.

Every example in this document is a test case. The input comes before the `.` line and the
expected output after it. The examples are run by `test/spec.test.ts`; other implementations
are encouraged to use them as a conformance suite.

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

```
<!-- calc
statement
statement
-->
```

or on one line, with statements separated by `;`:

```
<!-- calc: statement; statement -->
```

Text after `calc` on the first line of the multi-line form holds attributes:

| Attribute   | Meaning                                                                    |
|-------------|----------------------------------------------------------------------------|
| `decimal=,` | Decimal separator of the table (`,` or `.`), see 5.1.                       |
| `thousands=space` | Thousands separator for results that have none of their own (5.2). `space`, `,`, `.`, `'` or `none`. |
| `name=x`    | Name used by `<!-- chart table=x -->`.                                     |

Lines starting with `#` or `//` are comments.

A table without a calc block is never modified, unless it contains formula cells (section 6).

### 2.0 Document defaults

`decimal` and `thousands` can be set for the whole document in YAML front matter. A calc
block attribute overrides the document default for its table.

```yaml
---
mdcalc:
  decimal: ","
  thousands: space
---
```

The flow form `mdcalc: { decimal: ",", thousands: space }` is equivalent.

```````````````````````````````` example
---
title: Report
mdcalc:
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
mdcalc:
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

```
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
* Charts plot data rows only (section 7).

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

## 3. Expressions

| Syntax | Meaning |
|---|---|
| `12`, `0.5`, `"text"` | Number and string literals. Formula numbers always use `.` as the decimal point. |
| `B2`, `B`, `[Qty]` | References (section 1, 2.1). |
| `B2:B5`, `B:B`, `[Qty]:[Price]`, `B@:E@`, `@2:@5`, `@:@` | Ranges, only valid as function arguments. |
| `+ - * / ^` | Arithmetic. `^` is power. |
| `-x`, `x%` | Negation; percent (`x / 100`). |
| `= <> < > <= >=` | Comparison, result 1 or 0. `==` and `!=` are accepted too. |
| `&` | Text concatenation. |
| `( )` | Grouping. |

Precedence from lowest: comparison, `+ - &`, `* /`, unary `-`, `^`, `%`.

### 3.1 Values

A referenced cell is read as:

* **empty** if it has no text. Empty counts as 0 in arithmetic and is skipped by functions.
* **number** if its text is a number (section 5), with emphasis such as `**12**` removed.
* **text** otherwise. Text in arithmetic gives `#VALUE!`; functions skip text in ranges.

### 3.2 Functions

Function names are case-insensitive.

| Function | Result |
|---|---|
| `SUM(...)` | Sum. |
| `AVERAGE(...)`, `AVG`, `MEAN` | Arithmetic mean; `#DIV/0!` without numbers. |
| `MIN(...)`, `MAX(...)` | Minimum, maximum (0 without numbers). |
| `MEDIAN(...)` | Median. |
| `COUNT(...)` | Number of numeric values. |
| `PRODUCT(...)` | Product. |
| `ROUND(x, n)` | `x` rounded half away from zero to `n` decimals (default 0); shown with exactly `n` decimals. |
| `ABS(x)` | Absolute value. |
| `IF(cond, a, b)` | `a` if `cond` is non-zero / non-empty, else `b` (0 if omitted). |
| `IFERROR(x, alt)` | `x`, or `alt` if `x` is an error. |
| `AND(...)`, `OR(...)`, `NOT(x)` | Logic, result 1 or 0. |
| `COUNTA(...)`, `COUNTBLANK(...)` | Number of non-empty / empty cells. |
| `STDEV(...)`, `VAR(...)` | Sample standard deviation and variance. |
| `STDEVP(...)`, `VARP(...)` | Population standard deviation and variance. |
| `SUMPRODUCT(r1, r2, ...)` | Sum of products of equally sized ranges (non-numbers count as 0). |
| `ROUNDUP(x, n)`, `ROUNDDOWN(x, n)` | Rounding away from / towards zero; shown with `n` decimals. |
| `TRUNC(x, n)`, `INT(x)` | Truncation; `INT` rounds down to an integer. |
| `CEILING(x, s)`, `FLOOR(x, s)` | Rounding up / down to a multiple of `s` (default 1). |
| `MOD(a, b)` | Remainder with the sign of `b`. |
| `POWER(a, b)`, `SQRT(x)`, `SIGN(x)` | Power, square root, sign. |
| `SUMIF(range, criterion, [sum_range])` | Sum of `sum_range` (or `range`) where `range` matches. |
| `COUNTIF(range, criterion)` | Number of matching cells. |
| `AVERAGEIF(range, criterion, [avg_range])` | Average of matching values. |
| `SUMIFS(sum_range, range1, crit1, ...)` | Sum where every range matches its criterion. |
| `COUNTIFS(range1, crit1, ...)` | Count where every range matches. |
| `AVERAGEIFS(avg_range, range1, crit1, ...)` | Average where every range matches. |

Arguments may mix ranges and single values: `SUM(B2:B4, D2, 10)`.

A **criterion** is a number (equal to), or a string: `">10"`, `"<=5"`, `"<>0"`, `"=Done"`,
`"Done"`, `"A*"` (wildcards `*` and `?`, case-insensitive), `""` (empty) or `"<>"` (not empty).
Numbers in criteria may use the table's decimal separator.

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
| `#ERROR!` | A formula cell (section 6) could not be parsed. |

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

1. the `decimal` attribute, if given;
2. otherwise detected from the body cells: a cell like `4,50` votes for `,` and `4.50` for `.`;
3. otherwise the processor default (`.`; the reference CLI has `--decimal`).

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
  calc block's `thousands` attribute; otherwise with the first grouping separator used by any
  number in the table.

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

## 6. Formula cells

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

## 7. Charts

A chart directive is a one-line HTML comment starting with `chart`. It plots the nearest table
above it, or the table whose calc block has `name=…` when `table=…` is given.

```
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
| `ymin`, `ymax` | Y axis range (both needed). |
| `horizontal` | `true` for horizontal bars. |
| `rows` | `all` to include summary rows, or a row range such as `2:5`. Default: data rows. |
| `showdata` | `true` to show values in a pie chart. |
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

## 8. What is not processed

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

## 9. Compatibility notes

* Mermaid `xychart-beta` does not draw a legend, so series are told apart by type
  (bar/line) and order.
* Tools that rewrite HTML comments (for example Typora moving a comment into the table) can
  break the calc block. Keeping the block on its own lines directly below the table works in
  the common editors.
* Planned: reading Advanced Tables / Org-mode `TBLFM` formulas, cross-table references,
  date arithmetic.
