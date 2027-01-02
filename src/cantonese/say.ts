import { useCallback, useEffect, useRef, useState } from 'react';
import { LONGEST, RATE, quality, toRate } from '../../functions/pronunciation/measure.js';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import type { HeardSyllable } from '../../functions/cantonese/heard.js';
import { settle, type Part as SoundPart } from '../../functions/cantonese/sounds.js';
import { POOR, useRecorder } from '../pronunciation/record';
import { quietSounds } from '../lib/oneSound';
import { hear, sorry, type Hard, type Settings, type TakeDoc, type Words } from './data';
import { likenessOf } from './likeness';
import { melodyOf, type Melody, type Sign } from './melody';
import { pieceIn, type Part } from './piece';
import { pitchOf } from './pitch';
import { pack, soundFrom, unpack, type Sound, type Turn } from './sound';

// Saying a phrase: the recording, its melody beside the voice's, and what speech to text made of it.

/** What is known about one recording. heard: null when nobody could listen to it. */
export type Said = { at: number; sound: Sound; melody: Melody; heard: HeardSyllable[] | null; text: string; checking: boolean; problem: string; /** Only these syllables were said. */ part?: Part };
/** While recording: what the microphone hears now. t is from the first sound, loud in decibels. */
export type Live = { points: { t: number; hz: number; loud: number }[]; began: number | null };

/** What is said about one syllable: its tone, from the melody, and its sounds, from what was heard. The two are never mixed. */
export type Verdict = { missing: boolean; tone: { kind: 'clear' | 'off' | 'unsure'; sign?: Sign; as?: number; begin?: 'high' | 'low'; by?: number }; sound: { kind: 'clear' | 'off' | 'unsure'; as?: string; part?: SoundPart; missing?: boolean; also?: boolean } };
export function verdictOf(said: Said, i: number): Verdict {
  const h = said.heard?.[i], t = said.melody.tones[i], s = h?.sound;
  if (h?.state === 'missing') return { missing: true, tone: { kind: 'unsure' }, sound: { kind: 'unsure' } };
  return {
    missing: false,
    tone: t?.verdict === 'like' ? { kind: 'off', sign: t.sign, as: t.as, begin: t.begin, by: t.by } : { kind: t?.verdict === 'clear' ? 'clear' : 'unsure' },
    sound: s?.result === 'match' ? { kind: 'clear', also: s.also, as: s.as } : s?.result === 'other' ? { kind: 'off', as: s.as, part: s.part, missing: s.missing } : { kind: 'unsure' },
  };
}
/** What went wrong in a recording, for the log and for “Trouble with”. */
export function hardIn(said: Said): Hard[] {
  const all = said.melody.tones.flatMap((t, i): Hard[] => {
    const v = verdictOf(said, i), at = { i, syllable: t.syllable };
    if (v.missing) return [{ ...at, what: 'missing' }];
    return [...(v.sound.kind === 'off' ? [{ ...at, what: 'sound' as const, as: v.sound.as, part: v.sound.part, ...(v.sound.missing ? { missing: true } : {}) }] : []), ...(v.tone.kind === 'off' ? [{ ...at, what: 'tone' as const, tone: t.tone, ...(v.tone.as ? { as: v.tone.as } : {}), sign: v.tone.sign }] : [])];
  });
  return [...all, ...said.melody.stops.map((i): Hard => ({ i, syllable: said.melody.tones[i].syllable, what: 'stop' }))];
}
/** Which syllables have a tone we couldn't tell, so that the figures never count them as right. */
export const unsureIn = (said: Said) => said.melody.tones.flatMap((_, i) => { const v = verdictOf(said, i); return v.missing || v.tone.kind === 'unsure' ? [i] : []; });
/** Syllables a to b in the voice and in the recording, to play the one and then the other. What isn't known isn't there. */
export function partTurns(voice: Sound | null, said: Said | null, a: number, b = a): Turn[] {
  const turns: Turn[] = [], v = voice?.spans, m = said?.melody.mine.spans;
  if (voice?.known && v?.[b]) turns.push({ who: 'voice', sound: voice, ...pieceIn(voice, [a, b]) });
  if (said && m?.[b] && foundIn(said, [a, b])) turns.push({ who: 'me', sound: said.sound, ...pieceIn(said.sound, [a, b]) });
  return turns;
}
/** Whether we know where these syllables are in the recording. */
export const foundIn = (said: Said, [a, b]: Part) => said.melody.found.slice(a, b + 1).every(Boolean) && !(said.heard ?? []).slice(a, b + 1).some((h) => h?.state === 'missing');

