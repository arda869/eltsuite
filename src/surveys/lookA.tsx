import { useLayoutEffect, useRef, useState } from 'react';
import type { CardProps, DashProps, LookParts, PageProps } from './look';
import { C, Cloud, curve, Flag, Paper, Pine, Rock, Scene, Snow, tones } from './scenes';
import './look-a.css';

// Look A, “A place to go”: every survey has a cut-paper place of its own. The cover shows it, the way across it is the
// progress, and the end reaches the top.

const useWide = () => { const q = '(min-width: 900px) and (min-height: 520px)', [on, set] = useState(() => matchMedia(q).matches); useLayoutEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return on; };
function Page({ motif, tone, at, n }: PageProps) {
  const wide = useWide(), t = tones(tone);
  if (at === 'step') return <div className="lka-back" style={{ background: t.sky }} />;
  return <div className="lka-back" style={{ background: t.sky }}><Scene key={at} className="lka-scene" motif={motif} tone={tone} n={n} done={0} end={at === 'end'} box={wide ? '0 60 1600 940' : at === 'end' ? '80 -180 860 1180' : '-40 150 1120 850'} fit={wide ? 'xMinYMax slice' : 'xMidYMax slice'} /></div>;
}
/** The way, with a flag for each page that is done: as wide as the page, and only as high as the page has room for. */
function Way({ tone, i, n, end }: { tone: string; i: number; n: number; end?: boolean }) {
  const el = useRef<HTMLDivElement>(null), [w, setW] = useState(0), t = tones(tone);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(el.current!); return () => o.disconnect(); }, []);
  const H = 260, big = w > 700, k = big ? 1 : .62, line = (base: number, a: number, len: number, off: number) => Array.from({ length: Math.ceil(w / 60) + 3 }, (_, j) => { const x = (j - 1) * 60; return [x, base + Math.sin((x + off) / len) * a] as [number, number]; });
  const hill = (p: [number, number][]) => `${curve(p)}V${H + 20}H-60Z`, at = (x: number) => 196 + Math.sin((x + 90) / 210) * 12, px = big ? w - 190 : w - 52, m = end ? .19 : big ? .27 : .19;
  const from = big ? 96 : 26, to = px - (big ? 120 : 66), places = Array.from({ length: n }, (_, j) => { const x = n > 1 ? from + ((to - from) * j) / (n - 1) : from; return [x, at(x)] as const; });
  return (
    <div className="lka-way" ref={el} aria-hidden="true">{w > 0 && <Paper box={`0 0 ${w} ${H}`} fit="xMidYMax meet">{(s) => <>
      {!end && <><Cloud x={w * .2} y={big ? 64 : 112} s={big ? .7 : .4} f={s(1)} /><Cloud x={w * .62} y={big ? 44 : 98} s={big ? .5 : .3} f={s(1)} /></>}
      <path d={hill(line(172, 14, 170, 0))} fill={t.haze} /><path d={hill(line(186, 12, 130, 240))} fill={t.far} />
      <g transform={`translate(${px} 232) scale(${m}) translate(-520 -1000)`}><Rock t={t} f={s(3)} /><Snow f={s(2)} />{end && <Flag x={520} y={346} s={2.4} c={C.teal} d={C.tide} />}</g>
      {[.045, .33, .365, .66].map((f, j) => <Pine key={f} x={w * f} y={at(w * f) + 6} s={(j % 2 ? .62 : .86) * k} f={s(1)} />)}
      <path d={hill(line(0, 0, 1, 0).map(([x]) => [x, at(x)]))} fill={C.wood} filter={s(1)} />
      <path d={curve([...line(0, 0, 1, 0).filter(([x]) => x < px - 30), [px, 0] as [number, number]].map(([x]) => [x, at(x) + 14]))} fill="none" stroke={C.sand} strokeWidth={big ? 14 : 10} strokeLinecap="round" />
      {places.map(([x, y], j) => <g key={j}><ellipse cx={x} cy={y + 14} rx={big ? 9 : 6} ry={big ? 5.5 : 4} fill={j <= i ? t.rich : C.kraft} />{j <= i && <Flag x={x} y={y + 13} s={(j === i && !end ? 1.25 : .8) * k} c={j === i && !end ? t.rich : j % 2 && end ? C.teal : C.yellow} d={j === i && !end ? t.dark : j % 2 && end ? C.tide : C.gold} f={s(1)} late={j === i && !end ? 120 : undefined} />}</g>)}
      {!end && <path d={hill(line(240, 5, 190, 60))} fill={t.rich} filter={s(2)} />}
    </>}</Paper>}</div>
  );
}
const Strip = ({ tone, i, n }: PageProps) => <div className="lka-strip"><Way tone={tone} i={i} n={n} /></div>;
const Dash = ({ tone }: DashProps) => <div className="lka-dash" aria-hidden="true" style={{ ['--sky' as string]: tones(tone).sky }}><Way tone={tone} i={8} n={8} end /></div>;
const Card = ({ motif, tone }: CardProps) => <Scene motif={motif} tone={tone} n={7} done={4} box="-20 170 1080 810" />;
export const LOOK_PARTS: LookParts = { Page, Strip, Cover: () => null, Dash, Card };
