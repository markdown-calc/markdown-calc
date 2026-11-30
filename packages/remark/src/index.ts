/**
 * remark (unified) plugin for markdown-calc.
 *
 *   unified().use(remarkParse).use(remarkGfm).use(remarkMarkdownCalc).use(remarkRehype)…
 *
 * Mode "recalculate" (default) computes formulas and charts before the rest of the pipeline sees
 * the tree. Mode "check" leaves the document alone and fails if it is out of date, for builds that
 * should only publish committed, up-to-date documents. Formula errors are reported as messages on
 * the file (`failOnError: true` makes them fatal).
 */
import { type Options as CalcOptions, processMarkdown } from 'markdown-calc';
import type { Node } from 'unist';

export interface Options extends CalcOptions {
  mode?: 'recalculate' | 'check';
  /** Make formula errors fatal (the build fails). */
  failOnError?: boolean;
}

/** The parts of a vfile the plugin uses (vfile 5 and 6). */
interface FileLike {
  value: unknown;
  message(reason: string, place?: { line: number; column: number }): { fatal?: boolean | null | undefined };
  fail(reason: string): never;
}

interface ProcessorLike {
  parse(text: string): Node;
}

export default function remarkMarkdownCalc(this: ProcessorLike, options: Options = {}) {
  const { mode = 'recalculate', failOnError = false, ...calc } = options;
  const processor = this;
  return (_tree: Node, file: FileLike): Node | undefined => {
    const result = processMarkdown(String(file.value ?? ''), calc);
    for (const d of result.diagnostics) {
      const message = file.message(`markdown-calc: ${d.message}`, { line: d.line, column: 1 });
      if (d.severity === 'error' && failOnError) message.fatal = true;
    }
    if (failOnError && result.diagnostics.some((d) => d.severity === 'error')) {
      file.fail('markdown-calc: the document has formula errors');
    }
    if (!result.changed) return undefined;
    if (mode === 'check') file.fail('markdown-calc: the document is out of date (run markdown-calc --write)');
    file.value = result.output;
    return processor.parse(result.output);
  };
}
