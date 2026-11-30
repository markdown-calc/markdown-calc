# 0008. Dates are day numbers counted from 1899-12-30

* Status: Accepted
* Date: 2026-11-30

## Context

Dates must support arithmetic, and their numeric values become visible in some formulas (`B * 1`, `YEAR(46000)`).

## Decision

Dates, times, datetimes and durations are numbers of days with a kind attached. Day 0 is 1899-12-30, the epoch of LibreOffice and of Excel for dates from 1900-03-01. There are no time zones.

## Alternatives considered

* Unix epoch (1970-01-01): the first implementation used it; serial numbers differed from spreadsheets.
* Separate date types without numeric values: spreadsheet idioms such as `B * 24` would not work.

## Consequences

Date arithmetic and serial numbers match spreadsheets. Values are wall-clock dates and times, so daylight saving time cannot cause errors.
