# Monthly report, November 2026

An example markdown-calc report. Run `npx markdown-calc --write examples/report.md` (during development
`node packages/core/src/cli.ts --write examples/report.md`) to update the tables and charts.

## Sales

| Product     |   Qty |  Price |      Total |
|-------------|------:|-------:|-----------:|
| Coffee      |   820 | 4,50 € | 3 690,00 € |
| Bun         |   210 | 3,00 € |   630,00 € |
| Tea         |   145 | 2,20 € |   319,00 € |
| Smoothie    |    60 | 6,90 € |   414,00 € |
| **Total**   | 1 235 |        | 5 053,00 € |
| **Average** |       |        | 1 263,25 € |
<!-- calc thousands=space
D = B * C
B6 = SUM(B:B)
D6 = SUM(D:D)
D7 = AVERAGE(D:D)
-->

<!-- chart type=bar x=Product y=Total title="Sales by product" ylabel="€" -->
```mermaid
xychart-beta
  title "Sales by product"
  x-axis "Product" ["Coffee", "Bun", "Tea", "Smoothie"]
  y-axis "€" 0 --> 4000
  bar [3690, 630, 319, 414]
```

## Costs

| Expense     |     Amount |   Share |
|-------------|-----------:|--------:|
| Rent        | 1 250,00 € | 38,82 % |
| Staff       |   900,00 € | 27,95 % |
| Ingredients |   980,00 € | 30,44 % |
| Electricity |    89,90 € |  2,79 % |
| **Total**   | 3 219,90 € |         |
<!-- calc
C = B / B6
B6 = SUM(B:B)
-->

<!-- chart type=pie x=Expense y=Amount title="Cost breakdown" -->
```mermaid
pie title Cost breakdown
  "Rent" : 1250
  "Staff" : 900
  "Ingredients" : 980
  "Electricity" : 89.9
```

## Result

| Item       |     Amount |
|------------|-----------:|
| Sales      | 5 053,00 € |
| Costs      | 3 219,90 € |
| **Result** | 1 833,10 € |
| Margin     |     36,3 % |
<!-- calc
B4 = B2 - B3
B5 = IF(B2 > 0, B4 / B2, 0) :: 0,0 %
-->

> Cross-table references are not supported yet, so sales and costs were copied by hand from
> the tables above. References are on the roadmap.
