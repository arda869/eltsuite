import { useEffect, useRef, useState } from 'react';
import type { Feel } from './feel';

// The score and the tries in the bar. They change when what earned or cost them has arrived, not before.

export const STAR = 'M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 17.900l-6.2 3.4 1.3-7L2 9.400l7-.9z', HEART = 'M12 21C5 16 2 12.5 2 8.5 2 5.5 4.3 3.5 7 3.500c2 0 3.9 1.1 5 3 1.1-1.9 3-3 5-3 2.7 0 5 2 5 5 0 4-3 7.5-10 12.500z';

/** Counts from the number that was there to this one. `after`: what it waits for. */
export function Rolling({ value, long = 300, after, still, start = value, by = String }: { value: number; /** How a number is written. */ by?: (n: number) => string; long?: number; start?: number; after?: (go: () => void) => void; still?: boolean }) {
  const [shown, setShown] = useState(start), had = useRef(start), raf = useRef(0);
  useEffect(() => {
    const from = had.current; let off = false;
    if (still || value <= from || document.hidden) { had.current = value; setShown(value); return; }
    // It never waits long: a page in the background draws nothing, and has its number all the same.
    let begun = false; const late = window.setTimeout(() => { off = true; cancelAnimationFrame(raf.current); had.current = value; setShown(value); }, 4000 + long);
    const go = () => {
      if (off || begun) return; begun = true; const t0 = performance.now(); had.current = value;
      const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / long)); setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3))); if (k < 1) raf.current = requestAnimationFrame(step); };
      raf.current = requestAnimationFrame(step);
    };
    if (after) after(go); else go();
    return () => { off = true; window.clearTimeout(late); cancelAnimationFrame(raf.current); had.current = value; };
  }, [value, still, long]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{by(still ? value : shown)}</>;
}

export const Score = ({ value, feel, still }: { value: number; feel: Feel; still: boolean }) => <span className="mini-pill mini-score"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} fill="#ffd23e" /></svg><b className="mini-said">Score </b><Rolling value={value} after={(f) => feel.after(f)} still={still} /></span>;

/** The tries that are left. One that is lost cracks and falls. */
export function Tries({ left, all, feel, still, one = false }: { left: number; all: number; feel: Feel; still: boolean; /** One heart and a number, where there is little room. */ one?: boolean }) {
  const [shown, setShown] = useState(left), [fell, setFell] = useState(0);
  useEffect(() => {
    if (left >= shown || still) { setShown(left); return; }
    let off = false; feel.after(() => { if (!off) { setShown(left); setFell((n) => n + 1); } }); return () => { off = true; };
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!fell) return; const t = window.setTimeout(() => setFell(0), 700); return () => window.clearTimeout(t); }, [fell]);
  const n = still ? left : shown, broken = fell > 0 && !still && <span key={fell} className="mini-broken" aria-hidden="true">{[0, 1].map((k) => <svg key={k} width="18" height="18" viewBox="0 0 24 24"><path d={HEART} fill="#ff5470" /></svg>)}</span>;
  return <span className="mini-pill mini-lives" role="img" aria-label={`${left} of ${all} tries left`}>{all > 3 || one
    ? <><i className="mini-heart"><svg width="18" height="18" viewBox="0 0 24 24"><path d={HEART} fill="#ff5470" /></svg>{broken}</i>{n}</>
    : Array.from({ length: all }, (_, i) => <i key={i} className="mini-heart"><svg width="18" height="18" viewBox="0 0 24 24"><path d={HEART} fill={i < n ? '#ff5470' : '#ffffff4d'} /></svg>{i === n && broken}</i>)}</span>;
}

/** The stars of a result: each is stamped on, one after another. */
export const ResultStars = ({ n }: { n: number }) => <div className="mini-stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((k) => <span key={k}><svg width="56" height="56" viewBox="0 0 24 24"><path className="mini-socket" d={STAR} /></svg>{k <= n && <svg className="is-in" width="56" height="56" viewBox="0 0 24 24" style={{ animationDelay: `${STAMPS[k - 1]}ms` }}><path d={STAR} fill="#ffc53d" /></svg>}</span>)}</div>;
/** When each star of the result lands, in ms after the result comes. */
export const STAMPS = [420, 760, 1100];
