import { songScriptLines } from '../../lib/songScript';
import { openMixer } from '../../lib/soundJobs';
import { recordingScript } from '../../lib/recordingScript';
import { savedQ } from '../../lib/audioEncode';
import { songTimeline } from '../../lib/songTimeline';
import { speechTimeline, type SpeechInsertion } from '../../lib/speechTimeline';
import { newId } from '../../lib/tasks';
import type { Way } from '../../lib/listeningWays';
import type { Project } from '../../lib/mix';
import { archiveGet, newArchiveId, newMediaId, playFromHere, sayComing, type ScriptLine } from '../../lib/archive';
import { addJobs, jobOf, setJob } from '../../lib/fileJobs';
import { isSending, setSending, wayKey } from '../../lib/soundOnWay';
import { drafts, flagDrafts, holdDraft, holdMake, takeDraft } from '../draftStore';
import { KeepEditing, keptOrAsk, makeFiles, storeNew } from '../newRecording';
import type { TrackRef } from '../trackStore';
import type { Picked } from '../MediaDialog';
import type { SoundSource } from '../SoundEditor';
import type { SongMade } from './maker';

// What was made, as a recording: every person on a track of their own, the script with its times. The same recording
// is played in the last step, saved, and opened in Media Editor.
const RATE = 48000;
// As a new recording starts in the editor.
const blank: Project = { tracks: [{ id: newId(), name: 'Sound effects', kind: 'sfx', clips: [], gain: 1, mute: false, solo: false, noise: 0, echo: 0 }], lines: [], gain: 1, loud: false };
export type Built = { project: Project; sources: Record<string, Float32Array>; names: Record<string, string>; way?: Way; /** The voices couldn't be put over each other. */ plain?: boolean };

const built = (r: { project: Project; sources: { id: string; name: string; samples: Float32Array }[] }, more: Partial<Built> = {}): Built =>
  ({ project: r.project, sources: Object.fromEntries(r.sources.map((s) => [s.id, s.samples])), names: Object.fromEntries(r.sources.map((s) => [s.id, s.name])), ...more });
export function buildListening(rows: SpeechInsertion[], way: Way): Built {
  try { return built(speechTimeline(blank, rows, RATE, newId, undefined, way), { way }); }
  catch (e) {
    if (way !== 'messy') throw e;
    console.error(e);
    return built(speechTimeline(blank, rows.map((r) => ({ ...r, gap: Math.max(0.25, r.gap) })), RATE, newId), { way, plain: true });
  }
}
export const buildSong = (song: SongMade): Built => built(songTimeline(blank, song, 0, RATE, newId));
export const songLines = (lyrics: string, seconds: number): ScriptLine[] => songScriptLines(lyrics, 0, seconds).map((l) => ({ text: l.text, t: +l.a.toFixed(2), e: +l.b.toFixed(2) }));

export async function mixOf(b: Built): Promise<{ samples: Float32Array; rate: number; script: ScriptLine[]; seconds: number }> {
  const mixer = openMixer(RATE);
  try { const samples = await mixer.once(b.project, b.sources); return { samples, rate: RATE, script: recordingScript(b.project), seconds: samples.length / RATE }; }
  finally { mixer.close(); }
}
type Going = { uid: string; classId: string; folder: string; name: string; ids?: { mediaId: string; archiveId: string }; /** The tracks that are up already, when it is tried again. */ up?: Map<string, TrackRef> };
export async function saveBuilt(b: Built, to: Going, step: (q: number) => void) {
  if (navigator.onLine === false) throw Error('No connection');
  const mixer = openMixer(RATE);
  try {
    const { project, ...made } = await makeFiles({ classId: to.classId, rate: RATE, quality: savedQ(), way: b.way, p: b.project, heard: { project: b.project, sources: b.sources }, mixer, sources: b.sources, names: b.names, saved: to.up ?? new Map() }, (q) => step(q * 0.6));
    const text = await keptOrAsk(project, true);
    return await storeNew(to.uid, to.classId, to.folder, { ...made, project: Promise.resolve(text) }, to.name, (_, q) => step(0.6 + q * 0.4), undefined, to.ids);
  } finally { mixer.close(); }
}
/** Goes up by itself, with its place in the panel at the bottom right (lib/fileJobs.ts). It can be put in a lesson at
 *  once: `picked` is what it will be, and until it is up it plays from `sound`. `whenIn` comes when it is in My Files.
 *  `from`: the work it was made from, which is done with once it is up. */
export type Sent = { picked: Picked; whenIn: Promise<void>; from: (make: { kind: string; id: string }) => void };
export function sendUp(build: () => Promise<Built>, to: Omit<Going, 'ids' | 'up'>, sound: { blob: Blob; script: ScriptLine[]; seconds: number }, open?: (p: Picked) => void): Sent {
  const ids = { mediaId: newMediaId(to.classId), archiveId: newArchiveId(to.uid) };
  playFromHere(to.classId, ids.mediaId, sound.blob, { title: to.name, script: sound.script, duration: sound.seconds });
  const free = holdDraft({ uid: to.uid, rec: GOING, id: ids.mediaId });
  return run(build, { ...to, ids }, free, open);
}

