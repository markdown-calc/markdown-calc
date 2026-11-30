# 6. Charts

`<!-- chart ... -->` plots the nearest table above it (or `table=name`). The tool writes a
Mermaid block below the directive and refreshes it on every run. GitHub and GitLab draw
Mermaid as is.

## Data

| Month     | Sales | Costs | Customers |
|-----------|------:|------:|----------:|
| Jan       |  12.4 |   9.8 |       310 |
| Feb       |  13.1 |  10.2 |       335 |
| Mar       |  15.8 |  10.9 |       362 |
| Apr       |  14.2 |  11.5 |       349 |
| May       |  17.6 |  12.0 |       401 |
| Jun       |  19.3 |  12.4 |       455 |
| **Total** |  92.4 |  66.8 |      2212 |
<!-- calc name=months
B8:D8 = SUM(@:@)
-->

## Bars

Bar is the default type. `x` is the label column (default A) and `y` the value column. Without
`y` every numeric column is plotted. The summary row is left out automatically.

<!-- chart x=Month y=Sales title="Sales (k€)" -->
```mermaid
xychart-beta
  title "Sales (k€)"
  x-axis "Month" ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
  y-axis "Sales" 0 --> 20
  bar [12.4, 13.1, 15.8, 14.2, 17.6, 19.3]
```

## Line

<!-- chart type=line x=Month y=Customers title="Customers" ymin=0 ymax=500 -->
```mermaid
xychart-beta
  title "Customers"
  x-axis "Month" ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
  y-axis "Customers" 0 --> 500
  line [310, 335, 362, 349, 401, 455]
```

## Bars and a line in one chart

<!-- chart x=Month bar=Sales line=Costs title="Sales and costs (k€)" ylabel="k€" -->
```mermaid
xychart-beta
  title "Sales and costs (k€)"
  x-axis "Month" ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
  y-axis "k€" 0 --> 20
  bar [12.4, 13.1, 15.8, 14.2, 17.6, 19.3]
  line [9.8, 10.2, 10.9, 11.5, 12, 12.4]
```

## Horizontal bars and row selection

`rows=2:4` plots only rows 2–4. `horizontal=true` turns the bars sideways.

<!-- chart x=Month y=Customers horizontal=true rows=2:4 title="Q1 customers" -->
```mermaid
xychart-beta horizontal
  title "Q1 customers"
  x-axis "Month" ["Jan", "Feb", "Mar"]
  y-axis "Customers" 0 --> 400
  bar [310, 335, 362]
```

## Named table

`table=months` refers to the table whose calc block has `name=months`, even if other tables
come in between.

| Team    | People |
|---------|-------:|
| Sales   |      4 |
| Product |      6 |
| Support |      3 |

<!-- chart table=months type=line x=Month y=Sales,Costs title="From a named table" -->
```mermaid
xychart-beta
  title "From a named table"
  x-axis "Month" ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
  line [12.4, 13.1, 15.8, 14.2, 17.6, 19.3]
  line [9.8, 10.2, 10.9, 11.5, 12, 12.4]
```

## Pie

`showdata=true` shows the values in the legend. A pie has one value series; zero and negative
values are skipped.

| Cost type | Share |
|-----------|------:|
| Staff     |    62 |
| Premises  |    18 |
| Software  |    11 |
| Travel    |     9 |

<!-- chart type=pie x=[Cost type] y=Share title="Cost breakdown (%)" showdata=true -->
```mermaid
pie showData title Cost breakdown (%)
  "Staff" : 62
  "Premises" : 18
  "Software" : 11
  "Travel" : 9
```

## Including summary rows

By default summary rows are not plotted. `rows=all` includes every row.

| Phase     | Hours |
|-----------|------:|
| Design    |    20 |
| Build     |    64 |
| Test      |    16 |
| **Total** |   100 |
<!-- calc: B5 = SUM(B:B) -->

<!-- chart x=Phase y=Hours rows=all title="Hours, including the total" -->
```mermaid
xychart-beta
  title "Hours, including the total"
  x-axis "Phase" ["Design", "Build", "Test", "Total"]
  y-axis "Hours" 0 --> 100
  bar [20, 64, 16, 100]
```
