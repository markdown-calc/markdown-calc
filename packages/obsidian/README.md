# markdown-calc for Obsidian

Spreadsheet formulas and charts for plain Markdown tables. Formulas go in an HTML comment below
the table; the plugin writes the results into the note, so it reads correctly everywhere, also
outside Obsidian.

```markdown
| Item      | Qty | Price | Total |
|-----------|----:|------:|------:|
| Coffee    |   3 |  4.50 | 13.50 |
| Bun       |   2 |  3.00 |  6.00 |
| **Total** |   5 |       | 19.50 |
<!-- calc
D = B * C
B4 = SUM(B:B)
D4 = SUM(D:D)
-->
```

## Features

- **Recalculate tables and charts**: command palette, or click the status bar item.
- **Automatic recalculation** after a pause in typing (setting). It waits while the cursor is in
  a calc block or in a cell that starts with `=`, so formulas are not recalculated half-written.
- **Status bar** shows whether the note is up to date or how many formula errors it has; the
  command lists the errors in a notice.
- **Formula grid** in the reading view: column letters (A, B, C, …) above and row numbers left of
  tables with a calc block, so you can see that a total is `D4`. Summary rows have bold numbers.
  In source mode the row numbers precede the table lines and the letters sit in the header cells.
  Live Preview draws tables itself; switch to source mode or the reading view to see the grid.
- **Charts**: `<!-- chart -->` directives produce Mermaid blocks, which Obsidian draws.

## Settings

| Setting | Default | |
|---|---|---|
| Recalculate | After a pause in typing | Or only on the command |
| Locale | (empty) | Number and date formats when a note does not set them (`fi-FI`, `en-US`, …) |
| Decimal separator | `.` | When a table does not reveal it and no locale is set |
| Today | (empty) | Value of `TODAY()`/`NOW()`: an ISO date, or `now` |
| Formula grid | on | Column letters and row numbers in the reading view and source mode |

The format is described in the [specification](../../SPEC.md).

## Development

```sh
npm run build -w packages/obsidian           # dist/main.js and manifest.json
npm test -w packages/obsidian                # unit tests
npm run test:obsidian -w packages/obsidian   # end-to-end tests in real Obsidian versions
```

`OBSIDIAN_VERSIONS` selects the versions for the end-to-end tests (`app/installer`, comma
separated; default `earliest/earliest,latest/latest`). Beta versions need Obsidian Insiders
credentials in `OBSIDIAN_EMAIL` and `OBSIDIAN_PASSWORD`.
