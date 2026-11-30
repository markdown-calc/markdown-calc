---
title: Front matter settings
markdown-calc:
  decimal: ","
  thousands: space
---

# 7. Document defaults in front matter

The `markdown-calc` key in front matter sets defaults for the whole document. A table's own
attribute overrides the default.

## Defaults in use

This table only has integers, so its decimal separator cannot be detected. The front matter
says the decimal separator is a comma and the thousands separator a space.

| Project      | Hours | Hourly rate | Billed |
|--------------|------:|------------:|-------:|
| Alpha        |   120 |          95 | 11 400 |
| Beta         |    64 |         110 |  7 040 |
| Gamma        |    12 |          85 |  1 020 |
| **Total**    |   196 |             | 19 460 |
| **Avg. €/h** |       |             |  99,29 |
<!-- calc
D = B * C
B5 = SUM(B:B)
D5 = SUM(D:D)
D6 = D5 / B5
-->

## Per-table override

This table comes from a source with English number formatting, so it sets its own options.

| Region |   Q1 |   Q2 | Growth % |
|--------|-----:|-----:|---------:|
| EMEA   | 1250 | 1400 |     12.0 |
| APAC   |  980 | 1210 |     23.5 |
<!-- calc decimal=. thousands=,
D = (C - B) / B * 100 :: 1
-->
