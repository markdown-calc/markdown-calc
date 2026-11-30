import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeState, encodeState } from '../src/share.ts';
import { renderPreview } from '../src/preview.ts';

test('state round-trips through the URL fragment, including non-ASCII text', () => {
  const state = { markdown: '| Hinta | € |\n|---|---|\n| 4,50 | 😀 |\n', locale: 'fi-FI', today: '2026-11-30' };
  const hash = encodeState(state);
  assert.match(hash, /^#v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeState(hash), state);
});

test('invalid fragments are ignored', () => {
  for (const hash of ['', '#', '#v1.', '#v1.!!!', '#v2.abc', `#v1.${btoa('not json')}`]) {
    assert.equal(decodeState(hash), null, hash);
  }
});

test('preview hides HTML and unsafe links', () => {
  const html = renderPreview(
    '<script>alert(1)</script>\n\n<!-- calc: B = A -->\n\n[x](javascript:alert(1)) [ok](https://example.com) ![i](javascript:x)\n',
  );
  assert.doesNotMatch(html, /<script|javascript:/i);
  assert.match(html, /<a href="https:\/\/example.com" rel="noopener noreferrer">ok<\/a>/);
});

test('mermaid blocks are prepared for rendering, other code is escaped', () => {
  const html = renderPreview('```mermaid\npie title T\n  "a" : 1\n```\n\n```\n<b>x</b>\n```\n');
  assert.match(html, /<pre class="mermaid">pie title T/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
});
