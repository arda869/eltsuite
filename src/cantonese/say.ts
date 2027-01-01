import { useCallback, useEffect, useRef, useState } from 'react';
import { LONGEST, RATE, quality, toRate } from '../../functions/pronunciation/measure.js';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import type { HeardSyllable } from '../../functions/cantonese/heard.js';
import { POOR, useRecorder } from '../pronunciation/record';
import { quietSounds } from '../lib/oneSound';
import { hear, sorry, type Hard, type Phrase, type Settings, type TakeDoc } from './data';
import { melodyOf, type Melody, type Sign } from './melody';
import { pitchOf } from './pitch';
import { pack, soundFrom, unpack, type Sound } from './sound';

// Saying a phrase: the recording, its melody beside the voice's, and what speech to text made of it.

/** What is known about one recording. heard: null when nobody could listen to it. */
export type Said = { at: number; sound: Sound; melody: Melody; heard: HeardSyllable[] | null; text: string; checking: boolean; problem: string };
/** While recording: what the microphone hears now. t is from the first sound, loud in decibels. */
export type Live = { points: { t: number; hz: number; loud: number }[]; began: number | null };

/** What is said about one syllable, in one place for every screen. */
export type Verdict = { kind: 'clear' | 'tone' | 'other' | 'missing' | 'unsure'; sign?: Sign; as?: number; heard?: string; heardAs?: string };
export function verdictOf(said: Said, i: number): Verdict {
  const h = said.heard?.[i], t = said.melody.tones[i];
  if (h?.state === 'missing') return { kind: 'missing' };
  if (h?.state === 'other') return { kind: 'other', heard: h.heard, heardAs: h.as };
  if (t?.verdict === 'like') return { kind: 'tone', sign: t.sign, as: t.as };
  if (t?.verdict === 'clear') return { kind: 'clear' };
  return { kind: 'unsure' };
}
export const SIGN_WORDS: Record<Sign, string> = { high: 'Too high', low: 'Too low', rise: 'Should rise', fall: 'Should fall', level: 'Keep it level' };
/** What went wrong in a recording, for the log and for “Trouble with”. */
export function hardIn(said: Said): Hard[] {
  const all: Hard[] = said.melody.tones.flatMap((t, i): Hard[] => { const v = verdictOf(said, i); return v.kind === 'tone' ? [{ i, syllable: t.syllable, what: 'tone', tone: t.tone, ...(v.as ? { as: v.as } : {}), sign: v.sign }] : v.kind === 'other' || v.kind === 'missing' ? [{ i, syllable: t.syllable, what: v.kind }] : []; });
  return [...all, ...said.melody.stops.map((i): Hard => ({ i, syllable: said.melody.tones[i].syllable, what: 'stop' }))];
}

const compare = (voice: Sound, mine: Float32Array, syllables: string[], heard: HeardSyllable[] | null, own?: Settings['range']) =>
  melodyOf({ voice: voice.heard, mine, rate: RATE, syllables, voiceSpans: voice.spans, own, mineSpans: heard?.map((h) => (h.start !== undefined && h.end !== undefined ? { start: h.start, end: h.end } : null)) });

/** A kept recording, measured again beside the voice. */
export function saidFrom(take: TakeDoc, p: Phrase, voice: Sound, own?: Settings['range']): Said | null {
  const syllables = syllablesOf(p.jyutping);
  if (!syllables.length || voice.spans.length !== syllables.length) return null;
  const got = unpack(take.audio), heard = take.jyutping === p.jyutping ? take.heard : null, melody = compare(voice, got.heard, syllables, heard, own);
  return { at: take.at, sound: soundFrom(got, melody.mine), melody, heard, text: take.text, checking: false, problem: '' };
}

/** Long enough for any phrase, and short enough to keep in one saved record. */
const MOST = Math.min(18, LONGEST);

export function useSaying(p: Phrase, voice: Sound | null, own: Settings['range'], onSaid: (said: Said, take: TakeDoc) => void) {
  const [said, setSaid] = useState<Said | null>(null), [problem, setProblem] = useState(''), live = useRef<Live | null>(null), ears = useRef<AnalyserNode | null>(null), run = useRef(0);
  const given = useRef({ p, voice, own, onSaid }); given.current = { p, voice, own, onSaid };
  const syllables = syllablesOf(p.jyutping);
  const took = useCallback((samples: Float32Array) => {
    const { p, voice, own, onSaid } = given.current, mine = ++run.current, x = samples.slice(0, MOST * RATE), want = syllablesOf(p.jyutping), poor = quality(x, RATE, 0).problem;
    ears.current = null;
    if (poor && poor !== 'long' && poor !== 'cut' && !(poor === 'short' && want.length < 3)) { setProblem(POOR[poor].replace('sentence', 'phrase')); return; }
    if (!voice) return;
    const got = { samples: x, rate: RATE, heard: x }, at = Date.now();
    const first = compare(voice, x, want, null, own), audio = pack(x);
    const made = (heard: HeardSyllable[] | null, text: string, checking: boolean, problem = ''): Said => { const melody = heard ? compare(voice, x, want, heard, own) : first; return { at, sound: soundFrom(got, melody.mine), melody, heard, text, checking, problem }; };
    setSaid(made(null, '', true));
    void hear({ phrase: p.id, audio }).then(({ data }) => made(data.heard, data.text, false), (e) => made(null, '', false, sorry(e, 'We couldn’t check the words just now. The melody is still here.'))).then((s) => {
      if (run.current === mine) setSaid(s);
      onSaid(s, { phrase: p.id, at, audio, seconds: x.length / RATE, jyutping: p.jyutping, heard: s.heard, text: s.text });
    });
  }, []);
  const rec = useRecorder(took, (a) => { const mine = a.context.createAnalyser(); mine.fftSize = 4096; a.connect(mine); ears.current = mine; live.current = { points: [], began: null }; });
  useEffect(() => {
    if (rec.state !== 'on') return;
    const wave = new Float32Array(4096);
    const look = window.setInterval(() => {
      const a = ears.current, l = live.current;
      if (!a || !l) return;
      a.getFloatTimeDomainData(wave);
      const t = pitchOf(toRate(wave, a.context.sampleRate, RATE), RATE), f = t.hz.length - 1, at = performance.now() / 1000;
      if (f < 0) return;
      if (l.began === null) { if (t.loud[f] < -42 || !t.hz[f]) return; l.began = at; }
      l.points.push({ t: at - l.began, hz: t.hz[f], loud: t.loud[f] });
    }, 30);
    return () => window.clearInterval(look);
  }, [rec.state]);
  useEffect(() => { if (rec.state === 'on' && rec.secs >= MOST - 0.3) rec.stop(); }, [rec]);
  const start = () => { run.current++; quietSounds(); setProblem(''); void rec.start(); };
  return { said, setSaid, live, start, stop: rec.stop, state: rec.state, secs: rec.secs, error: rec.error || problem, can: !!voice && voice.spans.length === syllables.length };
}
export type Saying = ReturnType<typeof useSaying>;
