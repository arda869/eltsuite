import { get, limitToLast, query, ref } from 'firebase/database';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, rtdb } from '../lib/firebase';
import { collabRef } from '../collab/provider';
import { kvGet, kvSet } from '../search/kv';
import { pageKey } from './data';
import { readPage, wordsOf } from './read';

// The words on the notebook's pages, for finding them in the notebook and from Search (Ctrl+K). They are kept in
// this browser, and a page is read again only when something on it has changed: its last change says so.
export type PageWords = { notes: string; pictures: string };
type Cached = PageWords & { v: string };

/** Someone who hasn't opened this notebook yet is let in to it first, the way opening it does. */
export async function letIn(classId: string, uid: string) {
  const had = await get(ref(rtdb, `notebookAccess/${classId}/who/${uid}`)).then((s) => !!s.val(), () => false);
  if (!had) await httpsCallable<{ classId: string }, unknown>(getFunctions(app, 'us-central1'), 'openClassNotebook')({ classId }).catch(() => {});
}
async function version(classId: string, pid: string) {
  const key = pageKey(classId, pid);
  const [last, folded] = await Promise.all([get(query(collabRef(key, 'u'), limitToLast(1))), get(collabRef(key, 'snap/at'))]);
  return `${Object.keys((last.val() as object | null) ?? {})[0] ?? ''}:${String(folded.val() ?? '')}`;
}
export async function pageWords(classId: string, pid: string): Promise<PageWords> {
  const key = `n:${classId}:${pid}`, [v, was] = await Promise.all([version(classId, pid), kvGet<Cached>(key)]);
  if (was?.v === v) return was;
  const { items, notes } = await readPage(classId, pid);
  const down = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const now: Cached = {
    v, notes: down.map((i) => (i.k === 'note' ? wordsOf(notes[i.id]) : '')).filter(Boolean).join('\n').slice(0, 60_000),
    pictures: down.map((i) => (i.k === 'pic' ? i.alt ?? '' : i.k === 'file' ? i.name : '')).filter(Boolean).join('\n').slice(0, 4000),
  };
  void kvSet(key, now);
  return now;
}

/** A letter as it is compared: small, and without its accent. One for one, so places in the text stay the same. */
export const fold = (s: string) => [...s].map((c) => { const f = c.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"'); return f.length === c.length ? f : c.length === 1 ? f[0] ?? ' ' : c; }).join('');
export function placesOf(text: string, q: string) {
  const t = fold(text), out: number[] = [];
  for (let i = t.indexOf(q); q && i >= 0; i = t.indexOf(q, i + q.length)) out.push(i);
  return out;
}