// While it goes up it is kept in this browser with everything that makes it (draftStore.ts), and it goes up the next time
// ELT Suite is open here if the tab was closed. Each has the ids it was given first, so it is never in My Files twice.
const GOING = 'going';
function run(build: () => Promise<Built>, to: Going & { ids: { mediaId: string; archiveId: string } }, free: () => void, open?: (p: Picked) => void, make?: { kind: string; id: string }): Sent {
  const { ids, uid, classId } = to, key = wayKey(classId, ids.mediaId), draft = { uid, rec: GOING, id: ids.mediaId }, up = new Map<string, TrackRef>();
  const picked: Picked = { ...ids, kind: 'audio', title: to.name };
  let made: Built | undefined, here = () => {}, done = false, job = 0, keeping: Promise<unknown> = Promise.resolve();
  const whenIn = new Promise<void>((ok) => { here = ok; });
  const keep = () => (keeping = keeping.then(async () => {
    if (done || !made) return;
    await drafts.save(draft, { title: to.name, project: made.project, sources: made.sources, names: made.names, refs: [], rate: RATE, going: { classId, folder: to.folder, archiveId: ids.archiveId, way: made.way, make } });
    flagDrafts(true);
    if (job) setJob(job, { unkept: false });
  }).catch((e) => { console.warn('This browser did not keep it', e); }));
  const say = (late: boolean) => sayComing(classId, ids.mediaId, to.name, late).catch((e) => { if (navigator.onLine !== false) console.warn('The lesson could not say that a sound is coming', e); });
  const go = async () => {
    if (!job || !jobOf(job)) [job] = addJobs([{ way: 'up', name: to.name, state: 'going', unkept: true }]);
    setJob(job, { state: 'going', part: undefined, why: undefined, again: undefined });
    setSending(key, { failed: false, again: () => {} });
    try {
      if (navigator.onLine !== false) void say(false); // before the sound itself: one tab’s writes go in order
      made ??= await build();
      void keep();
      await saveBuilt(made, { ...to, up }, (part) => setJob(job, { part }));
      done = true;
      setJob(job, { state: 'done', part: 1, unkept: false, ...(open ? { open: () => open(picked) } : {}) });
      setSending(key, null);
      here();
      void keeping.then(() => drafts.remove(draft)).catch((e) => console.warn(e)).then(free);
    } catch (e) {
      if (!(e instanceof KeepEditing) && navigator.onLine !== false) console.error('A recording did not go up', e);
      const why = navigator.onLine === false ? 'You’re offline. Try again when you’re back.' : (e as { code?: string })?.code === 'permission-denied' ? 'You may not have enough space left. Delete something you don’t need, then try again.' : 'The upload didn’t finish. Check your connection and try again.';
      const again = () => { if (jobOf(job)?.state !== 'going') void go(); };
      setJob(job, { state: 'failed', why, again });
      setSending(key, { failed: true, again });
      if (navigator.onLine !== false) void say(true);
    }
  };
  void go();
  return { picked, whenIn, from: (m) => { make = m; void keep(); } };
}
/** What was still going up when a tab closed goes up now. True when `key` is one of them. */
export async function sendKept(uid: string, key?: string): Promise<boolean> {
  let found = false;
  for (const d of await drafts.list(uid, GOING)) {
    const { going } = d;
    if (!going) continue;
    const is = wayKey(going.classId, d.id);
    if (isSending(is)) { found ||= is === key; continue; }
    const free = await takeDraft(d);
    if (!free) { found ||= is === key; continue; } // another tab is sending it
    const { make } = going, drop = () => { if (make) void drafts.dropMake({ uid, ...make }); };
    const it = await drafts.open(d);
    // Its place in My Files is written last, so with it everything is up.
    if (!it || (await archiveGet(uid, going.archiveId).catch(() => null))) { if (it) drop(); await drafts.remove(d); free(); continue; }
    found ||= is === key;
    const freeMake = make ? holdMake({ uid, ...make }) : () => {};
    const sent = run(async () => ({ project: d.project, ...it, way: going.way }), { uid, classId: going.classId, folder: going.folder, name: d.title, ids: { mediaId: d.id, archiveId: going.archiveId } }, free, undefined, make);
    void sent.whenIn.then(() => { drop(); freeMake(); });
  }
  return found;
}
/** The same, open in Media Editor with every track. */
export const editorSource = (b: Built, title: string): SoundSource => ({ recorded: true, name: title, title, way: b.way, buffer: new AudioBuffer({ length: 1, sampleRate: RATE }), opened: { project: b.project, sources: b.sources, names: b.names, refs: [], rate: RATE } });
