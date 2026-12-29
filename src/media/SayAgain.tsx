import './say-again.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { atRate } from '../lib/audioEncode';
import { voiceSpans, type Span } from '../lib/listening';
import type { Project } from '../lib/mix';
import { matchGain, onlyPart, replacePart, spokenPart, takePart, type SayPart } from '../lib/resay';
import { decodeSound, peakIndex, toMono } from '../lib/sound';
import type { Mixer } from '../lib/soundJobs';
import { spoken } from './phone/takeTimes';
import { CountIn, letGo, MicInput, MicMeter, micError, openMic, useCountIn, useMicCheck, type Mic } from './TakeCheck';
import { PlayIcon } from './Timeline';
import { loudOf } from './wave';

// One sentence of a recording, recorded again: the seconds before it play, the count of three, the take, then the old
// one and the new one side by side. Nothing in the recording changes until “Keep the new one”.

const BEFORE = 3, AROUND = 1.2, MOST = 60;
export type NewTake = { samples: Float32Array; a: number; b: number; gain: number };
type Stage = 'ready' | 'before' | 'count' | 'rec' | 'reading' | 'choose';

export function SayAgain({ parts, track, voice, project, sources, mix, rate, mixer, ac, mic, mics, onMic, onKeep, onClose }: {
  parts: SayPart[]; track: string; /** Where this track has a voice. */ voice: Span[];
  project: Project; sources: Record<string, Float32Array>; mix: Float32Array | null; rate: number; mixer: () => Mixer; ac: () => AudioContext;
  mic: Mic; mics: MediaDeviceInfo[]; onMic: (m: Mic) => void;
  onKeep: (at: Span, take: NewTake) => void; onClose: () => void;
}) {
  const [which, setWhich] = useState(0), part = parts[which], words = !!part.text;
  const [a, b] = useMemo<Span>(() => (words ? spokenPart(voice, part.a, part.b, part.room[0], part.room[1]) : [part.a, part.b]), [part]); // eslint-disable-line react-hooks/exhaustive-deps
  const [stage, setStage] = useState<Stage>('ready'), [error, setError] = useState(''), [secs, setSecs] = useState(0);
  const [both, setBoth] = useState<{ old: Float32Array; now: Float32Array; take: NewTake } | null>(null), [playing, setPlaying] = useState<'' | 'old' | 'now'>('');
  const check = useMicCheck(stage !== 'choose', mic), count = useCountIn();
  const live = useRef(true), run = useRef(0), node = useRef<AudioBufferSourceNode | null>(null), recorder = useRef<MediaRecorder | null>(null);

  const quiet = () => { const n = node.current; node.current = null; if (n) { n.onended = null; try { n.stop(); } catch { /* it had ended */ } } setPlaying(''); };
  /** Plays to its end, or until something else plays. */
  const play = (x: Float32Array, done: () => void) => {
    quiet();
    const c = ac(), s = c.createBufferSource(), buf = c.createBuffer(1, Math.max(1, x.length), rate);
    buf.getChannelData(0).set(x);
    s.buffer = buf;
    s.connect(c.destination);
    s.onended = () => { if (node.current === s) { node.current = null; done(); } };
    node.current = s;
    void c.resume();
    s.start();
  };
  const drop = () => { const r = recorder.current; recorder.current = null; if (r) { r.onstop = null; if (r.state !== 'inactive') r.stop(); letGo(r.stream); } };
  useEffect(() => { live.current = true; return () => { live.current = false; run.current++; quiet(); drop(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (stage !== 'rec') return;
    const from = performance.now(), t = window.setInterval(() => { const s = (performance.now() - from) / 1000; setSecs(s); if (s >= MOST) finish(); }, 200);
    return () => window.clearInterval(t);
  }, [stage]);

  const back = (why = '') => { run.current++; quiet(); count.stop(); drop(); setBoth(null); setError(why); setStage('ready'); };
  const start = async () => {
    const mine = ++run.current, still = () => live.current && run.current === mine;
    quiet(); setError(''); setBoth(null); setSecs(0);
    // The seconds before it, so the new words follow on from the old ones.
    const lead = mix?.slice(Math.max(0, Math.round((a - BEFORE) * rate)), Math.round(a * rate));
    if (lead && lead.length > rate * 0.3) { setStage('before'); await new Promise<void>((res) => play(lead, res)); if (!still()) return; }
    setStage('count');
    if (!(await count.run()) || !still()) return;
    let stream: MediaStream | undefined;
    try {
      stream = check.stream()?.clone() ?? (await openMic(mic));
      if (!still()) return letGo(stream);
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined), chunks: Blob[] = [], own = stream;
      r.ondataavailable = (e) => void (e.data.size && chunks.push(e.data));
      r.onstop = () => { letGo(own); void read(new Blob(chunks, { type: r.mimeType || 'audio/webm' }), still); };
      r.start(250);
      recorder.current = r;
      setStage('rec');
    } catch (e) { letGo(stream); if (still()) back(micError(e)); }
  };
  const finish = () => { const r = recorder.current; if (!r) return; recorder.current = null; setStage('reading'); r.stop(); };
  const read = async (blob: Blob, still: () => boolean) => {
    try {
      const sound = await decodeSound(blob);
      let x = toMono(sound);
      if (sound.sampleRate !== rate) x = await atRate(x, sound.sampleRate, rate);
      if (!still()) return;
      const idx = peakIndex(x), long = x.length / rate, whole = { id: 'take', src: 'take', a: 0, b: long, at: 0, gain: 1, fx: '' as const, fadeIn: 0, fadeOut: 0 };
      const said = takePart(voiceSpans(whole, loudOf(idx), idx.block / rate), long);
      if (!said) return back('We couldn’t hear a voice in the new take. Move closer to the microphone and try again. The recording hasn’t changed.');
      // As loud as the rest of this voice; the old words themselves when there is nothing else to go by.
      const tr = project.tracks.find((t) => t.id === track)!, level = (clips: typeof tr.clips) => mixer().loudness({ ...tr, clips }, { ...sources, take: x });
      const rest = replacePart(project, track, a, b, { src: '-', a: 0, b: b - a, gain: 1 }, () => 'x' + Math.random()).tracks.find((t) => t.id === track)!.clips.filter((c) => c.src !== '-' && c.src !== 'silence');
      const old = onlyPart({ ...project, tracks: [tr] }, a, b).tracks[0].clips;
      const want = (rest.length ? await level(rest) : null) ?? (await level(old)), is = await level([{ ...whole, a: said[0], b: said[1], fx: old[0]?.fx ?? '' }]);
      let peak = 0;
      for (let i = Math.round(said[0] * rate); i < Math.min(x.length, Math.round(said[1] * rate)); i++) peak = Math.max(peak, Math.abs(x[i]));
      const take: NewTake = { samples: x, a: said[0], b: said[1], gain: matchGain(want, is, peak) };
      // Each one as it sounds in the recording, with a little around it.
      const from = Math.max(0, a - AROUND), now = replacePart(project, track, a, b, { src: 'take', a: take.a, b: take.b, gain: take.gain }, () => 'y' + Math.random());
      const hear = (p: Project, to: number) => mixer().once(onlyPart(p, from, to + AROUND), { ...sources, take: x });
      const pair = { old: await hear(project, b), now: await hear(now, a + said[1] - said[0]), take };
      if (!still()) return;
      setBoth(pair);
      setStage('choose');
    } catch (e) { console.warn(e); if (still()) back('We couldn’t read the new take. Try again. The recording hasn’t changed.'); }
  };
  const listen = (k: 'old' | 'now') => { if (playing === k) return quiet(); play(both![k], () => setPlaying('')); setPlaying(k); };
  const one = words ? 'sentence' : 'part';
  const actions = stage === 'choose' ? (
    <>
      <button type="button" className="btn" onClick={onClose}>Keep the old one</button>
      <button type="button" className="btn" onClick={() => void start()}>Try again</button>
      <button type="button" className="btn primary" onClick={() => { quiet(); onKeep([a, b], both!.take); }}>Keep the new one</button>
    </>
  ) : stage === 'ready' ? <button type="button" className="btn primary" disabled={!!check.error || !mix} onClick={() => void start()}>Record the {one}</button>
    : stage === 'rec' ? <button type="button" className="btn primary" autoFocus onClick={finish}>Stop recording</button>
      : <button type="button" className="btn" disabled={stage === 'reading'} onClick={() => back()}>Stop</button>;
  return (
    <Window title={`Record this ${one} again`} size="md" steady className="ra" bodyClassName="ra-body" outsideCloses={false} onClose={onClose} actions={actions}>
      {parts.length > 1 && (
        <div className="ra-which" role="group" aria-label="Which sentence">
          {parts.map((x, i) => <button key={i} type="button" aria-pressed={i === which} disabled={stage !== 'ready' && stage !== 'choose'} onClick={() => { back(); setWhich(i); }}>{x.text}</button>)}
        </div>
      )}
      {parts.length < 2 && <p className={'ra-say' + (words ? '' : ' none')}>{words ? part.text : `The part you chose is ${spoken(Math.max(1, Math.round(b - a)))} long.`}</p>}
      <div className="ra-now" aria-live="polite">
        {stage === 'ready' ? (
          <>
            <p>{a > 0.3 ? `You’ll hear the seconds before the ${one}. Then the count of three starts, and you say the ${one}.` : `After the count of three, say the ${one}.`}</p>
            {(error || check.error) && <p className="hint warn" role="alert">{error || check.error}</p>}
            <div className="ra-mic"><MicInput label="Microphone" mic={mic} mics={mics} onChange={onMic} />{!check.error && <MicMeter check={check} />}</div>
          </>
        ) : stage === 'before' ? <p className="ra-big">Listen to the seconds before the {one}…</p>
          : stage === 'count' ? <p className="ra-big"><CountIn words={`Say the ${one} in`} left={count.left} /></p>
            : stage === 'rec' ? <><p className="ra-big"><i className="ra-dot" aria-hidden="true" />Say the {one} now</p><div className="ra-mic"><MicMeter check={check} /><time>{Math.floor(secs / 60)}:{String(Math.floor(secs % 60)).padStart(2, '0')}</time></div></>
              : stage === 'reading' ? <p className="ra-big">Getting the new one ready…</p>
                : (
                  <>
                    <div className="ra-both">
                      {(['old', 'now'] as const).map((k) => (
                        <button key={k} type="button" className="ra-take" aria-pressed={playing === k} aria-label={`${playing === k ? 'Stop' : 'Play'} ${k === 'old' ? 'the old one' : 'the new one'}`} onClick={() => listen(k)}>
                          <span>{playing === k ? <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg> : <PlayIcon size={16} />}</span><b>{k === 'old' ? 'The old one' : 'The new one'}</b><i>{spoken(Math.max(1, Math.round(k === 'old' ? b - a : both!.take.b - both!.take.a)))}</i>
                        </button>
                      ))}
                    </div>
                    <p className="hint">The new one is as loud as the rest of the voice. Everything after the {one} moves to fit.</p>
                  </>
                )}
      </div>
    </Window>
  );
}
/** The microphone on a line of the script. */
export const SayAgainButton = ({ label, off, onClick }: { label: string; off?: boolean; onClick: () => void }) => <button type="button" className="sx-sayagain" aria-label={label} data-tip={label} disabled={off} onClick={onClick}><UiIcon name="mic" size={16} /></button>;
