import { ASSET } from './package';

// Pictures and recordings stand in the file on their own; each is put back where the lesson uses it as its task
// opens, so a long file opens as fast as a short one. A recording becomes a file of the browser's own, so it can
// start anywhere in it at once.
const files = new Map<string, string>();
export function fileAt(name: string): string {
  if (!files.has(name)) {
    const url = document.getElementById(name)?.textContent ?? '', [, type, text] = /^data:((?:audio|video)\/[^;,]+)[^,]*;base64,(.*)$/s.exec(url) ?? [];
    if (!type) files.set(name, url);
    else {
      const raw = atob(text), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      files.set(name, URL.createObjectURL(new Blob([bytes], { type })));
    }
  }
  return files.get(name)!;
}
export const withFiles = (v: unknown): unknown =>
  typeof v === 'string' ? (v.startsWith(ASSET) ? fileAt(v) : v) : Array.isArray(v) ? v.map(withFiles) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withFiles(x)])) : v;
