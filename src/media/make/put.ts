import { songScriptLines } from '../../lib/songScript';
import { openMixer } from '../../lib/soundJobs';
import { recordingScript } from '../../lib/recordingScript';
import { savedQ } from '../../lib/audioEncode';
import { songTimeline } from '../../lib/songTimeline';
import { speechTimeline, type SpeechInsertion } from '../../lib/speechTimeline';
import { newId } from '../../lib/tasks';
import type { Way } from '../../lib/listeningWays';
import type { Project } from '../../lib/mix';
import { newArchiveId, newMediaId, playFromHere, type ScriptLine } from '../../lib/archive';
import { addJobs, setJob } from '../../lib/fileJobs';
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
 *  once: `picked` is what it will be, and until it is up it plays from `sound`. `whenIn` comes when it is in My Files. */
export type Sent = { picked: Picked; whenIn: Promise<void> };
export function sendUp(build: () => Promise<Built>, to: Omit<Going, 'ids' | 'up'>, sound: { blob: Blob; script: ScriptLine[]; seconds: number }, open?: (p: Picked) => void): Sent {
  const ids = { mediaId: newMediaId(to.classId), archiveId: newArchiveId(to.uid) }, up = new Map<string, TrackRef>();
  const picked: Picked = { ...ids, kind: 'audio', title: to.name };
  playFromHere(to.classId, ids.mediaId, sound.blob, { title: to.name, script: sound.script, duration: sound.seconds });
  let made: Built | undefined, here = () => {};
  const whenIn = new Promise<void>((ok) => { here = ok; });
  const go = async (id: number) => {
    setJob(id, { state: 'going', part: undefined, why: undefined, again: undefined });
    try {
      await saveBuilt((made ??= await build()), { ...to, ids, up }, (part) => setJob(id, { part }));
      setJob(id, { state: 'done', part: 1, ...(open ? { open: () => open(picked) } : {}) });
      here();
    } catch (e) {
      if (!(e instanceof KeepEditing) && navigator.onLine !== false) console.error('A recording did not go up', e);
      const why = navigator.onLine === false ? 'You’re offline. Try again when you’re back.' : (e as { code?: string })?.code === 'permission-denied' ? 'There may not be enough space left for it. Delete something you don’t need, then try again.' : 'It didn’t go up. Check your connection and try again.';
      setJob(id, { state: 'failed', why, again: () => void go(id) });
    }
  };
  const [id] = addJobs([{ way: 'up', name: to.name, state: 'going' }]);
  void go(id);
  return { picked, whenIn };
}
/** The same, open in Media Editor with every track. */
export const editorSource = (b: Built, title: string): SoundSource => ({ recorded: true, name: title, title, way: b.way, buffer: new AudioBuffer({ length: 1, sampleRate: RATE }), opened: { project: b.project, sources: b.sources, names: b.names, refs: [], rate: RATE } });
