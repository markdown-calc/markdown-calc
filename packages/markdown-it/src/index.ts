/**
 * markdown-it plugin: recalculates markdown-calc formulas and charts in the source before it is parsed,
 * so rendered pages always show up-to-date numbers.
 *
 *   import MarkdownIt from 'markdown-it';
 *   import markdownCalc from 'markdown-it-markdown-calc';
 *   const md = new MarkdownIt().use(markdownCalc, { locale: 'fi-FI' });
 *   const env = {};
 *   md.render(source, env);  // env.markdownCalc.diagnostics lists formula errors
 *
 * Charts become fenced `mermaid` blocks; render them with a Mermaid plugin or client script.
 */
import { type Diagnostic, type Options as CalcOptions, processMarkdown } from 'markdown-calc';

export interface Options extends CalcOptions {
  /** Called with the formula errors and warnings of every rendered document. */
  onDiagnostics?: (diagnostics: Diagnostic[], env: Record<string, unknown>) => void;
}

/** What the plugin stores in `env.markdownCalc`. */
export interface MarkdownCalcEnv {
  diagnostics: Diagnostic[];
  /** The source was out of date (its results or charts were recalculated for rendering). */
  changed: boolean;
}

/** The parts of markdown-it the plugin uses (keeps the plugin independent of its typings). */
interface MarkdownItLike {
  core: {
    ruler: {
      before(name: string, rule: string, fn: (state: { src: string; env: Record<string, unknown> }) => void): void;
    };
  };
}

export default function markdownCalc(md: MarkdownItLike, options: Options = {}): void {
  const { onDiagnostics, ...calc } = options;
  md.core.ruler.before('normalize', 'markdown-calc', (state) => {
    const result = processMarkdown(state.src, calc);
    state.src = result.output;
    const env: MarkdownCalcEnv = { diagnostics: result.diagnostics, changed: result.changed };
    if (state.env && typeof state.env === 'object') state.env.markdownCalc = env;
    onDiagnostics?.(result.diagnostics, state.env);
  });
}
