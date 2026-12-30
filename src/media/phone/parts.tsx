import { useEffect, useRef, useState, type ReactNode } from 'react';

// The controls in the sheets of a recording and a video on a phone: a slider that acts when it is let go, a value with a
// little less and a little more, and a choice of a few.

export function Slide({ label, value, min, max, step, words, onSet, live }: { label: string; value: number; min: number; max: number; step: number; words: (v: number) => string; onSet: (v: number) => void; /** Acts while it is moved, for what can be seen. */ live?: boolean }) {
  const [now, setNow] = useState(value), id = useRef(value);
  useEffect(() => { setNow(value); id.current = value; }, [value]);
  const set = () => { if (now !== id.current) { id.current = now; onSet(now); } };
  return (
    <label className="pe-slide"><span><b>{label}</b><i>{words(now)}</i></span>
      <input type="range" min={min} max={max} step={step} value={now} aria-label={label} aria-valuetext={words(now)} onChange={(e) => { const v = Math.round(Number(e.target.value) * 1000) / 1000; setNow(v); if (live) { id.current = v; onSet(v); } }} onPointerUp={set} onKeyUp={set} onBlur={set} />
    </label>
  );
}
/** Pressed and held, it goes on by itself, and is kept once when it is let go. */
export function Step({ label, value, words, by, min = 0, max = Infinity, onSet }: { label: string; value: number; words: (v: number) => string; by: number; min?: number; max?: number; onSet: (v: number) => void }) {
  const [now, setNow] = useState(value), at = useRef(value), timer = useRef(0), held = useRef(false);
  useEffect(() => { setNow(value); at.current = value; }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const go = (d: number) => { const v = Math.max(min, Math.min(max, Math.round((at.current + d) * 1000) / 1000)); at.current = v; setNow(v); };
  const stop = () => { window.clearTimeout(timer.current); if (held.current) { held.current = false; if (at.current !== value) onSet(at.current); } };
  const down = (d: number) => { held.current = false; window.clearTimeout(timer.current); const again = (wait: number) => { timer.current = window.setTimeout(() => { held.current = true; go(d); again(Math.max(50, wait * .85)); }, wait); }; again(400); };
  const press = (d: number, name: string) => (
    <button type="button" aria-label={`${label}: ${name}`} disabled={d < 0 ? now <= min : now >= max} onPointerDown={() => down(d)} onPointerUp={() => { window.clearTimeout(timer.current); }} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (held.current) return stop(); go(d); if (at.current !== value) onSet(at.current); }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={d < 0 ? 'M5 12h14' : 'M5 12h14M12 5v14'} /></svg></button>
  );
  return <div className="pe-step" role="group" aria-label={label}><span><b>{label}</b></span>{press(-by, 'less')}<output aria-live="polite">{words(now)}</output>{press(by, 'more')}</div>;
}
export function Few<T extends string | number>({ label, value, list, onSet }: { label: string; value: T; list: { k: T; label: string }[]; onSet: (k: T) => void }) {
  return <div className="pe-few"><b>{label}</b><div role="radiogroup" aria-label={label}>{list.map((x) => <button key={x.k} type="button" role="radio" aria-checked={x.k === value} onClick={() => { if (x.k !== value) onSet(x.k); }}>{x.label}</button>)}</div></div>;
}
export const Acts = ({ children }: { children: ReactNode }) => <div className="pe-acts">{children}</div>;
const draw = (d: string, line = 1.8) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const TOOL = {
  trim: draw('M8 4H5v16h3M16 4h3v16h-3M9 12h6'), split: draw('M12 3v18M8 7H4v10h4M16 7h4v10h-4'), silence: draw('M3 12h4M17 12h4M9 6v12M15 6v12'), add: draw('M12 4v16M4 12h16', 2.2), tracks: draw('M4 7h10M4 12h16M4 17h7M18 5v4M14 15v4'), even: draw('M4 9v6M8 7v10M12 5v14M16 7v10M20 9v6'), more: draw('M5 12h.01M12 12h.01M19 12h.01', 3.8), words: draw('M4 7V5h16v2M12 5v14M9 19h6'), voice: draw('M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4'), undo: draw('M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-1'),
};
export const PlayMark = ({ on, size = 28 }: { on: boolean; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{on ? <path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" /> : <path d="M8 5.2v13.6a.9.9 0 0 0 1.4.8l10-6.8a.9.9 0 0 0 0-1.6l-10-6.8a.9.9 0 0 0-1.4.8z" />}</svg>;
export const Jump = ({ by }: { by: 5 | -5 }) => <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={by < 0 ? 'M8 4 4.5 7 8 10M4.5 7H13a6.5 6.5 0 1 1-6.5 6.5' : 'm16 4 3.5 3L16 10M19.5 7H11a6.5 6.5 0 1 0 6.5 6.5'} /><text x="12" y="16.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="currentColor" stroke="none">5</text></svg>;
