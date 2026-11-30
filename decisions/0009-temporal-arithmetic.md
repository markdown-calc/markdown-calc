# 0009. The left operand decides when times and durations are combined

* Status: Accepted
* Date: 2026-11-30

## Context

A cell such as `0:30` can be a clock time or a duration. `9:00 AM + TIME(2,0,0)` should be a time, while `Out - In - Break` in a timesheet should stay a duration.

## Decision

time + time or duration gives a time; duration ± time gives a duration; time − time and datetime − datetime give a duration; date − date gives a number of days. Multiplication gives a plain number (so `duration * 24` is hours); a duration divided by a number stays a duration. `SUM` of times and durations is a duration.

## Alternatives considered

* Always durations: clock arithmetic (`start + 2 h`) would print `11:00` as a duration.
* Always times: timesheet totals over 24 hours would wrap.

## Consequences

Timesheets, schedules and clock arithmetic all print as expected. The rules are listed in SPEC.md section 6.4.
