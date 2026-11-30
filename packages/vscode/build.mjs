// Bundles the extension and the markdown-calc core (from its TypeScript sources) into one file.
import * as esbuild from 'esbuild';

const options = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
  conditions: ['source'],
  sourcemap: true,
  minify: process.argv.includes('--minify'),
};

if (process.argv.includes('--tests')) {
  // Integration test suite that runs inside VS Code (test/integration/suite.ts).
  await esbuild.build({ ...options, entryPoints: ['test/integration/suite.ts'], outfile: 'dist-test/suite.cjs' });
}

if (process.argv.includes('--demo')) {
  // Host side of the README animations (scripts/demo/record.mjs).
  await esbuild.build({ ...options, entryPoints: ['scripts/demo/host.ts'], outfile: 'dist-test/demo.cjs' });
}

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('watching…');
} else {
  await esbuild.build(options);
  console.log('built dist/extension.cjs');
}
