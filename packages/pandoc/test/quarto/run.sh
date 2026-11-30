#!/bin/sh
# Quarto extension test: renders test/quarto/report.qmd with the markdown-calc extension.
# Needs quarto and node; MARKDOWN_CALC_COMMAND defaults to the CLI of this repository.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
pkg="$here/../.."
export MARKDOWN_CALC_COMMAND="${MARKDOWN_CALC_COMMAND:-node $pkg/../core/src/cli.ts}"
quarto --version
cmp "$pkg/markdown-calc.lua" "$pkg/_extensions/markdown-calc/markdown-calc.lua" || { echo "  FAIL _extensions/markdown-calc/markdown-calc.lua differs from markdown-calc.lua"; exit 1; }
work=$(mktemp -d)
mkdir -p "$work/_extensions"
cp "$here/report.qmd" "$work/"
cp -r "$pkg/_extensions/markdown-calc" "$work/_extensions/"
(cd "$work" && quarto render report.qmd --to html >/dev/null 2>&1)
fail=0
for expected in '<td>13.50</td>' '<td>19.50</td>' 'callout-note' '<title>Report</title>'; do
  if grep -q "$expected" "$work/report.html"; then echo "  ok   $expected"; else echo "  FAIL $expected"; fail=1; fi
done
[ "$fail" -eq 0 ] && echo "all checks passed"
exit "$fail"
