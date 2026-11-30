# 0001. Results are written back into the Markdown file

* Status: Accepted
* Date: 2026-11-30

## Context

Markdown is read in many places that cannot run plugins: GitHub, GitLab, Pandoc, static site generators, plain text editors. A format whose numbers only appear when a plugin renders them shows formulas or nothing everywhere else, which is the main weakness of the existing Obsidian formula plugins.

## Decision

A processor (CLI, editor extension) computes every formula and writes the results into the table cells. Charts are written as Mermaid code blocks. The file is always valid GitHub Flavored Markdown with correct numbers.

## Alternatives considered

* Render-time evaluation (formula in the cell, value only in the rendered view): wrong output in every tool without the plugin.
* A separate output file: two files to keep in sync, and the source is not readable on its own.

## Consequences

Documents render correctly everywhere. Processing must be idempotent (a second run changes nothing), and `markdown-calc --check` can verify in CI that documents are up to date. Functions whose value changes over time (`TODAY()`) need special care (ADR 0010).
