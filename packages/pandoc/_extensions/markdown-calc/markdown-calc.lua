-- markdown-calc Pandoc filter: recalculates spreadsheet formulas and charts in the Markdown input
-- before Pandoc converts it, so PDF, Word and HTML reports show up-to-date numbers.
--
--   pandoc -f gfm --lua-filter markdown-calc.lua report.md -o report.pdf
--
-- Needs the markdown-calc CLI (`npm install -g markdown-calc`, or set MARKDOWN_CALC_COMMAND, e.g.
-- "node /path/to/packages/core/src/cli.ts"). Options: MARKDOWN_CALC_LOCALE, MARKDOWN_CALC_TODAY,
-- MARKDOWN_CALC_DECIMAL, MARKDOWN_CALC_READER. With MARKDOWN_CALC_CHECK=1 the filter fails instead of recalculating when a document
-- is out of date. Charts are Mermaid code blocks; combine with a Mermaid filter to draw them.

local function command()
  local cmd = os.getenv('MARKDOWN_CALC_COMMAND')
  local args = {}
  if cmd and cmd ~= '' then
    for word in cmd:gmatch('%S+') do table.insert(args, word) end
  else
    args = { 'markdown-calc' }
  end
  local program = table.remove(args, 1)
  for _, option in ipairs({ { 'MARKDOWN_CALC_LOCALE', '--locale' }, { 'MARKDOWN_CALC_TODAY', '--today' }, { 'MARKDOWN_CALC_DECIMAL', '--decimal' } }) do
    local value = os.getenv(option[1])
    if value and value ~= '' then
      table.insert(args, option[2])
      table.insert(args, value)
    end
  end
  return program, args
end

local function read_inputs()
  local files = PANDOC_STATE.input_files
  if #files == 0 or (#files == 1 and files[1] == '-') then return nil end
  local parts = {}
  for _, path in ipairs(files) do
    local f = assert(io.open(path, 'r'))
    table.insert(parts, f:read('a'))
    f:close()
  end
  return table.concat(parts, '\n\n')
end

-- The input is read again after recalculation. Quarto documents and .qmd/.Rmd files use Pandoc's
-- Markdown (callouts, divs, attributes); other files GitHub Flavored Markdown. MARKDOWN_CALC_READER
-- overrides the choice, e.g. "markdown" or "commonmark_x".
local function reader()
  local explicit = os.getenv('MARKDOWN_CALC_READER')
  if explicit and explicit ~= '' then return explicit end
  if quarto ~= nil then return 'markdown' end
  local first = PANDOC_STATE.input_files[1] or ''
  if first:match('%.[qQ][mM][dD]$') or first:match('%.[rR][mM][dD]$') then return 'markdown' end
  return 'gfm+yaml_metadata_block'
end

function Pandoc(doc)
  local source = read_inputs()
  if not source then
    io.stderr:write('markdown-calc: reading from stdin is not supported; pass the input file to pandoc\n')
    return doc
  end
  local program, args = command()
  local ok, output = pcall(pandoc.pipe, program, args, source)
  if not ok then
    -- The CLI exits with 1 when a document has formula errors; its output is still usable.
    if type(output) == 'table' and output.output then
      io.stderr:write('markdown-calc: the document has formula errors\n')
      output = output.output
    else
      error('markdown-calc: could not run ' .. program .. ': ' .. tostring(output))
    end
  end
  if os.getenv('MARKDOWN_CALC_CHECK') == '1' and output ~= source then
    error('markdown-calc: the document is out of date (run markdown-calc --write)')
  end
  if output == source then return doc end
  local recalculated = pandoc.read(output, reader(), PANDOC_READER_OPTIONS)
  -- Keep metadata given on the command line or by Quarto.
  for key, value in pairs(doc.meta) do
    if recalculated.meta[key] == nil then recalculated.meta[key] = value end
  end
  return recalculated
end
