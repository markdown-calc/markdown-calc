/**
 * markdown-calc language server. Start with `markdown-calc-language-server --stdio`.
 *
 * Settings (initializationOptions or the "markdown-calc" section of workspace/didChangeConfiguration):
 * `locale`, `today`, `decimal` ("." or ","), `grid` (inlay hints, default true).
 */
import {
  CodeActionKind,
  createConnection,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
  type WorkspaceEdit,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import {
  analyze,
  codeLenses,
  completion,
  DEFAULT_SETTINGS,
  definition,
  diagnostics,
  hover,
  inlayHints,
  Lines,
  RECALCULATE_COMMAND,
  recalculate,
  type Settings,
} from './features.ts';

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);
let settings: Settings = { ...DEFAULT_SETTINGS };

function readSettings(value: unknown): Settings {
  const v = (value ?? {}) as Partial<Settings>;
  return {
    locale: typeof v.locale === 'string' ? v.locale.trim() : DEFAULT_SETTINGS.locale,
    today: typeof v.today === 'string' ? v.today.trim() : DEFAULT_SETTINGS.today,
    decimal: v.decimal === ',' ? ',' : '.',
    grid: typeof v.grid === 'boolean' ? v.grid : DEFAULT_SETTINGS.grid,
  };
}

const cache = new Map<string, { version: number; key: string; result: ReturnType<typeof analyze> }>();

function analysis(doc: TextDocument) {
  const key = JSON.stringify(settings);
  const hit = cache.get(doc.uri);
  if (hit && hit.version === doc.version && hit.key === key) return hit.result;
  const result = analyze(doc.getText(), settings);
  cache.set(doc.uri, { version: doc.version, key, result });
  return result;
}

connection.onInitialize((params) => {
  settings = readSettings(params.initializationOptions);
  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      hoverProvider: true,
      documentFormattingProvider: true,
      codeLensProvider: { resolveProvider: false },
      inlayHintProvider: true,
      completionProvider: { triggerCharacters: ['=', '(', '[', ',', ' '] },
      definitionProvider: true,
      codeActionProvider: { codeActionKinds: [CodeActionKind.Source, `${CodeActionKind.SourceFixAll}.markdown-calc`] },
      executeCommandProvider: { commands: [RECALCULATE_COMMAND] },
    },
    serverInfo: { name: 'markdown-calc-language-server', version: '0.1.0' },
  };
});

connection.onDidChangeConfiguration((change) => {
  const value = (change.settings as { 'markdown-calc'?: unknown } | undefined)?.['markdown-calc'];
  if (value !== undefined) settings = readSettings(value);
  for (const doc of documents.all()) publish(doc);
  connection.languages.inlayHint.refresh().catch(() => undefined);
});

const timers = new Map<string, ReturnType<typeof setTimeout>>();

function publish(doc: TextDocument): void {
  const result = analysis(doc);
  void connection.sendDiagnostics({ uri: doc.uri, diagnostics: diagnostics(result, new Lines(doc.getText())) });
}

documents.onDidChangeContent((e) => {
  clearTimeout(timers.get(e.document.uri));
  timers.set(
    e.document.uri,
    setTimeout(() => publish(e.document), 200),
  );
});
documents.onDidClose((e) => {
  cache.delete(e.document.uri);
  void connection.sendDiagnostics({ uri: e.document.uri, diagnostics: [] });
});

connection.onHover(({ textDocument, position }) => {
  const doc = documents.get(textDocument.uri);
  return doc ? hover(analysis(doc), new Lines(doc.getText()), position) : null;
});

connection.onDocumentFormatting(({ textDocument }) => {
  const doc = documents.get(textDocument.uri);
  return doc ? recalculate(doc.getText(), analysis(doc)) : [];
});

connection.onCodeLens(({ textDocument }) => {
  const doc = documents.get(textDocument.uri);
  return doc ? codeLenses(analysis(doc), new Lines(doc.getText()), doc.uri) : [];
});

connection.languages.inlayHint.on(({ textDocument, range }) => {
  const doc = documents.get(textDocument.uri);
  if (!doc || !settings.grid) return [];
  return inlayHints(analysis(doc), new Lines(doc.getText()), range);
});

connection.onCompletion(({ textDocument, position }) => {
  const doc = documents.get(textDocument.uri);
  return doc ? completion(analysis(doc), new Lines(doc.getText()), position) : [];
});

connection.onDefinition(({ textDocument, position }) => {
  const doc = documents.get(textDocument.uri);
  return doc ? definition(analysis(doc), new Lines(doc.getText()), doc.uri, position) : null;
});

function recalculationEdit(uri: string): WorkspaceEdit | null {
  const doc = documents.get(uri);
  if (!doc) return null;
  const edits = recalculate(doc.getText(), analysis(doc));
  return edits.length ? { changes: { [uri]: edits } } : null;
}

connection.onCodeAction(({ textDocument }) => {
  const edit = recalculationEdit(textDocument.uri);
  if (!edit) return [];
  return [
    { title: 'Recalculate tables and charts', kind: CodeActionKind.Source, edit },
    { title: 'Recalculate tables and charts', kind: `${CodeActionKind.SourceFixAll}.markdown-calc`, edit },
  ];
});

connection.onExecuteCommand(async ({ command, arguments: args }) => {
  if (command !== RECALCULATE_COMMAND) return;
  const uri = typeof args?.[0] === 'string' ? args[0] : undefined;
  const edit = uri ? recalculationEdit(uri) : null;
  if (edit) await connection.workspace.applyEdit({ label: 'Recalculate tables and charts', edit });
});

documents.listen(connection);
connection.listen();
