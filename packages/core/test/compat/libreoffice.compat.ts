/**
 * Compatibility test against LibreOffice Calc (OpenFormula).
 *
 * Every formula in cases.txt is evaluated by markdown-calc and by LibreOffice, which recalculates an
 * OpenDocument spreadsheet headlessly (`soffice --convert-to csv`). Results must agree; numbers
 * are compared to the precision markdown-calc shows; logical results must be written as TRUE/FALSE too.
 *
 * Run with `npm run test:compat` (needs `soffice` on PATH, or MARKDOWN_CALC_SOFFICE=/path/to/soffice).
 * Skipped when LibreOffice is not installed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { processMarkdown } from '../../src/index.ts';

const SOFFICE = process.env.MARKDOWN_CALC_SOFFICE ?? 'soffice';
const A = ['4', '1', '10', 'x', '', '7'];
const B = ['Done', 'done', 'open', 'Doing?', '', ''];
/** Functions LibreOffice stores in the Microsoft namespace because OpenFormula lacks them. */
const MICROSOFT = ['XLOOKUP'];

interface Case {
  formula: string;
  odf: string;
  line: number;
  /** Minimum LibreOffice version, e.g. [24, 8]. */
  since?: [number, number];
}

function readCases(): Case[] {
  const lines = readFileSync(new URL('cases.txt', import.meta.url), 'utf8').split('\n');
  const cases: Case[] = [];
  lines.forEach((raw, i) => {
    let line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const since = /\s+@since\s+(\d+)\.(\d+)\s*$/.exec(line);
    if (since) line = line.slice(0, since.index);
    const [formula, odf] = line.split(' || ').map((s) => s.trim()) as [string, string?];
    cases.push({
      formula,
      odf: odf ?? toOpenFormula(formula),
      line: i + 1,
      ...(since ? { since: [Number(since[1]), Number(since[2])] as [number, number] } : {}),
    });
  });
  return cases;
}

