# 0002. Formulas live in an HTML comment below the table

* Status: Accepted
* Date: 2026-11-30

## Context

The formulas must be stored somewhere that renderers do not show and that does not change the table. GFM has no syntax for table metadata.

## Decision

Formulas are written in a `<!-- calc ... -->` HTML comment directly after the table (one blank line allowed). Attributes go on its first line. Charts use `<!-- chart ... -->`.

## Alternatives considered

* Formula text in the cells: renderers without support show the formula instead of the value.
* A fenced code block: shown by every renderer.
* Front matter: far from the table, and only one per file.

## Consequences

Every renderer hides the formulas. Advanced Tables and Joplin Markdown Calc use the same placement, so the pattern is familiar. Some editors rewrite such comments (Typora), which is documented as a compatibility note. Formulas typed into a cell as `=…` are moved into the comment for convenience.
