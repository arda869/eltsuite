import './part.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clock, covered, moved, pressed, secondsOf, type Span } from '../lib/recordingPart';
import { useSentences } from './caught';
import { useEngine } from './engine';
import { useWave, Wave } from './Player';
import { PlayIcon } from './SlimRow';

// Choosing a part of a recording, the same everywhere it is done (where a question’s answer is said, the part a task
// uses): on the sound wave, by its times, or by pressing its sentences in the script.

export function PartPick({ space, media, at, set, none, clear }: { space: string; media: string; at: Span | null; set: (at: Span | null) => void; /** What it says while no part is chosen. */ none: string; /** The button that takes the part away. */ clear: string }) {
  const e = useEngine(space, media, undefined, { still: true, taskId: 'part' }), wave = useWave(space, media, e.m), { sentences } = useSentences(space, media), long = e.duration || e.m?.duration || 0;
  const list = useRef<HTMLDivElement>(null), on = covered(sentences, at), first = on?.[0] ?? -1;
  // The chosen sentence is in view when the settings open.
  useLayoutEffect(() => { const b = list.current, x = b?.children[first] as HTMLElement | undefined; if (b && x && (x.offsetTop < b.scrollTop || x.offsetTop + x.offsetHeight > b.scrollTop + b.clientHeight)) b.scrollTop = x.offsetTop - 8; }, [first, !!e.m && long > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e.m || !long) return e.m === null ? <p className="el-hint">The recording is no longer here.</p> : <div className="pt" style={{ minHeight: 44 }} />;
  const busy = e.playing || !!e.starting, hear = (x: Span) => e.sound?.playFrom(x.a, x.b);
  const handle = (side: 'a' | 'b') => at && <Handle side={side} t={at[side]} long={long} onMove={(t) => set(moved(at, side, t, long))} />;
  return (
    <div className="pt">
      <div className="pt-top">
        <button type="button" className="mp-play" disabled={!at && !busy} onClick={() => (busy ? e.pause() : at && hear(at))} aria-label={busy ? 'Stop' : 'Play the part'}><i><PlayIcon playing={busy} size={16} /></i></button>
        <span className="pt-wave">
          <Wave wave={wave || false} follow={e} duration={long} time={0} height={36} range={at} label="Place in the recording" onSeek={(t) => { e.seek(t); if (!busy) e.play(); }} onRange={(r) => { if (r && r.b - r.a >= 0.5) set(moved(r, 'b', r.b, long)); }} />
          {handle('a')}{handle('b')}
        </span>
      </div>
      {at ? <div className="pt-times">
        <Time label="Start" t={at.a} set={(t) => set(t < at.b ? moved(at, 'a', t, long) : { a: Math.min(t, long - 1), b: Math.min(t + at.b - at.a, long) })} />
        <Time label="End" t={at.b} set={(t) => set(moved(at, 'b', t, long))} />
        <button type="button" className="btn small-btn" onClick={() => { e.pause(); set(null); }}>{clear}</button>
      </div> : <p className="el-hint">{none}{sentences.length > 0 ? ' Press a sentence, or drag across the sound.' : ' Drag across the sound.'}</p>}
      {sentences.length > 0 && <div className="pt-list" ref={list} role="group" aria-label="Sentences in the script">
        {sentences.map((s, i) => { const chosen = !!on && i >= on[0] && i <= on[1]; return (
          <button key={i} type="button" aria-pressed={chosen} onClick={() => { const x = pressed(sentences, at, i, long); set(x); hear({ a: s.a, b: Math.min(s.b, long) }); }}><span className="pt-at">{clock(Math.floor(s.a))}</span>{s.text}</button>
        ); })}
      </div>}
    </div>
  );
}

function Handle({ side, t, long, onMove }: { side: 'a' | 'b'; t: number; long: number; onMove: (t: number) => void }) {
  const name = side === 'a' ? 'Start' : 'End', on = useRef(false);
  const to = (el: HTMLElement, x: number) => { const r = el.parentElement!.getBoundingClientRect(); onMove(((x - r.left) / r.width) * long); };
  return <span className={'pt-h is-' + side} style={{ left: `${(t / long) * 100}%` }} role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={Math.round(long)} aria-valuenow={Math.round(t)} aria-valuetext={clock(t)} data-tip={`${name}: ${clock(t)}`}
    onPointerDown={(ev) => { ev.stopPropagation(); ev.currentTarget.setPointerCapture(ev.pointerId); on.current = true; }}
    onPointerMove={(ev) => { if (on.current) to(ev.currentTarget, ev.clientX); }} onPointerUp={() => (on.current = false)} onPointerCancel={() => (on.current = false)}
    onKeyDown={(ev) => { const step = (ev.shiftKey ? 5 : 0.5) * (ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0); if (!step) return; ev.preventDefault(); ev.stopPropagation(); onMove(t + step); }} />;
}

function Time({ label, t, set }: { label: string; t: number; set: (t: number) => void }) {
  const [text, setText] = useState(clock(t));
  useEffect(() => setText(clock(t)), [t]);
  const done = () => { const s = secondsOf(text); if (s !== null && clock(s) !== clock(t)) set(s); else setText(clock(t)); };
  return <label className="el-field"><span className="el-label">{label}</span><input value={text} inputMode="decimal" onChange={(ev) => setText(ev.target.value)} onBlur={done} onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); done(); } }} /></label>;
}
