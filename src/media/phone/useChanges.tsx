import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { askChoice } from '../../lib/ask';
import { canEven, isSilence } from '../../lib/listening';
import { clipEnd, type Line, type Project } from '../../lib/mix';
import { scriptRows } from '../../lib/recordingScript';
import { voicedLines } from '../../lib/remake';
import { replacePart, sayParts, type SayPart } from '../../lib/resay';
import { openMixer, type Mixer } from '../../lib/soundJobs';
import { newId } from '../../lib/tasks';
import { nothingToTidy, tidied, tidyPlan, tidyUp, toTidy } from '../../lib/tidy';
import { Stuck } from '../keeper';
import { SayAgain, type NewTake } from '../SayAgain';
import type { Mic } from '../TakeCheck';
import { putShape, reshape, voiceIn, type Home, type Shape } from './takes';

// What a teacher can change in a recording on a phone: Tidy up, and one sentence recorded again, straight after recording
// or when the recording is opened later. Each change can be undone, and every sound that was recorded stays whole.

export const IN_FILES = 'This recording is in My Files. To cut the recording or add sounds, use a computer.';
export const IN_LESSON = 'A lesson plays this recording now. To change the recording, use a computer.';
export const NOT_SENT = 'We couldn’t put your change in My Files. Keep this page open, and we’ll keep trying.';
const ELSEWHERE = 'This recording was changed somewhere else, so your change wasn’t kept. Open the recording again to hear the newest version.';
export const askLeaveChange = async (go: () => void) => {
  if ((await askChoice('Leave before your change is in My Files? The recording stays as it was before the change. You can’t undo this.', { ok: 'Leave', cancel: 'Stay here', danger: true })) === 'ok') go();
};

/** A recording whose sounds aren’t here yet: its project, and how to fetch them. They come with the first change. */
export type Offer = { p: Project; /** All of it is AI voices. */ aiMade?: boolean; open: (mixer: (rate: number) => Mixer) => Promise<{ shape: Shape; home: Home }> };
/** Whether somebody recorded this line, so it can be said again. An AI voice makes its line again, on a computer. */
const recorded = (p: Project, l: Line, ai: Set<string>) => {
  const id = trackOf(p, l), t = p.tracks.find((x) => x.id === id);
  return !!t && !l.untimed && !ai.has(l.id) && canEven(t) && !t.room && t.clips.some((c) => !isSilence(c) && c.at < l.b - 0.02 && clipEnd(c) > l.a + 0.02);
};
const trackOf = (p: Project, l: Line) => (l.track && p.tracks.some((t) => t.id === l.track) ? l.track : p.tracks.find((t) => t.kind === 'voice')?.id);
const plansFor = (x: Shape, rate: number) => tidyPlan(x.heard.project, voiceIn(x, rate));

