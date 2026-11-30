# Governance

> **Draft.** This document will be finalised before version 1.0 of the specification.

## Roles

* **Maintainers** review and merge pull requests, make releases and decide on changes to the
  specification. The current maintainers are listed in the repository's GitHub organisation.
* **Contributors** are everyone who opens issues, discussions or pull requests.

A contributor who has made sustained, high-quality contributions can be invited to become a
maintainer by the existing maintainers.

## Changes to the specification

1. **Discussion**: an idea is raised in GitHub Discussions (*Spec feedback*) or as a
   *Specification proposal* issue.
2. **Proposal**: a pull request with the SPEC.md text, examples (which are tests) and the
   reference implementation. A change to an earlier decision supersedes its decision record.
3. **Decision**: maintainers decide after the proposal has been open for review for at least
   seven days. Implementers of other processors are asked for their view on changes that affect
   them.

## Versions of the specification

* **0.x (Draft)**: the format may change between versions.
* **1.0 (Stable)**: when two independent implementations pass the conformance suite, feedback
  from at least two outside parties has been handled, and the open decision records are closed.
* After 1.0: new functions and attributes in minor versions; incompatible changes only in a
  major version, announced in advance.
