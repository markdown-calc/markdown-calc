# Releasing

Releases are made from tags by `.github/workflows/release.yml`. Publishing jobs run in the
protected `release` environment and wait for a maintainer's approval.

| Tag | Publishes |
|---|---|
| `v1.2.3` | The core package `markdown-calc` to npm (with provenance) |
| `language-server-v1.2.3`, `markdown-it-v1.2.3`, `remark-v1.2.3` | Those npm packages (with provenance) |
| `vscode-v1.2.3` | The VS Code extension to the Visual Studio Marketplace and Open VSX, and a GitHub release with the `.vsix` |

## Steps

1. Make sure `main` is green (CI, OpenFormula compatibility, editor matrix).
2. Update the version in the package's `package.json` and move the *Unreleased* entries of the
   changelog (`CHANGELOG.md`, `packages/vscode/CHANGELOG.md`) under the new version.
3. If the format changed, update the version and status at the top of `SPEC.md`.
   When the core package `markdown-calc` gets a new minor version (0.x), raise the `markdown-calc` dependency
   of `markdown-it-markdown-calc` and `remark-markdown-calc` to it. The language server, the VS Code extension
   and the Obsidian plugin bundle the core and need no change.
4. Commit, then tag: `git tag v1.2.3` or `git tag vscode-v1.2.3`, and push the tag.
5. Approve the publishing job in the GitHub Actions run.

The workflow checks that the tag matches the version in `package.json`.

## Obsidian plugin

Obsidian's plugin directory reads `manifest.json` from the root of the registered repository and
installs the assets of a GitHub release tagged with the plain version (`0.1.0`). This monorepo
therefore cannot be registered directly; the plugin is published through a separate repository
(for example `markdown-calc-obsidian`) that receives `main.js` and `manifest.json` from
`npm run build -w packages/obsidian -- --production`. The process will be automated before the
first plugin release.

## One-time setup (maintainers)

* npm: trusted publishing for the GitHub repository and the `release` workflow (no token).
* GitHub environment `release` with required reviewers, and the secrets `VSCE_PAT` (Azure DevOps
  token limited to Marketplace publishing) and `OVSX_PAT` (Open VSX).
* Repository settings: branch protection for `main` with the required checks, private
  vulnerability reporting, Discussions and GitHub Pages (source: GitHub Actions).
