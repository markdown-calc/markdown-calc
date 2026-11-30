# 0013. Text comparisons ignore case; criteria accept wildcards

* Status: Accepted
* Date: 2026-11-30

## Context

LibreOffice makes case sensitivity and wildcards document settings; Excel always ignores case and uses wildcards.

## Decision

Comparisons and lookups ignore case. Criteria (`SUMIF`, `COUNTIF`, `XLOOKUP` mode 2, `MATCH` type 0) accept `*` and `?`. A number never matches text.

## Alternatives considered

* Case-sensitive comparison (LibreOffice's setting for old documents): surprising for users of Excel and of new LibreOffice documents.
* Regular expressions: powerful but error prone in criteria.

## Consequences

Behaviour matches Excel and new LibreOffice documents; the compatibility test runs LibreOffice with these settings.
