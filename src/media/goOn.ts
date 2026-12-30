import { collection, getDocs, query, where } from 'firebase/firestore';
import { archiveAdd, archiveGet, loadManifest, replaceSound, resourceFolderForClass, saveSound, usesOf } from '../lib/archive';
import { encodeMp3 } from '../lib/audioEncode';
import { db } from '../lib/firebase';
import { savedPoints } from '../lib/listening';
import { dayName, firstWords } from '../lib/recordingName';
import { recordingScript } from '../lib/recordingScript';
import { wayOf } from '../lib/remake';
import { openMixer } from '../lib/soundJobs';
import { showToast } from '../components/Window';
import { goesOn } from './away';
import { drafts, holdDraft, onlyFree, type Draft } from './draftStore';
import { heardOf } from './heardOf';
import { Stuck, type Why } from './keeper';
import { saveTracks, type TrackRef } from './trackStore';
import { NOT_KEPT } from './unsavedWork';

// The browser was closed while a closed recording was still on its way to My Files. It goes on here, without an editor.
// It never makes a second one, and never goes over anything newer: then the draft stays, and opening the recording offers it.

const rowOf = async (uid: string, mediaId: string) => { const found = await getDocs(query(collection(db, 'users', uid, 'archive'), where('home.mediaId', '==', mediaId))); return found.docs[0] ? archiveGet(uid, found.docs[0].id) : null; };

// Without a file of its own it is a new one, whatever it was made from; one whose file was made just before the browser closed is that file.
const nameOf = (d: Draft) => { const t = d.title.trim(); return t && t !== 'Recording' ? t : firstWords(d.project.lines) || dayName(d.at); };
const idOf = (d: Draft) => (d.away?.file ? d.rec : d.id);

async function put(d: Draft): Promise<void> {
  const { uid } = d, to = d.away!, { classId } = to;
  if (navigator.onLine === false) throw new Stuck('offline');
  const id = idOf(d);
  const row = to.file ? await archiveGet(uid, to.file.archiveId) : await rowOf(uid, id), there = await loadManifest(classId, id);
  if (to.file && (!row || row.deletedAt || row.purgeRequestedAt)) throw new Stuck('gone');
  if (row && (there?.v ?? 0) !== (to.file?.v ?? 0)) throw new Stuck('changed');
  if (row && to.file && !to.tracks && (await usesOf(uid, row)).length) throw new Stuck('used');
  const kept = await drafts.open(d);
  if (!kept) throw new Stuck('gone');
  const { sources, names } = kept, p = d.project, rate = d.rate;
  if (p.tracks.some((t) => t.clips.some((c) => c.src === 'silence'))) sources.silence = new Float32Array(Math.round(rate * 120));
  const { silence: _, ...raw } = sources;
  const saved = new Map<string, TrackRef>(d.refs.map((r) => [r.id, r]));
  let blob: Blob | null = null, duration = row?.duration ?? 0;
  if (!row || !to.tracks) {
    const mixer = openMixer(rate);
    try {
      const heard = await heardOf(p, { ...sources }, raw, rate, mixer), out = await mixer.once(heard.project, heard.sources);
      duration = +(out.length / rate).toFixed(2);
      blob = await encodeMp3(out, rate, to.quality);
    } finally { mixer.close(); }
  }
  const project = await saveTracks(classId, p, raw, names, rate, saved);
  const meta = { script: recordingScript(p), duration, pauses: savedPoints(p), way: wayOf(p, to.way), project }, tracks = [...saved.values()].map((t) => ({ classId: t.classId, mediaId: t.mediaId }));
  if (row) return void (await replaceSound(uid, row, blob, { title: d.title.trim() || row.name, ...meta }, undefined, { expect: there?.v ?? 0, v: Math.max(Date.now(), (there?.v ?? 0) + 1), tracks }));
  const name = nameOf(d), { mediaId, bytes } = await saveSound(classId, blob!, { title: name, ...meta, id });
  await archiveAdd(uid, { kind: 'audio', name, folder: await resourceFolderForClass(uid, classId, to.folder), tags: [], size: Math.round((bytes * 4) / 3), home: { classId, mediaId }, script: meta.script, duration, way: meta.way, kept: true, tracks });
}

const now = new Set<string>();
export async function goOnKeeping(uid: string) {
  for (const d of await onlyFree(await drafts.away(uid))) {
    if (now.has(d.id)) continue;
    now.add(d.id);
    const free = holdDraft(d);
    let why: Why = 'failed';
    void goesOn({
      name: nameOf(d), mediaId: () => idOf(d), why: () => (why === 'used' ? 'Lessons use this recording now. Open the recording to see what you changed.' : NOT_KEPT[why]),
      run: () => put(d).then(() => true, (e) => { console.warn(e); why = e instanceof Stuck ? e.why : navigator.onLine ? 'failed' : 'offline'; if (why === 'used' || why === 'changed' || why === 'gone') void drafts.stay(d).finally(free); return false; }),
      done: async () => { await drafts.remove(d); free(); now.delete(d.id); showToast(`“${nameOf(d)}” is in My Files.`); },
    });
  }
}
