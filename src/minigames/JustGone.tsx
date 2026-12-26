import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Hit } from './world';

/** How long an answer that has gone is remembered: long enough for a press to be seen on another screen. */
const KEPT = 1600;

/** Where the answers were that have just gone. An answer goes the moment it is chosen (the word flies off, the balloon
 *  pops), often before the others in the game have heard who chose it; here the name still finds its place
 *  (Pointing.tsx). Nothing is seen or pressed, and only a press is shown on it. */
export function JustGone({ hits, place }: { hits: Hit[]; place: (h: Hit) => CSSProperties }) {
  const before = useRef<Hit[]>([]), [gone, setGone] = useState<(Hit & { till: number })[]>([]);
  useEffect(() => {
    const left = before.current.filter((h) => !hits.some((x) => x.id === h.id)); before.current = hits;
    if (left.length) setGone((was) => [...was.filter((x) => x.till > Date.now() && !left.some((h) => h.id === x.id)), ...left.map((h) => ({ ...h, till: Date.now() + KEPT }))]);
  }, [hits]);
  useEffect(() => { if (!gone.length) return; const t = window.setTimeout(() => setGone([]), KEPT); return () => window.clearTimeout(t); }, [gone]);
  return <>{gone.filter((h) => !hits.some((x) => x.id === h.id)).map((h) => <i key={h.id} className="mini-gone" data-point={h.id} aria-hidden="true" style={place(h)} />)}</>;
}
