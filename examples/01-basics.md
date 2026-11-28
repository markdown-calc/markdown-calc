# 1. Basics

Formulas go in an HTML comment (`<!-- calc ... -->`) below the table. Row 1 is the header row,
row 2 the first data row, and columns are A, B, C…

## Column formula and summary row

`D = B * C` is calculated for every data row. A row whose formula aggregates over a range
(`SUM(D:D)`) is a summary row: column formulas and the `D:D` range skip it.

| Item    | Qty | Price | Total |
|---------|----:|------:|------:|
| Coffee  |   3 |  4.50 | 13.50 |
| Bun     |   2 |  3.00 |  6.00 |
| Tea     |   4 |  2.20 |  8.80 |
| **Sum** |   9 |       | 28.30 |
<!-- calc
D = B * C
B5 = SUM(B:B)
D5 = SUM(D:D)
-->

## Header names as references

Columns can be referred to by header name in brackets. Case and emphasis do not matter.

| Product | Units | Unit price | Revenue |
|---------|------:|-----------:|--------:|
| A       |    10 |      12.50 |  125.00 |
| B       |     4 |      30.00 |  120.00 |
| C       |    25 |       3.20 |   80.00 |
<!-- calc
[Revenue] = [Units] * [Unit price]
-->

## One-line form

Short calc blocks fit on one line with statements separated by semicolons. In a compact
(unaligned) table only the changed rows are rewritten.

| a | b | a + b | a − b | a × b | a / b | a ^ b |
|---|---|---|---|---|---|---|
| 8 | 2 | 10 | 6 | 16 | 4 | 64 |
| 9 | 4 | 13 | 5 | 36 | 2.25 | 6561 |
<!-- calc: C = A + B; D = A - B; E = A * B; F = A / B; G = A ^ B -->

## Formula typed into a cell

A cell may start with `=` as in a spreadsheet. The tool moves the formula into the calc block
and writes the result into the cell.

| Expense   |   Amount |
|-----------|---------:|
| Rent      |      950 |
| Food      |      420 |
| Transport |       85 |
| **Total** | **1455** |
<!-- calc
B5 = SUM(B2:B4)
-->

## Range formula

`B2:B4 = …` calculates only the given cells. The row after them is left alone.

| Month | Index | Note              |
|-------|------:|-------------------|
| 1     | 102.5 |                   |
| 2     | 105.0 |                   |
| 3     | 107.5 |                   |
| 4     |  99.0 | estimated by hand |
<!-- calc
B2:B4 = 100 + A * 2.5
-->
