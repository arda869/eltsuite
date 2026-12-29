import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ScriptLine } from '../../lib/archive';
import { decodeSound, peaks, toMono } from '../../lib/sound';
import { PhoneBack } from '../../components/phone';
import { UiIcon } from '../../components/UiIcon';
import { SayAgainButton } from '../SayAgain';
import { clock } from './takeTimes';
import './phone-media.css';

// A recording on a phone: its name, a player with 5 seconds back and on, and its script. Cutting it waits for a computer.

const BARS = 48;
export function PhoneMediaBar({ title, label, to, state, onBack, end }: { title: string; label: string; to?: string; state?: unknown; onBack?: () => void; end?: ReactNode }) {
  return (
    <header className="pm-bar">
      <PhoneBack label={label} to={onBack ? undefined : to} state={state} onClick={onBack} />
      <span className="pm-names"><small>{label}</small><h1>{title}</h1></span>
      {end}
    </header>
  );
}

const Skip = ({ on }: { on: boolean }) => (
  <svg width="38" height="38" viewBox="0 0 38 38" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g transform={on ? 'matrix(-1 0 0 1 38 0)' : undefined}><path d="M10.2 10.6a13 13 0 1 0 8.8-3.4h-7" /><path d="m15.6 3-4.4 4.2 4.4 4.2" /></g>
    <text x="19" y="24.6" textAnchor="middle" fill="currentColor" stroke="none" fontSize="13" fontWeight="700" fontFamily="var(--sans)">5</text>
  </svg>
);

/** url: the sound, as something a player can open. null while it is being fetched. */
export function SoundCard({ url, length, begin, failed, onAgain }: { url: string | null; length: number; begin?: boolean; failed?: boolean; onAgain?: () => void }) {
  const el = useRef<HTMLAudioElement>(null), [on, setOn] = useState(false), [at, setAt] = useState(0), [long, setLong] = useState(length), [wave, setWave] = useState<number[] | null>(null);
  useEffect(() => { if (length) setLong(length); }, [length]);
  useEffect(() => {
    if (!url) return;
    let live = true;
    void fetch(url).then((r) => r.blob()).then(decodeSound).then((b) => { const p = peaks(toMono(b), BARS), top = Math.max(0.001, ...p); if (live) { setWave([...p].map((v) => v / top)); setLong(b.duration); } }).catch(() => {});
    // Opened by a tap on it, it plays. Where the browser wants another tap first, Play is there.
    if (begin) void el.current?.play().catch(() => {});
    return () => { live = false; };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  // timeupdate comes four times a second: the wave moves with every frame while it plays.
  useEffect(() => {
    if (!on) return;
    let f = 0;
    const step = () => { setAt(el.current?.currentTime ?? 0); f = requestAnimationFrame(step); };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [on]);
  const to = (t: number) => { const a = el.current; if (!a) return; a.currentTime = Math.max(0, Math.min(long, t)); setAt(a.currentTime); };
  const done = long ? at / long : 0;
  if (failed) return <section className="pm-card pm-failed" role="alert"><p>We couldn’t get this recording. Check your connection and try again.</p><button type="button" className="btn" onClick={onAgain}>Try again</button></section>;
  return (
    <section className="pm-card" aria-label="Player">
      {url && <audio ref={el} src={url} preload="auto" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }} />}
      <div className="pm-wave">
        {Array.from({ length: BARS }, (_, i) => <i key={i} className={(i + 0.5) / BARS <= done ? 'on' : ''} style={{ height: `${Math.max(6, (wave?.[i] ?? 0) * 100)}%` }} />)}
        <input type="range" min={0} max={Math.max(0.1, long)} step={0.1} value={Math.min(at, long)} disabled={!url} aria-label="Place in the recording" aria-valuetext={`${clock(at)} of ${clock(long)}`} onChange={(e) => to(+e.target.value)} />
      </div>
      <div className="pm-times"><span>{clock(at)}</span><span>{clock(long)}</span></div>
      <div className="pm-play">
        <button type="button" className="pm-skip" disabled={!url} aria-label="Back 5 seconds" onClick={() => to(at - 5)}><Skip on={false} /></button>
        <button type="button" className="pm-go" disabled={!url} aria-label={on ? 'Pause' : 'Play'} onClick={() => { const a = el.current; if (a) void (a.paused ? a.play().catch(() => {}) : a.pause()); }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{on ? <><rect x="6" y="4.5" width="4.2" height="15" rx="1.4" /><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" /></> : <path d="M8 5.2v13.6a.9.9 0 0 0 1.4.8l10-6.8a.9.9 0 0 0 0-1.6l-10-6.8a.9.9 0 0 0-1.4.8z" />}</svg>
        </button>
        <button type="button" className="pm-skip" disabled={!url} aria-label="Forward 5 seconds" onClick={() => to(at + 5)}><Skip on /></button>
      </div>
    </section>
  );
}

export function ListenView({ name, onName, card, script, changes = [], onAgain, writing, note, onMenu, back, onAnother, onAdd }: {
  name: string; onName: (name: string) => void; card: ReactNode; script: ScriptLine[]; /** What was done to the recording, with Undo, and what Tidy up would do. */ changes?: { words: string; label?: string; go?: () => void }[]; /** Record a line of the script again. */ onAgain?: (i: number) => void; /** What is being done about the script, or why there isn't one. */ writing?: string;
  note: string; onMenu?: (el: HTMLElement) => void; back: { label: string; to: string; state?: unknown }; onAnother: () => void; onAdd?: () => void;
}) {
  const [text, setText] = useState(name), typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(name); }, [name]);
  const done = () => { typing.current = false; const t = text.trim().slice(0, 160); if (!t) return setText(name); setText(t); if (t !== name) onName(t); };
  return (
    <div className="pm">
      <PhoneMediaBar title="Recording" {...back} end={onMenu && <button type="button" className="pm-more" aria-label="More" aria-haspopup="menu" onClick={(e) => onMenu(e.currentTarget)}><UiIcon name="more" size={24} /></button>} />
      <main className="pm-listen">
        <label className="pm-name"><span>Name</span><input value={text} maxLength={160} enterKeyHint="done" onFocus={() => { typing.current = true; }} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
        {card}
{changes.map((x) => <section key={x.label ?? x.words} className="pm-card pm-tidy" aria-label={x.label}><p role="status">{x.words}</p>{x.label && <button type="button" className="btn" onClick={x.go}>{x.label}</button>}</section>)}
        {(script.length > 0 || writing) && <section className="pm-card pm-script" aria-label="Script">
          <h2>Script</h2>
          {script.length ? script.map((l, i) => <div key={i} className={onAgain ? 'pm-line' : undefined}><p>{l.who && <b>{l.who} </b>}{l.text}</p>{onAgain && <SayAgainButton label="Record this sentence again" onClick={() => onAgain(i)} />}</div>) : <p className="pm-writing" role="status">{writing}</p>}
        </section>}
        <p className="pm-note" role="status">{note}</p>
      </main>
      <footer className="pm-foot"><button type="button" className="btn" onClick={onAnother}>Record another</button><button type="button" className="btn primary" disabled={!onAdd} onClick={onAdd}>Add to a lesson</button></footer>
    </div>
  );
}
