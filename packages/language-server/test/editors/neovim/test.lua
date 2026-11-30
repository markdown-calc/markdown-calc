-- Neovim end-to-end test for markdown-calc-language-server.
-- Run: MARKDOWN_CALC_SERVER=/path/to/dist/server.js nvim --headless -u NONE -l test.lua <fixture.md>
-- Exits with status 0 when every check passes.

-- Absolute path: the server is started from the test's working directory, not from here.
local server = vim.fn.fnamemodify(os.getenv('MARKDOWN_CALC_SERVER') or error('MARKDOWN_CALC_SERVER is not set'), ':p')
local fixture = arg[1] or error('usage: nvim --headless -u NONE -l test.lua <fixture.md>')
local failures = 0

local function check(name, ok, detail)
  if ok then
    io.write('  ok   ' .. name .. '\n')
  else
    failures = failures + 1
    io.write('  FAIL ' .. name .. (detail and (': ' .. detail) or '') .. '\n')
  end
end

local function wait(ms, cond)
  return vim.wait(ms, cond, 50)
end

-- Work on a copy so the fixture stays unchanged.
local path = vim.fn.tempname() .. '.md'
vim.fn.writefile(vim.fn.readfile(fixture), path)
vim.cmd('edit ' .. vim.fn.fnameescape(path))
local buf = vim.api.nvim_get_current_buf()

local client_id = vim.lsp.start({
  name = 'markdown-calc',
  cmd = { 'node', server, '--stdio' },
  root_dir = vim.fn.fnamemodify(path, ':h'),
  init_options = { decimal = '.' },
})
check('server starts', client_id ~= nil)
check('client attaches', wait(10000, function()
  return #vim.lsp.get_clients({ bufnr = buf, name = 'markdown-calc' }) > 0
end))
check('client initializes', wait(10000, function()
  local c = vim.lsp.get_client_by_id(client_id)
  return c ~= nil and c.initialized == true
end))
-- server_info is exposed from Neovim 0.11.
local client = vim.lsp.get_client_by_id(client_id)
if vim.fn.has('nvim-0.11') == 1 then
  check('server info', client and client.server_info and client.server_info.name == 'markdown-calc-language-server')
end

-- Diagnostics: D4 divides by zero.
check('diagnostics are published', wait(10000, function()
  return #vim.diagnostic.get(buf) > 0
end))
local diags = vim.diagnostic.get(buf)
check('the error is on the Sum row', diags[1] and diags[1].lnum == 6 and diags[1].message:find('#DIV/0!', 1, true) ~= nil,
  diags[1] and (diags[1].lnum .. ' ' .. diags[1].message) or 'none')

-- Hover over a computed cell.
local params = { textDocument = { uri = vim.uri_from_bufnr(buf) }, position = { line = 4, character = 21 } }
local hover = vim.lsp.buf_request_sync(buf, 'textDocument/hover', params, 5000)
local hover_text = ''
for _, res in pairs(hover or {}) do
  if res.result and res.result.contents then hover_text = res.result.contents.value or '' end
end
check('hover shows the formula', hover_text:find('D = B * C', 1, true) ~= nil, hover_text)

-- Inlay hints (formula grid), Neovim 0.10+.
if vim.lsp.inlay_hint and vim.lsp.inlay_hint.enable then
  local range = { start = { line = 0, character = 0 }, ['end'] = { line = 20, character = 0 } }
  local hints = vim.lsp.buf_request_sync(buf, 'textDocument/inlayHint',
    { textDocument = { uri = vim.uri_from_bufnr(buf) }, range = range }, 5000)
  local count = 0
  for _, res in pairs(hints or {}) do count = count + #(res.result or {}) end
  check('inlay hints draw the grid', count >= 5, tostring(count))
end

-- Formatting recalculates the tables.
vim.lsp.buf.format({ bufnr = buf, async = false, timeout_ms = 5000 })
local text = table.concat(vim.api.nvim_buf_get_lines(buf, 0, -1, false), '\n')
check('format writes 13.50', text:find('| Coffee | 3 | 4.50 | 13.50 |', 1, true) ~= nil)
check('format writes 6.00', text:find('| Bun | 2 | 3.00 | 6.00 |', 1, true) ~= nil)

io.write(string.format('Neovim %s: %s\n', tostring(vim.version()), failures == 0 and 'all checks passed' or (failures .. ' failed')))
vim.lsp.stop_client(client_id, true)
os.exit(failures == 0 and 0 or 1)
