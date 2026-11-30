import { colIndex } from './formula.ts';
import { parseNumber, type DecimalSep } from './number.ts';
import { plainText } from './text.ts';
import { parseTemporal, type ParseContext } from './datetime.ts';
import { columnResolver, parseAttrs, type Diagnostic } from './calc.ts';

export interface ChartDirective {
  line: number;
  indent: string;
  attrs: Record<string, string>;
  /** Existing generated block [start, end), or null when the block must be inserted. */
  block: { start: number; end: number } | null;
  /** A blank line separates the directive and the existing block. */
  blankBefore: boolean;
}

export interface ChartTable {
  rows: string[][];
  summaryRows: Set<number>;
  dec: DecimalSep;
  /** Parses dates/times; durations and times are plotted in hours. */
  temporal?: ParseContext;
}

const DIRECTIVE_RE = /^(\s{0,3})<!--\s*chart\b(.*?)-->\s*$/i;

export function findChartDirectives(lines: string[], skip: boolean[]): ChartDirective[] {
  const out: ChartDirective[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (skip[i]) continue;
    const m = DIRECTIVE_RE.exec(lines[i]!);
    if (!m) continue;
    let k = i + 1;
    let blankBefore = false;
    if (k < lines.length && lines[k]!.trim() === '' && /^\s{0,3}(`{3,}|~{3,})\s*mermaid\b/.test(lines[k + 1] ?? '')) {
      k++;
      blankBefore = true;
    }
    let block: ChartDirective['block'] = null;
    const open = /^\s{0,3}(`{3,}|~{3,})\s*mermaid\b/.exec(lines[k] ?? '');
    if (open) {
      const fence = open[1]!;
      let e = k + 1;
      const closeRe = new RegExp(`^\\s{0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`);
      while (e < lines.length && !closeRe.test(lines[e]!)) e++;
      block = { start: k, end: Math.min(e + 1, lines.length) };
    }
    out.push({ line: i, indent: m[1]!, attrs: parseAttrs(m[2]!), block, blankBefore: block ? blankBefore : false });
  }
  return out;
}

function quote(s: string): string {
  return `"${s.replace(/"/g, "'")}"`;
}

function mermaidNumber(v: number): string {
  return String(Number(v.toPrecision(12)));
}

/** Splits a column list like `D,E` or `[Sales, net],Cost` (commas inside brackets are kept). */
function splitList(s: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  for (const ch of s) {
    if (ch === '[') depth++;
    if (ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function renderChart(
  d: ChartDirective,
  table: ChartTable | undefined,
): { lines: string[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const fail = (message: string) => {
    diagnostics.push({ line: d.line + 1, severity: 'error', message });
    return { lines: [], diagnostics };
  };
  if (!table) return fail('chart: no table found above this directive');

  const header = table.rows[0]!;
  const resolveName = columnResolver(header);
  const resolve = (spec: string): number | undefined => {
    const s = spec.trim();
    const bracket = /^\[(.*)\]$/.exec(s);
    if (bracket) return resolveName(bracket[1]!);
    const byName = resolveName(s);
    if (byName !== undefined) return byName;
    if (/^[A-Za-z]{1,3}$/.test(s)) {
      const i = colIndex(s);
      return i < header.length ? i : undefined;
    }
    return undefined;
  };

  const type = (d.attrs.type ?? 'bar').toLowerCase();
  if (!['bar', 'line', 'pie'].includes(type)) return fail(`chart: unknown type '${type}' (use bar, line or pie)`);

  const xCol = resolve(d.attrs.x ?? 'A');
  if (xCol === undefined) return fail(`chart: unknown x column '${d.attrs.x}'`);

  // Rows: data rows by default (summary rows excluded), `rows=all`, or `rows=2:5`.
  let rowIdx: number[] = [];
  const rowsAttr = d.attrs.rows;
  if (rowsAttr === 'all') {
    rowIdx = table.rows.map((_, i) => i).slice(1);
  } else if (rowsAttr && /^\d+:\d+$/.test(rowsAttr)) {
    const [a, b] = rowsAttr.split(':').map((n) => Number(n) - 1) as [number, number];
    for (let r = Math.max(1, a); r <= Math.min(b, table.rows.length - 1); r++) rowIdx.push(r);
  } else {
    rowIdx = table.rows.map((_, i) => i).filter((r) => r > 0 && !table.summaryRows.has(r));
  }

  const value = (r: number, c: number): number | null => {
    const text = plainText(table.rows[r]?.[c] ?? '');
    const p = parseNumber(text, table.dec);
    if (p) return p.value;
    const t = table.temporal ? parseTemporal(text, table.temporal) : null;
    return t && (t.kind === 'duration' || t.kind === 'time') ? t.value * 24 : null;
  };
  const isNumericColumn = (c: number) =>
    rowIdx.some((r) => value(r, c) !== null) &&
    rowIdx.every((r) => value(r, c) !== null || plainText(table.rows[r]?.[c] ?? '') === '');

  // Series: bar=… / line=… or y=… with the chart type; default all numeric columns except x.
  const series: { kind: 'bar' | 'line'; col: number }[] = [];
  const addSeries = (list: string | undefined, kind: 'bar' | 'line') => {
    for (const spec of splitList(list ?? '')) {
      const c = resolve(spec);
      if (c === undefined) {
        diagnostics.push({ line: d.line + 1, severity: 'error', message: `chart: unknown column '${spec}'` });
      } else series.push({ kind, col: c });
    }
  };
  addSeries(d.attrs.bar, 'bar');
  addSeries(d.attrs.line, 'line');
  if (d.attrs.y) addSeries(d.attrs.y, type === 'line' ? 'line' : 'bar');
  if (!series.length && !d.attrs.bar && !d.attrs.line && !d.attrs.y) {
    for (let c = 0; c < header.length; c++) {
      if (c !== xCol && isNumericColumn(c)) series.push({ kind: type === 'line' ? 'line' : 'bar', col: c });
    }
  }
  if (!series.length) return fail('chart: no numeric columns to plot');

  const labels = rowIdx.map((r) => plainText(table.rows[r]?.[xCol] ?? ''));
  const ind = `${d.indent}  `;
  const out: string[] = [];
  const title = d.attrs.title;

  if (type === 'pie') {
    const s = series[0]!;
    out.push(`${d.indent}pie${d.attrs.showdata === 'true' ? ' showData' : ''}${title ? ` title ${title}` : ''}`);
    rowIdx.forEach((r, i) => {
      const v = value(r, s.col);
      if (v === null || v <= 0) {
        diagnostics.push({
          line: d.line + 1,
          severity: 'warning',
          message: `chart: skipped '${labels[i]}' (pie values must be positive numbers)`,
        });
        return;
      }
      out.push(`${ind}${quote(labels[i]!)} : ${mermaidNumber(v)}`);
    });
  } else {
    out.push(`${d.indent}xychart-beta${d.attrs.horizontal === 'true' ? ' horizontal' : ''}`);
    if (title) out.push(`${ind}title ${quote(title)}`);
    const xlabel = d.attrs.xlabel ?? plainText(header[xCol] ?? '');
    out.push(`${ind}x-axis ${xlabel ? `${quote(xlabel)} ` : ''}[${labels.map(quote).join(', ')}]`);
    const ylabel = d.attrs.ylabel ?? (series.length === 1 ? plainText(header[series[0]!.col] ?? '') : '');
    let range = d.attrs.ymin !== undefined && d.attrs.ymax !== undefined ? `${d.attrs.ymin} --> ${d.attrs.ymax}` : '';
    if (!range && series.some((x) => x.kind === 'bar')) {
      // Bars must start at zero: Mermaid would otherwise start the axis near the smallest value,
      // hiding small bars and exaggerating differences.
      const values = series.flatMap((x) => rowIdx.map((r) => value(r, x.col) ?? 0));
      const lo = Math.min(0, ...values);
      const hi = Math.max(0, ...values);
      range = `${lo < 0 ? -niceCeil(-lo) : 0} --> ${niceCeil(hi)}`;
    }
    if (ylabel || range) out.push(`${ind}y-axis${ylabel ? ` ${quote(ylabel)}` : ''}${range ? ` ${range}` : ''}`);
    for (const s of series) {
      const vals = rowIdx.map((r, i) => {
        const v = value(r, s.col);
        if (v === null) {
          diagnostics.push({
            line: d.line + 1,
            severity: 'warning',
            message: `chart: '${labels[i]}' has no number in column '${plainText(header[s.col] ?? '')}', using 0`,
          });
          return '0';
        }
        return mermaidNumber(v);
      });
      out.push(`${ind}${s.kind} [${vals.join(', ')}]`);
    }
  }
  return { lines: [`${d.indent}\`\`\`mermaid`, ...out, `${d.indent}\`\`\``], diagnostics };
}

/** The smallest of 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10^k that is at least `x` (a readable axis maximum). */
export function niceCeil(x: number): number {
  if (x <= 0) return 0;
  const exp = 10 ** Math.floor(Math.log10(x));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    const v = Number((step * exp).toPrecision(12));
    if (v >= x) return v;
  }
  return 10 * exp;
}
