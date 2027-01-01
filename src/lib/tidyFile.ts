import { useEffect, useMemo, useState } from 'react';
import { get } from 'firebase/database';
import { collection, doc, getDoc, getDocFromServer, getDocs, limit, query, runTransaction, waitForPendingWrites } from 'firebase/firestore';
import * as Y from 'yjs';
import { firstLayout, savedPageDefault } from '../collab/documentLayout';
import { collabRef, unb64, wasDenied } from '../collab/provider';
import { draftsOf } from '../collab/refused';
import { namedBySamples, samplesLeft } from '../minigames/samples';
import { untouchedStart } from './blankTask';
import { auth, db } from './firebase';
import { forgetNames } from './fileNames';
import { untitled, type DocKind, type SharedDoc } from './sharedDocs';

// Whether a file has nothing in it. Two places ask: leaving a file made a moment ago, which then goes (tidyFile), and Home,
// which doesn't offer an empty file to carry on with (useWithSomething).

/** Where each kind keeps what is in it, beside the file itself. */
const PARTS: Partial<Record<DocKind, string[]>> = { lesson: ['tasks', 'taskNotes', 'private'], flash: ['cards', 'study'], pd: ['sources'] };
const KINDS: DocKind[] = ['doc', 'lesson', 'survey', 'flash', 'minigame', 'write', 'talk', 'say', 'map', 'chart', 'pd'];

/** What the file itself says: it has the name it was made with, nobody else has it, and no words or settings are on it. */
export function looksEmpty(d: SharedDoc): boolean {
  const samples = !!d.mini && namedBySamples(d.mini, d.title) && samplesLeft(d.mini) === d.mini.items.length;
  return KINDS.includes(d.kind) && (samples || d.title.replace(/ \(\d+\)$/, '') === untitled(d.kind))
    && !d.folder && !d.link && !d.start && !d.tool && !d.survey && !d.dash && !d.flash?.brief?.n
    && ![d.members, d.classes, d.used].some((x) => Object.keys(x ?? {}).length)
    && (samples || !d.mini?.items.some((i) => i.w.trim() || i.c.trim()));
}
/** Nothing is written in a shared text. `as`: how it looked when it was made, and nothing was ever changed or taken out of it. */
function blankText(v: Record<string, unknown> | null, as?: object | null): boolean {
  if (!v) return true;
  // Comments, versions and anybody who has it open now are there too.
  if (Object.entries(v).some(([k, x]) => !['u', 'snap', 'init', 'who'].includes(k) && !(k === 'aw' && !Object.keys(x ?? {}).length)) || Object.keys(v.who ?? {}).length > 1) return false;
  const text = new Y.Doc();
  try {
    for (const s of [(v.snap as { s?: string } | undefined)?.s, ...Object.values((v.u ?? {}) as Record<string, { u?: string }>).map((x) => x.u)]) {
      if (!s) continue;
      const u = unb64(s);
      if (as !== undefined && Y.decodeUpdate(u).ds.clients.size) return false;
      Y.applyUpdate(text, u);
    }
    for (const [name, part] of text.share) {
      if (name === 'layout' || name === 'users') continue; // who has had it open, for its versions
      if ((part as unknown as { _map: Map<string, unknown> })._map.size) return false;
      if (text.getXmlFragment(name).toArray().some((n) => !(n instanceof Y.XmlText ? !n.length : n instanceof Y.XmlElement && n.nodeName === 'paragraph' && n.toArray().every((t) => t instanceof Y.XmlText && !t.length)))) return false;
    }
    const layout = text.getMap('layout').toJSON();
    return as === undefined || !Object.keys(layout).length || same(layout, as);
  } finally { text.destroy(); }
}
/** Nothing is kept with it either: tasks, cards, sources, pictures, sounds, comments or shared words. */
async function nothingInside(d: SharedDoc, as?: object | null): Promise<boolean> {
  const col = (part: string) => collection(db, 'sharedDocs', d.id, part);
  const [words, text, ...parts] = await Promise.all([
    getDoc(doc(col('index'), 'text')), d.kind === 'doc' ? get(collabRef(d.docKey)).then((s) => s.val() as Record<string, unknown> | null) : null,
    ...[...(PARTS[d.kind] ?? []), 'comments', 'media'].map((p) => getDocs(query(col(p), limit(2)))),
  ]);
  return parts.every((p) => p.docs.every((x) => d.kind === 'lesson' && untouchedStart(x.data())) && !p.metadata.fromCache) && !words.metadata.fromCache && !String(words.get('text') ?? '').trim() && blankText(text, as);
}

