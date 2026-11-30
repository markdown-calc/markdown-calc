#!/bin/sh
# Pandoc filter test: converts test/report.md to HTML through the filter and checks the numbers.
# Needs pandoc and node; MARKDOWN_CALC_COMMAND defaults to the CLI of this repository.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
export MARKDOWN_CALC_COMMAND="${MARKDOWN_CALC_COMMAND:-node $here/../../core/src/cli.ts}"
pandoc --version | head -1
html=$(pandoc -f gfm -t html --lua-filter "$here/../markdown-calc.lua" "$here/report.md")
fail=0
for expected in '<td>13.50</td>' '<td>6.00</td>' '<td>19.50</td>'; do
  if printf '%s' "$html" | grep -q "$expected"; then echo "  ok   $expected"; else echo "  FAIL $expected"; fail=1; fi
done
if MARKDOWN_CALC_CHECK=1 pandoc -f gfm -t html --lua-filter "$here/../markdown-calc.lua" "$here/report.md" >/dev/null 2>&1; then
  echo "  FAIL check mode should fail on an out-of-date document"; fail=1
else
  echo "  ok   check mode fails on an out-of-date document"
fi
title=$(pandoc -f gfm --lua-filter "$here/../markdown-calc.lua" -s -t html "$here/report-frontmatter.md" | grep -c '<title>GFM report</title>' || true)
if [ "$title" -eq 1 ]; then echo "  ok   front matter is kept"; else echo "  FAIL front matter is kept"; fail=1; fi
[ "$fail" -eq 0 ] && echo "all checks passed"
exit "$fail"