const compare = (voice: Sound, mine: Float32Array, syllables: string[], heard: HeardSyllable[] | null, own?: Settings['range'], partOf?: Settings['range']) =>
  melodyOf({ partOf, voice: voice.heard, mine, rate: RATE, syllables, voiceSpans: voice.spans, own, mineSpans: heard?.map((h) => (h.start !== undefined && h.end !== undefined ? { start: h.start, end: h.end } : null)) });

/** What the two recordings show beside what was heard: it can bear out a doubt, or take the certainty from a match. */
function settled(heard: HeardSyllable[], voice: Sound, mine: Float32Array, syllables: string[], melody: Melody): HeardSyllable[] {
  const like = likenessOf({ voice: voice.heard, mine, rate: RATE, syllables, voiceSpans: voice.spans, mineSpans: melody.mine.spans });
  return heard.map((h, i) => (h.sound ? { ...h, sound: settle(h.sound, like[i]) } : h));
}

/** A kept recording, measured again beside the voice. */
export function saidFrom(take: TakeDoc, p: Words, voice: Sound, own?: Settings['range']): Said | null {
  const syllables = syllablesOf(p.jyutping);
  if (!syllables.length || voice.spans.length !== syllables.length) return null;
  const got = unpack(take.audio), heard = take.jyutping === p.jyutping ? take.heard : null, melody = compare(voice, got.heard, syllables, heard, own, voice.partOf);
  return { at: take.at, sound: soundFrom(got, melody.mine), melody, heard, text: take.text, checking: false, problem: '' };
}

/** Long enough for any phrase, and short enough to keep in one saved record. */
const MOST = Math.min(18, LONGEST);

export function useSaying(p: Words, voice: Sound | null, own: Settings['range'], onSaid: (said: Said, take: TakeDoc) => void) {
  const [said, setSaid] = useState<Said | null>(null), [problem, setProblem] = useState(''), live = useRef<Live | null>(null), ears = useRef<AnalyserNode | null>(null), run = useRef(0);
  const given = useRef({ p, voice, own, onSaid }); given.current = { p, voice, own, onSaid };
  const syllables = syllablesOf(p.jyutping);
  const took = useCallback((samples: Float32Array) => {
    const { p, voice, own, onSaid } = given.current, mine = ++run.current, x = samples.slice(0, MOST * RATE), want = syllablesOf(p.jyutping), poor = quality(x, RATE, 0).problem;
    ears.current = null;
    if (poor && poor !== 'long' && poor !== 'cut' && !(poor === 'short' && (want.length < 3 || voice?.partOf))) { setProblem(POOR[poor].replace('sentence', 'phrase')); return; }
    if (!voice) return;
    const got = { samples: x, rate: RATE, heard: x }, at = Date.now();
    const first = compare(voice, x, want, null, own, voice.partOf), audio = pack(x);
    const made = (heard: HeardSyllable[] | null, text: string, checking: boolean, problem = ''): Said => { const melody = heard ? compare(voice, x, want, heard, own, voice.partOf) : first; heard = heard && settled(heard, voice, x, want, melody); return { at, sound: soundFrom(got, melody.mine), melody, heard, text, checking, problem }; };
    setSaid(made(null, '', true));
    void hear({ phrase: p.id, audio, ...(p.other ? { other: { text: p.text, jyutping: p.jyutping } } : {}) }).then(({ data }) => made(data.heard, data.text, false), (e) => made(null, '', false, sorry(e, 'We couldn’t check the words just now. The melody is still here.'))).then((s) => {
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
