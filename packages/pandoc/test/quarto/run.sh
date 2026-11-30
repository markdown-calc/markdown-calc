#!/bin/sh
# Quarto extension test: renders test/quarto/report.qmd with the mdcalc extension.
# Needs quarto and node; MDCALC_COMMAND defaults to the CLI of this repository.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
pkg="$here/../.."
export MDCALC_COMMAND="${MDCALC_COMMAND:-node $pkg/../core/src/cli.ts}"
quarto --version
cmp "$pkg/mdcalc.lua" "$pkg/_extensions/mdcalc/mdcalc.lua" || { echo "  FAIL _extensions/mdcalc/mdcalc.lua differs from mdcalc.lua"; exit 1; }
work=$(mktemp -d)
mkdir -p "$work/_extensions"
cp "$here/report.qmd" "$work/"
cp -r "$pkg/_extensions/mdcalc" "$work/_extensions/"
(cd "$work" && quarto render report.qmd --to html >/dev/null 2>&1)
fail=0
for expected in '<td>13.50</td>' '<td>19.50</td>' 'callout-note' '<title>Report</title>'; do
  if grep -q "$expected" "$work/report.html"; then echo "  ok   $expected"; else echo "  FAIL $expected"; fail=1; fi
done
[ "$fail" -eq 0 ] && echo "all checks passed"
exit "$fail"
