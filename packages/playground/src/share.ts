/** Playground state in the URL fragment, so a playground can be shared as a link. */

export interface PlaygroundState {
  markdown: string;
  locale: string;
  today: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** Encodes the state as `#v1.<base64url JSON>`. */
export function encodeState(state: PlaygroundState): string {
  return `#v1.${toBase64Url(new TextEncoder().encode(JSON.stringify(state)))}`;
}

/** Decodes a fragment written by encodeState; null if it is missing or invalid. */
export function decodeState(hash: string): PlaygroundState | null {
  const m = /^#v1\.([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(m[1]!))) as Partial<PlaygroundState>;
    if (typeof data.markdown !== 'string') return null;
    return {
      markdown: data.markdown,
      locale: typeof data.locale === 'string' ? data.locale : '',
      today: typeof data.today === 'string' ? data.today : '',
    };
  } catch {
    return null;
  }
}
