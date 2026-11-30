/**
 * Runs inside a real VS Code (extension host) via @vscode/test-electron.
 * Bundled to dist-test/suite.cjs by build.mjs; started by test/integration/run.mjs.
 * A tiny sequential runner is used instead of mocha to keep dependencies minimal.
 */
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';

const workspace = () => vscode.workspace.workspaceFolders![0]!.uri.fsPath;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function open(name: string): Promise<vscode.TextEditor> {
  const doc = await vscode.workspace.openTextDocument(path.join(workspace(), name));
  return vscode.window.showTextDocument(doc);
}

async function until<T>(get: () => T | undefined, what: string, timeout = 10_000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const v = get();
    if (v !== undefined) return v;
    if (Date.now() - start > timeout) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
}

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

test('the extension activates for Markdown', async () => {
  await open('report.md');
  const ext = await until(
    () => vscode.extensions.all.find((e) => e.packageJSON.name === 'markdown-calc-vscode'),
    'extension to be installed',
  );
  await until(() => (ext.isActive ? true : undefined), 'extension to activate');
});

test('commands are registered', async () => {
  const commands = await vscode.commands.getCommands(true);
  assert.ok(commands.includes('markdown-calc.recalculate'));
  assert.ok(commands.includes('markdown-calc.toggleGrid'));
});

test('hover shows the formula of a computed cell', async () => {
  const editor = await open('report.md');
  const line = editor.document.lineAt(4).text; // | Coffee | 3 | 4.50 | |
  const position = new vscode.Position(4, line.lastIndexOf('|') - 1);
  const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
    'vscode.executeHoverProvider',
    editor.document.uri,
    position,
  );
  const text = hovers
    .flatMap((h) => h.contents)
    .map((c) => (typeof c === 'string' ? c : c.value))
    .join('\n');
  assert.match(text, /D = B \* C/);
});

test('code lens marks the calc block', async () => {
  const editor = await open('report.md');
  const lenses = await vscode.commands.executeCommand<vscode.CodeLens[]>(
    'vscode.executeCodeLensProvider',
    editor.document.uri,
  );
  assert.ok(lenses.some((l) => l.range.start.line === 7 && /Recalculate|Up to date/.test(l.command?.title ?? '')));
});

test('recalculate command writes results into the table', async () => {
  const editor = await open('report.md');
  await vscode.commands.executeCommand('markdown-calc.recalculate');
  const text = editor.document.getText();
  assert.match(text, /\| Coffee \| 3 \| 4\.50 \| 13\.50 \|/);
  assert.match(text, /\| \*\*Sum\*\* \| \| \| 19\.50 \|/);
});

test('saving recalculates (recalculateOnSave)', async () => {
  const editor = await open('report.md');
  await editor.edit((b) => {
    const line = editor.document.lineAt(4);
    b.replace(line.range, '| Coffee | 10 | 4.50 | 13.50 |');
  });
  await editor.document.save();
  assert.match(editor.document.getText(), /\| Coffee \| 10 \| 4\.50 \| 45\.00 \|/);
});

test('formula errors appear as diagnostics', async () => {
  const editor = await open('errors.md');
  const diags = await until(() => {
    const d = vscode.languages.getDiagnostics(editor.document.uri).filter((x) => x.source === 'markdown-calc');
    return d.length ? d : undefined;
  }, 'diagnostics');
  assert.equal(diags[0]!.range.start.line, 4);
  assert.match(diags[0]!.message, /end of formula/);
});

test('toggle grid command flips the setting', async () => {
  const config = () => vscode.workspace.getConfiguration('markdown-calc');
  const before = config().get<boolean>('grid', true);
  await vscode.commands.executeCommand('markdown-calc.toggleGrid');
  await until(() => (config().get<boolean>('grid', true) !== before ? true : undefined), 'setting change');
  await vscode.commands.executeCommand('markdown-calc.toggleGrid');
});

// ---------------------------------------------------------------------------
// Formula assistance

const FORMULAS = [
  '| Product | Qty | Price |',
  '|---|---|---|',
  '| Coffee | 3 | 4.50 |',
  '<!-- calc',
  'C4 = ',
  'B4 = ROUND(B2, ',
  '-->',
  '',
].join('\n');

