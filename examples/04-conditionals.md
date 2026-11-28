# 4. Conditions and conditional sums

## IF, AND, OR and IFERROR

| Student | Points | Attended | Result | Grade     | Points / attended |
|---------|-------:|---------:|--------|-----------|------------------:|
| Anna    |     42 |        8 | pass   | excellent |               5.3 |
| Erik    |     27 |       10 | fail   | fair      |               2.7 |
| Kate    |     35 |        4 | fail   | good      |               8.8 |
| Victor  |     18 |        0 | fail   | poor      |                 – |
<!-- calc
D = IF(AND(B >= 30, C >= 5), "pass", "fail")
E = IF(B >= 40, "excellent", IF(B >= 30, "good", IF(OR(B >= 20, C >= 8), "fair", "poor")))
F = IFERROR(B / C, "–") :: 1
-->

## Project tracking: SUMIF, COUNTIF, AVERAGEIF

A criterion is a number or a string: `">10"`, `"<>Done"`, `"Done"`, `"A*"` (wildcards `*` and
`?`), `""` (empty) or `"<>"` (not empty). Text comparison ignores case.

| Task                     | Status      | Owner | Hours |      Cost |
|--------------------------|-------------|-------|------:|----------:|
| Specification            | Done        | Anna  |    16 | $1,440.00 |
| User interface           | In progress | Erik  |    40 | $3,600.00 |
| API                      | Done        | Anna  |    24 | $2,160.00 |
| Testing                  | Not started |       |    12 | $1,080.00 |
| Deployment               | In progress | Kate  |     6 |   $540.00 |
| **Hours done**           |             |       |    40 |           |
| **In progress**          |             |       |     2 |           |
| **Anna's cost**          |             |       |       | $3,600.00 |
| **Unassigned**           |             |       |     1 |           |
| **Avg. cost, big tasks** |             |       |       | $2,070.00 |
| **Starting with I**      |             |       |     2 |           |
<!-- calc
D7  = SUMIF(B2:B6, "Done", D2:D6)
D8  = COUNTIF(B:B, "in progress")
E9  = SUMIF(C2:C6, "Anna", E2:E6)
D10 = COUNTIF(C2:C6, "")
E11 = AVERAGEIF(D2:D6, ">=12", E2:E6)
D12 = COUNTIF(B:B, "I*")
-->

## Several conditions: SUMIFS, COUNTIFS, AVERAGEIFS

| Month                      | Region | Product | Sales |
|----------------------------|--------|---------|------:|
| Jan                        | South  | A       |   120 |
| Jan                        | North  | A       |    80 |
| Feb                        | South  | B       |   200 |
| Feb                        | South  | A       |   150 |
| Mar                        | North  | B       |    90 |
| Mar                        | South  | A       |   170 |
| **South, product A**       |        |         |   440 |
| **Big sales in the south** |        |         |     3 |
| **North average**          |        |         |    85 |
<!-- calc
D8  = SUMIFS(D2:D7, B2:B7, "South", C2:C7, "A")
D9  = COUNTIFS(B2:B7, "South", D2:D7, ">=150")
D10 = AVERAGEIFS(D2:D7, B2:B7, "North")
-->
