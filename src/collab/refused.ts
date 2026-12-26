import * as Y from 'yjs';

// Words that didn't reach a document: kept on this device, and offered to copy, until the person says they have them.
// Two kinds: `collabRefused`, words that will never be sent, and `collabDraft` (provider.ts), changes that still wait.

const place = (key: string, uid: string) => `ll.collabRefused:${key}:${uid}`;
export const draftPlace = (key: string, uid: string) => `ll.collabDraft:${key}:${uid}`;
const CHANGED = 'll:collab-kept';
export const keptChanged = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED)); };
/** Told when what is kept on this device changes, in this tab or another. */
export function watchKept(f: () => void) {
  window.addEventListener(CHANGED, f);
  window.addEventListener('storage', f);
  return () => { window.removeEventListener(CHANGED, f); window.removeEventListener('storage', f); };
}

export const refusedWords = (key: string, uid: string) => { try { return localStorage.getItem(place(key, uid)) ?? ''; } catch { return ''; } };
export function keepRefused(key: string, uid: string, words: string) {
  if (!words.trim()) return;
  const was = refusedWords(key, uid);
  try { localStorage.setItem(place(key, uid), was ? `${was}\n\n${words}` : words); } catch { /* the page still has them */ }
  keptChanged();
}
export const forgetRefused = (key: string, uid: string) => { try { localStorage.removeItem(place(key, uid)); } catch { /* nothing kept */ } keptChanged(); };

/** The changes to a document that wait on this device, from every tab this person wrote in. */
export function draftsOf(key: string, uid: string): { at: string; text: string }[] {
  const base = draftPlace(key, uid);
  try { return Object.keys(localStorage).filter((k) => k === base || k.startsWith(base + ':')).map((at) => ({ at, text: localStorage.getItem(at) ?? '' })).filter((x) => x.text); } catch { return []; }
}
/** The person has these: only the copies they were shown go, not one written since. */
export function forgetDrafts(shown: { at: string; text: string }[]) {
  try { for (const d of shown) if (localStorage.getItem(d.at) === d.text) localStorage.removeItem(d.at); } catch { /* nothing kept */ }
  keptChanged();
}

// Which file a document is, for a page that can't read the file any more to find what it kept.
const filePlace = (file: string, uid: string) => `ll.collabFile:${file}:${uid}`;
export const keyOfFile = (file: string, uid: string) => { try { return localStorage.getItem(filePlace(file, uid)) ?? ''; } catch { return ''; } };
/** Remembered while somebody may write in it, and afterwards only while something is kept. */
export function rememberFile(file: string, uid: string, key: string) {
  const at = filePlace(file, uid);
  const done = () => { try { if (!draftsOf(key, uid).length && !refusedWords(key, uid)) localStorage.removeItem(at); } catch { /* nothing kept */ } };
  try { localStorage.setItem(at, key); } catch { /* only this page knows it then */ }
  window.addEventListener('pagehide', done);
  return () => { window.removeEventListener('pagehide', done); done(); };
}

/** The words an update put in the document that are still there, a line for each paragraph. */
export function wordsIn(doc: Y.Doc, update: Uint8Array): string {
  const from = new Map<number, [number, number][]>();
  for (const s of Y.decodeUpdate(update).structs) if (s instanceof Y.Item) from.set(s.id.client, [...(from.get(s.id.client) ?? []), [s.id.clock, s.id.clock + s.length]]);
  const lines: string[] = [];
  eachLine(doc, (bits) => {
    const line = bits.map(({ id: { client, clock }, text }) => (from.get(client) ?? []).map(([a, b]) => text.slice(Math.max(0, a - clock), Math.max(0, b - clock))).join('')).join('');
    if (line) lines.push(line);
  });
  return lines.join('\n');
}
function eachLine(doc: Y.Doc, take: (bits: { id: Y.ID; text: string }[]) => void) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const walk = (type: Y.AbstractType<any>) => {
    const bits: { id: Y.ID; text: string }[] = [];
    for (let i = type._start; i; i = i.right) {
      if (i.deleted) continue;
      if (i.content instanceof Y.ContentType) walk(i.content.type);
      else if (i.content instanceof Y.ContentString) bits.push({ id: i.id, text: i.content.str });
    }
    if (bits.length) take(bits);
  };
  for (const [name, type] of doc.share) if (name === 'default' || name.startsWith('tab-') || name.startsWith('hf-')) walk(type);
}
/** Those of the words that are nowhere in the document. */
export function notIn(doc: Y.Doc, words: string): string {
  const there: string[] = [];
  eachLine(doc, (bits) => there.push(bits.map((b) => b.text).join('')));
  const all = there.join('\n');
  return words.split('\n').filter((line) => !line.split(/\s+/).every((w) => all.includes(w))).join('\n');
}

