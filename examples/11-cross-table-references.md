# 11. References between tables

A formula can read any table of the same document whose calc block has a `name`. References
use the Excel form `table!B2`; a bare column of another table (`rates![Rate]`) is that column's
data rows. Lookup functions join the rows of two tables by a key.

## Payroll

The first table holds hourly rates, the second one time entries for the month. The third table
lists the people and collects their hours, rate and pay. `SUMIF` adds up each person's hours from
the time entries, `XLOOKUP` finds the rate (0 if the person has none) and `B * 24` turns the
duration into hours.

| Person | Hourly rate |
|--------|------------:|
| Anna   |     32,00 € |
| Erik   |     28,50 € |
| Kate   |     35,00 € |
<!-- calc name=rates -->

| Date       | Person | Hours | Project |
|------------|--------|------:|---------|
| 2026-11-02 | Anna   |  7:30 | Alpha   |
| 2026-11-02 | Erik   |  8:00 | Beta    |
| 2026-11-03 | Anna   |  6:45 | Alpha   |
| 2026-11-03 | Kate   |  4:00 | Beta    |
| 2026-11-04 | Erik   |  7:15 | Alpha   |
| 2026-11-04 | Kate   |  8:00 | Alpha   |
| 2026-11-05 | Anna   |  5:30 | Beta    |
<!-- calc name=hours -->

| Person    | Hours |    Rate |        Pay |
|-----------|------:|--------:|-----------:|
| Anna      | 19:45 | 32,00 € |   632,00 € |
| Erik      | 15:15 | 28,50 € |   434,63 € |
| Kate      | 12:00 | 35,00 € |   420,00 € |
| Victor    |  0:00 |       0 |          0 |
| **Total** | 47:00 |         | 1 486,63 € |
<!-- calc name=payroll thousands=space
B = SUMIF(hours![Person], A, hours![Hours])
C = XLOOKUP(A, rates![Person], rates![Hourly rate], 0)
D = B * 24 * C
B6 = SUM(B:B)
D6 = SUM(D:D)
-->

<!-- chart x=Person y=Pay title="Pay for November" ylabel="€" -->
```mermaid
xychart-beta
  title "Pay for November"
  x-axis "Person" ["Anna", "Erik", "Kate", "Victor"]
  y-axis "€" 0 --> 800
  bar [632, 434.63, 420, 0]
```

## Hours by project

`SUMIFS` takes several conditions from the time entries table.

| Project   |  Anna |  Erik |  Kate | Total |
|-----------|------:|------:|------:|------:|
| Alpha     | 14:15 |  7:15 |  8:00 | 29:30 |
| Beta      |  5:30 |  8:00 |  4:00 | 17:30 |
| **Total** | 19:45 | 15:15 | 12:00 | 47:00 |
<!-- calc
B2:D3 = SUMIFS(hours![Hours], hours![Project], A, hours![Person], @1)
E = SUM(B@:D@)
B4:E4 = SUM(@:@)
-->

## Tax brackets with VLOOKUP

`VLOOKUP` with its default approximate match finds the last bracket whose lower limit is not
above the income, so the brackets must be sorted by their first column. (The example applies
the bracket's rate to the whole income to keep it short; it is not a progressive tax.)

|  From | Tax rate |
|------:|---------:|
|     0 |      0 % |
| 20000 |     12 % |
| 40000 |     25 % |
| 80000 |     35 % |
<!-- calc name=brackets -->

| Name | Income | Bracket | Tax rate |   Tax |
|------|-------:|--------:|---------:|------:|
| Anna |  15000 |       1 |      0 % |     0 |
| Erik |  52000 |       3 |     25 % | 13000 |
| Kate |  99000 |       4 |     35 % | 34650 |
<!-- calc
C = MATCH(B, brackets![From])
D = VLOOKUP(B, brackets!A:B, 2) :: 0 %
E = B * D
-->

## INDEX and MATCH

`MATCH(…, 0)` finds an exact position and `INDEX` reads the cell at that position, here the
person with the highest pay in the payroll table.

| Question     | Answer   |
|--------------|----------|
| Highest pay  | 632,00 € |
| Paid to      | Anna     |
| Kate's hours | 12:00    |
<!-- calc
B2 = MAX(payroll![Pay])
B3 = INDEX(payroll![Person], MATCH(B2, payroll![Pay], 0))
B4 = XLOOKUP("Kate", payroll![Person], payroll![Hours])
-->
