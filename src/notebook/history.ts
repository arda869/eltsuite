import { collection, doc, getDoc, getDocs, query, where, writeBatch } from 'firebase/firestore';
import * as Y from 'yjs';
import { db } from '../lib/firebase';
import { b64, unb64 } from '../collab/provider';

// Earlier versions of a page. The page is kept as it was before the first change in every ten minutes that
// somebody writes on it, by the screen that made the change, so nothing written before a mistake is lost.
// classes/{c}/nbVersions says when and whose; nbVersionData has the page itself, read only when one is opened.
// Only teachers read them. They go for good after 30 days (scripts/file-bin-cleanup.mjs), or with their page.
export const HISTORY_DAYS = 30;
const EVERY = 10 * 60_000, KEEPING = 'notebook-version';
export type PageVersion = { id: string; at: number; who: string };

const through = async (bytes: Uint8Array, how: TransformStream) => new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(how)).arrayBuffer());
/** Who has written since the last version was kept. */
const names = (d: Y.Doc) => d.getMap<string>('since');

async function keep(classId: string, pid: string, uid: string, id: string, at: number, state: Uint8Array, who: string) {
  const s = b64(await through(state, new CompressionStream('gzip')));
  if (s.length > 900_000) throw new Error('page too big for a version');
  const b = writeBatch(db);
  b.set(doc(db, 'classes', classId, 'nbVersions', id), { page: pid, at, by: uid, who: who.slice(0, 200) });
  b.set(doc(db, 'classes', classId, 'nbVersionData', id), { page: pid, at, by: uid, s, size: Math.round(s.length * 0.75) });
  await b.commit();
}
const whoOf = (d: Y.Doc) => { const all = [...new Set(names(d).values())]; return all.length > 4 ? `${all.slice(0, 3).join(', ')} and ${all.length - 3} others` : all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0] ?? ''; };

/** Watches a page this person can write on. `quiet`: changes that aren't writing, such as an empty note opening. */
export function keepVersions(o: { classId: string; pid: string; doc: Y.Doc; me: { uid: string; name: string }; ready: () => boolean; quiet: string; /** Nothing on the page yet, so nothing to keep. */ blank: () => boolean }) {
  const d = o.doc, mark = d.getMap<number>('kept'), first = (o.me.name || 'Someone').split(' ')[0];
  let tried = 0, before: Uint8Array | null = null, empty = false, on = true;
  const due = (n: number) => o.ready() && tried !== n && mark.get('n') !== n;
  const starting = (tr: Y.Transaction) => { before = tr.local && tr.origin !== KEEPING && tr.origin !== o.quiet && due(Math.floor(Date.now() / EVERY)) ? Y.encodeStateAsUpdate(d) : null; empty = !!before && o.blank(); };
  const done = (tr: Y.Transaction) => {
    const was = before;
    before = null;
    if (!tr.local || tr.origin === KEEPING || tr.origin === o.quiet || !tr.changed.size) return;
    const at = Date.now(), n = Math.floor(at / EVERY), who = was ? whoOf(d) : '';
    if (was) tried = n;
    if (was || !names(d).has(o.me.uid)) queueMicrotask(() => { if (on) d.transact(() => { if (was && empty) mark.set('n', n); if (!names(d).has(o.me.uid)) names(d).set(o.me.uid, first); }, KEEPING); });
    // Two people starting together keep it once: the second is refused, as the version has the ten minutes for its name.
    if (was && !empty) void keep(o.classId, o.pid, o.me.uid, `${o.pid}-${n}`, at, was, who).then(() => {
      if (on) d.transact(() => { mark.set('n', n); names(d).forEach((_, uid) => { if (uid !== o.me.uid) names(d).delete(uid); }); }, KEEPING);
    }, () => { /* kept by someone else, or no room: the next ten minutes try again */ });
  };
  d.on('beforeTransaction', starting); d.on('afterTransaction', done);
  return () => { on = false; d.off('beforeTransaction', starting); d.off('afterTransaction', done); };
}

export async function listVersions(classId: string, pid: string): Promise<PageVersion[]> {
  const from = Date.now() - HISTORY_DAYS * 864e5;
  return (await getDocs(query(collection(db, 'classes', classId, 'nbVersions'), where('page', '==', pid)))).docs
    .map((v) => ({ id: v.id, at: Number(v.get('at')) || 0, who: String(v.get('who') ?? '') })).filter((v) => v.at > from).sort((a, b) => b.at - a.at);
}
export async function readVersion(classId: string, id: string): Promise<Uint8Array> {
  const s = await getDoc(doc(db, 'classes', classId, 'nbVersionData', id));
  if (!s.exists()) throw new Error('gone');
  return through(unb64(String(s.get('s'))), new DecompressionStream('gzip'));
}
export async function deleteVersions(classId: string, list: PageVersion[]) {
  for (let i = 0; i < list.length; i += 200) {
    const b = writeBatch(db);
    for (const v of list.slice(i, i + 200)) { b.delete(doc(db, 'classes', classId, 'nbVersionData', v.id)); b.delete(doc(db, 'classes', classId, 'nbVersions', v.id)); }
    await b.commit();
  }
}
/** Keeps the page as it is now, before an earlier version takes its place. */
export const keepNow = (classId: string, pid: string, uid: string, d: Y.Doc) => { const at = Date.now(); return keep(classId, pid, uid, `${pid}-${at}`, at, Y.encodeStateAsUpdate(d), whoOf(d)); };
