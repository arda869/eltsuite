import { useEffect, useMemo, useRef, useState } from 'react';
import { RATE, readWav, toRate, wavOf } from '../../functions/pronunciation/measure.js';
import { claimSound, releaseSound } from '../lib/oneSound';
import { stretch } from '../lib/stretch';
import { HOP } from './pitch';
import { drawVoice, type Drawn, type Span } from './melody';

// A phrase as sound: what is needed to play it and to draw it, and one player for the voice and the owner's own recording.

/** samples: as it is played. heard: the same at the rate everything is measured at. loud: 0 to 1, every HOP seconds. */
export type Sound = Drawn & { samples: Float32Array; rate: number; heard: Float32Array; secs: number; loud: Float32Array };

const bytesOf = (url: string) => { const b = atob(url.slice(url.indexOf(',') + 1)), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
export const unpack = (url: string) => { const { samples, rate } = readWav(bytesOf(url)); return { samples, rate, heard: rate === RATE ? samples : toRate(samples, rate, RATE) }; };
export function pack(samples: Float32Array) { const b = wavOf(samples, RATE); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return 'data:audio/wav;base64,' + btoa(s); }

/** How loud each moment is, against the loudest of them. */
export function loudness(x: Float32Array, rate: number) {
  const hop = Math.round(rate * HOP), out = new Float32Array(Math.ceil(x.length / hop));
  let top = 1e-4;
  for (let f = 0; f < out.length; f++) { let s = 0, n = 0; for (let i = f * hop; i < Math.min(x.length, (f + 1) * hop); i++) { s += x[i] ** 2; n++; } out[f] = Math.sqrt(s / Math.max(1, n)); top = Math.max(top, out[f]); }
  // The ear hears loudness in steps, so a quiet consonant is still seen.
  return out.map((v) => (v / top) ** 0.7);
}
export const soundFrom = (got: { samples: Float32Array; rate: number; heard: Float32Array }, line: Drawn): Sound => ({ ...got, ...line, secs: got.samples.length / got.rate, loud: loudness(got.heard, RATE) });

const kept = new Map<string, Sound>();
/** The voice's sound, measured once. key: what it was made from, so a new one is measured again. */
export function voiceFrom(key: string, url: string, syllables: string[], spans?: Span[] | null): Sound {
  const was = kept.get(key);
  if (was) return was;
  const got = unpack(url), made = soundFrom(got, drawVoice(got.heard, RATE, syllables, spans ?? undefined));
  if (kept.size > 40) kept.delete(kept.keys().next().value!);
  kept.set(key, made);
  return made;
}

let playersOn = 0;
/** Whether a phrase is being played anywhere on the page (the log counts it as time in use). */
export const soundOn = () => playersOn > 0;

export type Who = 'voice' | 'me';
export type Turn = { who: Who; sound: Sound; from: number; to: number };
export type Playing = { who: Who; from: number; to: number; loop: boolean };
/** The slower speed: the pitch stays as it is. */
export const SLOW = 0.68;
const slowed = new WeakMap<Sound, Promise<Float32Array>>();

/** Plays the voice, the recording, or one after the other, whole or a part, and says where it is at any moment. */
export function usePlayer() {
  const [playing, setPlaying] = useState<Playing | null>(null), [failed, setFailed] = useState(false), audio = useRef<HTMLAudioElement | null>(null), run = useRef(0);
  const clock = useRef<{ who: Who; from: number; to: number; speed: number; media: number; seen: number } | null>(null), who = useRef({}).current, link = useRef('');
  const done = () => { run.current++; clock.current = null; if (link.current) URL.revokeObjectURL(link.current); link.current = ''; releaseSound(who); setPlaying(null); };
  const stop = () => { audio.current?.pause(); done(); };
  useEffect(() => () => { audio.current?.pause(); run.current++; if (link.current) URL.revokeObjectURL(link.current); releaseSound(who); }, [who]);
  const play = async (turns: Turn[], { slow = false, loop = false } = {}) => {
    const a = (audio.current ??= new Audio()), mine = ++run.current, speed = slow ? SLOW : 1;
    a.pause(); setFailed(false);
    claimSound(who, stop);
    for (const turn of turns) {
      const { sound } = turn, from = Math.max(0, turn.from), to = Math.min(sound.secs, turn.to);
      let x = sound.samples;
      if (slow) { let s = slowed.get(sound); if (!s) slowed.set(sound, (s = stretch(sound.samples, sound.rate, SLOW))); x = await s; if (run.current !== mine) return; }
      const cut = x.slice(Math.round((from / speed) * sound.rate), Math.round((to / speed) * sound.rate)), fade = Math.min(cut.length / 2, Math.round(sound.rate * 0.008));
      for (let i = 0; i < fade; i++) { cut[i] *= i / fade; cut[cut.length - 1 - i] *= i / fade; }
      const was = link.current;
      link.current = URL.createObjectURL(new Blob([wavOf(cut, sound.rate)], { type: 'audio/wav' }));
      a.src = link.current; a.loop = loop;
      if (was) URL.revokeObjectURL(was);
      clock.current = { who: turn.who, from, to, speed, media: -1, seen: 0 };
      setPlaying({ who: turn.who, from, to, loop });
      try { await a.play(); } catch { if (run.current === mine) { setFailed(true); done(); } return; }
      await new Promise<void>((r) => { const end = () => { a.removeEventListener('ended', end); a.removeEventListener('pause', end); r(); }; a.addEventListener('ended', end); a.addEventListener('pause', end); });
      if (run.current !== mine) return;
      if (turn !== turns.at(-1)) { await new Promise((r) => setTimeout(r, 320)); if (run.current !== mine) return; }
    }
    done();
  };
  /** Where the sound is now, from the sound's own clock. Between two of its ticks, time goes on as usual. */
  const now = () => {
    const c = clock.current, a = audio.current;
    if (!c || !a) return null;
    const t = a.currentTime, at = performance.now();
    if (t !== c.media) { c.media = t; c.seen = at; }
    return { who: c.who, t: Math.min(c.to, c.from + (t + (a.paused ? 0 : Math.min(0.2, (at - c.seen) / 1000))) * c.speed) };
  };
  const on = !!playing;
  useEffect(() => { if (!on) return; playersOn++; return () => { playersOn--; }; }, [on]);
  const latest = useRef({ play, stop, now });
  latest.current = { play, stop, now };
  return useMemo(() => ({ playing, failed, play: (t: Turn[], o?: { slow?: boolean; loop?: boolean }) => void latest.current.play(t, o), stop: () => latest.current.stop(), now: () => latest.current.now() }), [playing, failed]);
}
export type Player = ReturnType<typeof usePlayer>;
