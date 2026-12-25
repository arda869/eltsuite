import * as Y from 'yjs';

// Words somebody suggested that the server didn't save: kept on this device, and offered to copy, until they say they have them.

const place = (key: string, uid: string) => `ll.collabRefused:${key}:${uid}`;
export const refusedWords = (key: string, uid: string) => { try { return localStorage.getItem(place(key, uid)) ?? ''; } catch { return ''; } };
export function keepRefused(key: string, uid: string, words: string) {
  if (!words.trim()) return;
  const was = refusedWords(key, uid);
  try { localStorage.setItem(place(key, uid), was ? `${was}\n\n${words}` : words); } catch { /* the page still has them */ }
}
export const forgetRefused = (key: string, uid: string) => { try { localStorage.removeItem(place(key, uid)); } catch { /* nothing kept */ } };

/** The words an update put in the document that are still there, a line for each paragraph. */
export function wordsIn(doc: Y.Doc, update: Uint8Array): string {
  const from = new Map<number, [number, number][]>();
  for (const s of Y.decodeUpdate(update).structs) if (s instanceof Y.Item) from.set(s.id.client, [...(from.get(s.id.client) ?? []), [s.id.clock, s.id.clock + s.length]]);
  const lines: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const walk = (type: Y.AbstractType<any>) => {
    let line = '';
    for (let i = type._start; i; i = i.right) {
      if (i.deleted) continue;
      if (i.content instanceof Y.ContentType) walk(i.content.type);
      else if (i.content instanceof Y.ContentString) {
        const { client, clock } = i.id, text = i.content.str;
        for (const [a, b] of from.get(client) ?? []) line += text.slice(Math.max(0, a - clock), Math.max(0, b - clock));
      }
    }
    if (line) lines.push(line);
  };
  for (const [name, type] of doc.share) if (name === 'default' || name.startsWith('tab-')) walk(type);
  return lines.join('\n');
}
