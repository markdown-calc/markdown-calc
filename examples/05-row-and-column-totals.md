# 5. Row and column totals

`B@` means column B **on the row being calculated**, and `B@:E@` the range from B to E on that
row. `@` means **the column being calculated**: `@:@` is its data rows and `@2:@4` rows 2–4.

## Quarterly budget

| Cost centre |     Q1 |     Q2 |     Q3 |     Q4 |   Total | Average |   Share |
|-------------|-------:|-------:|-------:|-------:|--------:|--------:|--------:|
| Staff       | 42,000 | 43,500 | 41,000 | 46,000 | 172,500 |  43,125 | 74.42 % |
| Premises    |  9,000 |  9,000 |  9,000 |  9,500 |  36,500 |   9,125 | 15.75 % |
| Software    |  3,200 |  2,800 |  3,600 |  4,100 |  13,700 |   3,425 |  5.91 % |
| Travel      |  1,500 |  4,200 |    800 |  2,600 |   9,100 |   2,275 |  3.93 % |
| **Total**   | 55,700 | 59,500 | 54,400 | 62,200 | 231,800 |         |         |
<!-- calc
F = SUM(B@:E@)
G = AVERAGE(B@:E@)
H = F / F6
B6:F6 = SUM(@:@)
-->

<!-- chart x=[Cost centre] y=Total title="Annual costs" ylabel="€" -->
```mermaid
xychart-beta
  title "Annual costs"
  x-axis "Cost centre" ["Staff", "Premises", "Software", "Travel"]
  y-axis "€" 0 --> 200000
  bar [172500, 36500, 13700, 9100]
```

<!-- chart type=pie x=[Cost centre] y=Total title="Cost breakdown" -->
```mermaid
pie title Cost breakdown
  "Staff" : 172500
  "Premises" : 36500
  "Software" : 13700
  "Travel" : 9100
```

Mermaid bar charts draw several bar series on top of each other rather than side by side, so
plot the quarters as lines or one series at a time.

## Header names on the same row

As in Excel tables, `[@Name]` is the same as `[Name]` on the row being calculated.

| Product | Sales | Returns | Net | Return rate |
|---------|------:|--------:|----:|------------:|
| A       |   480 |      12 | 468 |       2.5 % |
| B       |   310 |      31 | 279 |      10.0 % |
| C       |   150 |       0 | 150 |       0.0 % |
<!-- calc
[Net] = [@Sales] - [@Returns]
[Return rate] = [@Returns] / [@Sales] :: 0.0 %
-->
