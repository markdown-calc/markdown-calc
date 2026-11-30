/**
 * Writes the generated parts of the documentation from the function registry
 * (packages/core/src/functions.ts): the function tables in SPEC.md and the list in README.md.
 *
 *   node scripts/generate-docs.ts           update the files
 *   node scripts/generate-docs.ts --check   exit 1 if a file is out of date (used in CI)
 *
 * Generated parts sit between `<!-- generated: NAME -->` and `<!-- /generated -->`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORY_TITLES, FUNCTION_DOCS, type FunctionCategory } from '../packages/core/src/functions.ts';

const root = new URL('../', import.meta.url);

function table(categories: FunctionCategory[]): string {
  const rows = FUNCTION_DOCS.filter((d) => categories.includes(d.category)).map(
    (d) => `| ${d.syntax} | ${d.summary} |`,
  );
  return ['| Function | Result |', '|---|---|', ...rows].join('\n');
}

function list(): string {
  const order: FunctionCategory[] = ['aggregate', 'conditional', 'math', 'logic', 'date', 'lookup', 'text'];
  return order
    .map((c) => {
      const names = FUNCTION_DOCS.filter((d) => d.category === c).flatMap((d) => d.names);
      return `* ${CATEGORY_TITLES[c]}: ${names.map((n) => `\`${n}\``).join(', ')}`;
    })
    .join('\n');
}

const GENERATORS: Record<string, () => string> = {
  'functions-general': () => table(['aggregate', 'conditional', 'math', 'logic', 'lookup', 'text']),
  'functions-dates': () => table(['date']),
  'function-list': list,
};

function update(text: string, file: string): string {
  return text.replace(
    /(<!-- generated: ([\w-]+) -->\n)[\s\S]*?(\n<!-- \/generated -->)/g,
    (_, open: string, name: string, close: string) => {
      const generate = GENERATORS[name];
      if (!generate) throw new Error(`${file}: unknown generated section '${name}'`);
      return `${open}${generate()}${close}`;
    },
  );
}

const check = process.argv.includes('--check');
let stale = 0;
for (const file of ['SPEC.md', 'README.md']) {
  const url = new URL(file, root);
  const before = readFileSync(url, 'utf8');
  const after = update(before, file);
  if (after === before) continue;
  if (check) {
    console.error(`${file}: generated documentation is out of date (run npm run docs:generate)`);
    stale++;
  } else {
    writeFileSync(url, after);
    console.log(`${file}: updated`);
  }
}
process.exitCode = stale ? 1 : 0;
