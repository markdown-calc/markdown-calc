/**
 * Runs the bundled extension (dist/extension.cjs) against a minimal fake of the `vscode` API,
 * so activation, save-time recalculation, hovers, code lenses and diagnostics can be tested
 * without launching VS Code.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';

// ---------------------------------------------------------------------------
// Fake vscode API

class Position {
  line: number;
  character: number;
  constructor(line: number, character: number) {
    this.line = line;
    this.character = character;
  }
  translate(dl: number, dc: number) {
    return new Position(this.line + dl, this.character + dc);
  }
}

class Range {
  start: Position;
  end: Position;
  constructor(a: Position | number, b: Position | number, c?: number, d?: number) {
    this.start = typeof a === 'number' ? new Position(a, b as number) : a;
    this.end = typeof a === 'number' ? new Position(c!, d!) : (b as Position);
  }
  with(start: Position) {
    return new Range(start, this.end);
  }
}

class FakeDocument {
  languageId = 'markdown';
  version = 1;
  uri: { toString(): string };
  text: string;
  constructor(text: string, name = 'file:///report.md') {
    this.text = text;
    this.uri = { toString: () => name };
  }
  getText() {
    return this.text;
  }
  get lineCount() {
    return this.text.split('\n').length;
  }
  lineAt(line: number) {
    const text = this.text.split('\n')[line] ?? '';
    return {
      text,
      range: new Range(new Position(line, 0), new Position(line, text.length)),
      firstNonWhitespaceCharacterIndex: text.length - text.trimStart().length,
    };
  }
  positionAt(offset: number) {
    const before = this.text.slice(0, offset).split('\n');
    return new Position(before.length - 1, before[before.length - 1]!.length);
  }
  offsetAt(p: Position) {
    const lines = this.text.split('\n');
    let o = 0;
    for (let i = 0; i < p.line; i++) o += lines[i]!.length + 1;
    return o + p.character;
  }
  applyEdit(range: Range, newText: string) {
    this.text = this.text.slice(0, this.offsetAt(range.start)) + newText + this.text.slice(this.offsetAt(range.end));
    this.version++;
  }
}

type Listener<T> = (e: T) => unknown;

function createFakeVscode(settings: Record<string, unknown> = {}) {
  const listeners: Record<string, Listener<any>[]> = {};
  const on = (name: string) => (fn: Listener<any>) => {
    (listeners[name] ??= []).push(fn);
    return { dispose() {} };
  };
  const state = {
    commands: new Map<string, (...a: unknown[]) => unknown>(),
    hover: null as null | { provideHover(doc: FakeDocument, pos: Position): any },
    lens: null as null | { provideCodeLenses(doc: FakeDocument): any[] },
    diagnostics: new Map<string, any[]>(),
    messages: [] as string[],
    activeEditor: undefined as undefined | { document: FakeDocument; edit(cb: (b: any) => void): Promise<boolean> },
    visibleEditors: [] as { document: FakeDocument; setDecorations(type: any, opts: any[]): void }[],
    decorationTypes: [] as { id: number; options: any }[],
    settingsUpdates: [] as [string, unknown][],
    textDocuments: [] as FakeDocument[],
    fire(name: string, e: unknown) {
      for (const l of listeners[name] ?? []) l(e);
    },
  };
  const vscode = {
    Position,
    Range,
    TextEdit: { replace: (range: Range, newText: string) => ({ range, newText }) },
    Diagnostic: class {
      range: Range;
      message: string;
      severity: number;
      source?: string;
      constructor(range: Range, message: string, severity: number) {
        this.range = range;
        this.message = message;
        this.severity = severity;
      }
    },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    TextDocumentSaveReason: { Manual: 1, AfterDelay: 2, FocusOut: 3 },
    DecorationRangeBehavior: { ClosedClosed: 1 },
    ConfigurationTarget: { Global: 1 },
    ThemeColor: class {
      id: string;
      constructor(id: string) {
        this.id = id;
      }
    },
    MarkdownString: class {
      value = '';
      appendMarkdown(s: string) {
        this.value += s;
        return this;
      }
      appendCodeblock(s: string) {
        this.value += `\`\`\`\n${s}\n\`\`\``;
        return this;
      }
    },
    Hover: class {
      contents: unknown;
      constructor(c: unknown) {
        this.contents = c;
      }
    },
    CodeLens: class {
      range: Range;
      command: unknown;
      constructor(range: Range, command: unknown) {
        this.range = range;
        this.command = command;
      }
    },
    EventEmitter: class {
      event = () => ({ dispose() {} });
      fire() {}
      dispose() {}
    },
    workspace: {
      getConfiguration: () => ({
        get: (k: string, d: unknown) => (k in settings ? settings[k] : d),
        update: async (k: string, v: unknown) => {
          settings[k] = v;
          state.settingsUpdates.push([k, v]);
        },
      }),
      onWillSaveTextDocument: on('willSave'),
      onDidOpenTextDocument: on('open'),
      onDidChangeTextDocument: on('change'),
      onDidCloseTextDocument: on('close'),
      onDidChangeConfiguration: on('config'),
      get textDocuments() {
        return state.textDocuments;
      },
    },
    languages: {
      createDiagnosticCollection: () => ({
        set: (uri: { toString(): string }, d: any[]) => state.diagnostics.set(uri.toString(), d),
        delete: (uri: { toString(): string }) => state.diagnostics.delete(uri.toString()),
        dispose() {},
      }),
      registerHoverProvider: (_s: unknown, p: any) => ((state.hover = p), { dispose() {} }),
      registerCodeLensProvider: (_s: unknown, p: any) => ((state.lens = p), { dispose() {} }),
    },
    commands: {
      registerCommand: (id: string, fn: any) => (state.commands.set(id, fn), { dispose() {} }),
    },
    window: {
      get activeTextEditor() {
        return state.activeEditor;
      },
      get visibleTextEditors() {
        return state.visibleEditors;
      },
      onDidChangeVisibleTextEditors: on('visible'),
      createTextEditorDecorationType: (options: any) => {
        const t = { id: state.decorationTypes.length, options, dispose() {} };
        state.decorationTypes.push(t);
        return t;
      },
      showInformationMessage: (m: string) => state.messages.push(m),
      showWarningMessage: (m: string) => state.messages.push(m),
      setStatusBarMessage: (m: string) => state.messages.push(m),
    },
  };
  return { vscode, state };
}

function loadExtension(settings?: Record<string, unknown>, visible: FakeDocument[] = []) {
  const { vscode, state } = createFakeVscode(settings);
  state.visibleEditors = visible.map((document) => fakeEditor(document));
  const M = Module as unknown as { _load: (req: string, ...rest: unknown[]) => unknown };
  const orig = M._load;
  M._load = function (req: string, ...rest: unknown[]) {
    return req === 'vscode' ? vscode : orig.call(this, req, ...rest);
  };
  try {
    const require = createRequire(import.meta.url);
    const path = require.resolve('../dist/extension.cjs');
    delete require.cache[path];
    const ext = require(path) as { activate(ctx: unknown): void };
    ext.activate({ subscriptions: [] });
  } finally {
    M._load = orig;
  }
  return state;
}

/** An editor that records the decorations set on it, keyed by decoration type id. */
function fakeEditor(document: FakeDocument) {
  const decorations = new Map<number, any[]>();
  return {
    document,
    decorations,
    setDecorations(type: { id: number }, opts: any[]) {
      decorations.set(type.id, opts);
    },
  };
}

