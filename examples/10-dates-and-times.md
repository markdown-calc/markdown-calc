---
title: Dates and times
markdown-calc:
  today: 2026-11-30
---

# 10. Dates and times

Dates and times are read from cells, combined with ordinary arithmetic and written back in the
style of the table. The `locale` attribute decides how dates, times and numbers look; without it
markdown-calc uses ISO dates (`2026-11-30`) and 24-hour times. The front matter above fixes
`TODAY()` to 30 November 2026, so the file stays the same from day to day.

## Project schedule (ISO dates)

`End - Start` is a number of days. `NETWORKDAYS` counts Monday–Friday working days, minus the
holidays listed in column H. `WORKDAY` finds the review date five working days after the end.

| Task           | Start      | End        | Days | Workdays | Review     | Week | Holidays   |
|----------------|------------|------------|-----:|---------:|------------|-----:|------------|
| Specification  | 2026-12-01 | 2026-12-11 |   10 |        9 | 2026-12-18 |   49 | 2026-12-24 |
| Implementation | 2026-12-14 | 2027-01-29 |   46 |       32 | 2027-02-05 |   51 | 2026-12-25 |
| Testing        | 2027-02-01 | 2027-02-19 |   18 |       15 | 2027-02-26 |    5 | 2027-01-01 |
| **Total**      |            |            |   74 |       56 |            |      |            |
<!-- calc
D = C - B
E = NETWORKDAYS(B, C, H2:H4)
F = WORKDAY(C, 5, H2:H4)
G = ISOWEEKNUM(B)
D5 = SUM(D:D)
E5 = SUM(E:E)
-->

<!-- chart x=Task y=Workdays title="Working days per phase" -->
```mermaid
xychart-beta
  title "Working days per phase"
  x-axis "Task" ["Specification", "Implementation", "Testing"]
  y-axis "Workdays" 0 --> 40
  bar [9, 32, 15]
```

## Weekdays and week numbers

`WEEKDAY` numbers days as in Excel: by default Sunday is 1. Type 2 makes Monday 1, type 3
Monday 0. The name of the day is a date format, not a function: `B :: dddd`.

| Date       | Day      | Short | Type 1 | Type 2 | Type 3 | ISO week |
|------------|----------|-------|-------:|-------:|-------:|---------:|
| 2026-11-29 | Sunday   | Sun   |      1 |      7 |      6 |       48 |
| 2026-11-30 | Monday   | Mon   |      2 |      1 |      0 |       49 |
| 2026-12-05 | Saturday | Sat   |      7 |      6 |      5 |       49 |
<!-- calc
B = A :: dddd
C = A :: ddd
D = WEEKDAY(A)
E = WEEKDAY(A, 2)
F = WEEKDAY(A, 3)
G = ISOWEEKNUM(A)
-->

## Timesheet

Clock times subtract to durations, and the total runs past 24 hours (`[h]:mm`). Multiplying a
duration gives a plain number, so `* 24` turns it into hours. The chart plots durations in
hours.

| Day        | In   | Out   | Break |     Worked |
|------------|------|-------|-------|-----------:|
| Mon        | 8:00 | 16:30 | 0:30  |       8:00 |
| Tue        | 7:45 | 17:15 | 0:45  |       8:45 |
| Wed        | 9:00 | 15:00 | 0:00  |       6:00 |
| Thu        | 8:15 | 17:00 | 0:30  |       8:15 |
| Fri        | 8:00 | 14:00 | 0:00  |       6:00 |
| **Total**  |      |       |       |      37:00 |
| **Hours**  |      |       |       |         37 |
| **Billed** |      |       |       | 3,515.00 € |
<!-- calc
E = C - B - D
E7 = SUM(E:E)
E8 = E7 * 24
E9 = E8 * 95 :: #,##0.00 €
-->

<!-- chart x=Day y=Worked title="Hours worked" ylabel="h" -->
```mermaid
xychart-beta
  title "Hours worked"
  x-axis "Day" ["Mon", "Tue", "Wed", "Thu", "Fri"]
  y-axis "h" 0 --> 10
  bar [8, 8.75, 6, 8.25, 6]
```

## Finnish formats

`locale=fi-FI` reads `30.11.2026` and `14.30` and writes results the Finnish way. Month names
next to a day number take the form used in dates (`30. marraskuuta`).

| Event    | Starts          | Ends             | Length | Day       | Long form                      |
|----------|-----------------|------------------|-------:|-----------|--------------------------------|
| Kick-off | 30.11.2026 9.00 | 30.11.2026 10.30 |   1.30 | ma 30.11. | maanantai 30. marraskuuta 2026 |
| Review   | 4.12.2026 13.15 | 4.12.2026 15.00  |   1.45 | pe 4.12.  | perjantai 4. joulukuuta 2026   |
<!-- calc locale=fi-FI
D = C - B
E = B :: ddd d.m.
F = B :: dddd d. mmmm yyyy
-->

## US formats

`locale=en-US` reads month-first dates with slashes and 12-hour times.

| Order | Placed     | Ships                 | Due        | Age (days) | Call at | Call back |
|-------|------------|-----------------------|------------|-----------:|---------|-----------|
| 1001  | 11/27/2026 | Tuesday, December 1   | 12/31/2026 |          3 | 9:00 AM | 11:00 AM  |
| 1002  | 11/30/2026 | Wednesday, December 2 | 12/31/2026 |          0 | 1:30 PM | 3:30 PM   |
<!-- calc locale=en-US
C = WORKDAY(B, 2) :: dddd, mmmm d
D = EOMONTH(B, 1)
E = TODAY() - B
G = F + TIME(2, 0, 0)
-->

## Dates in conditions and text

Criteria may contain dates written as in the cells. `TEXT` formats a date inside a formula; here
it builds the cut-off date for invoices older than 30 days.

| Invoice      | Date       | Amount | Note        |
|--------------|------------|-------:|-------------|
| A-17         | 2026-10-15 | 120.00 | Sent Oct 15 |
| A-18         | 2026-12-01 | 340.00 | Sent Dec 1  |
| A-19         | 2026-12-15 |  95.50 | Sent Dec 15 |
| **December** |            | 435.50 |             |
| **Overdue**  |            | 120.00 |             |
<!-- calc
D = "Sent " & TEXT(B, "mmm d")
C5 = SUMIFS(C2:C4, B2:B4, ">=2026-12-01", B2:B4, "<2027-01-01")
C6 = SUMIF(B2:B4, "<" & TEXT(TODAY() - 30, "yyyy-mm-dd"), C2:C4)
-->

## Building dates

`DATE` and `TIME` build values from numbers; months and days overflow like in Excel.
`DATEDIF` counts whole years, months or days.

| Year | Month | Day | Date       | Month end  | Age in years | Months |  Days |
|-----:|------:|----:|------------|------------|-------------:|-------:|------:|
| 1990 |     5 |  17 | 1990-05-17 | 1990-05-31 |           36 |    438 | 13346 |
| 2025 |    13 |   1 | 2026-01-01 | 2026-01-31 |            0 |     10 |   333 |
| 2024 |     2 |  30 | 2024-03-01 | 2024-03-31 |            2 |     32 |  1004 |
<!-- calc
D = DATE(A, B, C)
E = EOMONTH(D, 0)
F = DATEDIF(D, TODAY(), "Y")
G = DATEDIF(D, TODAY(), "M")
H = DAYS(TODAY(), D)
-->
