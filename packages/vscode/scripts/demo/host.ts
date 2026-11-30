/**
 * Runs inside the VS Code that record.mjs starts (as an extension test, so that the extension is
 * loaded from this folder). It tidies the window and keeps VS Code open while record.mjs types
 * and captures; record.mjs creates the file named by DEMO_DONE when it has finished.
 */
import { existsSync, writeFileSync } from 'node:fs';
import * as vscode from 'vscode';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function run(): Promise<void> {
  for (const command of [
    'workbench.action.closeSidebar',
    'workbench.action.closePanel',
    'workbench.action.closeAuxiliaryBar',
    'notifications.clearAll',
  ]) {
    await vscode.commands.executeCommand(command).then(undefined, () => undefined);
  }
  // Open each fixture once so that the extension is active before recording starts.
  for (const name of ['autocomplete.md', 'browse.md', 'grid.md']) {
    const uri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders![0]!.uri, name);
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));
  }
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  writeFileSync(process.env.DEMO_READY!, 'ready');
  while (!existsSync(process.env.DEMO_DONE!)) await sleep(200);
}
