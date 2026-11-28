const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function isWide(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

/** Monospace display width of a string (wide CJK characters and emoji count as 2). */
export function displayWidth(s: string): number {
  let w = 0;
  for (const { segment } of segmenter.segment(s)) {
    const cp = segment.codePointAt(0) ?? 0;
    if (cp < 0x20) continue;
    w += /\p{Emoji_Presentation}/u.test(segment) || isWide(cp) ? 2 : 1;
  }
  return w;
}

export interface Unwrapped {
  inner: string;
  open: string;
  close: string;
}

/** Strips Markdown emphasis/code wrappers (`**x**`, `*x*`, `_x_`, `~~x~~`, `` `x` ``) around a whole cell. */
export function unwrap(text: string): Unwrapped {
  let inner = text.trim();
  let open = '';
  let close = '';
  for (let i = 0; i < 3; i++) {
    const m = /^(\*\*|__|~~|\*|_|`)(\S(?:[\s\S]*\S)?)\1$/.exec(inner);
    if (!m) break;
    open += m[1];
    close = m[1] + close;
    inner = m[2]!;
  }
  return { inner, open, close };
}

/** Converts cell Markdown to plain text for labels (chart axes, header names). */
export function plainText(cell: string): string {
  return unwrap(cell)
    .inner.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!|])/g, '$1')
    .replace(/(\*\*|__|~~|`)/g, '')
    .trim();
}

/** Escapes a value so it can be placed inside a table cell. */
export function escapeCell(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}
