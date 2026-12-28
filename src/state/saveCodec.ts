/**
 * saveCodec — turns save text into an unreadable, tamper-evident line and back.
 *
 * This keeps an exported save from doubling as a cheat menu: the content can't
 * be read or edited in a text editor, and any change is rejected. It is NOT
 * security — the game runs in the browser and its source is public, so someone
 * determined can still forge a file (or edit localStorage directly).
 */

const PREFIX = 'VAMSUR1';
const SALT = 'crypt-of-the-eternal-night';

/** 53-bit string hash (cyrb53, public domain). */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** XOR with a keystream derived from `key` (its own inverse). */
function scramble(bytes: Uint8Array, key: string): Uint8Array {
  let s = parseInt(hash(SALT + key), 36) >>> 0;
  return bytes.map((byte) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return byte ^ (s >>> 24);
  });
}

export function encodeSave(text: string): string {
  const check = hash(SALT + text);
  const bytes = scramble(new TextEncoder().encode(text), check);
  return `${PREFIX}.${check}.${btoa(String.fromCharCode(...bytes))}`;
}

/** The original text; 'foreign' if it isn't a save file, 'altered' if it was changed. */
export function decodeSave(encoded: string): { text: string } | { error: 'foreign' | 'altered' } {
  const [prefix, check, body, ...rest] = encoded.trim().split('.');
  if (prefix !== PREFIX) return { error: 'foreign' };
  if (!check || !body || rest.length > 0) return { error: 'altered' };
  try {
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(scramble(bytes, check));
    return hash(SALT + text) === check ? { text } : { error: 'altered' };
  } catch {
    return { error: 'altered' }; // not base64
  }
}