export function useChanges(/** The recording sounds different now. */ worn: (x: Shape) => void, /** There is something to put in My Files. */ keep: () => void, offer: Offer | null = null) {
  // shape is the recording as it is now, keptAs what My Files has.
  const [shape, setShape] = useState<Shape | null>(null), [undo, setUndo] = useState<{ words: string; was: Shape }[]>([]);
  const [busy, setBusy] = useState(''), [failed, setFailed] = useState(''), [told, setTold] = useState(''), [stopped, setStopped] = useState('');
  const now = useRef<Shape | null>(null), keptAs = useRef<Shape | null>(null), home = useRef<Home | null>(null), alive = useRef(true), at = useRef(false);
  const mixer = useRef<Mixer | null>(null), sound = useRef<AudioContext | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; mixer.current?.close(); mixer.current = null; void sound.current?.close(); sound.current = null; }; }, []);
  const theMixer = (rate = home.current!.rate) => (mixer.current ??= openMixer(rate));
  const begin = (x: Shape, h: Home) => { home.current = h; now.current = keptAs.current = x; setShape(x); };
  const wear = (x: Shape) => { now.current = x; setShape(x); worn(x); };

  // One thing at a time. The first one fetches the sounds.
  const run = async (go: (x: Shape) => Promise<void> | void, sorry: string) => {
    if (at.current) return;
    at.current = true; setFailed(''); setTold('');
    try {
      if (!now.current) {
        setBusy('Getting the recording ready…');
        const got = await offer!.open(theMixer);
        if (!alive.current) return;
        begin(got.shape, got.home);
      }
      await go(now.current!);
    } catch (e) {
      console.warn(e);
      if (alive.current) setFailed(now.current ? sorry : 'We couldn’t get the recording ready. Check your connection and try again. Your recording is as it was.');
    } finally { at.current = false; if (alive.current) setBusy(''); }
  };
  const change = async (was: Shape, p: Project, words: string, more?: { id: string; samples: Float32Array; name: string }) => {
    setBusy('Changing the recording…');
    const x = await reshape(was, p, home.current!.rate, theMixer(), more);
    if (!alive.current) return;
    setUndo((u) => [...u, { words, was }]);
    wear(x); keep();
  };
  const tidy = () => void run(async (x) => {
    const plan = plansFor(x, home.current!.rate);
    if (nothingToTidy(plan)) return setTold(toTidy(plan));
    await change(x, tidyUp(x.p, plan, newId), tidied(plan));
  }, 'We couldn’t tidy up the recording. Try again. Your recording is as it was.');

  const [saying, setSaying] = useState<{ track: string; parts: SayPart[]; voice: [number, number][] } | null>(null);
  const [mic, setMic] = useState<Mic>({ device: '', noise: true, echo: true, auto: false }), [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const say = (id: string) => void run((x) => {
    const p = x.p, l = p.lines.find((y) => y.id === id), track = l && trackOf(p, l), t = x.heard.project.tracks.find((y) => y.id === track);
    if (!l || !t) return;
    const voice = t.clips.filter((c) => !isSilence(c)).flatMap(voiceIn(x, home.current!.rate)).sort((a, b) => a[0] - b[0]);
    void navigator.mediaDevices.enumerateDevices().then((d) => { if (alive.current) setMics(d.filter((y) => y.kind === 'audioinput')); }).catch(() => {});
    setSaying({ track: t.id, voice, parts: sayParts(l, p.lines.filter((y) => trackOf(p, y) === t.id), voice) });
  }, 'We couldn’t open this sentence. Try again. Your recording is as it was.');
  const said = ([a, b]: [number, number], take: NewTake) => {
    const id = newId(), track = saying!.track;
    setSaying(null);
    void run((x) => change(x, replacePart(x.p, track, a, b, { src: id, a: take.a, b: take.b, gain: take.gain }, newId), 'The new sentence is in the recording.', { id, samples: take.samples, name: 'Recorded again' }), 'We couldn’t put the new sentence in the recording. Try again. Your recording is as it was.');
  };

  const plan = useMemo(() => (shape ? plansFor(shape, home.current!.rate) : null), [shape]);
  const p = shape?.p ?? offer?.p ?? null;
  const lines = useMemo(() => { if (!p) return []; const ai = new Set(voicedLines(p, offer?.aiMade).map((l) => l.id)); return scriptRows(p).map((r) => { const l = p.lines.find((x) => x.id === r.id); return l && recorded(p, l, ai) ? l.id : ''; }); }, [p, offer?.aiMade]);
  // Before its sounds are here nobody knows how much silence there is. One whose voices are even has been tidied up.
  const rough = !!p && p.tracks.some((t) => canEven(t) && !t.even && t.clips.some((c) => !isSilence(c)));
  const last = undo[undo.length - 1];
  const cards: { words: string; label?: string; go?: () => void }[] = stopped || !p ? [] : [
    ...(failed ? [{ words: failed }] : []),
    ...(busy ? [{ words: busy }] : last ? [{ words: last.words, label: 'Undo', go: () => { wear(last.was); setUndo(undo.slice(0, -1)); setFailed(''); keep(); } }] : told ? [{ words: told }] : []),
    ...(busy || !(plan ? !nothingToTidy(plan) : rough) ? [] : [{ words: plan ? toTidy(plan) : 'Tidy up cuts the silence at the start and the end, and makes the volume even.', label: 'Tidy up', go: tidy }]),
  ];
  const window: ReactNode = saying && shape && <SayAgain {...saying} project={shape.heard.project} sources={shape.heard.sources} mix={shape.mix} rate={home.current!.rate} mixer={theMixer} ac={() => (sound.current ??= new AudioContext())} mic={mic} mics={mics} onMic={setMic} onKeep={said} onClose={() => setSaying(null)} />;

  return {
    begin, shape, cards, window, stopped,
    onAgain: stopped || !p || busy ? undefined : (i: number) => (lines[i] ? () => say(lines[i]) : undefined),
    dirty: () => now.current !== keptAs.current,
    /** What is on the screen, into My Files. */
    put: async (uid: string, archiveId: string) => {
      const x = now.current;
      if (!x || x === keptAs.current) return;
      try { await putShape(uid, archiveId, x, home.current!); keptAs.current = x; }
      catch (e) {
        if (!(e instanceof Stuck) || (e.why !== 'used' && e.why !== 'changed')) throw e;
        // Learners hear what My Files has, so the screen goes back to that.
        now.current = keptAs.current;
        if (alive.current && keptAs.current) { wear(keptAs.current); setUndo([]); setStopped(e.why === 'used' ? IN_LESSON : ELSEWHERE); }
      }
    },
  };
}