// ---------------------------------------------------------------------------

const REPORT = [
  '| Product | Qty | Price | Total |',
  '|---|---|---|---|',
  '| Coffee | 3 | 4,50 | |',
  '| Bun | 2 | 3,00 | |',
  '| Total | | | |',
  '<!-- calc',
  'D = B * C',
  'D4 = SUM(D:D)',
  '-->',
  '',
].join('\n');

const EXPECTED_TABLE = [
  '| Product | Qty | Price | Total |',
  '|---|---|---|---|',
  '| Coffee | 3 | 4,50 | 13,50 |',
  '| Bun | 2 | 3,00 | 6,00 |',
  '| Total | | | 19,50 |',
].join('\n');

async function save(state: ReturnType<typeof loadExtension>, doc: FakeDocument, reason = 1) {
  let pending: Promise<any[]> | undefined;
  state.fire('willSave', { document: doc, reason, waitUntil: (p: Promise<any[]>) => (pending = p) });
  for (const e of (await pending) ?? []) doc.applyEdit(e.range, e.newText);
}

test('activates and registers its contributions', () => {
  const state = loadExtension();
  assert.ok(state.commands.has('markdown-calc.recalculate'));
  assert.ok(state.hover);
  assert.ok(state.lens);
});

test('recalculates on save', async () => {
  const state = loadExtension();
  const doc = new FakeDocument(REPORT);
  await save(state, doc);
  assert.ok(doc.text.startsWith(EXPECTED_TABLE), doc.text);
  // Saving again changes nothing.
  const before = doc.text;
  await save(state, doc);
  assert.equal(doc.text, before);
});

