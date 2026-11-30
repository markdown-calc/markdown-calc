import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEUTRAL_LOCALE,
  addMonths,
  civilFromDays,
  dateDif,
  dateFromParts,
  daysFromCivil,
  detectSlashOrder,
  endOfMonth,
  formatTemporal,
  isTemporalPattern,
  isoWeekNumber,
  localeInfo,
  networkDays,
  parseTemporal,
  parseToday,
  toDurationPattern,
  weekday,
  workday,
} from '../src/datetime.ts';
import { processMarkdown } from '../src/index.ts';

const D = daysFromCivil;
const fi = localeInfo('fi-FI');
const us = localeInfo('en-US');

test('civil date conversion round-trips', () => {
  assert.equal(D(1899, 12, 30), 0); // serial numbers as in Excel and LibreOffice
  assert.equal(D(1970, 1, 1), 25569);
  assert.equal(D(2026, 11, 30), 46356);
  assert.equal(D(2000, 3, 1) - D(2000, 2, 28), 2); // leap year
  assert.equal(D(1900, 3, 1) - D(1900, 2, 28), 1); // not a leap year
  for (const days of [-100000, -1, 0, 1, 20787, 100000]) {
    const { y, m, d } = civilFromDays(days);
    assert.equal(D(y, m, d), days);
  }
});

test('DATE normalises overflowing months and days', () => {
  assert.equal(dateFromParts(2026, 13, 1), D(2027, 1, 1));
  assert.equal(dateFromParts(2026, 3, 0), D(2026, 2, 28));
  assert.equal(dateFromParts(2026, 0, 15), D(2025, 12, 15));
});

test('WEEKDAY follows Excel numbering', () => {
  const monday = D(2026, 11, 30);
  const sunday = D(2026, 11, 29);
  assert.deepEqual([weekday(monday), weekday(sunday)], [2, 1]); // type 1: Sunday = 1
  assert.deepEqual([weekday(monday, 2), weekday(sunday, 2)], [1, 7]); // Monday = 1
  assert.deepEqual([weekday(monday, 3), weekday(sunday, 3)], [0, 6]); // Monday = 0
  assert.deepEqual([weekday(monday, 11), weekday(monday, 12), weekday(monday, 17)], [1, 7, 2]);
  assert.equal(weekday(monday, 4), null);
});

test('ISO week numbers around the new year', () => {
  assert.equal(isoWeekNumber(D(2026, 1, 1)), 1); // Thursday
  assert.equal(isoWeekNumber(D(2027, 1, 1)), 53); // Friday, belongs to 2026-W53
  assert.equal(isoWeekNumber(D(2027, 1, 4)), 1);
  assert.equal(isoWeekNumber(D(2024, 12, 30)), 1); // Monday of 2025-W01
  assert.equal(isoWeekNumber(D(2026, 11, 30)), 49);
});

test('EDATE and EOMONTH clamp to the end of the month', () => {
  assert.equal(addMonths(D(2026, 1, 31), 1), D(2026, 2, 28));
  assert.equal(addMonths(D(2024, 1, 31), 1), D(2024, 2, 29));
  assert.equal(addMonths(D(2026, 3, 15), -3), D(2025, 12, 15));
  assert.equal(endOfMonth(D(2026, 1, 15), 0), D(2026, 1, 31));
  assert.equal(endOfMonth(D(2026, 1, 15), 1), D(2026, 2, 28));
});

test('DATEDIF units', () => {
  const a = D(2020, 5, 15);
  const b = D(2026, 2, 10);
  assert.deepEqual(
    ['Y', 'M', 'D', 'YM', 'MD', 'YD'].map((u) => dateDif(a, b, u)),
    [5, 68, 2097, 8, 26, 271],
  );
  assert.equal(dateDif(b, a, 'D'), null);
  assert.equal(dateDif(a, b, 'X'), null);
});

test('NETWORKDAYS and WORKDAY skip weekends and holidays', () => {
  const start = D(2026, 12, 1); // Tuesday
  const end = D(2026, 12, 18);
  assert.equal(networkDays(start, end, new Set()), 14);
  assert.equal(networkDays(end, start, new Set()), -14);
  assert.equal(networkDays(D(2026, 12, 21), D(2026, 12, 31), new Set([D(2026, 12, 24), D(2026, 12, 25)])), 7);
  assert.equal(workday(D(2026, 12, 4), 1, new Set()), D(2026, 12, 7)); // Friday + 1 = Monday
  assert.equal(workday(D(2026, 12, 7), -1, new Set()), D(2026, 12, 4));
});

