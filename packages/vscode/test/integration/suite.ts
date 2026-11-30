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
