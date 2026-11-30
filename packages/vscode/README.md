# markdown-calc for VS Code

Spreadsheet formulas and Mermaid charts for plain Markdown tables.

Write formulas in an HTML comment below a table. When you save, markdown-calc computes the results
and writes them into the table, so the file stays ordinary Markdown that shows the right
numbers on GitHub, GitLab, in Pandoc, Obsidian, and anywhere else.

```markdown
| Product   | Qty |  Price |   Total |
|-----------|----:|-------:|--------:|
| Coffee    |   3 | 4,50 € | 13,50 € |
| Bun       |   2 | 3,00 € |  6,00 € |
| **Total** |   5 |        | 19,50 € |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
-->

<!-- chart x=Product y=Total title="Sales" -->
```

## In action

**Function suggestions and parameter hints**: type `S` for a grey `SUM()`, a second letter
for the list, and the arguments are explained as you type. Saving fills in the table.

![Typing D5 = SU in a calc block shows a grey SUM() suggestion, then a list of functions with descriptions; accepting inserts SUM() with parameter hints, and saving writes the totals into the table](images/autocomplete.gif)

**Browse Functions**: search by name or description and insert the function at the cursor.

![The Browse Functions list, searched for "round", inserts ROUND() into a formula and shows its parameters](images/browse-functions.gif)

**Formula grid and hovers**: row numbers and column letters show the address of every cell,
and hovering over a computed cell shows the formula behind it.

![Row numbers and column letters around a table; hovering over cells D3 and D5 shows their formulas; the grid is toggled off and on](images/formula-grid.gif)

## Features

- **Function suggestions while you write a formula** in a calc block or an `=` cell:
  - type the first letter and the most likely function appears in grey (`S` → `SUM()`);
    **Tab** accepts it;
  - from the second letter a list opens, commonly used functions first (`SUM`, `IF`,
    `AVERAGE`, …), then names containing what you typed (`LOOK` finds `XLOOKUP` and
    `VLOOKUP`), with the signature and a description of each; column names (`[Price]`) and
    table names (`rates!`) are listed too, and `[` lists the columns;
  - accepting inserts `SUM()` with the cursor between the parentheses, and **parameter hints**
    show the arguments, highlighting the one you are typing (`ROUND(x, n)`);
  - hovering over a function name in a formula shows its description.

  `Ctrl+Space` opens the list at any time. `markdown-calc.suggestions` chooses between this
  behaviour (`auto`), the grey suggestion only (`inline`) and no automatic suggestions
  (`manual`).
- **Browse Functions** (**markdown-calc: Browse Functions** in the command palette): all
  functions grouped by category with their signatures and descriptions, searchable by name or
  description (`round`, `working days`). Choosing a function inserts it into the formula at the
  cursor, or opens the online function reference when the cursor is not in a formula.
- **Descriptions in your language**: function descriptions, commands and settings are available
  in English, Finnish, Swedish and German, following the VS Code display language
  (`markdown-calc.functionLanguage` overrides it). Function names stay the same in every
  language, as in the file.
- **Recalculate on save** (or run **markdown-calc: Recalculate Tables and Charts** from the command
  palette or the editor context menu).
- **Formula grid**: tables with a calc block show spreadsheet row numbers on the left and
  column letters (A, B, C, …) above, so you can see at a glance that the bun's total is `D3`.
  Summary rows have bold numbers. The letters use the blank line above the table, or the
  delimiter row (`|---|`) if there is no blank line. The grid is drawn by the editor only;
  nothing is written to the file.

  ```text
            A        B      C       D
    1 | Item      | Qty | Price | Total |
      |-----------|----:|------:|------:|
    2 | Coffee    |   3 |  4.50 | 13.50 |
    3 | Bun       |   2 |  3.00 |  6.00 |
    4 | **Sum**   |   5 |       | 19.50 |
  ```

- **Hover** over a computed cell to see the formula that produced it and the tables it reads
  (`rates!B2`), with their line numbers.
- **Problems panel** shows formula errors while you type (`#DIV/0!`, unknown columns, syntax
  errors) with line numbers.
- **Code lens** above each calc block and chart directive tells whether the document is up to
  date.
- Type `=SUM(B2:B4)` straight into a cell: on save it moves into the calc block.
- `<!-- chart -->` directives generate Mermaid bar, line and pie charts from the table.
  VS Code's Markdown preview needs a Mermaid extension to draw them; GitHub draws them as is.

## Settings

| Setting | Default | |
|---|---|---|
| `markdown-calc.recalculateOnSave` | `true` | Recalculate when saving. Auto-save after a delay is skipped so the file is not rewritten while you type. |
| `markdown-calc.decimal` | `"."` | Decimal separator when a table does not set it (`decimal=,` in the calc block or `markdown-calc: { decimal: "," }` in front matter) and its numbers do not reveal it. |
| `markdown-calc.locale` | `""` | Locale for number and date formats (`fi-FI`, `en-US`, …) when a table or document does not set one. Empty: ISO dates and the decimal separator detected from the table. |
| `markdown-calc.today` | `""` | Value of `TODAY()` and `NOW()` when the document does not set `today`: an ISO date, or `now` for the system clock (the file then changes from day to day). |
| `markdown-calc.diagnostics` | `true` | Show formula errors in the Problems panel. |
| `markdown-calc.codeLens` | `true` | Show the code lens above calc blocks and charts. |
| `markdown-calc.grid` | `true` | Show the formula grid (row numbers and column letters). **markdown-calc: Toggle Formula Grid** switches it on and off. |
| `markdown-calc.suggestions` | `"auto"` | Function suggestions: `auto` (grey suggestion from the first letter, list from the second), `inline` (grey suggestion only) or `manual` (`Ctrl+Space` only). |
| `markdown-calc.functionLanguage` | `"auto"` | Language of the function descriptions: `auto` (VS Code display language), `en`, `fi`, `sv` or `de`. |

## Syntax

Column formulas (`D = B * C`), header names (`[Total] = [Qty] * [Price]`), cell formulas
(`D5 = SUM(D2:D4)`), data-row ranges (`B:B`), this-row ranges (`SUM(B@:E@)`), conditional
sums (`SUMIF`, `COUNTIFS`, …), dates and times (`End - Start`, `:: dddd d.m.yyyy`,
`NETWORKDAYS`), number formats (`:: 0,0 %`) and charts are described in the
[specification](https://github.com/markdown-calc/markdown-calc/blob/main/SPEC.md).

The same engine is available as a CLI for CI and pre-commit hooks: `npx markdown-calc --check *.md`.
