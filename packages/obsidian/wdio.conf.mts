// End-to-end tests in real Obsidian versions (wdio-obsidian-service).
// OBSIDIAN_VERSIONS selects the matrix, e.g. "earliest/earliest,latest/latest" (app/installer).
// "earliest" is the plugin's minAppVersion from manifest.json.
import * as path from 'node:path';

const cacheDir = path.resolve('.obsidian-cache');
const versions = (process.env.OBSIDIAN_VERSIONS ?? 'earliest/earliest,latest/latest')
  .split(',')
  .map((v) => v.split('/') as [string, string]);

export const config: WebdriverIO.Config = {
  runner: 'local',
  framework: 'mocha',
  specs: ['./test/specs/**/*.e2e.ts'],
  maxInstances: 2,
  capabilities: versions.map(([appVersion, installerVersion]) => ({
    browserName: 'obsidian',
    browserVersion: appVersion,
    'wdio:obsidianOptions': {
      installerVersion,
      plugins: ['./dist'],
      vault: 'test/vaults/simple',
    },
  })),
  services: ['obsidian'],
  reporters: ['obsidian'],
  cacheDir,
  mochaOpts: { ui: 'bdd', timeout: 60000 },
  logLevel: 'warn',
};
