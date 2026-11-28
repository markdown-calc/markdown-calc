# 9. Invoice

A practical example with European number formatting: hourly work and materials, VAT rates of
25.5 %, 14 % and 0 %, and payment instalments.

**Invoice 2026-118** · Customer Ltd · Due 12.12.2026

| Row | Description |  Qty | Unit | Unit price |    VAT |        Net |        Tax |      Gross |
|----:|-------------|-----:|------|-----------:|-------:|-----------:|-----------:|-----------:|
|   1 | Consulting  | 37,5 | h    |   105,00 € | 25,5 % | 3 937,50 € | 1 004,06 € | 4 941,56 € |
|   2 | Travel time |  6,0 | h    |    52,50 € | 25,5 % |   315,00 € |    80,33 € |   395,33 € |
|   3 | Books       |    2 | pcs  |    48,00 € |   14 % |    96,00 € |    13,44 € |   109,44 € |
|   4 | Mileage     |  340 | km   |     0,59 € |    0 % |   200,60 € |     0,00 € |   200,60 € |
|     | **Total**   |      |      |            |        | 4 549,10 € | 1 097,83 € | 5 646,93 € |
<!-- calc thousands=space
G = ROUND(C * E, 2)
H = ROUND(G * F, 2)
I = G + H
G6:I6 = SUM(@:@)
-->

## VAT breakdown

Cross-table references are not supported yet, so the net amounts are copied from the invoice
rows. Tax is calculated per row and totalled per rate with `SUMIF`.

|        Row |    VAT |        Net |        Tax |
|-----------:|-------:|-----------:|-----------:|
|          1 | 25,5 % | 3 937,50 € | 1 004,06 € |
|          2 | 25,5 % |   315,00 € |    80,33 € |
|          3 |   14 % |    96,00 € |    13,44 € |
|          4 |    0 % |   200,60 € |     0,00 € |
| **25,5 %** |        | 4 252,50 € | 1 084,39 € |
|   **14 %** |        |    96,00 € |    13,44 € |
|    **0 %** |        |   200,60 € |     0,00 € |
<!-- calc thousands=space
D = ROUND(C * B, 2)
C6 = SUMIF(B2:B5, 0.255, C2:C5)
D6 = SUMIF(B2:B5, 0.255, D2:D5)
C7 = SUMIF(B2:B5, 0.14, C2:C5)
D7 = SUMIF(B2:B5, 0.14, D2:D5)
C8 = SUMIF(B2:B5, 0, C2:C5)
D8 = SUMIF(B2:B5, 0, D2:D5)
-->

## Instalments

The first two instalments are calculated from their shares. The last one is the remainder, so
rounding never leaves a one-cent difference. `@2:@4` limits the total to rows 2–4 because the
`Invoice total` row is an ordinary data row.

|               No. | Due        | Share |     Amount |
|------------------:|------------|------:|-----------:|
|                 1 | 12.12.2026 |  50 % | 2 823,47 € |
|                 2 | 12.1.2027  |  30 % | 1 694,08 € |
|                 3 | 12.2.2027  |  20 % | 1 129,38 € |
|         **Total** |            | 100 % | 5 646,93 € |
| **Invoice total** |            |       | 5 646,93 € |
<!-- calc thousands=space
D2:D3 = ROUND(D6 * C, 2)
D4 = D6 - D2 - D3
C5:D5 = SUM(@2:@4)
-->
