import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLiveAi, wasStopped } from '../../ai/live/run';
import { newId } from '../../lib/tasks';
import { bufferOf } from '../../lib/sound';
import { performanceText, spokenText } from '../../lib/performanceText';
import { hasVoicePreview, loadVoicePreview } from '../../lib/voicePreviews';
import { createSpeech, draftDialogue, messyRewrite, recordingVoiceOptions, type DialogueContext, type SpeechTake, type SpeechVoiceOptions } from '../../lib/speech';
import { messyScript } from '../../../functions/speech/messy.js';
import type { Way } from '../../lib/listeningWays';
import { allReady, backTo, castToGoBack, fromDraft, keyOf, lostVoices, nameFrom, newCast, newPerson, readScript, soundKey, splitLine, toMake, written, MOST_PEOPLE, type Cast, type Person, type Script, type SpokenLine, type Step } from '../../lib/makeSound';
import type { KeptSound } from '../draftStore';
import type { KeptWork } from './kept';
import { codeOf, failedWords } from './cost';

// The words and voices of a listening. The page is ListeningWords.tsx; the rules are lib/makeSound.ts.

/** What each voice sounds like, so teachers can choose without listening to every one. */
export const VOICE_ABOUT: Record<string, string> = { marin: 'warm, higher', cedar: 'calm, lower', coral: 'bright, higher', ash: 'clear, lower', sage: 'gentle, higher', verse: 'lively, lower', alloy: 'even, mid', ballad: 'soft, lower', echo: 'steady, lower', shimmer: 'light, higher' };
const about = (v: string) => VOICE_ABOUT[v] ?? '';

export type ListeningWork = Script & {
  step: Step; topic: string; /** Their own script, as it is typed or pasted. */ own: string | null; focus: string; turns: number; people_n: number;
  way: Way; /** Where the voices are, after a change left them behind. */ back?: Cast; /** The script before Write it again. */ before?: Script & { way: Way };
};
export const startListening = (): ListeningWork => ({ step: 0, topic: '', own: null, focus: '', turns: 12, people_n: 2, title: '', lines: [], ...newCast() });

