# 0010. TODAY() and NOW() use a fixed date

* Status: Accepted
* Date: 2026-11-30

## Context

With write-back (ADR 0001), a formula using the system date would change the file every day, and `markdown-calc --check` would fail in CI.

## Decision

`TODAY()` and `NOW()` use the `today` option (calc block, front matter, CLI `--today`, editor setting). Without it they are errors. `today=now` opts in to the system clock.

## Alternatives considered

* Always the system clock: documents are never stable.
* No date functions: reports often need "age in days" style values.

## Consequences

Documents are reproducible by default, and the choice to use the real clock is explicit.
