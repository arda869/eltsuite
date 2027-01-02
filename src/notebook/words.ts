import { serverNow } from '../lib/serverTime';
import { collection, getDocs, query as only, where } from 'firebase/firestore';
import { get, limitToLast, query, ref } from 'firebase/database';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db, rtdb } from '../lib/firebase';
import { collabRef } from '../collab/provider';
import { kvGet, kvSet } from '../search/kv';
import { pageKey } from './data';
import { TEACHER, tagged } from './tagBy';
import { newWordsOf, readPage, wordsOf, type NewWord } from './read';

// The words on the notebook's pages, for finding them in the notebook and from Search (Ctrl+K). They are kept in
// this browser, and a page is read again only when something on it has changed: its last change says so.
export type PageWords = { notes: string; pictures: string; words: NewWord[] };
type Cached = PageWords & { v: string };

/** Someone who hasn't opened this notebook yet is let in to it first, the way opening it does. */
export async function letIn(classId: string, uid: string) {
  const had = await get(ref(rtdb, `notebookAccess/${classId}/who/${uid}`)).then((s) => (typeof s.val() === 'number' ? s.val() > serverNow() : !!s.val()), () => false);
  if (!had) await httpsCallable<{ classId: string }, unknown>(getFunctions(app, 'us-central1'), 'openClassNotebook')({ classId }).catch(() => {});
}
async function version(classId: string, pid: string) {
  const key = pageKey(classId, pid);
  const [last, folded] = await Promise.all([get(query(collabRef(key, 'u'), limitToLast(1))), get(collabRef(key, 'snap/at'))]);
  // The number goes up when what is kept from a page changes, so pages kept before are read again.
  return `3:${Object.keys((last.val() as object | null) ?? {})[0] ?? ''}:${String(folded.val() ?? '')}`;
}
export async function pageWords(classId: string, pid: string): Promise<PageWords> {
  const key = `n:${classId}:${pid}`, [v, was] = await Promise.all([version(classId, pid), kvGet<Cached>(key)]);
  if (was?.v === v && was.words) return was; // kept before the new words were
  const { items, notes } = await readPage(classId, pid);
  const down = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const now: Cached = {
    v, notes: down.map((i) => (i.k === 'note' ? wordsOf(notes[i.id]) : '')).filter(Boolean).join('\n').slice(0, 60_000),
    words: down.flatMap((i) => (i.k === 'note' ? newWordsOf(notes[i.id]) : [])).slice(0, 500),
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

/** My words on a learner's Home: the lines tagged to practise, by them or by a teacher, on the pages they can open. Never
    a classmate's: the page is everyone's, the words to practise aren't. A line tagged before who did it was kept counts
    when it can only be theirs or a teacher's, or when they have practised it already (`practised`: its key). */
export async function newWords(classId: string, uid: string, practised: (key: string) => boolean = () => false): Promise<NewWord[]> {
  const pages = (await getDocs(only(collection(db, 'classes', classId, 'nbPages'), where('shown', '==', true)))).docs.filter((p) => !p.get('deletedAt'));
  if (!pages.length) return [];
  await letIn(classId, uid);
  const all = new Map<string, NewWord>();
  for (const [i, page] of (await Promise.all(pages.map((p) => pageWords(classId, p.id).then((w) => w.words, () => [])))).entries()) {
    const locked = pages[i].get('locked') === true;
    for (const w of page) {
      const k = wordKey(w.word), had = all.get(k);
      const by = tagged(w.by);
      if (by.length ? !by.includes(uid) && !by.includes(TEACHER) : !locked && !practised(k)) continue;
      if (!had?.meaning) all.set(k, had && !w.meaning ? had : w);
    }
  }
  return [...all.values()];
}
/** The same word keeps its place in practice wherever it is written, and when the page changes. */
export const wordKey = (word: string) => fold(word).trim().replace(/[/\s.]+/g, '_').slice(0, 120);
