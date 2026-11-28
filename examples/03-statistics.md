# 3. Statistical functions

## Measurements

`B:B` means the data rows of column B, so the summary rows do not affect each other. Text and
empty cells are skipped in ranges.

| Day                | Temperature (°C) |
|--------------------|-----------------:|
| Mon                |             18.4 |
| Tue                |             21.0 |
| Wed                |             19.7 |
| Thu                |          missing |
| Fri                |             23.5 |
| Sat                |                  |
| Sun                |             20.1 |
| **Average**        |            20.54 |
| **Median**         |             20.1 |
| **Minimum**        |             18.4 |
| **Maximum**        |             23.5 |
| **Std. deviation** |             1.90 |
| **Variance**       |             3.61 |
| **Measurements**   |                5 |
| **Filled**         |                6 |
| **Empty**          |                1 |
<!-- calc
B9  = AVERAGE(B:B)
B10 = MEDIAN(B:B)
B11 = MIN(B:B)
B12 = MAX(B:B)
B13 = STDEV(B:B)
B14 = VAR(B:B)
B15 = COUNT(B:B)
B16 = COUNTA(B:B)
B17 = COUNTBLANK(B:B)
-->

<!-- chart type=line x=Day y=B title="Temperatures this week" ylabel="°C" -->
```mermaid
xychart-beta
  title "Temperatures this week"
  x-axis "Day" ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
  y-axis "°C"
  line [18.4, 21, 19.7, 0, 23.5, 0, 20.1]
```

Days that are empty or hold text are plotted as zero (Mermaid has no missing values), and the
tool warns about them.

## Sample and population deviation

`STDEV` and `VAR` compute sample statistics, `STDEVP` and `VARP` population statistics.

| Observation        | Value |
|--------------------|------:|
| 1                  |     2 |
| 2                  |     4 |
| 3                  |     4 |
| 4                  |     4 |
| 5                  |     5 |
| 6                  |     5 |
| 7                  |     7 |
| 8                  |     9 |
| **STDEV**          |  2.14 |
| **STDEVP**         |     2 |
| **VAR**            |  4.57 |
| **VARP**           |     4 |
| **Sum of squares** |   232 |
<!-- calc
B10 = STDEV(B:B)
B11 = STDEVP(B:B)
B12 = VAR(B:B)
B13 = VARP(B:B)
B14 = SUMPRODUCT(B2:B9, B2:B9)
-->

## Weighted average

`SUMPRODUCT` multiplies ranges pairwise and adds up the products.

| Course            | Grade | Credits |
|-------------------|------:|--------:|
| Mathematics       |     4 |       5 |
| Programming       |     5 |      10 |
| Statistics        |     3 |       5 |
| Project           |     5 |      15 |
| **Weighted avg.** |  4.57 |      35 |
<!-- calc
B6 = SUMPRODUCT(B2:B5, C2:C5) / SUM(C2:C5) :: 2
C6 = SUM(C:C)
-->
