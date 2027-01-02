import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onDevice } from '../devices/base/where';
import { NSelect } from '../components/Select';

// What every recording needs before and while it is made: which microphone and how loud it is, the count of three,
// and the words to read. The Recording editor and Record together share these; the ways to record in a video can too.

// ------------------------------------------------------------ the count-in
type Mode = 'recording' | 'video';
const COUNT = 'll.countIn';
const kept = (): Partial<Record<Mode, boolean>> => { try { return JSON.parse(localStorage.getItem(COUNT) ?? '{}') || {}; } catch { return {}; } };
// Whether to count in, kept in this browser for each kind of recording on its own.
export function useCountChoice(mode: Mode) {
  const [on, set] = useState(() => kept()[mode] === true);
  return [on, (v: boolean) => { set(v); try { localStorage.setItem(COUNT, JSON.stringify({ ...kept(), [mode]: v })); } catch { /* fine */ } }] as const;
}
// Three seconds, one at a time. run() says whether the count ended by itself; stop() ends it early.
export function useCountIn() {
  const [left, setLeft] = useState(0);
  const end = useRef<((done: boolean) => void) | null>(null);
  const run = useCallback(() => new Promise<boolean>((res) => {
    let n = 3;
    setLeft(n);
    const t = window.setInterval(() => (--n ? setLeft(n) : end.current?.(true)), 1000);
    end.current = (done) => { window.clearInterval(t); end.current = null; setLeft(0); res(done); };
  }), []);
  const stop = useCallback(() => end.current?.(false), []);
  useEffect(() => stop, [stop]);
  return { left, run, stop };
}
// The count on the screen: large over the timeline (with a note), or in a line of text.
export const CountIn = ({ words, left, note }: { words: string; left: number; note?: string }) =>
  note === undefined ? <b>{words} {left}…</b> : (
    <div className="sx-count" role="status"><span>{words}</span> <strong key={left}>{left}…</strong> <span>{note}</span></div>
  );

// ------------------------------------------------------------ the microphone
export type Mic = { device: string; noise: boolean; echo: boolean; auto: boolean };
export const openMic = (m: Mic) => navigator.mediaDevices.getUserMedia({ audio: { ...(m.device ? { deviceId: { exact: m.device } } : {}), noiseSuppression: m.noise, echoCancellation: m.echo, autoGainControl: m.auto, channelCount: 1 } });
export const micError = (e: unknown) => onDevice ? 'Recording doesn’t work in this preview.' : ((e as Error).name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in the address bar, then try again.' : (e as Error).name === 'NotReadableError' ? 'Something else is using the microphone. Close it, then try again.' : 'We couldn’t find a microphone.');
export const letGo = (s: MediaStream | null | undefined) => s?.getTracks().forEach((t) => t.stop());

export type Level = '' | 'Good level' | 'Too quiet' | 'Too loud';
export type MicCheck = { on: boolean; name: string; error: string; stream: () => MediaStream | null; listen: (f: (level: number, word: Level) => void) => () => void };
// Open only while it is on; then the microphone is let go, and the browser’s sign for it goes off.
export function useMicCheck(on: boolean, mic: Mic): MicCheck {
  const [state, setState] = useState({ name: '', error: '' });
  const stream = useRef<MediaStream | null>(null);
  const ears = useRef(new Set<(level: number, word: Level) => void>());
  const { device, noise, echo, auto } = mic;
  useEffect(() => {
    if (!on) return;
    let live = true, timer = 0, ctx: AudioContext | null = null;
    openMic({ device, noise, echo, auto }).then((s) => {
      if (!live) return letGo(s);
      stream.current = s;
      setState({ name: s.getAudioTracks()[0]?.label || 'Default microphone', error: '' });
      ctx = new AudioContext();
      void ctx.resume();
      const an = ctx.createAnalyser(), buf = new Float32Array(an.fftSize = 2048);
      ctx.createMediaStreamSource(s).connect(an);
      // The word goes by the loudest moment of the last second and a half, so a pause for breath isn’t “Too quiet”.
      const last: number[] = [];
      timer = window.setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let pk = 0;
        for (const v of buf) pk = Math.max(pk, Math.abs(v));
        last.push(pk);
        if (last.length > 18) last.shift();
        const top = Math.max(...last), word: Level = last.length < 5 ? '' : top >= 0.97 ? 'Too loud' : top < 0.06 ? 'Too quiet' : 'Good level';
        ears.current.forEach((f) => f(pk, word));
      }, 80);
    }).catch((e) => live && setState({ name: '', error: micError(e) }));
    return () => {
      live = false;
      window.clearInterval(timer);
      letGo(stream.current);
      stream.current = null;
      void ctx?.close();
      setState({ name: '', error: '' });
    };
  }, [on, device, noise, echo, auto]);
  return useMemo(() => ({ on, ...state, stream: () => stream.current, listen: (f) => { ears.current.add(f); return () => void ears.current.delete(f); } }), [on, state]);
}
// The level as it moves, and what it means.
export function MicMeter({ check, word = true }: { check: MicCheck; word?: boolean }) {
  const [now, set] = useState<{ level: number; word: Level }>({ level: 0, word: '' });
  useEffect(() => { set({ level: 0, word: '' }); return check.listen((level, w) => set({ level, word: w })); }, [check]);
  const pct = Math.round(Math.min(1, now.level) * 100);
  return (
    <span className="sx-level">
      <span className="daw-meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={now.word || 'Listening'}><span style={{ width: pct + '%' }} className={now.level > 0.97 ? 'hot' : ''} /></span>
      {word && <b className={now.word === 'Good level' ? 'good' : now.word === 'Too loud' ? 'loud' : ''}>{now.word || 'Say something'}</b>}
    </span>
  );
}
// Which microphone.
export function MicInput({ mic, mics, onChange, label = 'Input' }: { mic: Mic; mics: MediaDeviceInfo[]; onChange: (m: Mic) => void; label?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <NSelect value={mic.device} onChange={(e) => onChange({ ...mic, device: e.target.value })}>
        <option value="">Default microphone</option>
        {mics.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `Microphone ${i + 1}`}
          </option>
        ))}
      </NSelect>
    </label>
  );
}

// ------------------------------------------------------------ reading from a script
// The line to read, large, with the ones around it. now: which line; reading is false in a pause between two lines.
export function Prompter({ lines, now, reading = true, note }: { lines: { id: string; who?: string; text: string }[]; now: number; reading?: boolean; note: string }) {
  const from = Math.max(0, now - 1);
  return (
    <div className="sx-prompter" aria-live="polite">
      {lines.slice(from, Math.max(0, now) + 3).map((l, k) => (
        <p key={l.id} className={from + k < now ? 'done' : from + k === now && reading ? 'now' : ''}>
          {l.who && <b>{l.who}: </b>}
          {l.text}
        </p>
      ))}
      <span>{note}</span>
    </div>
  );
}