/**
 * The words in a change on its own, without the document it was made in (which may not be theirs to read any more): each
 * piece beside the one it was written after, and a line for each place they wrote in.
 */
export function wordsLeft(update: Uint8Array): string {
  type Bit = { text: string; prev: Bit | null; next: Bit | null };
  const { structs, ds } = Y.decodeUpdate(update), at = new Map<string, Bit>(), heads: Bit[] = [];
  const gone = (client: number, clock: number) => !!ds.clients.get(client)?.some((d) => clock >= d.clock && clock < d.clock + d.len);
  const bitAt = (id: Y.ID | null) => (id ? at.get(`${id.client}:${id.clock}`) : undefined);
  // Each page's pieces in the order they were written, and a page's after the ones it wrote on from.
  const pages = new Map<number, Y.Item[]>();
  for (const s of structs) if (s instanceof Y.Item) { const list = pages.get(s.id.client); if (list) list.push(s); else pages.set(s.id.client, [s]); }
  const ready = (id: unknown) => !(id instanceof Y.ID) || !!bitAt(id) || !pages.get(id.client)?.some((s) => id.clock >= s.id.clock && id.clock < s.id.clock + s.length);
  const put = (s: Y.Item) => {
    const words = s.content instanceof Y.ContentString ? s.content.str : '';
    let last = bitAt(s.origin) ?? null;
    const before = last ? null : bitAt(s.rightOrigin) ?? null;
    if (before) last = before.prev;
    const next = last ? last.next : before;
    for (let i = 0; i < s.length; i++) {
      const bit: Bit = { text: gone(s.id.client, s.id.clock + i) ? '' : words[i] ?? '', prev: last, next };
      if (last) last.next = bit; else heads.push(bit);
      if (next) next.prev = bit;
      at.set(`${s.id.client}:${s.id.clock + i}`, bit);
      last = bit;
    }
  };
  for (const list of pages.values()) list.sort((a, b) => a.id.clock - b.id.clock);
  for (let on = true; on;) {
    on = false;
    for (const list of pages.values()) {
      let i = 0;
      while (i < list.length && [list[i].origin, list[i].rightOrigin, list[i].parent].every(ready)) put(list[i++]);
      if (i) { list.splice(0, i); on = true; }
    }
  }
  const lines: string[] = [];
  for (const head of heads) if (!head.prev) { let line = ''; for (let b: Bit | null = head; b; b = b.next) line += b.text; if (line.trim()) lines.push(line); }
  return lines.join('\n');
}
/** Whether a change does anything to the document itself: a page also notes who is writing, as it opens. */
export function changesText(update: Uint8Array): boolean {
  const { structs, ds } = Y.decodeUpdate(update);
  return ds.clients.size > 0 || structs.some((s) => s instanceof Y.Item && (s.content instanceof Y.ContentString || s.content instanceof Y.ContentFormat || s.content instanceof Y.ContentEmbed
    || (s.content instanceof Y.ContentType && (s.content.type instanceof Y.XmlElement || s.content.type instanceof Y.XmlText)) || (typeof s.parent === 'string' && s.parent !== 'users')));
}
/** Whether everything in a change is in the document already: it was saved after all. */
export function isIn(doc: Y.Doc, update: Uint8Array): boolean {
  const copy = new Y.Doc();
  try {
    Y.applyUpdate(copy, Y.encodeStateAsUpdate(doc));
    const was = Y.snapshot(copy);
    Y.applyUpdate(copy, update);
    return !copy.store.pendingStructs && !copy.store.pendingDs && Y.equalSnapshots(was, Y.snapshot(copy));
  } finally { copy.destroy(); }
}
