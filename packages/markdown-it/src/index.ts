/**
 * markdown-it plugin: recalculates mdcalc formulas and charts in the source before it is parsed,
 * so rendered pages always show up-to-date numbers.
 *
 *   import MarkdownIt from 'markdown-it';
 *   import mdcalc from 'markdown-it-mdcalc';
 *   const md = new MarkdownIt().use(mdcalc, { locale: 'fi-FI' });
 *   const env = {};
 *   md.render(source, env);  // env.mdcalc.diagnostics lists formula errors
 *
 * Charts become fenced `mermaid` blocks; render them with a Mermaid plugin or client script.
 */
import { type Diagnostic, type Options as CalcOptions, processMarkdown } from 'mdcalc';

export interface Options extends CalcOptions {
  /** Called with the formula errors and warnings of every rendered document. */
  onDiagnostics?: (diagnostics: Diagnostic[], env: Record<string, unknown>) => void;
}

/** What the plugin stores in `env.mdcalc`. */
export interface MdcalcEnv {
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

export default function mdcalc(md: MarkdownItLike, options: Options = {}): void {
  const { onDiagnostics, ...calc } = options;
  md.core.ruler.before('normalize', 'mdcalc', (state) => {
    const result = processMarkdown(state.src, calc);
    state.src = result.output;
    const env: MdcalcEnv = { diagnostics: result.diagnostics, changed: result.changed };
    if (state.env && typeof state.env === 'object') state.env.mdcalc = env;
    onDiagnostics?.(result.diagnostics, state.env);
  });
}
