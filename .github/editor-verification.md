# Manual editor verification

Editors whose integration cannot be tested automatically in CI are checked by hand before a
release of the language server. Automated tests cover VS Code, Obsidian, Neovim and Emacs (see
`.github/workflows/editors.yml`).

| Editor | Why manual | Setup |
|---|---|---|
| Helix | No scriptable headless mode for language server features | `packages/language-server/README.md` |
| Zed | No headless test runner for extensions | same |
| Sublime Text (LSP package) | No headless mode | same |
| JetBrains IDEs (LSP4IJ) | Plugin not yet built (planned with the Plugin Verifier matrix) | same |
| Cursor, VSCodium | Use the VS Code extension from Open VSX; covered by the VS Code tests | — |

## Checklist (per editor, latest stable version)

- [ ] Opening `examples/01-basics.md` starts the server (no errors in the editor's log)
- [ ] A formula error (e.g. `1 / 0`) shows as a diagnostic on the right line
- [ ] Formatting the document recalculates the tables
- [ ] Hover over a computed cell shows its formula
- [ ] Inlay hints show row numbers and column letters (where the editor supports inlay hints)
- [ ] Completion in a calc block offers functions and column names
- [ ] Record the editor version and the result in the release pull request