test('does not recalculate on auto-save or when disabled', async () => {
  const state = loadExtension();
  const doc = new FakeDocument(REPORT);
  await save(state, doc, 2);
  assert.equal(doc.text, REPORT);

  const off = loadExtension({ recalculateOnSave: false });
  await save(off, doc);
  assert.equal(doc.text, REPORT);
});

test('ignores non-Markdown documents', async () => {
  const state = loadExtension();
  const doc = new FakeDocument(REPORT);
  doc.languageId = 'plaintext';
  await save(state, doc);
  assert.equal(doc.text, REPORT);
});

test('recalculate command edits the active editor', async () => {
  const state = loadExtension();
  const doc = new FakeDocument(REPORT);
  state.activeEditor = {
    document: doc,
    edit: async (cb) => {
      cb({ replace: (r: Range, t: string) => doc.applyEdit(r, t) });
      return true;
    },
  };
  await state.commands.get('markdown-calc.recalculate')!();
  assert.ok(doc.text.startsWith(EXPECTED_TABLE));
});

test('hover shows the formula of a computed cell', () => {
  const state = loadExtension();
  const doc = new FakeDocument(REPORT);
  const line = doc.lineAt(2).text;
  const hover = state.hover!.provideHover(doc, new Position(2, line.lastIndexOf('|') - 1));
  assert.match(hover.contents.value, /cell `D2`/);
  assert.match(hover.contents.value, /D = B \* C/);
  assert.equal(state.hover!.provideHover(doc, new Position(2, 2)), undefined);
});

test('code lenses mark calc blocks and their state', async () => {
  const state = loadExtension();
  const doc = new FakeDocument(`${REPORT}\n<!-- chart -->\n`);
  let lenses = state.lens!.provideCodeLenses(doc);
  assert.deepEqual(
    lenses.map((l) => l.range.start.line),
    [5, 10],
  );
  assert.match(lenses[0].command.title, /out of date/);
  await save(state, doc);
  lenses = state.lens!.provideCodeLenses(doc);
  assert.match(lenses[0].command.title, /Up to date/);
});

test('reports formula errors as diagnostics', () => {
  const state = loadExtension();
  const doc = new FakeDocument('| a | b |\n|---|---|\n| 1 | |\n<!-- calc\nB = A *\n-->\n');
  state.fire('open', doc);
  const diags = state.diagnostics.get('file:///report.md')!;
  assert.equal(diags.length, 1);
  assert.equal(diags[0].range.start.line, 4);
  assert.equal(diags[0].severity, 0);
  assert.match(diags[0].message, /end of formula/);
});

