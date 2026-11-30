// Bundles the plugin (and the markdown-calc core) into main.js, the file Obsidian loads.
import { copyFileSync, mkdirSync } from 'node:fs';
import * as esbuild from 'esbuild';

mkdirSync('dist', { recursive: true });
await esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  outfile: 'dist/main.js',
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  conditions: ['source'],
  external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*'],
  sourcemap: 'inline',
  minify: process.argv.includes('--production'),
});
copyFileSync('manifest.json', 'dist/manifest.json');
copyFileSync('styles.css', 'dist/styles.css');
console.log('built dist/main.js');
