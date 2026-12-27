// The separate tracks of a recording that is deleted for good: each voice, effect and backing it was mixed from
// (the project beside its sound, src/media/trackStore.ts), and the two parts of a song's copy in a class. They are
// sounds of their own that no list shows, so nothing else would ever delete them.
//
// This deletes for good, so it goes slowly and keeps a track whenever anything may still use it:
//  1. noteTracks, while the recording is deleted: writes down its tracks (trackBin, server only). Only tracks noted
//     here are ever looked at: there is no sweep of what is already kept.
//  2. purgeTracks, straight after: a track that nothing uses is marked (purgingAt). One that is used is forgotten.
//  3. purgeTracks, a later run (WAIT_MS on): looks everywhere again, and only then deletes. A save that uses a marked
//     track sends its sound again (saveTracks in trackStore.ts), and a use found now takes the mark off.
import { createHash } from 'node:crypto';
import { id, teachesIn } from '../functions/media/places.js';

export const WAIT_MS = 10 * 60_000;
const BIN = 'trackBin';
const spaceRef = (db, space) => (space.startsWith('user:') ? db.collection('users').doc(space.slice(5)) : db.collection('classes').doc(space));
const mediaOf = (db, space) => spaceRef(db, space).collection('media');
const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** Only the teacher's own files and the classes they teach: they write the lists of places themselves. */
export const mayDelete = async (db, space, uid) =>
  space.startsWith('user:') ? space === `user:${uid}` : id(space) && teachesIn((await db.collection('classes').doc(space).get()).data(), uid);

/** Before a recording's sound goes from one of its places: its tracks are written down. */
export async function noteTracks(db, uid, space, mediaId, manifest, row, now) {
  const found = new Map();
  const add = (at, media, stem) => { if (typeof at === 'string' && id(media) && id(at.replace(/^user:/, ''))) found.set(`${at}/${media}`, { space: at, media, stem }); };
  const ofProject = (text) => { const list = typeof text === 'string' && parsed(text)?.sources; if (Array.isArray(list)) for (const s of list) add(s?.classId, s?.mediaId, false); };
  ofProject(manifest?.project);
  for (const k of ['vocals', 'instrumental']) if (manifest?.stems?.[k]) add(space, manifest.stems[k], true);
  // Takes that an edit left behind are only listed with the file (keepTracks in src/lib/archive.ts).
  if (Array.isArray(row?.tracks)) for (const t of row.tracks) add(t?.classId, t?.mediaId, false);
  // A listening made with a lesson keeps its tracks in a record of its own. It goes with the sound it was made for.
  const own = space.startsWith('user:') ? null : spaceRef(db, space).collection('mediaScripts').doc(`${mediaId}_tracks`);
  if (own) ofProject((await own.get()).data()?.project);
  for (const t of found.values()) {
    if (!(await mayDelete(db, t.space, uid))) continue;
    await db.collection(BIN).doc(createHash('sha256').update(`${t.space}/${t.media}`).digest('hex').slice(0, 40)).set({ ...t, uid, at: now });
  }
  if (own) await own.delete();
}

/** Which of these sounds anything at all still names. A text that names one inside something longer counts too. */
async function usedNow(db, tracks) {
  const used = new Set(), left = () => tracks.filter((t) => !used.has(t));
  const look = (value) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
    for (const t of left()) if (text.includes(t.media)) used.add(t);
  };
  const each = async (query, fn) => { for (const d of (await query.get()).docs) fn(d); };
  // Every sound there is that has tracks, wherever it is kept: My Files, classes, files, shared copies, chats.
  await each(db.collectionGroup('media').where('project', '>', '').select('project'), (d) => look(d.get('project')));
  await each(db.collectionGroup('media').orderBy('stems').select('stems'), (d) => look(d.get('stems')));
  await each(db.collectionGroup('mediaScripts').where('project', '>', '').select('project'), (d) => look(d.get('project')));
  // Every file, in the recycle bin too: a song's parts have files of their own.
  await each(db.collectionGroup('archive').select('home', 'copies'), (d) => look(d.data()));
  await each(db.collectionGroup('videoProjects'), (d) => look(d.data()));
  // No screen puts a track in a lesson by itself. It is looked for all the same before
  // it is deleted, where one could be played from.
  const whole = async (ref) => { look((await ref.get()).data()); for (const c of await ref.listCollections()) for (const d of await c.listDocuments()) await whole(d); };
  for (const space of new Set(left().filter((t) => t.markedAt).map((t) => t.space))) {
    if (space.startsWith('user:')) {
      for (const f of (await db.collection('sharedDocs').where('owner', '==', space.slice(5)).get()).docs) {
        look(f.data());
        for (const c of ['tasks', 'cards']) for (const d of await f.ref.collection(c).listDocuments()) await whole(d);
      }
    } else for (const item of await spaceRef(db, space).collection('items').listDocuments()) await whole(item);
  }
  return used;
}

/** Looks at the tracks written down. Gives how many were deleted. */
export async function purgeTracks(db, now = Date.now()) {
  const rows = (await db.collection(BIN).get()).docs;
  // The ones marked on an earlier run can go now; the new ones are only marked. The rest wait.
  const due = rows.map((d) => ({ ...d.data(), ref: d.ref })).filter((t) => !t.markedAt || t.markedAt <= now - WAIT_MS);
  if (!due.length) return 0;
  const used = await usedNow(db, due);
  let removed = 0;
  const failures = [];
  for (const t of due) try {
    const col = mediaOf(db, t.space), head = col.doc(t.media);
    // Checked again inside the write: still there, still a track, still marked by us, and still theirs to delete.
    const next = await db.runTransaction(async (tx) => {
      const s = await tx.get(head), m = s.data();
      const track = m?.kind === 'audio' && (t.stem || String(m.title ?? '').endsWith(' (track)'));
      if (!s.exists || !track || used.has(t) || !(await mayDelete(db, t.space, t.uid)) || (t.markedAt && m.purgingAt !== t.markedAt)) {
        if (t.markedAt && m?.purgingAt === t.markedAt) { const { purgingAt: _, ...rest } = m; tx.set(head, rest); }
        tx.delete(t.ref);
        return null;
      }
      if (t.markedAt) return m;
      tx.update(head, { purgingAt: now });
      tx.update(t.ref, { markedAt: now });
      return null;
    });
    if (!next) continue;
    // Its pieces first, then its record, then the note: a run that stops half-way is finished by the next one.
    const parts = Number(next.parts) || 0, first = Number(next.first) || 0;
    for (let k = 0; k < parts; k++) await col.doc(`${t.media}_p${first + k}`).delete();
    if (!t.space.startsWith('user:')) await spaceRef(db, t.space).collection('mediaScripts').doc(t.media).delete();
    await head.delete();
    await t.ref.delete();
    removed++;
  } catch (e) {
    console.error(`A track wasn't deleted: ${t.space}/${t.media}: ${e.message}`);
    failures.push(e);
  }
  if (failures.length) throw new Error(`${failures.length} tracks left for the next run: ${failures[0].message}`);
  return removed;
}
