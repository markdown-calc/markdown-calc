/**
 * Exports the conformance suite as JSON, for other implementations of the format:
 * every example of SPEC.md (with its section and conformance level) and the OpenFormula
 * compatibility cases.
 *
 *   node scripts/export-spec.ts [output.json]     (default: stdout)
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const FENCE = '`'.repeat(32);

interface Example {
  number: number;
  section: string;
  level: 'core' | 'dates' | 'references' | 'charts';
  line: number;
  input: string;
  output: string;
}

/** Conformance level of a numbered section (see "Conformance levels" in SPEC.md). */
function levelOf(section: string): Example['level'] {
  const n = /^(\d+)(?:\.(\d+))?/.exec(section);
  if (!n) return 'core';
  if (n[1] === '6') return 'dates';
  if (n[1] === '8') return 'charts';
  if (n[1] === '2' && n[2] === '3') return 'references';
  return 'core';
}

const lines = readFileSync(new URL('SPEC.md', root), 'utf8').split('\n');
const version = /^\* Version: (.+)$/m.exec(lines.join('\n'))?.[1] ?? 'unknown';
const examples: Example[] = [];
let section = '';
for (let i = 0; i < lines.length; i++) {
  const line = lines[i]!;
  if (/^#{2,3} \d/.test(line)) section = line.replace(/^#+ /, '');
  if (line !== `${FENCE} example`) continue;
  let end = i + 1;
  while (lines[end] !== FENCE) end++;
  const body = lines.slice(i + 1, end);
  const sep = body.indexOf('.');
  examples.push({
    number: examples.length + 1,
    section,
    level: levelOf(section),
    line: i + 2,
    input: `${body.slice(0, sep).join('\n')}\n`,
    output: `${body.slice(sep + 1).join('\n')}\n`,
  });
  i = end;
}

const compat = readFileSync(new URL('packages/core/test/compat/cases.txt', root), 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => {
    const since = /\s+@since\s+(\S+)$/.exec(l);
    const [formula, odf] = (since ? l.slice(0, since.index) : l).split(' || ');
    return { formula, ...(odf ? { openFormula: odf } : {}), ...(since ? { libreOfficeSince: since[1] } : {}) };
  });

const suite = {
  specification: 'markdown-calc',
  version,
  examples,
  compatibility: {
    description:
      'Formulas compared with LibreOffice Calc; see packages/core/test/compat/cases.txt for the data columns.',
    cases: compat,
  },
};
const json = `${JSON.stringify(suite, null, 2)}\n`;
const out = process.argv[2];
if (out) writeFileSync(out, json);
else process.stdout.write(json);