/** Translates an markdown-calc formula to OpenFormula: [.A1] references, ; separators, TRUE(). */
export function toOpenFormula(formula: string): string {
  let out = '';
  for (let i = 0; i < formula.length; ) {
    const rest = formula.slice(i);
    const prev = formula[i - 1] ?? '';
    if (rest[0] === '"') {
      const j = formula.indexOf('"', i + 1);
      out += formula.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const ref = /^\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?(?![\w(])/.exec(rest);
    if (ref && !/[A-Za-z]/.test(prev)) {
      out += ref[3] ? `[.${ref[1]}${ref[2]}:.${ref[3]}${ref[4]}]` : `[.${ref[1]}${ref[2]}]`;
      i += ref[0].length;
      continue;
    }
    const bool = /^(TRUE|FALSE)(\(\))?(?!\w)/.exec(rest);
    if (bool && !/[A-Za-z]/.test(prev)) {
      out += `${bool[1]}()`;
      i += bool[0].length;
      continue;
    }
    const fn = /^([A-Z]+)\(/.exec(rest);
    if (fn && MICROSOFT.includes(fn[1]!) && !/[A-Za-z.]/.test(prev)) {
      out += `COM.MICROSOFT.${fn[1]}(`;
      i += fn[0].length;
      continue;
    }
    out += rest[0] === ',' ? ';' : rest[0];
    i++;
  }
  return out;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function dataCell(v: string): string {
  if (v === '') return '<table:table-cell/>';
  if (/^-?\d+(\.\d+)?$/.test(v)) {
    return `<table:table-cell office:value-type="float" office:value="${v}"><text:p>${v}</text:p></table:table-cell>`;
  }
  return `<table:table-cell office:value-type="string"><text:p>${xml(v)}</text:p></table:table-cell>`;
}

/** A flat OpenDocument spreadsheet with the data in A:B and one formula per row in D. */
function fods(cases: Case[]): string {
  const header = ['a', 'b', 'c', 'd'].map(dataCell).join('');
  const rows = cases.map(
    (c, r) =>
      `<table:table-row>${dataCell(A[r] ?? '')}${dataCell(B[r] ?? '')}<table:table-cell/>` +
      `<table:table-cell table:formula="${xml(`of:=${c.odf}`)}"/></table:table-row>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2"
  office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.spreadsheet">
<office:body><office:spreadsheet>
<table:calculation-settings table:case-sensitive="false" table:use-wildcards="true"/>
<table:table table:name="S"><table:table-row>${header}</table:table-row>${rows.join('')}</table:table>
</office:spreadsheet></office:body></office:document>`;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

function libreOffice(cases: Case[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'markdown-calc-compat-'));
  try {
    writeFileSync(join(dir, 'cases.fods'), fods(cases));
    const res = spawnSync(
      SOFFICE,
      [
        `-env:UserInstallation=file://${join(dir, 'profile')}`,
        '--headless',
        '--convert-to',
        'csv:Text - txt - csv (StarCalc):44,34,76,1',
        '--outdir',
        dir,
        join(dir, 'cases.fods'),
      ],
      { encoding: 'utf8', timeout: 120_000 },
    );
    if (res.status !== 0) throw new Error(`soffice failed: ${res.stderr || res.error}`);
    return parseCsv(readFileSync(join(dir, 'cases.csv'), 'utf8'))
      .slice(1)
      .map((r) => r[3] ?? '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function markdownCalc(cases: Case[]): string[] {
  const md = ['| a | b | c | d |', '|---|---|---|---|'];
  cases.forEach((_, r) => {
    md.push(`| ${A[r] ?? ''} | ${B[r] ?? ''} | | |`);
  });
  md.push('<!-- calc', ...cases.map((c, r) => `D${r + 2} = ${c.formula}`), '-->', '');
  const res = processMarkdown(md.join('\n'));
  const syntax = res.diagnostics.filter((d) => !/^D\d+: #/.test(d.message));
  assert.deepEqual(syntax, [], 'markdown-calc could not parse some formulas');
  return res.output
    .split('\n')
    .slice(2, 2 + cases.length)
    .map((l) => l.split('|').slice(1, -1)[3]!.trim());
}

function asNumber(s: string): number | null {
  // LibreOffice shows a result computed from a percentage as a percentage (-50.00%).
  const pct = /^(-?[\d.]+)%$/.exec(s);
  if (pct) return Number(pct[1]) / 100;
  const t = /^-?[\d,]+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s;
  const n = Number(t);
  return t !== '' && Number.isFinite(n) ? n : null;
}

/** Equal as text, or as numbers to the precision markdown-calc displays. */
function agree(mine: string, theirs: string): boolean {
  if (mine === theirs) return true;
  const a = asNumber(mine);
  const b = asNumber(theirs);
  if (a === null || b === null) return false;
  const decimals = mine.includes('.') ? mine.split('.')[1]!.length : 0;
  return Math.abs(a - b) <= 0.5 * 10 ** -decimals + 1e-9;
}

const versionRun = spawnSync(SOFFICE, ['--version'], { encoding: 'utf8' });
const available = versionRun.status === 0;
const versionMatch = /LibreOffice\s+(\d+)\.(\d+)/.exec(versionRun.stdout ?? '');
const version: [number, number] = versionMatch ? [Number(versionMatch[1]), Number(versionMatch[2])] : [0, 0];
const supported = (c: Case) =>
  !c.since || version[0] > c.since[0] || (version[0] === c.since[0] && version[1] >= c.since[1]);

test('markdown-calc agrees with LibreOffice Calc', { skip: !available && `${SOFFICE} not found` }, () => {
  const all = readCases();
  const cases = all.filter(supported);
  if (cases.length < all.length) {
    console.log(
      `LibreOffice ${version.join('.')}: skipping ${all.length - cases.length} cases that need a newer version`,
    );
  }
  const ours = markdownCalc(cases);
  const theirs = libreOffice(cases);
  assert.equal(theirs.length, cases.length, 'LibreOffice returned a different number of rows');
  const differences = cases
    .map((c, i) => ({ ...c, markdownCalc: ours[i]!, libreoffice: theirs[i]! }))
    .filter((r) => !agree(r.markdownCalc, r.libreoffice))
    .map(
      (r) =>
        `cases.txt:${r.line}  ${r.formula}  markdown-calc=${r.markdownCalc}  LibreOffice=${r.libreoffice}  (odf: ${r.odf})`,
    );
  assert.deepEqual(differences, [], `${differences.length} of ${cases.length} formulas differ`);
});

test('translation to OpenFormula', () => {
  assert.equal(toOpenFormula('SUM($A$2;A3:B4)+TRUE'), 'SUM([.A2];[.A3:.B4])+TRUE()');
  assert.equal(toOpenFormula('IF(A2>3,"a,b",FALSE())'), 'IF([.A2]>3;"a,b";FALSE())');
  assert.equal(toOpenFormula('XLOOKUP(1,A2:A3,B2:B3)'), 'COM.MICROSOFT.XLOOKUP(1;[.A2:.A3];[.B2:.B3])');
});
