// Builds the playground into dist/: bundles the core and the UI, embeds the example documents.
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import * as esbuild from 'esbuild';

const examplesDir = new URL('../../examples/', import.meta.url);

/** `import examples from 'virtual:examples'`: the repository's example documents. */
const examplesPlugin = {
  name: 'examples',
  setup(build) {
    build.onResolve({ filter: /^virtual:examples$/ }, () => ({ path: 'examples', namespace: 'examples' }));
    build.onLoad({ filter: /.*/, namespace: 'examples' }, () => {
      const files = readdirSync(examplesDir).filter((f) => f.endsWith('.md') && f !== 'README.md');
      const data = Object.fromEntries(files.map((f) => [f, readFileSync(new URL(f, examplesDir), 'utf8')]));
      return { contents: `export default ${JSON.stringify(data)};`, loader: 'js' };
    });
  },
};

mkdirSync('dist', { recursive: true });
await esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  outfile: 'dist/app.js',
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  conditions: ['source'],
  external: ['https://*'],
  minify: true,
  sourcemap: true,
  plugins: [examplesPlugin],
});
copyFileSync('src/index.html', 'dist/index.html');
copyFileSync('src/style.css', 'dist/style.css');
console.log('built dist/');
