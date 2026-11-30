import { type Editor, MarkdownView, Notice, Plugin, PluginSettingTab, Setting, type App } from 'obsidian';
import {
  DEFAULT_SETTINGS,
  analyze,
  isEditingFormula,
  recalculation,
  summary,
  tableGridAt,
  type MarkdownCalcSettings,
  type TableGrid,
} from './logic.ts';
import { editorGrid } from './editor-grid.ts';

export default class MarkdownCalcPlugin extends Plugin {
  override settings: MarkdownCalcSettings = { ...DEFAULT_SETTINGS };
  private statusBar: HTMLElement | null = null;
  private timer: number | undefined;

  override async onload(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<MarkdownCalcSettings> | null) };

    this.addCommand({
      id: 'recalculate',
      name: 'Recalculate tables and charts',
      editorCallback: (editor) => this.recalculate(editor, true),
    });

    this.statusBar = this.addStatusBarItem();
    this.statusBar.addClass('mod-clickable');
    this.statusBar.addEventListener('click', () => {
      const editor = this.app.workspace.getActiveViewOfType(MarkdownView)?.editor;
      if (editor) this.recalculate(editor, true);
    });

    this.registerEvent(
      this.app.workspace.on('editor-change', (editor) => {
        this.updateStatus(editor);
        if (this.settings.recalculate !== 'pause') return;
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.autoRecalculate(editor), this.settings.delay);
      }),
    );
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', () => {
        const editor = this.app.workspace.getActiveViewOfType(MarkdownView)?.editor;
        if (editor) this.updateStatus(editor);
        else this.statusBar?.setText('');
      }),
    );

    // Formula grid in the reading view: column letters above and row numbers left of tables
    // that have a calc block.
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.settings.grid) return;
      for (const table of Array.from(el.querySelectorAll('table'))) {
        const info = ctx.getSectionInfo(table);
        if (!info) continue;
        const grid = tableGridAt(analyze(info.text, this.settings), info.lineStart);
        if (grid) addGrid(table, grid);
      }
    });

    // The same grid in the editor's source mode.
    this.registerEditorExtension(editorGrid(() => this.settings));

    this.addSettingTab(new MarkdownCalcSettingTab(this.app, this));
  }

  override onunload(): void {
    window.clearTimeout(this.timer);
  }

  private autoRecalculate(editor: Editor): void {
    if (isEditingFormula(editor.getValue(), editor.getCursor().line)) return;
    this.recalculate(editor, false);
  }

  /** Recalculates the note; `explicit` reports errors and "up to date" in a notice. */
  recalculate(editor: Editor, explicit: boolean): void {
    const text = editor.getValue();
    const { edit, result } = recalculation(text, this.settings);
    if (edit) {
      editor.replaceRange(edit.text, editor.offsetToPos(edit.start), editor.offsetToPos(edit.end), 'markdown-calc');
    }
    this.statusBar?.setText(summary({ ...result, changed: false }));
    const errors = result.diagnostics.filter((d) => d.severity === 'error');
    if (explicit && errors.length) {
      new Notice(
        `markdown-calc: ${errors.length} formula error${errors.length > 1 ? 's' : ''}\n` +
          errors
            .slice(0, 5)
            .map((d) => `Line ${d.line}: ${d.message}`)
            .join('\n'),
        8000,
      );
    } else if (explicit && !edit) {
      new Notice('markdown-calc: tables are up to date');
    }
  }

  private updateStatus(editor: Editor): void {
    this.statusBar?.setText(summary(analyze(editor.getValue(), this.settings)));
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.app.workspace.updateOptions(); // redraws the editor grid
  }
}

class MarkdownCalcSettingTab extends PluginSettingTab {
  plugin: MarkdownCalcPlugin;

  constructor(app: App, plugin: MarkdownCalcPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    const save = () => void this.plugin.saveSettings();

    new Setting(containerEl)
      .setName('Recalculate')
      .setDesc('After a pause in typing, or only with the "Recalculate tables and charts" command.')
      .addDropdown((d) =>
        d
          .addOption('pause', 'After a pause in typing')
          .addOption('command', 'Only on command')
          .setValue(s.recalculate)
          .onChange((v) => {
            s.recalculate = v as MarkdownCalcSettings['recalculate'];
            save();
          }),
      );
    new Setting(containerEl)
      .setName('Formula grid')
      .setDesc(
        'Show column letters and row numbers on tables with a calc block in the reading view and in source mode.',
      )
      .addToggle((t) =>
        t.setValue(s.grid).onChange((v) => {
          s.grid = v;
          save();
        }),
      );
    new Setting(containerEl)
      .setName('Locale')
      .setDesc('Number and date formats when a note does not set them, e.g. fi-FI or en-US. Empty: ISO dates.')
      .addText((t) =>
        t.setValue(s.locale).onChange((v) => {
          s.locale = v;
          save();
        }),
      );
    new Setting(containerEl)
      .setName('Decimal separator')
      .setDesc('Used when a table does not reveal it and no locale is set.')
      .addDropdown((d) =>
        d
          .addOption('.', 'Point (.)')
          .addOption(',', 'Comma (,)')
          .setValue(s.decimal)
          .onChange((v) => {
            s.decimal = v as MarkdownCalcSettings['decimal'];
            save();
          }),
      );
    new Setting(containerEl)
      .setName('Today')
      .setDesc('Value of TODAY() and NOW(): an ISO date such as 2026-11-30, or "now" (the note then changes daily).')
      .addText((t) =>
        t.setValue(s.today).onChange((v) => {
          s.today = v;
          save();
        }),
      );
  }
}

function addGrid(table: HTMLTableElement, grid: TableGrid): void {
  if (table.classList.contains('markdown-calc-grid')) return;
  table.classList.add('markdown-calc-grid');
  const rows = Array.from(table.rows);
  const letters = document.createElement('tr');
  letters.className = 'markdown-calc-grid-letters';
  letters.append(labelCell('th', ''), ...grid.columns.map((c) => labelCell('th', c)));
  rows[0]?.parentElement?.prepend(letters);
  rows.forEach((row, i) => {
    const n = grid.rows[i];
    const label = labelCell(i === 0 ? 'th' : 'td', n === undefined ? '' : String(n));
    label.classList.add('markdown-calc-grid-row');
    if (n !== undefined && grid.summaryRows.has(n)) label.classList.add('markdown-calc-grid-summary');
    row.prepend(label);
  });
}

function labelCell(tag: 'td' | 'th', text: string): HTMLTableCellElement {
  const el = document.createElement(tag);
  el.textContent = text;
  el.classList.add('markdown-calc-grid-label');
  return el;
}
