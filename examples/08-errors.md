# 8. Errors

A failed calculation writes an error code into the cell, and the tool reports it with its line
number (stderr in the CLI, the Problems panel in VS Code). This file contains errors on
purpose, so `markdown-calc --check` exits with code 1 for it.

| Case               |   a | b |  Result |
|--------------------|----:|--:|--------:|
| Division by zero   |  10 | 0 | #DIV/0! |
| Text as a number   | abc | 2 | #VALUE! |
| Reference outside  |   1 | 1 |   #REF! |
| Circular reference |   1 | 1 | #CYCLE! |
| Square root < 0    |  -4 | 1 |   #NUM! |
| Average of nothing |     |   | #DIV/0! |
| Error caught       |  10 | 0 |       0 |
<!-- calc
D2 = B2 / C2
D3 = B3 * C3
D4 = B4 + Z4
D5 = D5 + 1
D6 = SQRT(B6)
D7 = AVERAGE(B7:C7)
D8 = IFERROR(B8 / C8, 0)
-->

| Error     | Cause                                                              |
|-----------|--------------------------------------------------------------------|
| `#DIV/0!` | division by zero, or an average without numbers                    |
| `#VALUE!` | text used as a number, or a range where a single value is expected |
| `#REF!`   | reference outside the table                                        |
| `#CYCLE!` | circular reference                                                 |
| `#NUM!`   | the result is not a finite number                                  |
| `#ERROR!` | an `=` formula typed into a cell could not be parsed               |