test('locale information comes from Intl', () => {
  assert.equal(fi.datePattern, 'd.m.yyyy');
  assert.equal(fi.timePattern, 'h.mm');
  assert.equal(fi.decimal, ',');
  assert.equal(fi.thousands, ' ');
  assert.equal(us.datePattern, 'm/d/yyyy');
  assert.equal(us.timePattern, 'h:mm AM/PM');
  assert.equal(us.slashOrder, 'MDY');
  assert.equal(localeInfo('en-GB').slashOrder, 'DMY');
  assert.equal(localeInfo('de-DE').thousands, '.');
});

test('parses dates, times and durations', () => {
  const ctx = { loc: fi, slashOrder: null };
  const p = (s: string) => parseTemporal(s, ctx);
  assert.deepEqual(p('30.11.2026'), { kind: 'date', value: D(2026, 11, 30), pattern: 'd.m.yyyy' });
  assert.deepEqual(p('01.02.2026'), { kind: 'date', value: D(2026, 2, 1), pattern: 'dd.mm.yyyy' });
  assert.equal(p('1.2.26')!.value, D(2026, 2, 1));
  assert.equal(p('1.2.45')!.value, D(1945, 2, 1));
  assert.deepEqual(p('2026-11-30'), { kind: 'date', value: D(2026, 11, 30), pattern: 'yyyy-mm-dd' });
  assert.equal(p('2026-11-30T14:30')!.kind, 'datetime');
  assert.equal(p('30.11.2026 14.30')!.value, D(2026, 11, 30) + 14.5 / 24);
  assert.deepEqual(p('14.30'), { kind: 'time', value: 14.5 / 24, pattern: 'h.mm' });
  assert.deepEqual(p('9:05'), { kind: 'time', value: (9 * 60 + 5) / 1440, pattern: 'h:mm' });
  assert.deepEqual(p('37:30'), { kind: 'duration', value: 37.5 / 24, pattern: '[h]:mm' });
  assert.equal(p('-1:15')!.value, -1.25 / 24);
  assert.deepEqual(p('2:30 PM'), { kind: 'time', value: 14.5 / 24, pattern: 'h:mm AM/PM' });
  assert.equal(p('12:00 am')!.value, 0);
  for (const bad of ['31.2.2026', '13.13.2026', '25:61', 'Q1', '12', '2026', 'v1.2.3', '11/30/2026']) {
    assert.equal(p(bad), null, bad);
  }
});

test('dotted times need a locale that writes them', () => {
  assert.equal(parseTemporal('14.30', { loc: NEUTRAL_LOCALE, slashOrder: null }), null);
  assert.equal(parseTemporal('14.30', { loc: us, slashOrder: null }), null);
});

test('slash dates follow the locale or the detected order', () => {
  assert.equal(parseTemporal('11/30/2026', { loc: us, slashOrder: null })!.value, D(2026, 11, 30));
  assert.equal(parseTemporal('30/11/2026', { loc: localeInfo('en-GB'), slashOrder: null })!.value, D(2026, 11, 30));
  assert.equal(parseTemporal('3/4/2026', { loc: NEUTRAL_LOCALE, slashOrder: 'DMY' })!.value, D(2026, 4, 3));
  assert.equal(detectSlashOrder(['3/4/2026', '25/4/2026']), 'DMY');
  assert.equal(detectSlashOrder(['4/25/2026']), 'MDY');
  assert.equal(detectSlashOrder(['3/4/2026']), null);
});

