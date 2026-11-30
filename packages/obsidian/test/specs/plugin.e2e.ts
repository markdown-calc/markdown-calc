import { browser, expect } from '@wdio/globals';

async function openNote(path: string): Promise<void> {
  await browser.executeObsidian(async ({ app }, file) => {
    await app.workspace.openLinkText(file, '', false);
  }, path);
}

async function noteText(path: string): Promise<string> {
  return browser.executeObsidian(async ({ app }, file) => {
    const view = app.workspace.activeEditor;
    if (view?.file?.path === file && view.editor) return view.editor.getValue();
    const f = app.vault.getFileByPath(file);
    return f ? app.vault.read(f) : '';
  }, path);
}

describe('markdown-calc plugin', function () {
  beforeEach(async function () {
    await browser.reloadObsidian({ vault: './test/vaults/simple' });
  });

  it('is enabled', async function () {
    const enabled = await browser.executeObsidian(({ app }) =>
      (app as unknown as { plugins: { enabledPlugins: Set<string> } }).plugins.enabledPlugins.has('markdown-calc'),
    );
    expect(enabled).toBe(true);
  });

  it('recalculates a note with the command', async function () {
    await openNote('report.md');
    await browser.executeObsidianCommand('markdown-calc:recalculate');
    const text = await noteText('report.md');
    expect(text).toContain('| Coffee | 3 | 4.50 | 13.50 |');
    expect(text).toContain('| **Sum** | | | 19.50 |');
  });

  it('recalculates automatically after a pause', async function () {
    await openNote('report.md');
    await browser.executeObsidian(({ app }) => {
      const editor = app.workspace.activeEditor?.editor;
      editor?.setLine(4, '| Coffee | 10 | 4.50 | |');
    });
    await browser.waitUntil(async () => (await noteText('report.md')).includes('| Coffee | 10 | 4.50 | 45.00 |'), {
      timeout: 10000,
      timeoutMsg: 'the note was not recalculated',
    });
  });

  it('shows formula errors in the status bar', async function () {
    await openNote('errors.md');
    await browser.executeObsidianCommand('markdown-calc:recalculate');
    await expect(browser.$('.status-bar')).toHaveText(expect.stringContaining('markdown-calc: 1 error'));
  });

  it('adds the formula grid to tables with a calc block in the reading view', async function () {
    await openNote('report.md');
    await browser.executeObsidian(async ({ app }) => {
      const leaf = app.workspace.getLeaf(false);
      await leaf.setViewState({ type: 'markdown', state: { file: 'report.md', mode: 'preview' } });
    });
    const letters = browser.$('.markdown-reading-view table.markdown-calc-grid .markdown-calc-grid-letters');
    await expect(letters).toExist();
    await expect(letters).toHaveText(expect.stringContaining('A'));
    const labels = await browser
      .$$('.markdown-reading-view table.markdown-calc-grid .markdown-calc-grid-row')
      .map((el) => el.getText());
    expect(labels).toEqual(['1', '2', '3', '4']);
    // MARKDOWN_CALC_SCREENSHOT=/path/file.png saves a screenshot for a visual check.
    if (process.env.MARKDOWN_CALC_SCREENSHOT) await browser.saveScreenshot(process.env.MARKDOWN_CALC_SCREENSHOT);
  });

  it('adds the formula grid to the editor in source mode', async function () {
    await openNote('report.md');
    await browser.executeObsidian(async ({ app }) => {
      const leaf = app.workspace.getLeaf(false);
      await leaf.setViewState({ type: 'markdown', state: { file: 'report.md', mode: 'source', source: true } });
    });
    const rows = () => browser.$$('.markdown-source-view .cm-content .markdown-calc-grid-row');
    await browser.waitUntil(async () => (await rows().length) > 0, { timeoutMsg: 'no grid in source mode' });
    const labels = await rows().map((el) => el.getText());
    expect(labels.map((l) => l.trim())).toEqual(['1', '', '2', '3', '4']);
    const letters = await browser
      .$$('.markdown-source-view .cm-content .markdown-calc-grid-column')
      .map((el) => el.getText());
    expect(letters).toEqual(['A', 'B', 'C', 'D']);
    if (process.env.MARKDOWN_CALC_SCREENSHOT) {
      await browser.saveScreenshot(process.env.MARKDOWN_CALC_SCREENSHOT.replace(/\.png$/, '-source.png'));
    }
  });
});
