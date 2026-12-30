import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { SongStems } from '../../lib/songs';
import type { SpeechInsertion } from '../../lib/speechTimeline';
import type { Way } from '../../lib/listeningWays';
import type { Picked } from '../MediaDialog';
import type { SoundSource } from '../SoundEditor';

// “Make a listening” and “Make a song”, opened from anywhere: openMaker(). MakeHost shows them over the page, so one
// that is minimised keeps working whatever is opened next. One of each at a time: asked for again, it comes back,
// and what it makes goes to where it was last asked for.

export type MakeKind = 'listening' | 'song';
export type SongMade = { buffer: AudioBuffer; title: string; lyrics: string; stems?: SongStems };
/** Where it was asked for, and what its main button does there. */
export type MakePlace = {
  /** The class's space, or `user:<uid>`: where the sound is kept. */ classId: string;
  /** The folder in My Files, when one is open. */ folder?: string;
  /** The lesson it is for. */ lessonId?: string;
} & (
  | { /** It is put in here, by its name: “Add to the task”. */ into: 'task' | 'page' | 'message' | 'class'; onPick: (p: Picked) => void }
  | { into: 'files'; /** The recording it was for is closed: it goes in here by itself once it is made. */ alone?: boolean }
  | { /** An open recording. */ into: 'recording'; /** Where its playhead is, once there is a sound in it. */ head: () => number | null; onSpeech: (rows: SpeechInsertion[], where: 'head' | 'end', way: Way) => void; onSong: (song: SongMade, where: 'head' | 'end') => void }
);
export type Maker = { kind: MakeKind; place: MakePlace; /** Counts each time it was asked for. */ asked: number };

let makers: Maker[] = [], shown = new Set<MakeKind>(), asks = 0;
const heard = new Set<() => void>(), tell = () => heard.forEach((f) => f());
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export function openMaker(kind: MakeKind, place: MakePlace) {
  const next: Maker = { kind, place, asked: ++asks };
  makers = makers.some((m) => m.kind === kind) ? makers.map((m) => (m.kind === kind ? next : m)) : [...makers, next];
  shown = new Set([...shown, kind]);
  tell();
}
export function closeMaker(kind: MakeKind) {
  makers = makers.filter((m) => m.kind !== kind);
  makerShown(kind, false);
  tell();
}
/** A place that goes away takes its target with it: what is made next is kept in My Files. */
export function leaveMaker(place: MakePlace) {
  if (!makers.some((m) => m.place === place)) return;
  makers = makers.map((m) => (m.place === place ? { ...m, place: { classId: place.classId, folder: place.folder, into: 'files', alone: place.into === 'recording' } } : m));
  tell();
}
export function makerShown(kind: MakeKind, on: boolean) {
  if (shown.has(kind) === on) return;
  shown = new Set(on ? [...shown, kind] : [...shown].filter((k) => k !== kind));
  tell();
}
export const useMakers = () => useSyncExternalStore(listen, () => makers, () => makers);
/** One of them is on the screen now, so the page under it leaves the keys alone. */
export const useMakerShown = () => useSyncExternalStore(listen, () => shown.size > 0, () => false);

// A recording handed to the Recording editor without being saved first, so its tracks and voices come with it.
const handed = new Map<string, SoundSource>();
export function handToEditor(source: SoundSource): string {
  const id = crypto.randomUUID();
  handed.set(id, source);
  return id;
}
export const handedOver = (id: unknown) => (typeof id === 'string' ? handed.get(id) : undefined);

/** Opens one from a page that can go away while it works: then what it makes stays in My Files. */
export function useMaker(place: MakePlace | (() => MakePlace)) {
  const now = useRef(place), last = useRef<MakePlace | null>(null);
  now.current = place;
  useEffect(() => () => { if (last.current) leaveMaker(last.current); }, []);
  return useCallback((kind: MakeKind) => openMaker(kind, (last.current = typeof now.current === 'function' ? now.current() : now.current)), []);
}
