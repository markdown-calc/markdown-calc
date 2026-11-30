// Starts a real VS Code with the extension and runs test/integration/suite.ts in it.
// VSCODE_VERSION selects the editor version: a number such as 1.90.0, "stable" or "insiders".
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const version = process.env.VSCODE_VERSION || 'stable';
const workspace = mkdtempSync(join(tmpdir(), 'markdown-calc-vscode-'));
// A short user data directory keeps VS Code's IPC socket path under the macOS limit (103 chars).
const userData = mkdtempSync(join(tmpdir(), 'mdv-'));
cpSync(join(root, 'test/integration/fixtures'), workspace, { recursive: true });

try {
  await runTests({
    version,
    extensionDevelopmentPath: root,
    extensionTestsPath: join(root, 'dist-test/suite.cjs'),
    launchArgs: [
      workspace,
      `--user-data-dir=${userData}`,
      '--disable-extensions',
      '--disable-workspace-trust',
      '--skip-welcome',
    ],
  });
} catch {
  console.error(`VS Code ${version}: integration tests failed`);
  process.exitCode = 1;
} finally {
  rmSync(workspace, { recursive: true, force: true });
  rmSync(userData, { recursive: true, force: true });
}
