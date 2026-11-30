/**
 * Formula assistance in calc blocks and `=` cells:
 *
 * - completion list of functions (best first), column names and table names, opened
 *   automatically from the second letter of a function name;
 * - grey inline suggestion of the best function from the first letter (Tab accepts), which also
 *   previews the item selected in the list;
 * - parameter hints while typing the arguments of a function;
 * - hover documentation of function names;
 * - a searchable function browser that inserts the chosen function.
 *
 * Function summaries follow the VS Code display language (English, Finnish, Swedish, German) or
 * the `markdown-calc.functionLanguage` setting.
 */
import * as vscode from 'vscode';
import {
  activeParameter,
  callAt,
  type FormulaContext,
  formulaContext,
  type FunctionInfo,
  functionInfo,
  functionList,
  type Result,
  searchFunctions,
  suggestFunctions,
} from 'markdown-calc';

export type SuggestionMode = 'auto' | 'inline' | 'manual';

const REFERENCE = 'https://markdown-calc.github.io/markdown-calc/functions/';

function settings() {
  const c = vscode.workspace.getConfiguration('markdown-calc');
  const lang = c.get<string>('functionLanguage', 'auto');
  return {
    mode: c.get<SuggestionMode>('suggestions', 'auto'),
    language: lang === 'auto' ? vscode.env.language : lang,
  };
}

/**
 * Documentation of a function as Markdown: signature, summary, category and a link. Parameter
 * hints show the signature themselves, so they leave it out.
 */
export function functionMarkdown(f: FunctionInfo, withSignature = true): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  if (withSignature) md.appendCodeblock(f.signature, 'text');
  md.appendMarkdown(`${withSignature ? '\n' : ''}${f.summary}\n\n`);
  const notes = [`*${f.categoryTitle}*`];
  if (!f.openFormula) notes.push(vscode.l10n.t('Excel function, not in OpenFormula'));
  notes.push(`[${vscode.l10n.t('Function reference')}](${REFERENCE}#${f.category})`);
  md.appendMarkdown(notes.join(' · '));
  return md;
}

/** The text to insert for a function: `NAME($1)` with the cursor between the parentheses. */
function functionSnippet(f: FunctionInfo, nextChar: string): vscode.SnippetString {
  if (nextChar === '(') return new vscode.SnippetString(f.name);
  return new vscode.SnippetString(f.parameters.length ? `${f.name}($1)$0` : `${f.name}()$0`);
}

const PARAMETER_HINTS: vscode.Command = { title: 'Parameter hints', command: 'editor.action.triggerParameterHints' };

function contextAt(doc: vscode.TextDocument, pos: vscode.Position): FormulaContext | null {
  return formulaContext(doc.getText(), doc.offsetAt(pos));
}

function nextChar(doc: vscode.TextDocument, pos: vscode.Position): string {
  return doc.lineAt(pos.line).text.charAt(pos.character);
}