export function useListening({ keep, step }: { keep: KeptWork; step: (s: Step) => void }) {
  const [work, setWork] = useState(startListening);
  const now = useRef(work);
  now.current = work;
  const patch = useCallback((p: Partial<ListeningWork>) => setWork((w) => ({ ...w, ...p })), []);
  const [takes, setTakes] = useState<ReadonlyMap<string, SpeechTake>>(new Map());
  const all = useRef(takes);
  // “Make it again” keeps the voice before it, so a worse one can be swapped back.
  const [older, setOlder] = useState<ReadonlyMap<string, SpeechTake>>(new Map());
  const put = (key: string, take: SpeechTake, was = all.current.get(key)) => {
    setTakes((all.current = new Map(all.current).set(key, take)));
    keep.keepSound(key, take);
    if (was) { setOlder((o) => new Map(o).set(key, was)); keep.keepSound('older|' + key, was); }
  };
  const live = useLiveAi();
  const [drafting, setDrafting] = useState(''), [error, setError] = useState(''), [note, setNote] = useState('');
  const [failed, setFailed] = useState<Record<string, string>>({});
  // The run that is going: which lines, how many are done, the one being made.
  const [run, setRun] = useState<{ ids: string[]; done: number; at: string; ending: boolean } | null>(null);
  const [heard, setHeard] = useState('');
  const mounted = useRef(true), lock = useRef(false), ending = useRef(false);

  // ---------------------------------------------------------------- the voices there are
  const [options, setOptions] = useState<SpeechVoiceOptions | null>(null), [voiceState, setVoiceState] = useState<'loading' | 'ready' | string>('loading');
  const asked = useRef(0);
  const refresh = useCallback(async () => {
    if (lock.current) return;
    const request = ++asked.current;
    setVoiceState((s) => (s === 'ready' ? s : 'loading'));
    try {
      const next = await recordingVoiceOptions();
      if (!mounted.current || request !== asked.current) return;
      setOptions(next);
      setVoiceState('ready');
      const suits = (people: Person[]) => people.map((p, i) => ({ ...p, voice: next.voices.some((v) => v.id === p.voice) ? p.voice : next.voices[i % next.voices.length].id, accent: next.supportsAccent ? p.accent : '' }));
      setWork((w) => { const people = suits(w.people); return people.every((p, i) => p.voice === w.people[i].voice && p.accent === w.people[i].accent) ? w : { ...w, people, back: undefined }; });
    } catch (e) { if (mounted.current && request === asked.current) setVoiceState((e as Error).message || 'We couldn’t get the voices just now.'); }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const f = () => void refresh();
    window.addEventListener('focus', f);
    return () => { mounted.current = false; ending.current = true; window.removeEventListener('focus', f); stop(); void ctx.current?.close(); ctx.current = null; };
  }, [refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const voices = useMemo(() => options?.voices ?? [], [options]);
  const noVoices = voiceState !== 'ready' || !voices.length;

  // ---------------------------------------------------------------- hearing one line or one voice
  const ctx = useRef<AudioContext | null>(null), node = useRef<AudioBufferSourceNode | null>(null);
  const [playing, setPlaying] = useState('');
  const stop = () => { const n = node.current; node.current = null; try { n?.stop(); } catch { /* ended */ } setPlaying(''); };
  const sound = async (as: string, get: (c: AudioContext) => SpeechTake | Promise<SpeechTake>) => {
    if (playing === as) return stop();
    stop();
    setPlaying(as);
    try {
      // Resumed on the press, so Safari can play after a wait.
      const c = (ctx.current ??= new AudioContext());
      await c.resume();
      const take = await get(c);
      if (!mounted.current) return;
      const n = c.createBufferSource();
      n.buffer = bufferOf(take.samples, take.rate); n.connect(c.destination); n.start();
      n.onended = () => { if (node.current === n) stop(); };
      node.current = n;
    } catch (e) { stop(); if (mounted.current) setError((e as Error).message || 'We couldn’t play that just now. Try again.'); }
  };
  const playLine = (l: SpokenLine) => { const t = all.current.get(keyOf(l, now.current)); if (t) void sound(l.id, () => t); };
  const sampleOf = (voice: string) => voices.find((v) => v.id === voice)?.previewURL;
  const playVoice = (p: Person) => void sound('voice:' + p.id, (c) => loadVoicePreview(p.voice, c, sampleOf(p.voice)));

  // ---------------------------------------------------------------- the words
  const cast: Cast = { way: work.way, people: work.people };
  const draft = async (o: { level: string; context: DialogueContext }) => {
    if (lock.current || live.showing || !now.current.topic.trim()) return;
    lock.current = true; setDrafting('script'); setError(''); setNote('');
    const w = now.current, n = w.people_n;
    const people = Array.from({ length: n }, (_, i) => w.people[i] ?? newPerson(i, newId(), voices));
    try {
      const { data } = await live.run(draftDialogue, { situation: w.topic, focus: w.focus, turns: w.turns, way: w.way, level: o.level === 'Pre-A1' ? 'A1' : o.level, context: o.context, speakers: people.map(({ id, name }) => ({ id, name: name.trim() || 'Speaker' })), name: people.filter((p) => !p.named).map((p) => p.id) });
      if (!mounted.current) return;
      const was = now.current, made = fromDraft(data, people, about, voices, newId);
      // The words there were, with their voices, can be put back.
      const before = written(was.lines).length ? { title: was.title, people: was.people, lines: was.lines, way: was.way } : undefined;
      patch({ ...made, title: data.title?.trim() || nameFrom(w.topic, 'Listening'), own: null, back: undefined, before });
      setFailed({});
      step(1);
    } catch (e) { if (!wasStopped(e) && mounted.current) setError(failedWords(e, 'We couldn’t write the script just now. Try again.')); }
    finally { lock.current = false; if (mounted.current) setDrafting(''); }
  };
  const useOwn = () => {
    // With nothing typed it starts on one empty line.
    const w = now.current, r = w.own?.trim() ? readScript(w.own, w.people, voices, newId) : { people: w.people, lines: [{ id: newId(), speaker: w.people[0].id, text: '', direction: '' }] };
    if (typeof r === 'string') return setError(r);
    const before = written(w.lines).length ? { title: w.title, people: w.people, lines: w.lines, way: w.way } : undefined;
    setError('');
    patch({ ...r, title: w.title || nameFrom(w.topic, 'Listening'), back: undefined, before });
    setFailed({});
    step(1);
  };
  const putBack = () => { const b = now.current.before; if (!b) return; const { title, people, lines, way } = now.current; patch({ ...b, back: undefined, before: { title, people, lines, way } }); };
  // Real talk isn't calm words said fast: for Fast and messy the words can be written again.
  const rewrite = async () => {
    if (lock.current) return;
    lock.current = true; setDrafting('rewrite'); setError(''); setNote('');
    const w = now.current, said = written(w.lines), nameOf = (l: SpokenLine) => w.people.find((p) => p.id === l.speaker)?.name.trim() || 'Speaker';
    const calm = said.map((l) => ({ speaker: nameOf(l), text: spokenText(l.text) || l.text }));
    try {
      const made = await messyRewrite(calm).catch((e) => { console.error(e); return { lines: messyScript(calm), by: 'code' as const }; });
      if (!mounted.current) return;
      patch({ lines: made.lines.map((l) => ({ id: newId(), speaker: w.people.find((p) => p.name.trim() === l.speaker)?.id ?? w.people[0].id, text: l.text, direction: '', begins: l.begins })), back: undefined, before: { title: w.title, people: w.people, lines: w.lines, way: w.back?.way ?? w.way } });
      if (made.by === 'code') setNote('We couldn’t write it with AI just now, so we made some simple changes. You can still use this one.');
    } finally { lock.current = false; if (mounted.current) setDrafting(''); }
  };
  const setLines = (lines: SpokenLine[]) => patch({ lines });
  const change = (id: string, p: Partial<SpokenLine>) => { setWork((w) => ({ ...w, lines: w.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) })); setFailed((f) => { if (!f[id]) return f; const { [id]: _, ...rest } = f; return rest; }); };
  /** Drawn at once, so it can take the cursor and the next letter goes in it. */
  const split = (id: string, from: number, to: number): string => { const next = newId(); flushSync(() => setLines(splitLine(now.current.lines, now.current.people, id, from, to, next))); return next; };

  /** How people speak, or a voice: warned about when voices would be left behind. */
  const recast = (p: Partial<Cast>) => setWork((w) => {
    const before: Cast = { way: w.way, people: w.people }, after: Cast = { ...before, ...p };
    return { ...w, ...after, back: castToGoBack(w.lines, w.back, before, after, all.current) };
  });
  const person = (id: string, p: Partial<Person>) => {
    if (p.voice === undefined && p.accent === undefined) return patch({ people: now.current.people.map((x) => (x.id === id ? { ...x, ...p } : x)) });
    recast({ people: now.current.people.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  };
  const addPerson = () => { const w = now.current; if (w.people.length < MOST_PEOPLE) patch({ people: [...w.people, newPerson(w.people.length, newId(), voices)] }); };
  const removePerson = (id: string) => { const w = now.current, rest = w.people.filter((p) => p.id !== id); if (rest.length) patch({ people: rest, lines: w.lines.map((l) => (l.speaker === id ? { ...l, speaker: rest[0].id } : l)) }); };
  const goBack = () => { const w = now.current; if (w.back) patch({ ...backTo(w.people, w.back), back: undefined }); };

  // ---------------------------------------------------------------- the voices
  const need = toMake(work.lines, cast, takes), ready = allReady(work.lines, cast, takes), key = soundKey(work.lines, cast);
  // One press, one voice for each line that has none: the next can't start until this run is over, and each is kept as it comes.
  const make = async (only?: SpokenLine) => {
    if (lock.current || noVoices || !options) return false;
    const rows = only ? [only] : toMake(now.current.lines, now.current, all.current);
    if (!rows.length) return true;
    lock.current = true; ending.current = false; setError(''); setNote(''); stop();
    setFailed((f) => Object.fromEntries(Object.entries(f).filter(([id]) => !rows.some((r) => r.id === id))));
    let done = 0, inARow = 0, moved = false;
    try {
      for (const l of rows) {
        if (ending.current) break;
        setRun({ ids: rows.map((r) => r.id), done, at: l.id, ending: false });
        const c: Cast = { way: now.current.way, people: now.current.people }, p = c.people.find((x) => x.id === l.speaker) ?? c.people[0];
        try {
          const take = await createSpeech({ text: options.supportsDirections ? performanceText(l.text) : spokenText(l.text), voice: p.voice, accent: options.supportsAccent ? p.accent : '', direction: options.supportsDirections ? l.direction : '', expectedModel: options.model, way: c.way });
          if (!mounted.current) return false;
          put(keyOf(l, c), take);
          done++; inARow = 0;
        } catch (e) {
          if (!mounted.current) return false;
          const n = now.current.lines.findIndex((x) => x.id === l.id) + 1;
          setFailed((f) => ({ ...f, [l.id]: failedWords(e, 'We couldn’t make this voice just now.') }));
          moved = codeOf(e) === 'failed-precondition';
          // Two in a row, or something no other line would get past: the rest would only fail too.
          if (++inARow > 1 || moved || ['resource-exhausted', 'permission-denied', 'unauthenticated', 'invalid-argument'].includes(codeOf(e))) { setError(`We stopped at line ${n}. ${done ? 'The voices that are ready are kept.' : 'Your words are still here.'}`); break; }
        }
      }
    } finally {
      lock.current = false;
      if (mounted.current) setRun(null);
      if (moved) void refresh();
    }
    const whole = !toMake(now.current.lines, now.current, all.current).length;
    if (whole) patch({ back: undefined }); // these are the voices to go back to from now on
    return whole;
  };
  const swapOlder = (l: SpokenLine) => { const k = keyOf(l, now.current), was = older.get(k); if (was) put(k, was); };

  return {
    work, patch, cast, takes, need, ready, key, live, error, setError, note, setNote, failed, run, drafting, options, voices, voiceState, noVoices, refresh, playing, stop, playLine, playVoice,
    hasSample: (voice: string) => hasVoicePreview(voice, sampleOf(voice)),
    draft, useOwn, putBack, rewrite, setLines, change, split, recast, person, addPerson, removePerson, goBack, make, older, swapOlder,
    /** Lines whose voice was left behind by the last change to how people speak or to a voice. */
    lost: work.back ? lostVoices(work.lines, work.back, cast, takes) : 0,
    endAfterThis: () => { ending.current = true; setRun((r) => r && { ...r, ending: true }); },
    busy: !!drafting || live.showing || !!run,
    // Fast and messy is listened to before it goes in: nobody can tell from the words how it will sound.
    unheard: work.way === 'messy' && heard !== key, hear: () => setHeard(key),
    open: (state: ListeningWork, sounds: Map<string, KeptSound>) => {
      const got = new Map<string, SpeechTake>(), was = new Map<string, SpeechTake>();
      for (const [k, x] of sounds) if (!(x instanceof Blob)) (k.startsWith('older|') ? was.set(k.slice(6), x) : got.set(k, x));
      setTakes((all.current = got)); setOlder(was); setFailed({}); setError(''); setNote(''); setWork({ ...startListening(), ...state });
    },
    reset: () => { setTakes((all.current = new Map())); setOlder(new Map()); setFailed({}); setError(''); setNote(''); setWork((w) => ({ ...startListening(), way: w.way })); },
  };
}
export type Listening = ReturnType<typeof useListening>;
