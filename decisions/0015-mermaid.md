# 0015. Charts are written as Mermaid

* Status: Accepted
* Date: 2026-11-30

## Context

Charts must render where the Markdown is read, without plugins.

## Decision

`<!-- chart -->` directives produce a fenced `mermaid` block (`xychart-beta` or `pie`), which GitHub and GitLab render natively. The generator is isolated in `chart.ts`.

## Alternatives considered

* Images (SVG/PNG): binary or verbose files to keep in sync, poor diffs.
* Vega-Lite and other chart languages: not rendered by the common platforms.

## Consequences

Charts render on GitHub and GitLab. Mermaid's `xychart-beta` has no legend and overlaps bar series; documented as a limitation. Another output can be added without changing the directive.
