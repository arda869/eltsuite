import { archiveAdd, archiveGet, archiveUpdate, ChangedElsewhere, loadManifest, loadTeacherManifest, replaceSound, resourceFolderForClass, saveSound, soundUrl, usesOf, type ArchiveItem, type Manifest, type ScriptLine } from '../../lib/archive';
import { doc, getDoc } from 'firebase/firestore';
import { atRate, encodeMp3, savedQ } from '../../lib/audioEncode';
import { db } from '../../lib/firebase';
import { soundOf, type Clip, type Project, type Track } from '../../lib/mix';
import { recordingScript, timedLines } from '../../lib/recordingScript';
import { decodeSound, peakIndex, toMono } from '../../lib/sound';
import { isSilence, savedPoints, slower, voiceSpans } from '../../lib/listening';
import { wayOf } from '../../lib/remake';
import { stretched, type Mixer } from '../../lib/soundJobs';
import { transcribeRecording } from '../../lib/speech';
import { newId } from '../../lib/tasks';
import { transcriptTimeline } from '../../lib/transcriptTimeline';
import { drafts, type KeptTake } from '../draftStore';
import { heardOf } from '../heardOf';
import { openProject, parseProject, saveTracks, type TrackRef } from '../trackStore';
import { loudOf } from '../wave';
import { Stuck } from '../keeper';

// A voice recorded on a phone. While it is being recorded it is written to this browser every few seconds, and it stays
// there until it is in My Files. So a call, a flat battery or a closed page loses the last few seconds at most.

export const WHERE = 'phone';
/** A take was left in this browser: the page that recorded it has gone. */
export const LEFT = 'll:phone-take';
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
export const nameSound = (uid: string, archiveId: string, name: string, numbered = false) => sent(uid, async () => {
  const row = await archiveGet(uid, archiveId);
  if (!row || row.deletedAt) throw new Stuck('gone');
  return row.name === name ? name : ((await archiveUpdate(uid, row, { name }, numbered)) ?? name);
});

// The take as the Recording editor has it: one voice, one clip.
const newTrack = (name: string): Track => ({ id: newId(), name, kind: 'voice', clips: [], gain: 1, mute: false, solo: false, noise: 0, echo: 0 });
const asProject = (made: { duration: number }): Project => {
  const track: Track = { ...newTrack('Speaker 1'), clips: [{ id: newId(), src: 'main', a: 0, b: made.duration, at: 0, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }] };
  return { tracks: [track], lines: [], gain: 1, loud: false };
};
/** What was said, written down as the Recording editor does it: a name for each speaker. */
export async function writeProject(made: Made): Promise<Project> {
  const p = asProject(made);
  return transcriptTimeline(p, p.tracks[0].clips[0].id, await transcribeRecording(made.samples, made.rate), newId);
}
/** What was read from a script: its own words, each line from when it was started. */
export function readProject(made: Made, lines: { who?: string; text: string }[], starts: number[]): Project {
  const p = asProject(made), clip = p.tracks[0].clips[0], who = [...new Set(lines.map((l) => l.who ?? ''))];
  // Each name has its own track, as when we hear who is speaking.
  const tracks = who.map((w, i) => ({ ...newTrack(w || `Speaker ${i + 1}`), clips: [] as Clip[] })), said = lines.map((l, i) => ({ ...l, track: tracks[who.indexOf(l.who ?? '')], a: starts[i], b: starts[i + 1] ?? made.duration }));
  for (const l of said) { const last = l.track.clips.at(-1); if (last && Math.abs(last.b - l.a) < 0.001) last.b = l.b; else l.track.clips.push({ ...clip, id: newId(), a: l.a, b: l.b, at: l.a }); }
  return { ...p, tracks, lines: said.map((l) => ({ id: newId(), track: l.track.id, text: l.text, a: l.a, b: l.b })) };
}
export const writeScript = async (made: Made): Promise<ScriptLine[]> => recordingScript(await writeProject(made));

/** The recording as it is now on a phone: its project, its sounds as they were recorded, and what learners would hear. Each
 *  change makes a new one, so Undo is the one before. */
