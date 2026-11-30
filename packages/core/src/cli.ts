#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { processMarkdown, type DecimalSep } from './index.ts';

const HELP = `markdown-calc: spreadsheet formulas and Mermaid charts for Markdown tables

Usage:
  markdown-calc [options] [file ...]        Recalculate and print to stdout (stdin if no file or "-")
  markdown-calc --write file.md ...         Recalculate files in place
  markdown-calc --check file.md ...         Exit 1 if a file is not up to date or has formula errors

Options:
  -w, --write            Write results back to the files
  -c, --check            Do not write; fail if anything would change or has errors
  -d, --decimal <,|.>    Decimal separator when a table does not reveal it (default ".")
  -l, --locale <tag>     Locale for number and date formats, e.g. fi-FI, en-US, de-DE
  -t, --today <date>     Value of TODAY()/NOW(): an ISO date (2026-11-30) or "now"
  -q, --quiet            Do not print diagnostics
  -h, --help             Show this help
  -v, --version          Show version
`;

function parseCliArgs() {
  return parseArgs({
    allowPositionals: true,
    options: {
      write: { type: 'boolean', short: 'w' },
      check: { type: 'boolean', short: 'c' },
      decimal: { type: 'string', short: 'd' },
      locale: { type: 'string', short: 'l' },
      today: { type: 'string', short: 't' },
      quiet: { type: 'boolean', short: 'q' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
}

function main(): number {
  let parsed: ReturnType<typeof parseCliArgs>;
  try {
    parsed = parseCliArgs();
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (values.version) {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    process.stdout.write(`${pkg.version}\n`);
    return 0;
  }
  if (values.decimal !== undefined && values.decimal !== ',' && values.decimal !== '.') {
    process.stderr.write('--decimal must be "," or "."\n');
    return 2;
  }
  const decimal = values.decimal as DecimalSep | undefined;
  const files = positionals.length ? positionals : ['-'];
  if (values.write && files.includes('-')) {
    process.stderr.write('--write needs file arguments\n');
    return 2;
  }

  let exit = 0;
  for (const file of files) {
    const name = file === '-' ? '<stdin>' : file;
    let src: string;
    try {
      src = readFileSync(file === '-' ? 0 : file, 'utf8');
    } catch (e) {
      process.stderr.write(`${name}: ${(e as Error).message}\n`);
      exit = 2;
      continue;
    }
    const res = processMarkdown(src, {
      ...(decimal ? { decimal } : {}),
      ...(values.locale ? { locale: values.locale } : {}),
      ...(values.today ? { today: values.today } : {}),
    });
    if (!values.quiet) {
      for (const d of res.diagnostics) process.stderr.write(`${name}:${d.line}: ${d.severity}: ${d.message}\n`);
    }
    const hasErrors = res.diagnostics.some((d) => d.severity === 'error');
    if (values.check) {
      if (res.changed) {
        process.stderr.write(`${name}: not up to date (run markdown-calc --write)\n`);
        exit = Math.max(exit, 1);
      }
      if (hasErrors) exit = Math.max(exit, 1);
    } else if (values.write) {
      if (res.changed) {
        writeFileSync(file, res.output);
        if (!values.quiet) process.stderr.write(`${name}: updated\n`);
      }
      if (hasErrors) exit = Math.max(exit, 1);
    } else {
      process.stdout.write(res.output);
      if (hasErrors) exit = Math.max(exit, 1);
    }
  }
  return exit;
}

process.exitCode = main();
