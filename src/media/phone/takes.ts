import { archiveAdd, archiveGet, archiveUpdate, replaceSound, resourceFolderForClass, saveSound, usesOf, type ScriptLine } from '../../lib/archive';
import { doc, getDoc } from 'firebase/firestore';
import { encodeMp3, savedQ } from '../../lib/audioEncode';
import { db } from '../../lib/firebase';
import type { Clip, Project, Track } from '../../lib/mix';
import { recordingScript } from '../../lib/recordingScript';
import { decodeSound, peakIndex, toMono } from '../../lib/sound';
import { voiceSpans } from '../../lib/listening';
import type { Mixer } from '../../lib/soundJobs';
import { transcribeRecording } from '../../lib/speech';
import { newId } from '../../lib/tasks';
import { transcriptTimeline } from '../../lib/transcriptTimeline';
import { drafts, type KeptTake } from '../draftStore';
import { heardOf } from '../heardOf';
import { saveTracks, type TrackRef } from '../trackStore';
import { loudOf } from '../wave';
import { Stuck } from '../keeper';

// A voice recorded on a phone. While it is being recorded it is written to this browser every few seconds, and it stays
// there until it is in My Files. So a call, a flat battery or a closed page loses the last few seconds at most.

export const WHERE = 'phone';
/** A take was left in this browser: the page that recorded it has gone. */
export const LEFT = 'll:phone-take';
export const today = () => `Recording, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
// One tab at a time has a take: the one recording it, or the one putting it in My Files.
const lock = (id: string) => 'elt-phone-take|' + id;
export function holdTake(id: string): () => void {
  let free = () => {}, gone = false;
  if (navigator.locks) void navigator.locks.request(lock(id), () => (gone ? undefined : new Promise<void>((ok) => { free = ok; }))).catch(() => {});
  return () => { gone = true; free(); };
}
/** When no other page has it any more. */
export const whenFree = (id: string, go: () => Promise<void>): Promise<void> => (navigator.locks ? navigator.locks.request(lock(id), go) : go());

export type Made = { blob: Blob; samples: Float32Array; rate: number; duration: number };
/** The take as every recording is kept: one channel, MP3, at the teacher's quality. */
export async function makeSound(take: Blob): Promise<Made> {
  const buffer = await decodeSound(take), samples = toMono(buffer), rate = buffer.sampleRate;
  if (samples.length < rate / 10) throw Error('empty');
  return { blob: await encodeMp3(samples, rate, savedQ()), samples, rate, duration: +(samples.length / rate).toFixed(2) };
}

export type Kept = { mediaId: string; archiveId: string; name: string };
const tooFull = async (uid: string) => !!(await getDoc(doc(db, 'accounts', uid)).then((a) => a.data()?.over, () => false));
async function sent<T>(uid: string, go: () => Promise<T>): Promise<T> {
  if (navigator.onLine === false) throw new Stuck('offline');
  try { return await go(); } catch (e) {
    if (e instanceof Stuck) throw e;
    if ((e as { code?: string })?.code === 'permission-denied' && (await tooFull(uid))) throw new Stuck('full');
    if (!navigator.onLine) throw new Stuck('offline');
    throw e;
  }
}
/** Into My Files, then out of this browser. */
export const keepSound = (uid: string, take: Pick<KeptTake, 'uid' | 'where' | 'id'>, made: Made, name: string): Promise<Kept> => sent(uid, async () => {
  const classId = 'user:' + uid;
  const { mediaId, bytes } = await saveSound(classId, made.blob, { title: name, duration: made.duration });
  const archiveId = await archiveAdd(uid, { kind: 'audio', name, folder: await resourceFolderForClass(uid, classId, ''), tags: [], size: Math.round((bytes * 4) / 3), home: { classId, mediaId }, script: [], duration: made.duration, kept: true });
  await drafts.dropTake(take).catch(() => {});
  return { mediaId, archiveId, name: (await archiveGet(uid, archiveId).catch(() => null))?.name ?? name };
});
export const nameSound = (uid: string, archiveId: string, name: string) => sent(uid, async () => {
  const row = await archiveGet(uid, archiveId);
  if (!row || row.deletedAt) throw new Stuck('gone');
  if (row.name !== name) await archiveUpdate(uid, row, { name });
});

// The take as the Recording editor has it: one voice, one clip.
const asProject = (made: Made): Project => {
  const track: Track = { id: newId(), name: 'Speaker 1', kind: 'voice', clips: [{ id: newId(), src: 'main', a: 0, b: made.duration, at: 0, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }], gain: 1, mute: false, solo: false, noise: 0, echo: 0 };
  return { tracks: [track], lines: [], gain: 1, loud: false };
};
/** What was said, written down as the Recording editor does it: a name for each speaker. */
export async function writeProject(made: Made): Promise<Project> {
  const p = asProject(made);
  return transcriptTimeline(p, p.tracks[0].clips[0].id, await transcribeRecording(made.samples, made.rate), newId);
}
export const writeScript = async (made: Made): Promise<ScriptLine[]> => recordingScript(await writeProject(made));

/** The recording as it is now on a phone: its project, its sounds as they were recorded, and what learners would hear. Each
 *  change makes a new one, so Undo is the one before. */
export type Shape = { p: Project; raw: Record<string, Float32Array>; names: Record<string, string>; heard: { project: Project; sources: Record<string, Float32Array> }; mix: Float32Array; blob: Blob; duration: number };
export const firstShape = (made: Made, p = asProject(made)): Shape => ({ p, raw: { main: made.samples }, names: { main: 'Recording' }, heard: { project: p, sources: { main: made.samples } }, mix: made.samples, blob: made.blob, duration: made.duration });
export async function reshape(from: Shape, p: Project, rate: number, mixer: Mixer, more: { id: string; samples: Float32Array; name: string } | null = null): Promise<Shape> {
  const raw = more ? { ...from.raw, [more.id]: more.samples } : from.raw, heard = await heardOf(p, { ...raw }, raw, rate, mixer), mix = await mixer.once(heard.project, heard.sources);
  return { p, raw, names: more ? { ...from.names, [more.id]: more.name } : from.names, heard, mix, blob: await encodeMp3(mix, rate, savedQ()), duration: +(mix.length / rate).toFixed(2) };
}
const loud = new WeakMap<Float32Array, { y: Float32Array; step: number }>();
/** Where a clip has a voice in it. */
export const voiceIn = (s: Shape, rate: number) => (c: Clip) => {
  const x = s.raw[c.src];
  if (!x) return [];
  let l = loud.get(x);
  if (!l) { const idx = peakIndex(x); loud.set(x, (l = { y: loudOf(idx), step: idx.block / rate })); }
  return voiceSpans(c, l.y, l.step);
};
/** The recording as it is now, in place of the one in My Files, with its tracks. 'used': a lesson plays it, so it stays. */
export const putShape = (uid: string, archiveId: string, s: Shape, rate: number, saved: Map<string, TrackRef>) => sent(uid, async () => {
  const row = await archiveGet(uid, archiveId);
  if (!row || row.deletedAt) throw new Stuck('gone');
  if ((await usesOf(uid, row)).length) throw new Stuck('used');
  const project = await saveTracks('user:' + uid, s.p, s.raw, s.names, rate, saved);
  await replaceSound(uid, row, s.blob, { script: recordingScript(s.p), duration: s.duration, project }, undefined, { tracks: [...saved.values()].map((t) => ({ classId: t.classId, mediaId: t.mediaId })) });
});
