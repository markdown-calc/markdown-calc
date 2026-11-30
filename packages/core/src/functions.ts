/**
 * Function registry: the single source of truth for the names of the functions and their
 * documentation. The parser's list of known functions is derived from it, and
 * `scripts/generate-docs.ts` writes the function tables of SPEC.md and the list in README.md.
 *
 * To add a function: add a row here, implement it in calc.ts, add tests and a case in
 * test/compat/cases.txt, then run `npm run docs:generate`.
 */

export type FunctionCategory = 'aggregate' | 'conditional' | 'math' | 'logic' | 'lookup' | 'text' | 'date';

export interface FunctionDoc {
  /** Function names documented by this row (upper case). */
  names: string[];
  /** Signature(s) as shown in the documentation. */
  syntax: string;
  summary: string;
  category: FunctionCategory;
  /** False for functions that OpenFormula does not define (XLOOKUP). */
  openFormula?: boolean;
}

export const CATEGORY_TITLES: Record<FunctionCategory, string> = {
  aggregate: 'Aggregates',
  conditional: 'Conditional',
  math: 'Rounding and math',
  logic: 'Logic',
  date: 'Dates and times',
  lookup: 'Lookup',
  text: 'Text',
};

export const FUNCTION_DOCS: FunctionDoc[] = [
  // Aggregates
  { names: ['SUM'], syntax: '`SUM(...)`', summary: 'Sum.', category: 'aggregate' },
  {
    names: ['AVERAGE'],
    syntax: '`AVERAGE(...)`',
    summary:
      'Arithmetic mean; `#DIV/0!` without numbers. (`AVG` and `MEAN` are deprecated aliases and give a warning.)',
    category: 'aggregate',
  },
  {
    names: ['MIN', 'MAX'],
    syntax: '`MIN(...)`, `MAX(...)`',
    summary: 'Minimum, maximum (0 without numbers).',
    category: 'aggregate',
  },
  { names: ['MEDIAN'], syntax: '`MEDIAN(...)`', summary: 'Median.', category: 'aggregate' },
  { names: ['COUNT'], syntax: '`COUNT(...)`', summary: 'Number of numeric values.', category: 'aggregate' },
  {
    names: ['COUNTA', 'COUNTBLANK'],
    syntax: '`COUNTA(...)`, `COUNTBLANK(...)`',
    summary: 'Number of non-empty / empty cells.',
    category: 'aggregate',
  },
  { names: ['PRODUCT'], syntax: '`PRODUCT(...)`', summary: 'Product.', category: 'aggregate' },
  {
    names: ['SUMPRODUCT'],
    syntax: '`SUMPRODUCT(r1, r2, ...)`',
    summary: 'Sum of products of equally sized ranges (non-numbers count as 0).',
    category: 'aggregate',
  },
  {
    names: ['STDEV', 'VAR'],
    syntax: '`STDEV(...)`, `VAR(...)`',
    summary: 'Sample standard deviation and variance.',
    category: 'aggregate',
  },
  {
    names: ['STDEVP', 'VARP'],
    syntax: '`STDEVP(...)`, `VARP(...)`',
    summary: 'Population standard deviation and variance.',
    category: 'aggregate',
  },
  // Conditional aggregates
  {
    names: ['SUMIF'],
    syntax: '`SUMIF(range, criterion, [sum_range])`',
    summary: 'Sum of `sum_range` (or `range`) where `range` matches.',
    category: 'conditional',
  },
  {
    names: ['COUNTIF'],
    syntax: '`COUNTIF(range, criterion)`',
    summary: 'Number of matching cells.',
    category: 'conditional',
  },
  {
    names: ['AVERAGEIF'],
    syntax: '`AVERAGEIF(range, criterion, [avg_range])`',
    summary: 'Average of matching values.',
    category: 'conditional',
  },
  {
    names: ['SUMIFS'],
    syntax: '`SUMIFS(sum_range, range1, crit1, ...)`',
    summary: 'Sum where every range matches its criterion.',
    category: 'conditional',
  },
  {
    names: ['COUNTIFS'],
    syntax: '`COUNTIFS(range1, crit1, ...)`',
    summary: 'Count where every range matches.',
    category: 'conditional',
  },
  {
    names: ['AVERAGEIFS'],
    syntax: '`AVERAGEIFS(avg_range, range1, crit1, ...)`',
    summary: 'Average where every range matches.',
    category: 'conditional',
  },
  // Rounding and math
  {
    names: ['ROUND'],
    syntax: '`ROUND(x, n)`',
    summary: '`x` rounded half away from zero to `n` decimals (default 0); shown with exactly `n` decimals.',
    category: 'math',
  },
  {
    names: ['ROUNDUP', 'ROUNDDOWN'],
    syntax: '`ROUNDUP(x, n)`, `ROUNDDOWN(x, n)`',
    summary: 'Rounding away from / towards zero; shown with `n` decimals.',
    category: 'math',
  },
  {
    names: ['TRUNC', 'INT'],
    syntax: '`TRUNC(x, n)`, `INT(x)`',
    summary: 'Truncation; `INT` rounds down to an integer.',
    category: 'math',
  },
  {
    names: ['CEILING', 'FLOOR'],
    syntax: '`CEILING(x, s)`, `FLOOR(x, s)`',
    summary: 'Rounding up / down to a multiple of `s` (default 1), as in Excel for negative numbers.',
    category: 'math',
  },
  { names: ['MOD'], syntax: '`MOD(a, b)`', summary: 'Remainder with the sign of `b`.', category: 'math' },
  {
    names: ['POWER', 'SQRT', 'SIGN'],
    syntax: '`POWER(a, b)`, `SQRT(x)`, `SIGN(x)`',
    summary: 'Power, square root, sign.',
    category: 'math',
  },
  { names: ['ABS'], syntax: '`ABS(x)`', summary: 'Absolute value.', category: 'math' },
  // Logic
  {
    names: ['IF'],
    syntax: '`IF(cond, a, b)`',
    summary: '`a` if `cond` is TRUE (non-zero, non-empty), else `b` (FALSE if omitted).',
    category: 'logic',
  },
  { names: ['IFERROR'], syntax: '`IFERROR(x, alt)`', summary: '`x`, or `alt` if `x` is an error.', category: 'logic' },
  {
    names: ['AND', 'OR', 'NOT'],
    syntax: '`AND(...)`, `OR(...)`, `NOT(x)`',
    summary: 'Logic, result TRUE or FALSE.',
    category: 'logic',
  },
  // Lookup
  {
    names: ['XLOOKUP'],
    syntax: '`XLOOKUP(value, keys, results, [if_not_found], [mode])`',
    summary:
      'The entry of `results` at the position where `keys` matches `value`; `if_not_found` (default `#N/A`) when there is none. `mode`: 0 exact (default), 2 exact with wildcards `*` and `?`, -1 exact or next smaller, 1 exact or next larger (data need not be sorted).',
    category: 'lookup',
    openFormula: false,
  },
  {
    names: ['VLOOKUP'],
    syntax: '`VLOOKUP(value, range, column, [approximate])`',
    summary:
      'Searches the first column of `range` and returns the cell of the given column (1 = first). `approximate` defaults to TRUE as in Excel: the first column must be sorted ascending and the last key ≤ `value` is used; give FALSE for an exact match.',
    category: 'lookup',
  },
  {
    names: ['INDEX'],
    syntax: '`INDEX(range, row, [column])`',
    summary: 'The cell at a position (1-based) of a range; a single row or column can be indexed with one number.',
    category: 'lookup',
  },
  {
    names: ['MATCH'],
    syntax: '`MATCH(value, range, [type])`',
    summary:
      'Position (1-based) of `value`: type 0 exact (wildcards allowed), 1 (default) last value ≤ `value` in ascending data, -1 last value ≥ `value` in descending data.',
    category: 'lookup',
  },
  // Text
  {
    names: ['TEXT'],
    syntax: '`TEXT(value, pattern)`',
    summary: 'The value formatted with a number or date pattern (section 5.3, 6.5), as text.',
    category: 'text',
  },
  // Dates and times
  {
    names: ['DATE'],
    syntax: '`DATE(y, m, d)`',
    summary: 'Date; months and days overflow like Excel (`DATE(2026, 13, 1)` is 1 Jan 2027).',
    category: 'date',
  },
  { names: ['TIME'], syntax: '`TIME(h, m, s)`', summary: 'Time of day (wraps at 24 hours).', category: 'date' },
  {
    names: ['TODAY', 'NOW'],
    syntax: '`TODAY()`, `NOW()`',
    summary: 'Current date / datetime (section 6.7).',
    category: 'date',
  },
  {
    names: ['YEAR', 'MONTH', 'DAY'],
    syntax: '`YEAR(d)`, `MONTH(d)`, `DAY(d)`',
    summary: 'Parts of a date.',
    category: 'date',
  },
  {
    names: ['HOUR', 'MINUTE', 'SECOND'],
    syntax: '`HOUR(t)`, `MINUTE(t)`, `SECOND(t)`',
    summary: 'Parts of a time.',
    category: 'date',
  },
  {
    names: ['WEEKDAY'],
    syntax: '`WEEKDAY(d, [type])`',
    summary:
      'Weekday number as in Excel: type 1 (default) Sunday = 1 … Saturday = 7; type 2 Monday = 1 … Sunday = 7; type 3 Monday = 0 … Sunday = 6; types 11–17 make Monday … Sunday day 1.',
    category: 'date',
  },
  { names: ['ISOWEEKNUM'], syntax: '`ISOWEEKNUM(d)`', summary: 'ISO 8601 week number.', category: 'date' },
  {
    names: ['EDATE'],
    syntax: '`EDATE(d, n)`',
    summary: 'The date `n` months later, clamped to the end of the month (31 Jan + 1 → 28 Feb).',
    category: 'date',
  },
  {
    names: ['EOMONTH'],
    syntax: '`EOMONTH(d, n)`',
    summary: 'Last day of the month `n` months later.',
    category: 'date',
  },
  { names: ['DAYS'], syntax: '`DAYS(end, start)`', summary: 'Number of days between two dates.', category: 'date' },
  {
    names: ['DATEDIF'],
    syntax: '`DATEDIF(start, end, unit)`',
    summary: 'Whole `"Y"` years, `"M"` months or `"D"` days; `"YM"`, `"MD"`, `"YD"` ignore the larger units.',
    category: 'date',
  },
  {
    names: ['NETWORKDAYS'],
    syntax: '`NETWORKDAYS(start, end, [holidays])`',
    summary: 'Working days (Mon–Fri) from start to end inclusive, minus holidays (a range of dates).',
    category: 'date',
  },
  {
    names: ['WORKDAY'],
    syntax: '`WORKDAY(start, n, [holidays])`',
    summary: 'The date `n` working days after start.',
    category: 'date',
  },
];

/** Legacy aliases that are still accepted but reported as deprecated, with their replacement. */
export const DEPRECATED_FUNCTIONS: Record<string, string> = { AVG: 'AVERAGE', MEAN: 'AVERAGE' };

/** Every function name the parser accepts. */
export const FUNCTION_NAMES: ReadonlySet<string> = new Set([
  ...FUNCTION_DOCS.flatMap((d) => d.names),
  ...Object.keys(DEPRECATED_FUNCTIONS),
]);
