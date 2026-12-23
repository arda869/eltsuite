import './listening.css';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { longPauses, pausePoints, slowLength, slowName, spokenLines, voiceSpans, type Span } from '../lib/listening';
import { evenGain } from '../lib/loudness';
import { type Clip, type Marker, type Project, type Track } from '../lib/mix';
import type { PeakIndex } from '../lib/sound';
import { short } from './Timeline';
import { sourcePeaks } from './wave';

// The listening tools of the Recording editor: pause points, even voices, gaps to repeat, long pauses and a slower
// copy, in the settings under “The whole sound”; and the small windows they open. SoundEditor.tsx does the work.

export type Level = { key: string; lufs: number | null };
export const canEven = (t: Track) => t.kind === 'voice' && !t.music && !t.songRole;
// What a track’s loudness depends on: its clips, not its own volume.
export const levelKey = (t: Track) => JSON.stringify(t.clips.map((c) => [c.src, c.a, c.b, c.at, c.gain, c.fx, c.fadeIn, c.fadeOut]));
const lufs = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n).toFixed(0)}`;

const louds = new WeakMap<PeakIndex, Float32Array>();
const loudOf = (idx: PeakIndex) => {
  let y = louds.get(idx);
  if (!y) louds.set(idx, (y = idx.max.map((v, i) => Math.max(v, -idx.min[i]))));
  return y;
};
// Where each clip has a voice in it, found from the highest points of its sound; null until those are worked out.
function useVoices(p: Project, sources: Record<string, Float32Array>, rate: number) {
  const [peaks, setPeaks] = useState<Map<Float32Array, PeakIndex>>(new Map());
  const need = useMemo(() => [...new Set(p.tracks.filter((t) => t.kind === 'voice' && !t.music).flatMap((t) => t.clips.map((c) => c.src)))].filter((s) => s !== 'silence' && sources[s]).map((s) => sources[s]), [p, sources]);
  useEffect(() => {
    const offs = need.filter((x) => !peaks.has(x)).map((x) => sourcePeaks(x, (idx) => setPeaks((m) => new Map(m).set(x, idx))));
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need]);
  const known = useRef(new WeakMap<Clip, { idx: PeakIndex; spans: Span[] }>());
  return useMemo(() => {
    if (need.some((x) => !peaks.has(x))) return null;
    return (c: Clip): Span[] => {
      const idx = peaks.get(sources[c.src]);
      if (!idx) return [];
      const had = known.current.get(c);
      if (had?.idx === idx) return had.spans;
      const spans = voiceSpans(c, loudOf(idx), idx.block / rate);
      known.current.set(c, { idx, spans });
      return spans;
    };
  }, [need, peaks, sources, rate]);
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="lt-part"><h5>{title}</h5>{children}</section>;

export function ListeningTools({ p, heard, rate, levels, onMarker, onOpenMarker, onEven, onRepeats, onShorten, onSlower }: {
  p: Project;
  heard: { project: Project; sources: Record<string, Float32Array> };
  rate: number;
  levels: Record<string, Level>;
  onMarker: () => void;
  onOpenMarker: (m: Marker) => void;
  onEven: (on: boolean) => void;
  onRepeats: (how: 'line' | number) => void;
  onShorten: (pauses: Span[], keep: number) => void;
  onSlower: (speed: number) => void;
}) {
  const points = pausePoints(p), voices = p.tracks.filter((t) => canEven(t) && t.clips.some((c) => c.src !== 'silence'));
  const spoken = spokenLines(p).length > 0;
  const [gap, setGap] = useState('3');
  const [keep, setKeep] = useState(0.5);
  const [speed, setSpeed] = useState(0.9);
  const voicesIn = useVoices(heard.project, heard.sources, rate);
  const pauses = useMemo(() => (voicesIn ? longPauses(heard.project, voicesIn, keep) : null), [heard.project, voicesIn, keep]);
  const evens = voices.filter((t) => t.even);
  return (
    <div className="lt">
      <h4>Listening tools</h4>
      <Part title="Markers">
        <button type="button" className="btn small-btn lt-fit" onClick={onMarker}><UiIcon name="flag" size={13} /> Add a marker <kbd>P</kbd></button>
        {points.length > 0 ? (
          <>
            <span className="hint">Pause points. The learner’s player stops at each one.</span>
            <ol className="lt-points">
              {points.map((m) => <li key={m.id}><button type="button" onClick={() => onOpenMarker(m)}><b>{short(m.t)}</b><span>{m.ask?.trim() || m.name}</span></button></li>)}
            </ol>
          </>
        ) : <span className="hint">Click a marker to make it a pause point. The learner’s player stops there for a question.</span>}
      </Part>
      {voices.length > 0 && (
        <Part title="Voices">
          <label className="switch-row"><span>Even out voices</span><input type="checkbox" role="switch" checked={evens.length === voices.length} onChange={(e) => onEven(e.target.checked)} /></label>
          {evens.length > 0 ? (
            <dl className="lt-levels">
              {evens.map((t) => <div key={t.id}><dt>{t.name}</dt><dd><Levels track={t} level={levels[t.id]} /></dd></div>)}
            </dl>
          ) : <span className="hint">Brings a quiet speaker up to a loud one. Your volume sliders still work on top.</span>}
        </Part>
      )}
      <Part title="Gaps to repeat">
        <span className="lt-row">
          <NSelect aria-label="How long each gap is" value={gap} disabled={!spoken} onChange={(e) => setGap(e.target.value)}>
            <option value="line">As long as the line</option>
            {Array.from({ length: 10 }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1} {i ? 'seconds' : 'second'}</option>)}
          </NSelect>
          <button type="button" className="btn small-btn" aria-label="Add gaps to repeat" disabled={!spoken} onClick={() => onRepeats(gap === 'line' ? 'line' : Number(gap))}>Add</button>
        </span>
        <span className="hint">{spoken ? 'A silence after each line, so learners can say it again.' : 'Add a script first, so we know where each line ends.'}</span>
      </Part>
      <Part title="Shorten pauses">
        <span className="daw-lab" id="lt-keep">Longest pause to keep</span>
        <span className="daw-row">
          <input type="range" min={0.3} max={1} step={0.1} value={keep} aria-labelledby="lt-keep" aria-valuetext={`${keep.toFixed(1)} seconds`} onChange={(e) => setKeep(Math.round(Number(e.target.value) * 10) / 10)} />
          <b className="daw-val">{keep.toFixed(1)} s</b>
        </span>
        <span className="lt-row">
          <button type="button" className="btn small-btn" disabled={!pauses?.length} onClick={() => pauses && onShorten(pauses, keep)}>Shorten pauses</button>
          <span className="hint" role="status">{!pauses ? 'Looking for pauses…' : pauses.length ? `${pauses.length} ${pauses.length === 1 ? 'pause' : 'pauses'} longer than ${keep.toFixed(1)} s` : `No pauses longer than ${keep.toFixed(1)} s`}</span>
        </span>
      </Part>
      <Part title="A slower version">
        <span className="lt-row">
          <Speeds value={speed} onChange={setSpeed} />
          <button type="button" className="btn small-btn" aria-label="Make a slower version" onClick={() => onSlower(speed)}>Make</button>
        </span>
        <span className="hint">For a lower level. It is a new recording, and this one stays as it is.</span>
      </Part>
    </div>
  );
}

// How loud a voice is, and what evening it out makes it.
export function Levels({ track, level }: { track: Track; level?: Level }) {
  if (!track.clips.length) return <>No sound yet</>;
  if (!level) return <>Measuring…</>;
  if (level.lufs === null) return <>Too quiet to measure</>;
  const after = level.lufs + 20 * Math.log10(evenGain(level.lufs));
  return <><span className="sr">From {lufs(level.lufs)} to {lufs(after)} LUFS</span><span aria-hidden="true">{lufs(level.lufs)} → {lufs(after)} LUFS</span></>;
}

const Speeds = ({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) => (
  <span className="seg small-seg" role="group" aria-label="Speed">
    {[0.9, 0.8].map((s) => <button key={s} type="button" disabled={disabled} aria-pressed={value === s} className={value === s ? 'on' : ''} onClick={() => onChange(s)}>{Math.round(s * 100)}%</button>)}
  </span>
);

export function SlowerWindow({ p, title, speed: first, onMake, onClose }: { p: Project; title: string; speed: number; onMake: (speed: number, step: (p: number) => void, off: () => boolean) => Promise<void>; onClose: () => void }) {
  const [speed, setSpeed] = useState(first);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState('');
  const off = useRef(false);
  useEffect(() => { off.current = false; return () => { off.current = true; }; }, []);
  const make = async () => {
    setError('');
    setDone(0);
    try { await onMake(speed, (q) => off.current || setDone(q), () => off.current); }
    catch (e) { console.error(e); setError('We couldn’t make the slower version. Try again. Your recording is still here.'); setDone(null); }
  };
  const busy = done !== null;
  return (
    <Window kicker="Media Editor" title="Make a slower version" onClose={onClose} size="sm"
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void make()}>Make a slower version</button>
      </>}>
      <div className="lt-slow">
        <span className="lt-row"><b>Speed</b><Speeds value={speed} onChange={setSpeed} disabled={busy} /></span>
        <span className="hint">The voices keep their pitch.</span>
        <p>“{slowName(title, speed)}” · {short(slowLength(p, speed))}. {pausePoints(p).length ? 'Pause points move with the speech.' : ''}</p>
        {busy && <span className="lt-busy" role="status"><span className="lt-bar" aria-hidden="true"><i style={{ width: `${Math.round(done * 100)}%` }} /></span>Making a slower version… {Math.round(done * 100)}%</span>}
        {error && <span className="error" role="alert">{error}</span>}
      </div>
    </Window>
  );
}

// The card of a marker, under its flag. It stays inside the window and scrolls when there is little room.
export const WAITS = [{ s: 0, label: 'Until they press Play on' }, { s: 5, label: '5 seconds' }, { s: 10, label: '10 seconds' }, { s: 20, label: '20 seconds' }];
export function MarkerCard({ marker: m, at, full, onChange, onDelete, onClose }: { marker: Marker; at: () => DOMRect | undefined; full: boolean; onChange: (patch: Partial<Marker>, group?: string) => void; onDelete: () => void; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({ opacity: 0 });
  const id = useId();
  const put = () => {
    const r = at(), w = card.current?.offsetWidth ?? 320;
    if (!r) return;
    const top = Math.min(r.bottom + 6, Math.max(8, window.innerHeight - 260));
    setPlace({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top, maxHeight: window.innerHeight - top - 8 });
  };
  useLayoutEffect(put, [m.t, m.pause]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    card.current?.querySelector('input')?.focus();
    const away = (e: MouseEvent) => { const el = e.target as HTMLElement; if (!card.current?.contains(el) && !el.closest('.sx-flag, .sel-list')) latest.current(); };
    document.addEventListener('mousedown', away);
    let later = 0;
    const moved = () => { put(); window.clearTimeout(later); later = window.setTimeout(put, 120); }; // the flags settle after the window
    window.addEventListener('resize', moved);
    return () => { document.removeEventListener('mousedown', away); window.removeEventListener('resize', moved); window.clearTimeout(later); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div ref={card} className="sx-card" style={place} role="dialog" aria-label={`${m.pause ? 'Pause point' : 'Marker'} at ${short(m.t)}`} data-own-keys="" onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) e.preventDefault(), e.stopPropagation(), onClose(); }}>
      <span className="sx-card-h"><strong>{m.pause ? 'Pause point' : 'Marker'} · {short(m.t)}</strong><button type="button" className="sx-x" onClick={onClose} aria-label="Close">×</button></span>
      <label className="field"><span>Name</span><input type="text" value={m.name} maxLength={80} onChange={(e) => onChange({ name: e.target.value }, 'mn' + m.id)} /></label>
      <label className={'switch-row' + (full && !m.pause ? ' off' : '')}><span>Pause point</span><input type="checkbox" role="switch" disabled={full && !m.pause} checked={!!m.pause} onChange={(e) => onChange({ pause: e.target.checked })} /></label>
      {full && !m.pause && <span className="hint">This recording has 50 pause points, which is the most it can have.</span>}
      {m.pause && (
        <>
          <label className="field"><span>Question for learners (optional)</span><textarea rows={2} maxLength={500} value={m.ask ?? ''} onChange={(e) => onChange({ ask: e.target.value }, 'mq' + m.id)} /></label>
          <span className="field"><span id={id}>The player waits</span>
            <NSelect aria-label="The player waits" value={m.wait ?? 0} onChange={(e) => onChange({ wait: Number(e.target.value) || undefined })}>{WAITS.map((w) => <option key={w.s} value={w.s}>{w.label}</option>)}</NSelect>
          </span>
          <label className="switch-row"><span>Learners write an answer</span><input type="checkbox" role="switch" checked={!!m.answer} onChange={(e) => onChange({ answer: e.target.checked || undefined })} /></label>
          {m.answer && <span className="hint">One line, kept with their other answers. It isn’t marked.</span>}
        </>
      )}
      <button type="button" className="btn small-btn lt-fit" onClick={onDelete}><UiIcon name="trash" size={13} /> Delete</button>
    </div>,
    document.body,
  );
}

// Everything a recording can be taken out as. A file being made says so in its own row.
export type FileKind = 'mp3' | 'wav' | 'txt' | 'vtt' | 'srt';
export function DownloadCard({ mp3, wav, busy, error, onGet, onClose }: { mp3: string; wav: string; busy: FileKind | ''; error: string; onGet: (k: FileKind) => void; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const latest = useRef(onClose);
  latest.current = onClose;
  const [room, setRoom] = useState<number>();
  useLayoutEffect(() => {
    const put = () => setRoom(window.innerHeight - card.current!.getBoundingClientRect().top - 8);
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, []);
  useEffect(() => {
    card.current?.querySelector('button')?.focus();
    const away = (e: MouseEvent) => { if (!card.current?.contains(e.target as Node)) latest.current(); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);
  const row = (k: FileKind, label: string, hint: string) => (
    <button key={k} type="button" className="lt-file" disabled={!!busy} onClick={() => onGet(k)}><b>{label}</b><span>{busy === k ? 'Getting it ready…' : hint}</span></button>
  );
  return (
    <div ref={card} className="sx-savepop lt-files" style={{ maxHeight: room }} role="dialog" aria-label="Download">
      <strong>The whole sound</strong>
      {row('mp3', 'MP3', mp3)}
      {row('wav', 'WAV', `The best quality, a bigger file · ${wav}`)}
      <strong>Words</strong>
      {row('txt', 'The script', 'Text, with speakers')}
      {row('vtt', 'Captions · WebVTT', 'For web pages and video players')}
      {row('srt', 'Captions · SRT', 'For other video editors')}
      <span className="hint">Sound cues like (cups and spoons) go into the captions too.</span>
      <span className="hint">Downloads are made from what you see now, saved or not.</span>
      {error && <span className="hint warn" role="alert">{error}</span>}
      <span className="sr" role="status">{busy ? 'Getting it ready…' : ''}</span>
    </div>
  );
}

// Background noise between the three settings: it cleans when the slider is let go.
export function NoiseFiner({ value, onSet }: { value: number; onSet: (v: number) => void }) {
  const [now, setNow] = useState(value);
  useEffect(() => setNow(value), [value]);
  const words = now === 0 ? 'Leave' : now === 1 ? 'Reduce' : now === 2 ? 'More' : now < 1 ? `Between Leave and Reduce, ${Math.round(now * 100)}%` : `Between Reduce and More, ${Math.round((now - 1) * 100)}%`;
  const set = () => { if (now !== value) onSet(now); };
  return (
    <span className="daw-row">
      <span className="daw-lab">Finer</span>
      <input type="range" min={0} max={2} step={0.1} value={now} aria-label="Finer background noise" aria-valuetext={words} onChange={(e) => setNow(Math.round(Number(e.target.value) * 10) / 10)} onPointerUp={set} onKeyUp={set} onBlur={set} />
    </span>
  );
}

// A few seconds of one track, round and round, with Before and After to switch between while it plays.
export type Sample = { before: Float32Array; after: Float32Array };
export function BeforeAfter({ off, load, ctx, rate, onStart, ready }: { /** What can be worked out before it is asked for. */ ready: () => void; off: string; load: () => Promise<Sample | null>; ctx: () => AudioContext; rate: number; onStart: () => void }) {
  const [state, setState] = useState<'' | 'wait' | 'on'>('');
  const [after, setAfter] = useState(true);
  const [error, setError] = useState('');
  const on = useRef<{ stop: () => void; show: (after: boolean) => void } | null>(null);
  const turn = useRef(0);
  const stop = () => { turn.current++; on.current?.stop(); on.current = null; setState(''); };
  useEffect(() => { if (!off) ready(); }, [off]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { turn.current++; on.current?.stop(); on.current = null; }, []);
  const start = async () => {
    onStart();
    setError('');
    setState('wait');
    const mine = ++turn.current;
    const c = ctx();
    void c.resume();
    const s = await load().catch(() => null);
    if (turn.current !== mine) return;
    if (!s) return setState(''), setError('There’s no sound here. Move the playhead to this voice.');
    const at = c.currentTime + 0.03;
    const [a, b] = [s.before, s.after].map((x, i) => {
      const buf = c.createBuffer(1, x.length, rate), node = c.createBufferSource(), g = c.createGain();
      buf.copyToChannel(x, 0);
      node.buffer = buf; node.loop = true; node.connect(g); g.connect(c.destination);
      g.gain.value = (i === 1) === after ? 1 : 0;
      node.start(at);
      return { node, g };
    });
    on.current = {
      stop: () => { a.node.stop(); b.node.stop(); a.g.disconnect(); b.g.disconnect(); },
      show: (x) => { for (const [k, v] of [[a, !x], [b, x]] as const) k.g.gain.setTargetAtTime(v ? 1 : 0, c.currentTime, 0.008); },
    };
    performance.mark('noise-heard');
    setState('on');
  };
  return (
    <span className="daw-row col">
      <button type="button" className="btn small-btn lt-fit" disabled={!!off} aria-pressed={state === 'on'} onClick={() => (state ? stop() : void start())}>{state === 'on' ? 'Stop listening' : state === 'wait' ? 'Getting it ready…' : 'Listen before and after'}</button>
      {state === 'on' && (
        <span className="seg small-seg" role="group" aria-label="Before or after">
          {[false, true].map((x) => <button key={String(x)} type="button" aria-pressed={after === x} className={after === x ? 'on' : ''} onClick={() => { setAfter(x); on.current?.show(x); }}>{x ? 'After' : 'Before'}</button>)}
        </span>
      )}
      <span className={'hint' + (error ? ' warn' : '')} role={error ? 'alert' : undefined}>{error || off || (state === 'on' ? 'About six seconds of this track, round and round.' : 'Hear about six seconds of this track, from the playhead or the selection.')}</span>
    </span>
  );
}

// How far music goes down, drawn along the clip.
export function DipLine({ dips, width, pps, at, share }: { dips: [number, number][]; width: number; pps: number; at: number; share: number }) {
  const x = (t: number) => ((t - at) * pps).toFixed(1), end = at + width / pps;
  const seen = dips.filter(([a, b]) => b + 0.8 > at && a - 0.3 < end);
  if (!seen.length) return null;
  const low = 14 + share * 60;
  return (
    <>
      <svg className="sx-dip" width={width} height="100%" viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" aria-hidden="true">
        <path d={`M${Math.min(0, (seen[0][0] - 0.3 - at) * pps).toFixed(1)} 14 ${seen.map(([a, b]) => `L${x(a - 0.3)} 14 L${x(a)} ${low} L${x(b)} ${low} L${x(b + 0.8)} 14`).join(' ')} L${Math.max(width, (seen[seen.length - 1][1] + 0.8 - at) * pps).toFixed(1)} 14`} />
      </svg>
      {width > 170 && <span className="sx-dip-l">quieter under speech</span>}
    </>
  );
}
export const lengthWords = (s: number) => { const t = Math.max(0, Math.round(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
