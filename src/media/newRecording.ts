import { wayOf } from '../lib/remake';
import type { Way } from '../lib/listeningWays';
import type { Project } from '../lib/mix';
import type { Mixer } from '../lib/soundJobs';
import { encodeMp3, type SoundQuality } from '../lib/audioEncode';
import { savedPoints } from '../lib/listening';
import { recordingScript } from '../lib/recordingScript';
import { archiveAdd, dropMedia, dropStems, resourceFolderForClass, saveSound, saveStems, type PausePoint, type ScriptLine, type SongStemBlobs } from '../lib/archive';
import { askChoice } from '../lib/ask';
import { saveTracks, type TrackRef } from './trackStore';

// A project saved as a recording: from the Recording editor, and from Make a listening and Make a song (make/).

type Sound = { project: Project; sources: Record<string, Float32Array> };
/** The files of a recording: the sound learners hear, a song’s vocals and backing, and each raw sound (`project`). */
export type Made = { way?: Way; blob: Blob; stems?: SongStemBlobs; vocalsOff: boolean; duration: number; sc: ScriptLine[]; pauses: PausePoint[]; project: Promise<string | undefined> };

export async function makeFiles(o: { classId: string; rate: number; quality: SoundQuality; /** How it was saved before, for lines that don't say. */ way?: Way; p: Project; /** The same, with each sound cleaned as the teacher chose. */ heard: Sound; mixer: Mixer; mix?: () => Promise<Float32Array>; sources: Record<string, Float32Array>; names: Record<string, string>; saved: Map<string, TrackRef>; /** The tracks go up after this. */ after?: Promise<unknown> }, step: (q: number) => void): Promise<Made> {
  const hasStems = o.p.tracks.some((t) => t.songRole === 'vocals'), solo = o.p.tracks.some((t) => t.solo);
  const vocalsOff = hasStems && !o.p.tracks.some((t) => t.songRole === 'vocals' && !t.mute && (!solo || t.solo));
  // Keep the full master; the saved player opens with the teacher's vocals setting.
  const master = hasStems ? { ...o.heard.project, tracks: o.heard.project.tracks.map((t) => ({ ...t, solo: false, ...(t.songRole === 'vocals' ? { mute: false } : {}) })) } : o.heard.project;
  const out = hasStems || !o.mix ? await o.mixer.once(master, o.heard.sources) : await o.mix();
  step(0);
  const project = saveTracks(o.classId, o.p, o.sources, o.names, o.rate, o.saved, undefined, o.after).catch((e) => { console.warn('The separate tracks were not kept', e); return undefined; });
  const version = (vocals: boolean) => ({ ...o.heard.project, tracks: o.heard.project.tracks.map((t) => ({ ...t, solo: false, mute: vocals ? t.songRole !== 'vocals' : t.songRole === 'vocals' || t.mute })) });
  const [blob, stems] = await Promise.all([
    encodeMp3(out, o.rate, o.quality, step),
    // Keep vocal audio even if the teacher muted its track for this saved mix.
    hasStems ? (async (): Promise<SongStemBlobs> => {
      const [vocals, instrumental] = await Promise.all([true, false].map(async (v) => encodeMp3(await o.mixer.once(version(v), o.heard.sources), o.rate, o.quality)));
      return { vocals, instrumental };
    })() : undefined,
  ]);
  return { way: wayOf(o.p, o.way), blob, stems, vocalsOff, duration: +(out.length / o.rate).toFixed(2), sc: recordingScript(o.p), pauses: savedPoints(o.p), project };
}

/** A new recording in this class and folder, with its place in My Files. */
export async function storeNew(uid: string, classId: string, folder: string, made: Made, name: string, step: (stage: string, q: number) => void, more: { kept?: boolean; tracks?: { classId: string; mediaId: string }[] } = { kept: true }, /** Chosen before, when it is in a lesson already. */ ids?: { mediaId: string; archiveId: string }, /** The sound goes up before its tracks. */ tracksComing?: boolean) {
  const { way, blob, stems, vocalsOff, duration, sc, pauses, project } = made;
  if (stems) await project;
  const stemSource = stems ? await saveStems(uid, classId, name, folder, stems, sc, duration, vocalsOff) : undefined;
  step('Uploading', 0);
  const { mediaId, bytes } = await saveSound(classId, blob, { id: ids?.mediaId, title: name, script: sc, duration, pauses, ...(way ? { way } : {}), ...(stemSource ? { stems: stemSource.stems } : {}), project, ...(tracksComing ? { tracksComing } : {}) }, (q) => step('Uploading', q * 0.9)).catch(async (e) => { if (stemSource) await dropStems(uid, stemSource); throw e; });
  step('Adding it to My Files', 0.93);
  const archiveId = await archiveAdd(uid, { kind: 'audio', name, folder: await resourceFolderForClass(uid, classId, folder), tags: [], size: Math.round((bytes * 4) / 3), home: { classId, mediaId }, script: sc, duration, way, ...more }, ids?.archiveId).catch(async (e) => { await dropMedia(classId, mediaId).catch(() => {}); if (stemSource) await dropStems(uid, stemSource); throw e; });
  return { mediaId, archiveId };
}

export class KeepEditing extends Error {} // the teacher chose to stay: not a fault
/** The separate tracks couldn’t be kept: the teacher decides, before anything is saved over. */
export async function keptOrAsk(project: Promise<string | undefined>, /** It is going up by itself: there is no editor to go back to. */ later = false) {
  const text = await project;
  if (text) return text;
  const a = await askChoice('We couldn’t keep the separate tracks. You can save the recording as one track: it sounds the same, but you won’t be able to change each voice later. ' + (later ? 'Or try again in a moment.' : 'Or keep editing, and save again in a moment.'), { ok: 'Save as one track', cancel: later ? 'Not now' : 'Keep editing' });
  if (a !== 'ok') throw new KeepEditing();
  return undefined;
}