test('decimal setting is used when a table does not reveal it', async () => {
  const state = loadExtension({ decimal: ',' });
  const doc = new FakeDocument('| a | b |\n|---|---|\n| 1 | |\n<!-- calc: B = A / 4 -->\n');
  await save(state, doc);
  assert.match(doc.text, /\| 1 \| 0,25 \|/);
});

test('draws the formula grid on tables with a calc block', () => {
  const doc = new FakeDocument(`\n${REPORT}\n| x | y |\n|---|---|\n| 1 | 2 |\n`);
  const state = loadExtension({}, [doc]);
  const editor = state.visibleEditors[0] as ReturnType<typeof fakeEditor>;
  const all = [...editor.decorations.values()].flat();
  const texts = all.map((d) => [d.range.start.line, d.renderOptions.before.contentText.replaceAll('\u00a0', '·')]);
  // Row numbers on table lines 1..5 (the delimiter row gets an empty label), letters on line 0.
  assert.deepEqual(
    texts.filter(([line]) => line >= 1).sort((a, b) => a[0] - b[0]),
    [
      [1, '1·'],
      [2, '··'],
      [3, '2·'],
      [4, '3·'],
      [5, '4·'],
    ],
  );
  const letters = texts.find(([line]) => line === 0)![1];
  assert.match(letters, /^··.*A.*B.*C.*D$/);
  // The summary row (row 4) uses the bold decoration type.
  const boldType = state.decorationTypes.find((t) => t.options.before?.fontWeight === 'bold')!;
  assert.deepEqual(
    editor.decorations.get(boldType.id)!.map((d: any) => d.range.start.line),
    [5],
  );
  // The plain table at the end has no calc block and gets no grid.
  assert.ok(!texts.some(([line]) => line >= 11));
});

test('grid can be turned off and toggled', async () => {
  const doc = new FakeDocument(`\n${REPORT}`);
  const off = loadExtension({ grid: false }, [doc]);
  const editor = off.visibleEditors[0] as ReturnType<typeof fakeEditor>;
  assert.equal([...editor.decorations.values()].flat().length, 0);
  await off.commands.get('markdown-calc.toggleGrid')!();
  assert.deepEqual(off.settingsUpdates, [['grid', true]]);
});

test('grid letters fall back to the delimiter row', () => {
  const doc = new FakeDocument(`# Title\n${REPORT}`);
  const state = loadExtension({}, [doc]);
  const editor = state.visibleEditors[0] as ReturnType<typeof fakeEditor>;
  const hiddenType = state.decorationTypes.find((t) => t.options.color === 'transparent')!;
  const overlays = editor.decorations.get(hiddenType.id)!;
  assert.deepEqual(
    overlays.map((d: any) => [d.range.start.line, d.renderOptions.before.contentText, d.renderOptions.before.margin]),
    [
      [2, 'A', '0 -1ch 0 0'],
      [2, 'B', '0 -1ch 0 0'],
      [2, 'C', '0 -1ch 0 0'],
      [2, 'D', '0 -1ch 0 0'],
    ],
  );
});

test('locale and today settings reach the engine', async () => {
  const state = loadExtension({ locale: 'fi-FI', today: '2026-11-30' });
  const doc = new FakeDocument('| a | b |\n|---|---|\n| | |\n<!-- calc\nA2 = TODAY()\nB2 = A2 :: dddd\n-->\n');
  await save(state, doc);
  assert.match(doc.text, /\| 30\.11\.2026 \| maanantai \|/);
});

test('hover names the tables a formula uses', () => {
  const state = loadExtension();
  const doc = new FakeDocument(
    '| P | Rate |\n|---|---|\n| A | 10 |\n<!-- calc name=rates -->\n\n| P | Pay |\n|---|---|\n| A | |\n<!-- calc\nB = XLOOKUP(A, rates!A, rates!B)\n-->\n',
  );
  const hover = state.hover!.provideHover(doc, new Position(7, 5));
  assert.match(hover.contents.value, /Uses `rates` \(line 1\)/);
});
