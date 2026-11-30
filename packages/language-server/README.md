# markdown-calc language server

A [Language Server Protocol](https://microsoft.github.io/language-server-protocol/) server for
markdown-calc: spreadsheet formulas and charts in plain Markdown tables. It brings markdown-calc to any editor
with an LSP client.

| Feature | LSP |
|---|---|
| Recalculate tables and charts | Formatting (`textDocument/formatting`), code action *Recalculate tables and charts* (`source.fixAll.markdown-calc`), command `markdown-calc.recalculate` |
| Formula errors | Diagnostics |
| Formula of a computed cell, tables it reads | Hover |
| Up to date / out of date | Code lens on calc blocks and chart directives |
| Row numbers and column letters | Inlay hints |
| Functions, column names `[Name]`, table names `name!` | Completion in calc blocks and `=` cells |
| Jump to a referenced table (`rates!B2`) | Go to definition |

## Installation

```sh
npm install -g markdown-calc-language-server
markdown-calc-language-server --stdio
```

Settings are read from `initializationOptions` and from the `markdown-calc` section of
`workspace/didChangeConfiguration`:

| Setting | Default | |
|---|---|---|
| `locale` | `""` | Number and date formats when a document does not set them (`fi-FI`, `en-US`) |
| `decimal` | `"."` | Decimal separator when a table does not reveal it |
| `today` | `""` | Value of `TODAY()`/`NOW()`: an ISO date, or `now` |
| `grid` | `true` | Inlay hints with row numbers and column letters |

## Editors

### Neovim (0.10+)

```lua
vim.api.nvim_create_autocmd('FileType', {
  pattern = 'markdown',
  callback = function()
    vim.lsp.start({
      name = 'markdown-calc',
      cmd = { 'markdown-calc-language-server', '--stdio' },
      root_dir = vim.fs.root(0, { '.git' }) or vim.fn.getcwd(),
      init_options = { locale = 'fi-FI' },
    })
  end,
})
-- Recalculate: vim.lsp.buf.format()   Grid: vim.lsp.inlay_hint.enable(true)
```

### Emacs (29+, eglot)

```elisp
(with-eval-after-load 'eglot
  (add-to-list 'eglot-server-programs
               '((markdown-mode gfm-mode) . ("markdown-calc-language-server" "--stdio"))))
(add-hook 'markdown-mode-hook #'eglot-ensure)
;; Recalculate: M-x eglot-format-buffer
```

### Helix

```toml
# languages.toml
[language-server.markdown-calc]
command = "markdown-calc-language-server"
args = ["--stdio"]

[[language]]
name = "markdown"
language-servers = ["marksman", "markdown-calc"]
```

### Zed

```json
// settings.json
{
  "lsp": { "markdown-calc": { "binary": { "path": "markdown-calc-language-server", "arguments": ["--stdio"] } } },
  "languages": { "Markdown": { "language_servers": ["markdown-calc", "..."] } }
}
```

### Sublime Text (LSP package)

```json
// LSP.sublime-settings
{
  "clients": {
    "markdown-calc": {
      "enabled": true,
      "command": ["markdown-calc-language-server", "--stdio"],
      "selector": "text.html.markdown"
    }
  }
}
```

### JetBrains IDEs

Install [LSP4IJ](https://plugins.jetbrains.com/plugin/23257-lsp4ij), add a *User-defined language
server* with the command `markdown-calc-language-server --stdio` and map it to `*.md` files.

### VS Code

Use the [markdown-calc extension](../vscode) instead; it bundles the same engine.

## Tests

```sh
npm test -w packages/language-server            # protocol tests (server as a child process)
npm run test:neovim -w packages/language-server # needs nvim on PATH
npm run test:emacs -w packages/language-server  # needs emacs 29+ on PATH
```

CI runs the Neovim (0.10, stable, nightly) and Emacs (29, 30, snapshot) tests; other editors are
checked with `.github/editor-verification.md`.
