# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and
choose **Report a vulnerability** (private vulnerability reporting). Do not open a public issue.

You can expect an acknowledgement within a few days. Fixes are released as soon as possible and
credited to the reporter unless you prefer otherwise.

## Scope and design

markdown-calc evaluates formulas written in Markdown files, which may come from untrusted sources (pull
requests, downloaded documents). The engine is designed so that formulas cannot do anything but
compute values:

* Formulas are parsed by markdown-calc's own parser and evaluated by an interpreter. Nothing is passed to
  `eval`, `Function` or a shell.
* Formulas can only read cells of tables in the same document. There is no access to the file
  system, the network, environment variables or other files.
* The only clock access is `TODAY()`/`NOW()`, and only when the document or the user sets
  `today=now`.

Reports about crashes, hangs or excessive memory use on crafted documents are welcome as well.

## Supported versions

Until version 1.0, only the latest release receives fixes.
