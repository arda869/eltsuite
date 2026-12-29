import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Msg } from '../../lib/chat';
import { endPlaying, showPaused, showPlaying } from '../../lib/nowPlaying';
import { keepPitch } from '../../media/sounds';
import { claimSound, releaseSound } from '../../lib/oneSound';
import { heardIt, markHeard, voiceUrl } from './voice';

// One player for every voice note, so only one is ever heard. It is one sound element for the whole visit: a phone lets a
// page go on to the next note only with the element the person pressed Play on.

export type Playing = { key: string; on: boolean; loading: boolean; time: number; error: boolean };
type Note = { chatId: string; m: Msg };
const IDLE: Playing = { key: '', on: false, loading: false, time: 0, error: false };
export const RATES = [1, 1.5, 2, 0.75];
const keyOf = (n: Note) => n.chatId + '/' + n.m.id;

let state = IDLE, rate = 1, el: HTMLAudioElement | null = null, now: Note | null = null, turn = 0, frame = 0;
const told = new Set<() => void>(), places = new Map<string, number>(); // where each one was left
const set = (x: Partial<Playing>) => { state = { ...state, ...x }; told.forEach((f) => f()); };

// A moment of silence, so the press itself starts the sound: a note still being fetched is then allowed to follow.
const SILENT = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
let real = false; // the note is in the element, not the silence
function sound() {
  if (el) return el;
  el = new Audio();
  keepPitch(el);
  const mark = () => { if (el && real && now) { places.set(keyOf(now), el.currentTime); set({ time: el.currentTime }); } };
  const tick = () => { mark(); frame = requestAnimationFrame(tick); };
  el.onplay = () => { if (!real) return; cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); set({ on: true }); claimSound(told, pause); showPlaying(told, { title: 'Voice note', play: () => { if (now) void play(now); }, pause, back: () => { if (now) seek(now, Math.max(0, state.time - 5)); } }); };
  el.onpause = () => { if (!real) return; cancelAnimationFrame(frame); mark(); set({ on: false }); releaseSound(told); showPaused(told); };
  // A page in the background gets no frames, but the note plays on.
  el.ontimeupdate = () => { if (document.hidden) mark(); };
  el.onerror = () => { if (real) set({ on: false, loading: false, error: true }); };
  el.onended = () => {
    if (!real || !now) return;
    const was = now;
    places.delete(keyOf(was)); set({ on: false, time: 0 });
    const next = after(was);
    if (next) void play(next); else endPlaying(told);
  };
  return el;
}
export const pause = () => { turn++; if (state.loading) set({ loading: false }); if (real) el?.pause(); };
export async function play(n: Note, from?: number) {
  const a = sound(), key = keyOf(n), mine = ++turn, same = real && !!now && keyOf(now) === key && !state.error;
  const at = from ?? places.get(key) ?? 0;
  claimSound(told, pause); // what was playing stops at the press, not when this one is here
  if (!same) {
    a.pause(); real = false; now = n;
    set({ key, on: false, loading: true, time: at, error: false });
    a.src = SILENT; void a.play().catch(() => {});
    try {
      const url = await voiceUrl(n.chatId, n.m.voice!);
      if (mine !== turn) return;
      a.src = url; real = true;
    } catch (e) { console.error(e); if (mine === turn) set({ loading: false, error: true }); return; }
  } else { now = n; set({ time: at }); } // the line is there at once, not at the first frame
  a.defaultPlaybackRate = a.playbackRate = rate;
  a.currentTime = at;
  try { await a.play(); } catch { if (mine === turn) set({ loading: false, on: false }); return; }
  if (mine !== turn) return;
  set({ loading: false });
  const me = lists.get(n.chatId)?.me;
  if (me) markHeard(n.chatId, n.m, me);
}
export function seek(n: Note, t: number) {
  places.set(keyOf(n), t);
  if (state.key !== keyOf(n)) { pause(); real = false; now = n; set({ ...IDLE, key: keyOf(n), time: t }); return; }
  if (real && el) el.currentTime = t;
  set({ time: t });
}
export const nextRate = () => { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; if (el) el.defaultPlaybackRate = el.playbackRate = rate; set({}); };

// The chats that are open, so that the next note nobody has pressed yet can follow.
const lists = new Map<string, { me: string; msgs: Msg[] }>();
function after(n: Note): Note | null {
  const l = lists.get(n.chatId), i = l?.msgs.findIndex((x) => x.id === n.m.id) ?? -1;
  const m = i < 0 ? undefined : l!.msgs.slice(i + 1).find((x) => x.voice && !x.deleted);
  return m && !heardIt(m, l!.me) ? { chatId: n.chatId, m } : null;
}
export function useVoiceList(chatId: string, me: string, msgs: Msg[] | null) {
  const mine = useRef<{ me: string; msgs: Msg[] }>({ me, msgs: [] });
  mine.current.me = me; mine.current.msgs = msgs ?? [];
  useEffect(() => {
    const l = mine.current;
    lists.set(chatId, l);
    return () => { if (lists.get(chatId) !== l) return; lists.delete(chatId); if (now?.chatId === chatId) { pause(); endPlaying(told); } };
  }, [chatId]);
  // A note that is taken back while it plays goes quiet.
  useEffect(() => { if (now?.chatId === chatId && state.on && msgs?.some((x) => x.id === now!.m.id && x.deleted)) pause(); }, [chatId, msgs]);
}

const subscribe = (f: () => void) => { told.add(f); return () => void told.delete(f); };
const cached = new Map<string, Playing>();
/** This note's own place in the player: still for every other one, so only the note that plays is drawn again. */
export const usePlaying = (key: string): Playing => useSyncExternalStore(subscribe, () => {
  if (state.key === key) return state;
  const t = places.get(key) ?? 0, was = cached.get(key);
  if (was && was.time === t) return was;
  const still = { ...IDLE, time: t };
  cached.set(key, still);
  return still;
});
export const useRate = () => useSyncExternalStore(subscribe, () => rate);
export const listen = subscribe;
export const timeOf = (key: string) => (state.key === key ? state.time : places.get(key) ?? 0);
export const isOn = (key: string) => state.key === key && (state.on || state.loading);