export type Shape = { p: Project; raw: Record<string, Float32Array>; names: Record<string, string>; heard: { project: Project; sources: Record<string, Float32Array> }; mix: Float32Array; blob: Blob; duration: number };
export const firstShape = (made: Made, p = asProject(made)): Shape => ({ p, raw: { main: made.samples }, names: { main: 'Recording' }, heard: { project: p, sources: { main: made.samples } }, mix: made.samples, blob: made.blob, duration: made.duration });
export type NewSound = { id: string; samples: Float32Array; name: string };
export async function reshape(from: Shape, p: Project, rate: number, mixer: Mixer, more: NewSound | NewSound[] | null = null): Promise<Shape> {
  // Only the words or the markers: what is heard is the same.
  if (!more && soundOf(p) === soundOf(from.p)) return { ...from, p, heard: { ...from.heard, project: { ...from.heard.project, lines: p.lines, markers: p.markers } } };
  const come = more ? [more].flat() : [], raw = { ...from.raw, ...Object.fromEntries(come.map((s) => [s.id, s.samples])) }, heard = await heardOf(p, { ...raw }, spoken(raw), rate, mixer), mix = await mixer.once(heard.project, heard.sources);
  return { p, raw, names: { ...from.names, ...Object.fromEntries(come.map((s) => [s.id, s.name])) }, heard, mix, blob: await encodeMp3(mix, rate, savedQ()), duration: +(mix.length / rate).toFixed(2) };
}
const spoken = ({ silence: _, ...raw }: Record<string, Float32Array>) => raw; // the silences a teacher added need no cleaning