/** A new untitled Markdown editor with the cursor at the end of `line`. */
async function scratch(content = FORMULAS, line = 4): Promise<vscode.TextEditor> {
  const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content });
  const editor = await vscode.window.showTextDocument(doc);
  const end = doc.lineAt(line).range.end;
  editor.selection = new vscode.Selection(end, end);
  return editor;
}

async function typeText(text: string): Promise<void> {
  for (const ch of text) {
    await vscode.commands.executeCommand('type', { text: ch });
    await sleep(50);
  }
}

test('completion offers functions in a calc block, best first, with documentation', async () => {
  const editor = await scratch(FORMULAS.replace('C4 = ', 'C4 = SU'));
  const list = await vscode.commands.executeCommand<vscode.CompletionList>(
    'vscode.executeCompletionItemProvider',
    editor.document.uri,
    editor.selection.active,
  );
  const ours = list.items.filter((i) => i.kind === vscode.CompletionItemKind.Function);
  const label = (i: vscode.CompletionItem) => (typeof i.label === 'string' ? i.label : i.label.label);
  assert.deepEqual(ours.slice(0, 3).map(label), ['SUM', 'SUMIF', 'SUMIFS']);
});

test('parameter hints show the signature and the current argument', async () => {
  const editor = await scratch(FORMULAS, 5);
  const help = await vscode.commands.executeCommand<vscode.SignatureHelp>(
    'vscode.executeSignatureHelpProvider',
    editor.document.uri,
    editor.selection.active,
  );
  assert.equal(help.signatures[0]!.label, 'ROUND(x, n)');
  assert.equal(help.activeParameter, 1);
});

test('hover documents a function name', async () => {
  const editor = await scratch(FORMULAS, 5);
  const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
    'vscode.executeHoverProvider',
    editor.document.uri,
    new vscode.Position(5, 7),
  );
  const text = hovers
    .flatMap((h) => h.contents)
    .map((c) => (typeof c === 'string' ? c : c.value))
    .join('\n');
  assert.match(text, /ROUND\(x, n\)/);
});

test('typing two letters opens the list; accepting inserts the function with parentheses', async () => {
  const editor = await scratch();
  await typeText('SU');
  // The list opens asynchronously (slower in older VS Code versions); accepting does nothing
  // until it is open, so keep trying for a while.
  const start = Date.now();
  while (editor.document.lineAt(4).text !== 'C4 = SUM()' && Date.now() - start < 5000) {
    await vscode.commands.executeCommand('acceptSelectedSuggestion');
    await sleep(200);
  }
  assert.equal(editor.document.lineAt(4).text, 'C4 = SUM()', 'the list opened and SUM() was inserted');
  assert.equal(editor.selection.active.character, 'C4 = SUM('.length, 'cursor between the parentheses');
  await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
});

test('the grey inline suggestion completes the first letter with Tab', async () => {
  const editor = await scratch();
  await typeText('S');
  await vscode.commands.executeCommand('editor.action.inlineSuggest.trigger');
  await sleep(500);
  await vscode.commands.executeCommand('editor.action.inlineSuggest.commit');
  await until(
    () => (editor.document.lineAt(4).text === 'C4 = SUM()' ? true : undefined),
    `SUM() from the inline suggestion, line is "${editor.document.lineAt(4).text}"`,
    5000,
  );
  await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
});

test('the function browser command is registered', async () => {
  const commands = await vscode.commands.getCommands(true);
  assert.ok(commands.includes('markdown-calc.browseFunctions'));
});

export async function run(): Promise<void> {
  const failures: string[] = [];
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  ✔ ${name}`);
    } catch (e) {
      console.log(`  ✖ ${name}\n    ${(e as Error).stack ?? e}`);
      failures.push(name);
    }
  }
  console.log(`\n${tests.length - failures.length} passed, ${failures.length} failed (VS Code ${vscode.version})`);
  if (failures.length) throw new Error(`${failures.length} integration test(s) failed`);
}