test('formats with Excel-style patterns and locale names', () => {
  const t = D(2026, 11, 30) + 14.5 / 24;
  assert.equal(formatTemporal(t, 'd.m.yyyy', fi), '30.11.2026');
  assert.equal(formatTemporal(t, 'dddd d. mmmm yyyy', fi), 'maanantai 30. marraskuuta 2026');
  assert.equal(formatTemporal(t, 'ddd d.m.', fi), 'ma 30.11.');
  assert.equal(formatTemporal(t, 'mmmm yyyy', fi), 'marraskuu 2026'); // standalone form without a day
  assert.equal(formatTemporal(t, 'dddd, mmmm d, yyyy', us), 'Monday, November 30, 2026');
  assert.equal(formatTemporal(t, 'yyyy-mm-dd"T"hh:mm', us), '2026-11-30T14:30');
  assert.equal(formatTemporal(t, 'h:mm AM/PM', us), '2:30 PM');
  assert.equal(formatTemporal(t, 'h.mm', fi), '14.30');
  assert.equal(formatTemporal(37.5 / 24, '[h]:mm', fi), '37:30');
  assert.equal(formatTemporal(-1.25 / 24, '[h]:mm', fi), '-1:15');
  assert.equal(formatTemporal(D(1960, 5, 4), 'd.m.yyyy', fi), '4.5.1960');
  assert.equal(formatTemporal(D(2026, 2, 3), 'dd/mm/yy', fi), '03/02/26');
  assert.equal(formatTemporal((14 * 3600 + 29 * 60 + 59.9999) / 86400, 'hh:mm:ss', fi), '14:30:00');
});

test('tells date patterns from number patterns', () => {
  for (const p of ['d.m.yyyy', 'dddd', '[h]:mm', 'h:mm AM/PM', 'mmm yyyy']) assert.ok(isTemporalPattern(p), p);
  for (const p of ['0.00', '0 pcs', '#,##0.00 €', '0.0 %', '2']) assert.ok(!isTemporalPattern(p), p);
  assert.equal(toDurationPattern('h:mm AM/PM'), '[h]:mm');
  assert.equal(toDurationPattern('hh.mm'), '[h].mm');
});

test('today option', () => {
  assert.equal(parseToday('2026-11-30'), D(2026, 11, 30));
  assert.equal(parseToday('2026-11-30T08:00'), D(2026, 11, 30) + 8 / 24);
  assert.equal(
    parseToday('now', () => new Date(2026, 10, 30, 12, 0, 0)),
    D(2026, 11, 30) + 0.5,
  );
  assert.equal(parseToday('tomorrow'), null);
});

// ---------------------------------------------------------------------------
// End to end

function cells(src: string, opts = {}): string[][] {
  return processMarkdown(src, opts)
    .output.split('\n')
    .filter((l) => l.startsWith('|') && !/^\|[-:| ]+\|$/.test(l))
    .slice(1)
    .map((l) =>
      l
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim()),
    );
}

test('date arithmetic keeps the input style', () => {
  const out = cells(
    [
      '| Start | End | Days | +30 | Next month |',
      '|---|---|---|---|---|',
      '| 1.12.2026 | 18.12.2026 | | | |',
      '<!-- calc',
      'C = B - A',
      'D = A + 30',
      'E = EDATE(B, 1)',
      '-->',
      '',
    ].join('\n'),
  );
  assert.deepEqual(out[0], ['1.12.2026', '18.12.2026', '17', '31.12.2026', '18.1.2027']);
});

test('timesheet: times subtract to durations and sum past 24 hours', () => {
  const out = cells(
    [
      '| Day | In | Out | Break | Worked |',
      '|---|---|---|---|---|',
      '| Mon | 8:00 | 16:30 | 0:30 | |',
      '| Tue | 7:45 | 17:15 | 0:30 | |',
      '| Wed | 6:00 | 18:00 | 0:00 | |',
      '| Thu | 6:00 | 18:00 | 0:00 | |',
      '| Total | | | | |',
      '| Hours | | | | |',
      '<!-- calc',
      'E = C - B - D',
      'E6 = SUM(E:E)',
      'E7 = E6 * 24',
      '-->',
      '',
    ].join('\n'),
  );
  assert.deepEqual(
    out.map((r) => r[4]),
    ['8:00', '9:00', '12:00', '12:00', '41:00', '41'],
  );
});

test('locale formats results and reads dotted times', () => {
  const out = cells(
    [
      '| Event | Starts | Ends | Length | Day |',
      '|---|---|---|---|---|',
      '| Talk | 30.11.2026 9.15 | 30.11.2026 10.45 | | |',
      '<!-- calc locale=fi-FI',
      'D = C - B',
      'E = B :: dddd',
      '-->',
      '',
    ].join('\n'),
  );
  assert.deepEqual(out[0]!.slice(3), ['1.30', 'maanantai']);
});