export function registerAssist(context: vscode.ExtensionContext, analyze: (doc: vscode.TextDocument) => Result): void {
  const selector: vscode.DocumentSelector = { language: 'markdown' };

  const completion: vscode.CompletionItemProvider = {
    provideCompletionItems(doc, pos) {
      const ctx = contextAt(doc, pos);
      if (!ctx) return undefined;
      const range = new vscode.Range(doc.positionAt(ctx.prefixStart), pos);
      const items: vscode.CompletionItem[] = [];
      const sort = (n: number) => String(n).padStart(4, '0');
      if (ctx.kind === 'column') {
        const close = nextChar(doc, pos) === ']' ? '' : ']';
        ctx.headers.forEach((h, i) => {
          const item = new vscode.CompletionItem(
            { label: h, description: vscode.l10n.t('column') },
            vscode.CompletionItemKind.Field,
          );
          item.insertText = h + close;
          item.range = range;
          item.sortText = sort(i);
          items.push(item);
        });
        return items;
      }
      const lang = settings().language;
      const next = nextChar(doc, pos);
      // The list is ordered by us (popular functions first, then names containing the typed
      // text), so filtering is done here: every item matches the typed prefix, and the list is
      // incomplete so VS Code asks again as the user types.
      const functions = suggestFunctions(ctx.prefix, lang);
      functions.forEach((f, i) => {
        const item = new vscode.CompletionItem(
          { label: f.name, detail: f.signature.slice(f.name.length), description: f.categoryTitle },
          vscode.CompletionItemKind.Function,
        );
        item.insertText = functionSnippet(f, next);
        item.documentation = functionMarkdown(f);
        item.filterText = ctx.prefix;
        item.range = range;
        item.sortText = sort(i);
        item.preselect = i === 0;
        if (f.parameters.length && next !== '(') item.command = PARAMETER_HINTS;
        items.push(item);
      });
      let n = functions.length;
      const p = ctx.prefix.toLowerCase();
      for (const h of ctx.headers) {
        if (!h.toLowerCase().startsWith(p)) continue;
        const item = new vscode.CompletionItem(
          { label: `[${h}]`, description: vscode.l10n.t('column') },
          vscode.CompletionItemKind.Field,
        );
        item.filterText = ctx.prefix;
        item.range = range;
        item.sortText = sort(n++);
        items.push(item);
      }
      for (const t of analyze(doc).tables) {
        if (!t.name || !t.name.toLowerCase().startsWith(p)) continue;
        const item = new vscode.CompletionItem(
          { label: `${t.name}!`, description: vscode.l10n.t('table on line {0}', t.start + 1) },
          vscode.CompletionItemKind.Module,
        );
        item.filterText = ctx.prefix;
        item.range = range;
        item.sortText = sort(n++);
        items.push(item);
      }
      return new vscode.CompletionList(items, true);
    },
  };

  const inline: vscode.InlineCompletionItemProvider = {
    provideInlineCompletionItems(doc, pos, ictx) {
      if (settings().mode === 'manual') return undefined;
      const ctx = contextAt(doc, pos);
      if (!ctx || ctx.kind !== 'function') return undefined;
      const lang = settings().language;
      const next = nextChar(doc, pos);
      // While the list is open, preview the selected function.
      const selected = ictx.selectedCompletionInfo;
      if (selected) {
        const f = functionInfo(selected.text, lang);
        if (!f) return undefined;
        const item = new vscode.InlineCompletionItem(functionSnippet(f, next), selected.range);
        if (f.parameters.length && next !== '(') item.command = PARAMETER_HINTS;
        return [item];
      }
      if (!ctx.prefix) return undefined;
      const f = suggestFunctions(ctx.prefix, lang).find((x) => x.name.startsWith(ctx.prefix.toUpperCase()));
      if (!f) return undefined;
      const range = new vscode.Range(doc.positionAt(ctx.prefixStart), pos);
      const item = new vscode.InlineCompletionItem(functionSnippet(f, next), range);
      if (f.parameters.length && next !== '(') item.command = PARAMETER_HINTS;
      return [item];
    },
  };

  const signature: vscode.SignatureHelpProvider = {
    provideSignatureHelp(doc, pos) {
      const ctx = contextAt(doc, pos);
      if (!ctx) return undefined;
      const call = callAt(ctx.expression);
      if (!call) return undefined;
      const f = functionInfo(call.name, settings().language);
      if (!f) return undefined;
      const sig = new vscode.SignatureInformation(f.signature, functionMarkdown(f, false));
      let from = f.name.length + 1;
      sig.parameters = f.parameters.map((p) => {
        const label = p.optional && !p.rest ? `[${p.name}]` : p.name;
        const start = f.signature.indexOf(label, from);
        from = start + label.length;
        return new vscode.ParameterInformation([start, start + label.length]);
      });
      const help = new vscode.SignatureHelp();
      help.signatures = [sig];
      help.activeSignature = 0;
      help.activeParameter = f.parameters.length ? activeParameter(f.parameters, call.argument) : 0;
      return help;
    },
  };

  const hover: vscode.HoverProvider = {
    provideHover(doc, pos) {
      const range = doc.getWordRangeAtPosition(pos, /[A-Za-z_][A-Za-z0-9_.]*/);
      if (!range) return undefined;
      const word = doc.getText(range);
      if (doc.lineAt(pos.line).text.charAt(range.end.character) !== '(') return undefined;
      if (!contextAt(doc, range.end)) return undefined;
      const f = functionInfo(word.replace(/^(COM\.MICROSOFT|MARKDOWNCALC)\./i, ''), settings().language);
      return f ? new vscode.Hover(functionMarkdown(f), range) : undefined;
    },
  };

  const browse = async () => {
    const lang = settings().language;
    const editor = vscode.window.activeTextEditor;
    type Item = vscode.QuickPickItem & { fn?: FunctionInfo };
    const items: Item[] = [];
    let category = '';
    for (const f of [...functionList(lang)].sort((a, b) => categoryOrder(a) - categoryOrder(b))) {
      if (f.categoryTitle !== category) {
        category = f.categoryTitle;
        items.push({ label: category, kind: vscode.QuickPickItemKind.Separator });
      }
      // Quick picks show plain text, so code spans lose their backticks.
      items.push({
        label: f.name,
        description: f.signature.slice(f.name.length),
        detail: f.summary.replace(/`/g, ''),
        fn: f,
      });
    }
    const pick = vscode.window.createQuickPick<Item>();
    pick.title = vscode.l10n.t('markdown-calc functions');
    pick.placeholder = vscode.l10n.t('Search by name or description, e.g. "round" or "working days"');
    pick.matchOnDescription = true;
    pick.matchOnDetail = true;
    pick.items = items;
    // Search also in English and in category titles, beyond what the list shows.
    pick.onDidChangeValue((value) => {
      if (!value.trim()) {
        pick.items = items;
        return;
      }
      const found = new Set(searchFunctions(value, lang).map((f) => f.name));
      pick.items = items.filter((i) => i.fn && found.has(i.fn.name)).map((i) => ({ ...i, alwaysShow: true }));
    });
    const chosen = await new Promise<FunctionInfo | undefined>((resolve) => {
      pick.onDidAccept(() => {
        resolve(pick.selectedItems[0]?.fn);
        pick.hide();
      });
      pick.onDidHide(() => resolve(undefined));
      pick.show();
    });
    pick.dispose();
    if (!chosen) return;
    if (editor && editor.document.languageId === 'markdown' && contextAt(editor.document, editor.selection.active)) {
      await editor.insertSnippet(functionSnippet(chosen, nextChar(editor.document, editor.selection.active)));
      if (chosen.parameters.length) await vscode.commands.executeCommand('editor.action.triggerParameterHints');
    } else {
      await vscode.env.openExternal(vscode.Uri.parse(`${REFERENCE}#${chosen.category}`));
    }
  };

  // Open the list automatically once two letters of a function name are typed. A single letter
  // is often a column (`= B * C`), where an open list would take over the Enter key; the inline
  // suggestion covers the first letter instead.
  const autoOpen = vscode.workspace.onDidChangeTextDocument((e) => {
    if (settings().mode !== 'auto' || e.contentChanges.length !== 1) return;
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document !== e.document || e.document.languageId !== 'markdown') return;
    const change = e.contentChanges[0]!;
    if (!/^[A-Za-z]$/.test(change.text)) return;
    const pos = change.range.start.translate(0, 1);
    const ctx = contextAt(e.document, pos);
    if (!ctx || ctx.kind !== 'function' || ctx.prefix.length !== 2) return;
    if (!suggestFunctions(ctx.prefix).length) return;
    // After the change has been applied and the cursor has moved; triggering inside the change
    // event is cancelled by the cursor move in older VS Code versions.
    setTimeout(() => void vscode.commands.executeCommand('editor.action.triggerSuggest'), 0);
  });

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(selector, completion, '[', '='),
    vscode.languages.registerInlineCompletionItemProvider(selector, inline),
    vscode.languages.registerSignatureHelpProvider(selector, signature, {
      triggerCharacters: ['(', ',', ';'],
      retriggerCharacters: [')'],
    }),
    vscode.languages.registerHoverProvider(selector, hover),
    vscode.commands.registerCommand('markdown-calc.browseFunctions', browse),
    autoOpen,
  );
}

const CATEGORY_ORDER = ['aggregate', 'conditional', 'math', 'logic', 'date', 'lookup', 'text'];
function categoryOrder(f: FunctionInfo): number {
  return CATEGORY_ORDER.indexOf(f.category);
}