/** What My Files has of a recording: its tracks, and the version a change is made from. */
export type Home = { rate: number; tracks: Map<string, TrackRef>; v?: number; way?: Manifest['way']; /** Its script names nobody. */ nameless?: boolean };
/** The script of a changed recording. One that named nobody still doesn’t. */
export const scriptOf = (p: Project, nameless?: boolean): ScriptLine[] => recordingScript(p).map(({ who, ...l }) => (who && !nameless ? { ...l, who } : l));
export const namesNobody = (script: ScriptLine[]) => script.length > 0 && !script.some((l) => l.who);
/** A recording in My Files as a project, before any of its sounds is fetched. One without tracks is one voice, as on a computer. */
export function savedProject(m: Manifest, script: ScriptLine[], length: number): Project {
  const saved = parseProject(m.project);
  if (saved) return saved.project;
  const p = asProject({ duration: length }), { lines, tracks } = timedLines(script, p.tracks[0], length, newId, newTrack);
  return { ...p, tracks: [...p.tracks, ...tracks], lines };
}
/** Its sounds, fetched: the recording as it is, ready to change. */
export async function openSaved(classId: string, mediaId: string, m: Manifest, p: Project, script: ScriptLine[], mixer: (rate: number) => Mixer): Promise<{ shape: Shape; home: Home }> {
  const saved = parseProject(m.project), more = { v: m.v ?? 0, way: m.way, nameless: namesNobody(script) };
  const got = await fetch(await soundUrl(classId, mediaId, m));
  if (!got.ok) throw Error('unavailable');
  const blob = await got.blob();
  if (!saved) {
    const buffer = await decodeSound(blob), samples = toMono(buffer), rate = buffer.sampleRate, duration = m.duration || +(samples.length / rate).toFixed(2); // as its record has it, so Undo puts back the same
    // The sound says how long it is; its record may have been rounded.
    const q = { ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => ({ ...c, b: samples.length / rate })) })) };
    return { shape: firstShape({ blob, samples, rate, duration }, q), home: { rate, tracks: new Map(), ...more } };
  }
  const { sources, names, refs, rate } = await openProject(saved);
  if (p.tracks.some((t) => t.clips.some((c) => c.src === 'silence'))) sources.silence = new Float32Array(Math.round(rate * 120));
  const on = mixer(rate), heard = await heardOf(p, { ...sources }, spoken(sources), rate, on), mix = await on.once(heard.project, heard.sources);
  return { shape: { p, raw: sources, names, heard, mix, blob, duration: m.duration ?? +(mix.length / rate).toFixed(2) }, home: { rate, tracks: new Map(refs.map((r) => [r.id, r])), ...more } };
}
const loud = new WeakMap<Float32Array, { y: Float32Array; step: number }>();
/** Where a clip of what is heard (shape.heard) has a voice in it. */
export const voiceIn = (s: Shape, rate: number) => (c: Clip) => {
  const x = s.heard.sources[c.src];
  if (!x) return [];
  let l = loud.get(x);
  if (!l) { const idx = peakIndex(x); loud.set(x, (l = { y: loudOf(idx), step: idx.block / rate })); }
  return voiceSpans(c, l.y, l.step);
};
/** The recording as it is now, in place of the one in My Files, with its tracks. 'used': a lesson plays it, so it stays. */
export const putShape = (uid: string, archiveId: string, s: Shape, home: Home) => sent(uid, async () => {
  const row = await archiveGet(uid, archiveId);
  if (!row || row.deletedAt) throw new Stuck('gone');
  if ((await usesOf(uid, row)).length) throw new Stuck('used');
  const there = (await loadManifest(row.home!.classId, row.home!.mediaId))?.v ?? 0;
  // One that got there although this phone never heard back is this phone’s own.
  if (home.v !== undefined && there !== home.v && there !== tried.get(home)) throw new Stuck('changed');
  const project = await saveTracks('user:' + uid, s.p, s.raw, s.names, home.rate, home.tracks), v = Math.max(Date.now(), there + 1);
  const tracks = [...new Map([...(row.tracks ?? []), ...home.tracks.values()].map((t) => [t.classId + '/' + t.mediaId, { classId: t.classId, mediaId: t.mediaId }])).values()];
  tried.set(home, v);
  try { await replaceSound(uid, row, s.blob, { script: scriptOf(s.p, home.nameless), duration: s.duration, pauses: savedPoints(s.p), way: wayOf(s.p, home.way), project }, undefined, { expect: there, v, tracks }); }
  catch (e) { throw e instanceof ChangedElsewhere ? new Stuck('changed') : e; }
  home.v = v;
});
/** As a recording of its own in My Files, with its own tracks. */
export const keepNew = (uid: string, s: Shape, home: Home, name: string): Promise<Kept> => sent(uid, async () => {
  const classId = 'user:' + uid, refs = new Map<string, TrackRef>(), script = scriptOf(s.p, home.nameless), project = await saveTracks(classId, s.p, s.raw, s.names, home.rate, refs);
  const { mediaId, bytes } = await saveSound(classId, s.blob, { title: name, script, duration: s.duration, pauses: savedPoints(s.p), way: wayOf(s.p, home.way), project });
  const tracks = [...refs.values()].map((t) => ({ classId: t.classId, mediaId: t.mediaId }));
  const archiveId = await archiveAdd(uid, { kind: 'audio', name, folder: await resourceFolderForClass(uid, classId, ''), tags: [], size: Math.round((bytes * 4) / 3), home: { classId, mediaId }, script, duration: s.duration, kept: true, tracks });
  return { mediaId, archiveId, name: (await archiveGet(uid, archiveId).catch(() => null))?.name ?? name };
});
/** Several voices, each on a track of its own from when it began, as a new recording in My Files (Record together). */
export async function keepVoices(uid: string, voices: { name: string; buffer: AudioBuffer; at: number }[], name: string, mixer: Mixer, rate: number): Promise<Kept> {
  const raw: Record<string, Float32Array> = {}, names: Record<string, string> = {}, lines: Project['lines'] = [];
  const tracks = await Promise.all(voices.map(async (v): Promise<Track> => {
    const id = newId(), one = toMono(v.buffer), x = v.buffer.sampleRate === rate ? one : await atRate(one, v.buffer.sampleRate, rate), long = x.length / rate, t = newTrack(v.name);
    raw[id] = x; names[id] = v.name;
    for (const s of await transcribeRecording(x, rate).catch(() => [])) if (s.text.trim() && s.start < long) lines.push({ id: newId(), track: t.id, text: s.text, a: v.at + Math.max(0, s.start), b: v.at + Math.min(long, s.end) });
    return { ...t, clips: [{ id: newId(), src: id, a: 0, b: long, at: v.at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }] };
  }));
  const p: Project = { tracks, lines: lines.sort((a, b) => a.a - b.a), gain: 1, loud: false }, heard = await heardOf(p, { ...raw }, spoken(raw), rate, mixer), mix = await mixer.once(heard.project, heard.sources);
  return keepNew(uid, { p, raw, names, heard, mix, blob: await encodeMp3(mix, rate, savedQ()), duration: +(mix.length / rate).toFixed(2) }, { rate, tracks: new Map() }, name);
}
/** A sound file as a recording in My Files, with its script when there are words in it. */
export async function keepFile(uid: string, file: File): Promise<Kept> {
  const made = await makeSound(file);
  return keepNew(uid, firstShape(made, await writeProject(made).catch(() => undefined)), { rate: made.rate, tracks: new Map() }, file.name.replace(/\.[a-z0-9]+$/i, '').trim().slice(0, 160) || 'Recording');
}
/** The whole recording slower, its voices as high as they were. */
export async function slowed(from: Shape, speed: number, rate: number, mixer: Mixer): Promise<Shape> {
  const used = [...new Set(from.p.tracks.flatMap((t) => t.clips).filter((c) => !isSilence(c)).map((c) => c.src))], raw: Record<string, Float32Array> = from.raw.silence ? { silence: from.raw.silence } : {}, names: Record<string, string> = {};
  for (const id of used) { raw['slow-' + id] = await stretched(from.raw[id], rate, speed); names['slow-' + id] = from.names[id]; }
  const p = slower(from.p, speed, (id) => 'slow-' + id), heard = await heardOf(p, { ...raw }, spoken(raw), rate, mixer), mix = await mixer.once(heard.project, heard.sources);
  return { p, raw, names, heard, mix, blob: await encodeMp3(mix, rate, savedQ()), duration: +(mix.length / rate).toFixed(2) };
}
/** The sound of a file, at the recording's rate. */
export async function samplesIn(file: Blob, rate: number): Promise<Float32Array> {
  const b = await decodeSound(file), x = toMono(b);
  if (x.length < b.sampleRate / 10) throw Error('empty');
  return b.sampleRate === rate ? x : atRate(x, b.sampleRate, rate);
}
/** What is said in a sound that was just added, on its own track; the project as it was when nothing is, or nobody could listen. */
export async function writtenIn(p: Project, clipId: string, samples: Float32Array, rate: number): Promise<Project> {
  try { return transcriptTimeline(p, clipId, await transcribeRecording(samples, rate), newId); } catch { return p; }
}
/** The sound of a file in My Files, at the recording's rate, with its script. */
export async function samplesFrom(item: ArchiveItem, rate: number): Promise<{ samples: Float32Array; script: ScriptLine[] }> {
  const { classId, mediaId } = item.home!, m = await loadTeacherManifest(classId, mediaId);
  if (!m) throw Error('unavailable');
  const got = await fetch(await soundUrl(classId, mediaId, m));
  if (!got.ok) throw Error('unavailable');
  return { samples: await samplesIn(await got.blob(), rate), script: item.script?.length ? item.script : m.script ?? [] };
}
/** That sound at a moment, with each line of its script and a track for each person in it. What is said is written down when its script has no times. */
export async function fileAt(p: Project, src: string, name: string, at: number, samples: Float32Array, script: ScriptLine[], rate: number): Promise<Project> {
  const long = samples.length / rate, voice: Track = { ...newTrack(name), clips: [{ id: newId(), src, a: 0, b: long, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }] };
  const timed = script.some((l) => l.t !== undefined), { lines, tracks } = timed ? timedLines(script, voice, long, newId, newTrack) : { lines: [], tracks: [] };
  const next: Project = { ...p, tracks: [...p.tracks.filter((t) => t.kind === 'voice'), voice, ...tracks, ...p.tracks.filter((t) => t.kind !== 'voice')], lines: [...p.lines, ...lines.map((l) => ({ ...l, a: l.a + at, b: l.b + at }))] };
  return timed ? next : writtenIn(next, voice.clips[0].id, samples, rate);
}
const tried = new WeakMap<Home, number>();
