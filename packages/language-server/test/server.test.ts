/**
 * Protocol-level tests: the built server (dist/server.js) runs as a child process and is driven
 * over stdio with JSON-RPC, as an editor would.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  createMessageConnection,
  type MessageConnection,
  StreamMessageReader,
  StreamMessageWriter,
} from 'vscode-jsonrpc/node';

const SERVER = fileURLToPath(new URL('../dist/server.js', import.meta.url));
const URI = 'file:///test/report.md';
const TEXT = [
  '# Report', // 0
  '', // 1
  '| Item | Qty | Price | Total |', // 2
  '|---|---|---|---|', // 3
  '| Coffee | 3 | 4.50 | |', // 4
  '| Bun | 2 | 3.00 | |', // 5
  '| Sum | | | |', // 6
  '<!-- calc name=sales', // 7
  'D = B * C', // 8
  'D4 = SUM(D:D)', // 9
  '-->', // 10
  '', // 11
  '| x | y |', // 12
  '|---|---|', // 13
  '| 1 | |', // 14
  '<!-- calc', // 15
  'B2 = sales!D4 + 1 / 0', // 16
  '-->', // 17
  '',
].join('\n');

let server: ChildProcess;
let rpc: MessageConnection;
const diagnostics = new Map<string, { message: string; range: { start: { line: number } } }[]>();
const applied: unknown[] = [];

before(async () => {
  server = spawn(process.execPath, [SERVER, '--stdio'], { stdio: ['pipe', 'pipe', 'inherit'] });
  rpc = createMessageConnection(new StreamMessageReader(server.stdout!), new StreamMessageWriter(server.stdin!));
  rpc.onNotification('textDocument/publishDiagnostics', (p: { uri: string; diagnostics: never[] }) => {
    diagnostics.set(p.uri, p.diagnostics);
  });
  rpc.onRequest('workspace/applyEdit', (p: unknown) => {
    applied.push(p);
    return { applied: true };
  });
  rpc.onRequest('workspace/inlayHint/refresh', () => null);
  rpc.listen();
  const init = (await rpc.sendRequest('initialize', {
    processId: null,
    rootUri: null,
    capabilities: {},
    initializationOptions: { decimal: '.' },
  })) as { capabilities: Record<string, unknown> };
  assert.ok(init.capabilities.documentFormattingProvider);
  await rpc.sendNotification('initialized', {});
  await rpc.sendNotification('textDocument/didOpen', {
    textDocument: { uri: URI, languageId: 'markdown', version: 1, text: TEXT },
  });
});

after(async () => {
  await rpc.sendRequest('shutdown');
  await rpc.sendNotification('exit');
  rpc.dispose();
  server.kill();
});

const at = (line: number, character: number) => ({ textDocument: { uri: URI }, position: { line, character } });

test('publishes formula errors as diagnostics', async () => {
  for (let i = 0; i < 50 && !diagnostics.has(URI); i++) await new Promise((r) => setTimeout(r, 50));
  const d = diagnostics.get(URI) ?? [];
  assert.equal(d.length, 1);
  assert.equal(d[0]!.message, 'B2: #DIV/0!');
  assert.equal(d[0]!.range.start.line, 14);
});

test('formatting recalculates with a minimal edit', async () => {
  const edits = (await rpc.sendRequest('textDocument/formatting', {
    textDocument: { uri: URI },
    options: { tabSize: 2, insertSpaces: true },
  })) as { range: { start: { line: number } }; newText: string }[];
  assert.equal(edits.length, 1);
  assert.equal(edits[0]!.range.start.line, 4);
  assert.match(edits[0]!.newText, /13\.50/);
  assert.match(edits[0]!.newText, /19\.50/);
});

test('hover shows the formula and the tables it uses', async () => {
  const h = (await rpc.sendRequest('textDocument/hover', at(4, 21))) as { contents: { value: string } };
  assert.match(h.contents.value, /cell `D2`/);
  assert.match(h.contents.value, /D = B \* C/);
  const cross = (await rpc.sendRequest('textDocument/hover', at(14, 5))) as { contents: { value: string } };
  assert.match(cross.contents.value, /Uses `sales` \(line 3\)/);
});

test('code lenses on calc blocks', async () => {
  const lenses = (await rpc.sendRequest('textDocument/codeLens', { textDocument: { uri: URI } })) as {
    range: { start: { line: number } };
    command: { title: string };
  }[];
  assert.deepEqual(
    lenses.map((l) => [l.range.start.line, l.command.title]),
    [
      [7, 'Recalculate (out of date)'],
      [15, 'Recalculate (out of date)'],
    ],
  );
});

test('inlay hints draw the formula grid', async () => {
  const hints = (await rpc.sendRequest('textDocument/inlayHint', {
    textDocument: { uri: URI },
    range: { start: { line: 0, character: 0 }, end: { line: 20, character: 0 } },
  })) as { position: { line: number }; label: string }[];
  const byLine = new Map(hints.map((h) => [h.position.line, h.label.replaceAll(' ', '·')]));
  assert.equal(byLine.get(2), '1·');
  assert.equal(byLine.get(6), '4·');
  assert.match(byLine.get(1) ?? '', /A.*B.*C.*D/); // letters on the blank line above
});

test('completion offers functions, columns and tables inside calc blocks only', async () => {
  const items = (await rpc.sendRequest('textDocument/completion', at(8, 4))) as { label: string }[];
  const labels = items.map((i) => i.label);
  assert.ok(labels.includes('SUM'));
  assert.ok(labels.includes('XLOOKUP'));
  assert.ok(labels.includes('[Price]'));
  assert.ok(labels.includes('sales!'));
  const outside = (await rpc.sendRequest('textDocument/completion', at(0, 3))) as unknown[];
  assert.deepEqual(outside, []);
});

test('go to definition of a table reference', async () => {
  const loc = (await rpc.sendRequest('textDocument/definition', at(16, 7))) as {
    range: { start: { line: number } };
  };
  assert.equal(loc.range.start.line, 2);
});

test('code action and command recalculate the document', async () => {
  const actions = (await rpc.sendRequest('textDocument/codeAction', {
    textDocument: { uri: URI },
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
    context: { diagnostics: [] },
  })) as { kind: string }[];
  assert.deepEqual(
    actions.map((a) => a.kind),
    ['source', 'source.fixAll.markdown-calc'],
  );
  await rpc.sendRequest('workspace/executeCommand', { command: 'markdown-calc.recalculate', arguments: [URI] });
  assert.equal(applied.length, 1);
});

test('settings change through didChangeConfiguration', async () => {
  await rpc.sendNotification('workspace/didChangeConfiguration', { settings: { 'markdown-calc': { grid: false } } });
  const hints = (await rpc.sendRequest('textDocument/inlayHint', {
    textDocument: { uri: URI },
    range: { start: { line: 0, character: 0 }, end: { line: 20, character: 0 } },
  })) as unknown[];
  assert.deepEqual(hints, []);
});