test('date functions', () => {
  const out = cells(
    [
      '| d | year | month | day | weekday | iso | week | text | days | dif | workdays | eom |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|',
      '| 2026-11-30 | | | | | | | | | | | |',
      '<!-- calc',
      'B = YEAR(A)',
      'C = MONTH(A)',
      'D = DAY(A)',
      'E = WEEKDAY(A)',
      'F = WEEKDAY(A, 2)',
      'G = ISOWEEKNUM(A)',
      'H = TEXT(A, "ddd d mmm")',
      'I = DAYS(DATE(2026, 12, 24), A)',
      'J = DATEDIF(DATE(2000, 1, 1), A, "Y")',
      'K = NETWORKDAYS(A, DATE(2026, 12, 4))',
      'L = EOMONTH(A, 1)',
      '-->',
      '',
    ].join('\n'),
  );
  assert.deepEqual(out[0], [
    '2026-11-30',
    '2026',
    '11',
    '30',
    '2',
    '1',
    '49',
    'Mon 30 Nov',
    '24',
    '26',
    '5',
    '2026-12-31',
  ]);
});

test('time functions', () => {
  const out = cells(
    [
      '| t | h | m | s | +1:45 | time |',
      '|---|---|---|---|---|---|',
      '| 14:05:09 | | | | | |',
      '<!-- calc',
      'B = HOUR(A)',
      'C = MINUTE(A)',
      'D = SECOND(A)',
      'E = A + TIME(1, 45, 0)',
      'F = TIME(25, 0, 0)',
      '-->',
      '',
    ].join('\n'),
  );
  assert.deepEqual(out[0], ['14:05:09', '14', '5', '9', '15:50:09', '01:00']);
});

test('TODAY needs a fixed date', () => {
  const src = '| a |\n|---|\n| |\n<!-- calc: A2 = TODAY() -->\n';
  const res = processMarkdown(src);
  assert.match(res.output, /#VALUE!/);
  assert.match(res.diagnostics[0]!.message, /fixed date/);
  assert.match(processMarkdown(src, { today: '2026-11-30' }).output, /\| 2026-11-30 \|/);
  const fm = `---\nmarkdown-calc: { today: "2026-11-30", locale: fi-FI }\n---\n\n${src}`;
  assert.match(processMarkdown(fm).output, /\| 30\.11\.2026 \|/);
});

test('format and kind mismatches are reported', () => {
  const src =
    '| a | b | c |\n|---|---|---|\n| 2026-11-30 | | |\n<!-- calc\nB = WEEKDAY(A) :: dddd\nC = A :: 0.00\n-->\n';
  const res = processMarkdown(src);
  assert.deepEqual(
    res.diagnostics.map((d) => d.message),
    [
      'B2: #VALUE! (a date/time format needs a date or time value)',
      'C2: #VALUE! (a number format cannot show a date or time; use a pattern such as d.m.yyyy)',
    ],
  );
});

test('criteria can compare dates', () => {
  const out = cells(
    [
      '| Date | Amount |',
      '|---|---:|',
      '| 2026-11-28 | 10 |',
      '| 2026-12-01 | 20 |',
      '| 2026-12-15 | 30 |',
      '| December | |',
      '<!-- calc',
      'B5 = SUMIFS(B2:B4, A2:A4, ">=2026-12-01", A2:A4, "<2027-01-01")',
      '-->',
      '',
    ].join('\n'),
  );
  assert.equal(out[3]![1], '50');
});

test('an unknown locale is reported', () => {
  const res = processMarkdown('| a | b |\n|---|---|\n| 1 | |\n<!-- calc locale=xx-nope-123456789\nB = A\n-->\n');
  assert.match(res.diagnostics[0]!.message, /Unknown locale/);
});

test('durations are plotted in hours', () => {
  const src = '| Day | Worked |\n|---|---|\n| Mon | 7:30 |\n| Tue | 8:15 |\n\n<!-- chart y=Worked -->\n';
  assert.match(processMarkdown(src).output, /bar \[7\.5, 8\.25\]/);
});