const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
/** Written by the page itself, whether or not anything is done in the file. */
const asMade = ({ id: _i, createdAt: _c, updatedAt: _u, size: _s, searchAt: _a, flash, ...rest }: Record<string, unknown>) => { const { brief: _b, ...cards } = (flash ?? {}) as Record<string, unknown>; return { ...rest, ...(flash ? { flash: cards } : {}) }; };

/** A file made here and left: it goes if it is exactly as it was made and nothing is in it. It is in no list after that, and
 *  comes back as it was if it is opened again (DocPage), until it is deleted for good with the rest of the recycle bin.
 *  `left`: what it was made with, or nothing once it is open again or something was done in it. In any doubt it stays. */
export async function tidyFile(id: string, left: () => Record<string, unknown> | undefined) {
  const ref = doc(db, 'sharedDocs', id), later = (ms: number) => new Promise<'late'>((f) => window.setTimeout(() => f('late'), ms));
  await later(300); // what the page saves as it closes is on its way
  const uid = auth.currentUser?.uid, mine = (d: Record<string, unknown>) => { const as = left(); return !!as && navigator.onLine && d.owner === uid && uid === auth.currentUser?.uid && same(asMade(d), asMade(as)); };
  const look = async () => {
    if (!left() || !navigator.onLine || (await Promise.race([waitForPendingWrites(db), later(8000)])) === 'late') return;
    const s = await getDocFromServer(ref), d = { ...(s.data() as SharedDoc), id };
    if (!s.exists() || !mine(d) || !looksEmpty(d) || draftsOf(d.docKey, uid!).length) return;
    // Who may open a new document's words is settled a few seconds after it is made.
    for (let n = 0; ; n++) try { if (await nothingInside(d, firstLayout(d.textSize, true, savedPageDefault()))) break; return; } catch (e) { if (!wasDenied(e) || n > 5 || !left()) throw e; await later(3000); }
    await runTransaction(db, async (t) => {
      const now = await t.get(ref);
      if (now.exists() && mine(now.data())) t.update(ref, { deletedAt: Date.now(), tidied: true });
    });
    forgetNames();
  };
  // Open in another tab: it stays.
  if (navigator.locks) await navigator.locks.request(`file ${id}`, { ifAvailable: true }, (free) => (free ? look() : undefined));
  else await look();
}

const known = new Map<string, boolean>();
/** The first `n` of these files with something in them, and whether some are still being looked at. */
export function useWithSomething(files: SharedDoc[], uid: string, n: number): { list: SharedDoc[]; looking: boolean } {
  const [round, setRound] = useState(0);
  const key = (d: SharedDoc) => `${d.id} ${d.updatedAt?.toMillis?.() ?? 0}`;
  const { list, ask } = useMemo(() => {
    const list: SharedDoc[] = [], ask: SharedDoc[] = [];
    for (const d of files) {
      if (list.length + ask.length >= n) break;
      const empty = d.owner === uid && looksEmpty(d) ? known.get(key(d)) : false;
      if (empty === undefined) ask.push(d); else if (!empty) list.push(d);
    }
    return { list, ask };
  }, [files, uid, n, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const asked = ask.map(key).join();
  useEffect(() => {
    let on = true;
    // One that can't be looked into is offered.
    for (const d of ask) void nothingInside(d).catch(() => false).then((empty) => { known.set(key(d), empty); if (on) setRound((r) => r + 1); });
    return () => { on = false; };
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  return { list, looking: ask.length > 0 };
}
