/**
 * Markdown preview without raw HTML: HTML blocks (calc and chart directives) are hidden as on
 * GitHub, and only safe link targets are kept, so shared links cannot inject scripts.
 */
import { Marked, type Tokens } from 'marked';

const SAFE_URL = /^(https?:|mailto:|#|\.{0,2}\/)/i;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const markdown = new Marked({
  gfm: true,
  renderer: {
    html() {
      return '';
    },
    link(this: { parser: { parseInline(tokens: Tokens.Generic[]): string } }, token: Tokens.Link) {
      const text = this.parser.parseInline(token.tokens);
      if (!SAFE_URL.test(token.href)) return text;
      return `<a href="${escapeHtml(token.href)}" rel="noopener noreferrer">${text}</a>`;
    },
    image(token: Tokens.Image) {
      if (!SAFE_URL.test(token.href)) return escapeHtml(token.text);
      return `<img src="${escapeHtml(token.href)}" alt="${escapeHtml(token.text)}">`;
    },
    code(token: Tokens.Code) {
      if (token.lang === 'mermaid') return `<pre class="mermaid">${escapeHtml(token.text)}</pre>`;
      return `<pre><code>${escapeHtml(token.text)}</code></pre>`;
    },
  },
});

export function renderPreview(text: string): string {
  return markdown.parse(text, { async: false });
}
