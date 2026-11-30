import * as vscode from 'vscode';
import { processMarkdown, type DecimalSep, type Result } from 'markdown-calc';
import { registerAssist } from './assist.ts';
import { formulaAt, gridFor, minimalEdit, referencedTables } from './logic.ts';

const SOURCE = 'markdown-calc';

function config() {
  const c = vscode.workspace.getConfiguration('markdown-calc');
  return {
    recalculateOnSave: c.get<boolean>('recalculateOnSave', true),
    decimal: c.get<DecimalSep>('decimal', '.'),
    locale: c.get<string>('locale', '').trim(),
    today: c.get<string>('today', '').trim(),
    diagnostics: c.get<boolean>('diagnostics', true),
    codeLens: c.get<boolean>('codeLens', true),
    grid: c.get<boolean>('grid', true),
  };
}

function isMarkdown(doc: vscode.TextDocument): boolean {
  return doc.languageId === 'markdown';
}

/** Caches the analysis of a document version so hover, lenses and diagnostics share one run. */
class Analyzer {
  private cache = new WeakMap<vscode.TextDocument, { version: number; settings: string; result: Result }>();

  analyze(doc: vscode.TextDocument): Result {
    const { decimal, locale, today } = config();
    const settings = JSON.stringify([decimal, locale, today]);
    const hit = this.cache.get(doc);
    if (hit && hit.version === doc.version && hit.settings === settings) return hit.result;
    const result = processMarkdown(doc.getText(), {
      decimal,
      ...(locale ? { locale } : {}),
      ...(today ? { today } : {}),
    });
    this.cache.set(doc, { version: doc.version, settings, result });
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

  // Formula grid: row numbers left of and column letters above tables that have a calc block.
  const gridColor = new vscode.ThemeColor('editorLineNumber.foreground');
  const rowDeco = vscode.window.createTextEditorDecorationType({
    before: { color: gridColor },
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });
  const summaryRowDeco = vscode.window.createTextEditorDecorationType({
    before: { color: gridColor, fontWeight: 'bold' },
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });
  const lettersDeco = vscode.window.createTextEditorDecorationType({
    before: { color: gridColor },
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });
  // Fallback over the delimiter row: hide one dash per letter and draw the letter in its place.
  const delimiterLetterDeco = vscode.window.createTextEditorDecorationType({
    color: 'transparent',
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });
  context.subscriptions.push(rowDeco, summaryRowDeco, lettersDeco, delimiterLetterDeco);

  const before = (line: number, character: number, contentText: string, margin?: string): vscode.DecorationOptions => ({
    range: new vscode.Range(line, character, line, character),
    renderOptions: { before: margin ? { contentText, margin } : { contentText } },
  });

  const updateGrid = (editor: vscode.TextEditor) => {
    const doc = editor.document;
    const rows: vscode.DecorationOptions[] = [];
    const summaryRows: vscode.DecorationOptions[] = [];
    const letters: vscode.DecorationOptions[] = [];
    const delimiterLetters: vscode.DecorationOptions[] = [];
    if (isMarkdown(doc) && config().grid) {
      const result = analyzer.analyze(doc);
      const lines = doc.getText().split(/\r?\n/);
      for (const table of result.tables) {
        if (!table.hasCalc) continue;
        const grid = gridFor(table, lines);
        for (const r of grid.rows) (r.summary ? summaryRows : rows).push(before(r.line, 0, r.text));
        if (grid.columns.above) letters.push(before(grid.columns.above.line, 0, grid.columns.above.text));
        for (const d of grid.columns.delimiter ?? []) {
          delimiterLetters.push({
            range: new vscode.Range(d.line, d.character, d.line, d.character + d.letter.length),
            renderOptions: {
              before: { contentText: d.letter, color: gridColor, margin: `0 -${d.letter.length}ch 0 0` },
            },
          });
        }
      }
    }
    editor.setDecorations(rowDeco, rows);
    editor.setDecorations(summaryRowDeco, summaryRows);
    editor.setDecorations(lettersDeco, letters);
    editor.setDecorations(delimiterLetterDeco, delimiterLetters);
  };

  const updateVisibleGrids = (doc?: vscode.TextDocument) => {
    for (const editor of vscode.window.visibleTextEditors) {
      if (!doc || editor.document === doc) updateGrid(editor);
    }
  };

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
        updateVisibleGrids(doc);
      }, 300),
    );
  };

  const recalculate = async (editor: vscode.TextEditor | undefined): Promise<void> => {
    if (!editor || !isMarkdown(editor.document)) {
      void vscode.window.showInformationMessage('markdown-calc: open a Markdown file to recalculate.');
      return;
    }
    const doc = editor.document;
    const result = analyzer.analyze(doc);
    const edit = toTextEdit(doc, result);
    if (edit) await editor.edit((b) => b.replace(edit.range, edit.newText));
    const errors = result.diagnostics.filter((d) => d.severity === 'error').length;
    if (errors) {
      void vscode.window.showWarningMessage(
        `markdown-calc: ${errors} formula error${errors > 1 ? 's' : ''}. See the Problems panel.`,
      );
    } else if (!edit) {
      vscode.window.setStatusBarMessage('markdown-calc: tables are up to date', 3000);
    }
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('markdown-calc.recalculate', () => recalculate(vscode.window.activeTextEditor)),
    vscode.commands.registerCommand('markdown-calc.toggleGrid', async () => {
      const c = vscode.workspace.getConfiguration('markdown-calc');
      await c.update('grid', !c.get<boolean>('grid', true), vscode.ConfigurationTarget.Global);
    }),
    vscode.window.onDidChangeVisibleTextEditors((editors) => editors.forEach(updateGrid)),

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
      if (!e.affectsConfiguration('markdown-calc')) return;
      vscode.workspace.textDocuments.forEach(updateDiagnostics);
      updateVisibleGrids();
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
          md.appendMarkdown(`**markdown-calc** · cell \`${cell.ref}\`\n\n`);
          md.appendCodeblock(cell.formula, 'text');
          md.appendMarkdown(`\nDefined on line ${cell.formulaLine + 1}.`);
          const refs = referencedTables(cell.formula).map((name) => {
            const t = result.tables.find((x) => x.name === name);
            return t ? `\`${name}\` (line ${t.start + 1})` : `\`${name}\` (not found)`;
          });
          if (refs.length) md.appendMarkdown(`\n\nUses ${refs.join(', ')}.`);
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
            return new vscode.CodeLens(range, { title, command: 'markdown-calc.recalculate' });
          });
        },
      },
    ),
  );

  // Function suggestions, parameter hints and the function browser.
  registerAssist(context, (doc) => analyzer.analyze(doc));

  vscode.workspace.textDocuments.forEach(updateDiagnostics);
  updateVisibleGrids();
}

export function deactivate(): void {}
