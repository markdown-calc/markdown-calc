import * as vscode from 'vscode';
import { processMarkdown, type DecimalSep, type Result } from 'mdcalc';
import { formulaAt, minimalEdit } from './logic.ts';

const SOURCE = 'mdcalc';

function config() {
  const c = vscode.workspace.getConfiguration('mdcalc');
  return {
    recalculateOnSave: c.get<boolean>('recalculateOnSave', true),
    decimal: c.get<DecimalSep>('decimal', '.'),
    diagnostics: c.get<boolean>('diagnostics', true),
    codeLens: c.get<boolean>('codeLens', true),
  };
}

function isMarkdown(doc: vscode.TextDocument): boolean {
  return doc.languageId === 'markdown';
}

/** Caches the analysis of a document version so hover, lenses and diagnostics share one run. */
class Analyzer {
  private cache = new WeakMap<vscode.TextDocument, { version: number; decimal: DecimalSep; result: Result }>();

  analyze(doc: vscode.TextDocument): Result {
    const decimal = config().decimal;
    const hit = this.cache.get(doc);
    if (hit && hit.version === doc.version && hit.decimal === decimal) return hit.result;
    const result = processMarkdown(doc.getText(), { decimal });
    this.cache.set(doc, { version: doc.version, decimal, result });
    return result;
  }
}

function toTextEdit(doc: vscode.TextDocument, result: Result): vscode.TextEdit | null {
  const edit = minimalEdit(doc.getText(), result.output);
  if (!edit) return null;
  return vscode.TextEdit.replace(new vscode.Range(doc.positionAt(edit.start), doc.positionAt(edit.end)), edit.text);
}

export function activate(context: vscode.ExtensionContext): void {
  const analyzer = new Analyzer();
  const diagnostics = vscode.languages.createDiagnosticCollection(SOURCE);
  const lensChanged = new vscode.EventEmitter<void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  context.subscriptions.push(diagnostics, lensChanged);

  const updateDiagnostics = (doc: vscode.TextDocument) => {
    if (!isMarkdown(doc)) return;
    if (!config().diagnostics) {
      diagnostics.delete(doc.uri);
      return;
    }
    const result = analyzer.analyze(doc);
    diagnostics.set(
      doc.uri,
      result.diagnostics
        .filter((d) => d.line >= 1 && d.line <= doc.lineCount)
        .map((d) => {
          const line = doc.lineAt(d.line - 1);
          const diag = new vscode.Diagnostic(
            line.range.with(line.range.start.translate(0, line.firstNonWhitespaceCharacterIndex)),
            d.message,
            d.severity === 'error' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning,
          );
          diag.source = SOURCE;
          return diag;
        }),
    );
  };

  const scheduleDiagnostics = (doc: vscode.TextDocument) => {
    const key = doc.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        updateDiagnostics(doc);
      }, 300),
    );
  };

  const recalculate = async (editor: vscode.TextEditor | undefined): Promise<void> => {
    if (!editor || !isMarkdown(editor.document)) {
      void vscode.window.showInformationMessage('mdcalc: open a Markdown file to recalculate.');
      return;
    }
    const doc = editor.document;
    const result = analyzer.analyze(doc);
    const edit = toTextEdit(doc, result);
    if (edit) await editor.edit((b) => b.replace(edit.range, edit.newText));
    const errors = result.diagnostics.filter((d) => d.severity === 'error').length;
    if (errors) {
      void vscode.window.showWarningMessage(`mdcalc: ${errors} formula error${errors > 1 ? 's' : ''}. See the Problems panel.`);
    } else if (!edit) {
      vscode.window.setStatusBarMessage('mdcalc: tables are up to date', 3000);
    }
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('mdcalc.recalculate', () => recalculate(vscode.window.activeTextEditor)),

    vscode.workspace.onWillSaveTextDocument((e) => {
      if (!isMarkdown(e.document) || !config().recalculateOnSave) return;
      if (e.reason === vscode.TextDocumentSaveReason.AfterDelay) return; // do not rewrite while auto-saving mid-typing
      const edit = toTextEdit(e.document, analyzer.analyze(e.document));
      if (edit) e.waitUntil(Promise.resolve([edit]));
    }),

    vscode.workspace.onDidOpenTextDocument(updateDiagnostics),
    vscode.workspace.onDidChangeTextDocument((e) => {
      scheduleDiagnostics(e.document);
      lensChanged.fire();
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => diagnostics.delete(doc.uri)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('mdcalc')) return;
      vscode.workspace.textDocuments.forEach(updateDiagnostics);
      lensChanged.fire();
    }),

    vscode.languages.registerHoverProvider(
      { language: 'markdown' },
      {
        provideHover(doc, pos) {
          const result = analyzer.analyze(doc);
          const cell = formulaAt(result.formulaCells, pos.line, doc.lineAt(pos.line).text, pos.character);
          if (!cell) return undefined;
          const md = new vscode.MarkdownString();
          md.appendMarkdown(`**mdcalc** · cell \`${cell.ref}\`\n\n`);
          md.appendCodeblock(cell.formula, 'text');
          md.appendMarkdown(`\nDefined on line ${cell.formulaLine + 1}.`);
          return new vscode.Hover(md);
        },
      },
    ),

    vscode.languages.registerCodeLensProvider(
      { language: 'markdown' },
      {
        onDidChangeCodeLenses: lensChanged.event,
        provideCodeLenses(doc) {
          if (!config().codeLens) return [];
          const result = analyzer.analyze(doc);
          return result.regions.map((r) => {
            const range = doc.lineAt(r.line).range;
            const title = result.changed ? '$(sync) Recalculate (out of date)' : '$(check) Up to date';
            return new vscode.CodeLens(range, { title, command: 'mdcalc.recalculate' });
          });
        },
      },
    ),
  );

  vscode.workspace.textDocuments.forEach(updateDiagnostics);
}

export function deactivate(): void {}
