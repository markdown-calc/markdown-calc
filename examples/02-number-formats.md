# 2. Number formats

Numbers such as `1 234,50 €`, `$1,234.50`, `24 %` and `5 pcs` are understood. Results get the
same formatting (currency, unit, thousands separator, emphasis) as the input values or the
target cell.

## Decimal comma and euro

The decimal separator is detected from the table's numbers (`4,50` → comma).

| Item      | Qty |  Price |        Total |
|-----------|----:|-------:|-------------:|
| Coffee    | 120 | 4,50 € |     540,00 € |
| Bun       |  85 | 3,20 € |     272,00 € |
| Tea       |  40 | 2,90 € |     116,00 € |
| **Total** |     |        | **928,00 €** |
<!-- calc thousands=space
D = B * C
D5 = SUM(D:D)
-->

## Decimal point and dollar

| Item      | Units |     Price |     Total |
|-----------|------:|----------:|----------:|
| Licence   |    12 |    $49.00 |   $588.00 |
| Support   |     1 | $1,200.00 | $1,200.00 |
| **Total** |       |           | $1,788.00 |
<!-- calc
D = B * C
D4 = SUM(D2:D3)
-->

## Decimal separator set explicitly

When the numbers do not reveal the separator (all integers), set it with an attribute.

| Person | Hours | Days |
|--------|------:|-----:|
| Anna   |    30 |  4,0 |
| Erik   |    45 |  6,0 |
<!-- calc decimal=,
C = B / 7.5
-->

## Percentages

A percentage is a hundredth: `24 %` is 0.24. A target cell that already holds a percentage is
written as a percentage.

| Item |    Net |    VAT |  Gross |   Share |
|------|-------:|-------:|-------:|--------:|
| A    | 100.00 | 25.5 % | 125.50 | 25.18 % |
| B    | 250.00 |   14 % | 285.00 | 57.17 % |
| C    |  80.00 |   10 % |  88.00 | 17.65 % |
<!-- calc
D = B * (1 + C)
E = D / SUM(D2:D4)
-->

## Explicit format `::`

`:: 2` sets the number of decimals. A pattern such as `#,##0.00 €` or `0.0 %` sets the whole
format.

| Value |  Third |      Gross |  Share |
|------:|-------:|-----------:|-------:|
|    10 |   3.33 |    12.55 € |  0.3 % |
|  2500 | 833.33 | 3,137.50 € | 77.2 % |
|   730 | 243.33 |   916.15 € | 22.5 % |
<!-- calc
B = A / 3 :: 2
C = A * 1.255 :: #,##0.00 €
D = A / SUM(A2:A4) :: 0.0 %
-->

## Rounding

`ROUND`, `ROUNDUP` and `ROUNDDOWN` always show the requested number of decimals. `CEILING` and
`FLOOR` round to a multiple of the given step.

| Number | ROUND 1 | ROUNDUP 0 | ROUNDDOWN 0 | TRUNC | INT | CEILING 5 | FLOOR 0.5 |
|-------:|--------:|----------:|------------:|------:|----:|----------:|----------:|
|  2.345 |     2.3 |         3 |           2 |     2 |   2 |         5 |       2.0 |
|  -7.65 |    -7.7 |        -8 |          -7 |    -7 |  -8 |        -5 |      -8.0 |
|   12.5 |    12.5 |        13 |          12 |    12 |  12 |        15 |      12.5 |
<!-- calc
B = ROUND(A, 1)
C = ROUNDUP(A, 0)
D = ROUNDDOWN(A, 0)
E = TRUNC(A)
F = INT(A)
G = CEILING(A, 5)
H = FLOOR(A, 0.5)
-->
