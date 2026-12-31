import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Art } from './look';
import { Balloon, Bird, Birdhouse, Blossom, C, Cloud, curve, Flag, Paper, Pine, Rock, Snow, tones, Tree, type T } from './scenes';

// Cut paper: the way across each place, under the questions. It is as wide as the page, and what stands on it shows how far
// the person is: flags on a path, signs, buoys, lamps, blossom, a tape measure or trees. At its end is where the survey goes.

const H = 260;
type S = (k: 1 | 2 | 3) => string;
type Pt = [number, number];
type Mark = { x: number; y: number; k: number; /** Behind the person. */ done: boolean; /** Where they are. */ here: boolean; j: number; t: T; s: S; end?: boolean };
type Goal = { x: number; y: number; k: number; t: T; s: S; end?: boolean };

const sign = (c: string, d: string) => <><rect x="-4" y="-66" width="8" height="70" rx="3" fill={C.brick} /><path d="M-26-72H24L42-52 24-32H-26Z" fill={c} /><path d="M-26-72H-14V-32H-26Z" fill={d} /></>;
const at = ({ x, y, k, here }: Mark, f: string | undefined, what: ReactNode) => <g transform={`translate(${x} ${y}) scale(${(here ? 1.25 : .85) * k})`} filter={f}><g className={here ? 'cut-up' : undefined}>{what}</g></g>;
/** What stands at each page of the way. */
const MARKS: Partial<Record<Art, (m: Mark) => ReactNode>> = {
  mountain: (m) => m.done && <Flag x={m.x} y={m.y} s={(m.here && !m.end ? 1.25 : .8) * m.k} c={m.here && !m.end ? m.t.rich : m.j % 2 && m.end ? C.teal : C.yellow} d={m.here && !m.end ? m.t.dark : m.j % 2 && m.end ? C.tide : C.gold} f={m.s(1)} late={m.here && !m.end ? 120 : undefined} />,
  signpost: (m) => m.done && at(m, m.s(1), m.here ? sign(m.t.rich, m.t.dark) : m.j % 2 ? sign(C.teal, C.tide) : sign(C.yellow, C.gold)),
  houses: (m) => at({ ...m, here: false }, m.s(1), <><rect x="-3.500" y="-82" width="7" height="86" rx="3" fill={C.slate} />{m.done && <circle cy="-92" r="25" fill={C.yellow} opacity=".42" />}<path d="M-14-108H14L10-78H-10Z" fill={m.done ? C.yellow : C.cream} /><path d="M-18-108 0-122 18-108Z" fill={C.slate} />{m.here && <circle r="8" cy="4" fill={m.t.rich} />}</>),
  hills: (m) => m.done && at(m, m.s(1), <><rect x="-4" y="-30" width="8" height="34" rx="2" fill={C.brick} /><circle cy="-50" r="27" fill={m.here ? C.yellow : C.wood} /><path d="M6-76.300A27 27 0 0 1 6-23.700 36 36 0 0 0 6-76.300Z" fill={m.here ? C.gold : C.deep} /></>),
};
const POSTS = (t: T): [number, 1 | -1, string, string][] => [[-128, 1, C.red, C.rust], [-96, -1, C.yellow, C.gold], [-64, 1, t.rich, t.dark]];
/** Where the way goes. */
const GOALS: Partial<Record<Art, (g: Goal) => ReactNode>> = {
  mountain: ({ x, k, t, s, end }) => <g transform={`translate(${x} 232) scale(${k * .27}) translate(-520 -1000)`}><Rock t={t} f={s(3)} /><Snow f={s(2)} />{end && <Flag x={520} y={346} s={2.4} c={C.teal} d={C.tide} />}</g>,
  signpost: ({ x, y, k, t, s }) => <g transform={`translate(${x} ${y + 6}) scale(${k * 1.1})`} filter={s(2)}><rect x="-5" y="-152" width="10" height="156" rx="4" fill={C.brick} />{POSTS(t).map(([b, way, c, d]) => <g key={b} transform={`translate(0 ${b}) scale(${way} 1)`}><path d="M-26-13H44L58 0 44 13H-26Z" fill={c} /><path d="M-26-13H-14V13H-26Z" fill={d} /></g>)}</g>,
  houses: ({ x, y, k, t, s }) => <g transform={`translate(${x} ${y + 6}) scale(${k})`} filter={s(2)}><rect x="26" y="-150" width="14" height="40" fill={C.rust} /><rect x="-52" y="-92" width="104" height="96" fill={C.cream} /><rect x="10" y="-92" width="42" height="96" fill="#f3e6cf" /><path d="M-64-88 0-146 64-88Z" fill={t.rich} /><rect x="-10" y="-44" width="20" height="48" rx="10" fill={C.brick} />{[-38, 20].map((v) => <rect key={v} x={v} y="-74" width="18" height="20" rx="2" fill={C.yellow} />)}</g>,
  hills: ({ x, y, k, s }) => <Balloon x={x} y={y + 2} k={k * .34} c={C.red} d={C.rust} s={s} />,
};

export function Way({ motif, tone, i, n: all, end }: { motif: Art; tone: string; i: number; n: number; end?: boolean }) {
  const el = useRef<HTMLDivElement>(null), [w, setW] = useState(0), t = tones(tone);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(el.current!); return () => o.disconnect(); }, []);
  // A long survey has fewer marks than pages, so they never stand on each other.
  const big = w > 700, k = big ? 1 : .62, n = Math.min(all, big ? 12 : 8), now = all <= n ? i : Math.min(n - 1, Math.floor(((i + 1) / all) * n) - (i + 1 < all ? 1 : 0));
  const line = (base: number, a: number, len: number, off: number) => Array.from({ length: Math.ceil(w / 60) + 3 }, (_, j) => { const x = (j - 1) * 60; return [x, base + Math.sin((x + off) / len) * a] as Pt; });
  const hill = (p: Pt[]) => `${curve(p)}V${H + 20}H-60Z`, y = (x: number) => 196 + Math.sin((x + 90) / 210) * 12, px = big ? w - 190 : w - 52, from = big ? 96 : 26, to = px - (big ? 120 : 66);
  const places = Array.from({ length: n }, (_, j) => (n > 1 ? from + ((to - from) * j) / (n - 1) : from)), hereX = places[Math.max(0, now)] ?? from;
  const front = (s: S) => !end && <path d={hill(line(240, 5, 190, 60))} fill={t.rich} filter={s(2)} />;
  const sky = (s: S) => !end && <><Cloud x={w * .2} y={big ? 64 : 112} s={big ? .7 : .4} f={s(1)} /><Cloud x={w * .62} y={big ? 44 : 98} s={big ? .5 : .3} f={s(1)} /></>;
  const on = (j: number) => end || j <= now;

  const path = (s: S) => <>
    {sky(s)}<path d={hill(line(172, 14, 170, 0))} fill={t.haze} /><path d={hill(line(186, 12, 130, 240))} fill={t.far} />
    {GOALS[motif]?.({ x: px, y: y(px), k: big ? 1 : .7, t, s, end })}
    {[.045, .33, .365, .66].map((f, j) => (motif === 'mountain' ? <Pine key={f} x={w * f} y={y(w * f) + 6} s={(j % 2 ? .62 : .86) * k} f={s(1)} /> : motif !== 'hills' && <Tree key={f} x={w * f} y={y(w * f) + 6} s={(j % 2 ? .5 : .68) * k} f={s(1)} />))}
    <path d={hill(line(0, 0, 1, 0).map(([x]) => [x, y(x)]))} fill={C.wood} filter={s(1)} />
    <path d={curve([...line(0, 0, 1, 0).filter(([x]) => x < px - 30), [px, 0] as Pt].map(([x]) => [x, y(x) + 14]))} fill="none" stroke={C.sand} strokeWidth={big ? 14 : 10} strokeLinecap="round" />
    {places.map((x, j) => <g key={j}><ellipse cx={x} cy={y(x) + 14} rx={big ? 9 : 6} ry={big ? 5.5 : 4} fill={on(j) ? t.rich : C.kraft} />{MARKS[motif]?.({ x, y: y(x) + 13, k, done: on(j), here: j === now && !end, j, t, s, end })}</g>)}
    {front(s)}
  </>;
  const sea = (s: S) => {
    const wave = (base: number, a: number, step: number, off: number) => { const p: Pt[] = []; for (let x = -120 + off, j = 0; x < w + 160; x += step, j++) p.push([x, base + (j % 2 ? a : -a)]); return `${curve(p)}V${H + 20}H-120Z`; };
    return <>
      {sky(s)}
      <g transform={`translate(${px} 200) scale(${big ? .9 : .62})`}>{end && <path d="M0-128-900-190V-60Z" fill={C.yellow} opacity=".6" />}<path d="M-76 60V-4L-40-18H46L90 4 260 10V60Z" fill={t.main} filter={s(1)} /><path d="M-19-114H19L27-14H-27Z" fill={C.cream} filter={s(1)} /><path d="M-22-86H22L24-64H-24ZM-26-42H26L27-20H-27Z" fill={C.red} /><rect x="-15" y="-138" width="30" height="24" rx="3" fill={C.yellow} /><path d="M-20-137 0-156 20-137Z" fill={C.rust} /></g>
      <path d={wave(190, 4, 46, 0)} fill={C.sea} filter={s(1)} />
      {places.map((x, j) => (on(j) && (j !== now || end) ? <g key={j} transform={`translate(${x} 206) scale(${k})`} filter={s(1)}><path d="M-14 4-7-28H7L14 4Z" fill={j % 2 ? C.cream : C.red} /><circle cy="-32" r="7" fill={C.yellow} /></g> : j > now && !end && <circle key={j} cx={x} cy="203" r={6 * k + 1} fill={C.cream} />))}
      <g transform={`translate(${end ? to : hereX} 214) scale(${big ? .27 : .19})`} style={{ transition: 'transform 520ms var(--e-move)' }}><g filter={s(3)}><rect x="-7" y="-440" width="14" height="420" fill={C.brick} /><path d="M18-420C120-300 180-170 196-50H18Z" fill={C.cream} /><path d="M18-210 164-170C186-120 192-80 196-50H18Z" fill={C.red} /><path d="M-18-360C-82-260-142-150-170-50H-18Z" fill={C.card} /><path d="M-212-18H236C218 56 178 92 128 92H-102C-162 92-194 52-212-18Z" fill={t.dark} /></g></g>
      <path d={wave(224, 5, 58, 20)} fill={C.teal} filter={s(1)} />{end ? <path d={wave(246, 5, 64, 0)} fill={C.tide} filter={s(1)} /> : front(s)}
    </>;
  };
  const branch = (s: S) => {
    const by = (x: number) => 190 + Math.sin(x / 260) * 8, b = big ? .3 : .21;
    return <>
      {sky(s)}<path d={hill(line(206, 12, 170, 0))} fill={t.haze} /><path d={hill(line(222, 10, 130, 240))} fill={t.far} />
      <path d={`${curve(line(0, 0, 1, 0).map(([x]) => [x, by(x)]))}L${w + 60} ${by(w + 60) + 11}${curve(line(0, 0, 1, 0).map(([x]): Pt => [x, by(x) + 13]).reverse()).replace('M', 'L')}Z`} fill={C.brick} filter={s(1)} />
      {places.map((x, j) => <g key={j} transform={`translate(${x} ${by(x) + 8})`}>{on(j) && (j !== now || end) ? <Blossom x={0} y={-2} k={big ? .95 : .62} f={s(1)} /> : j > now && <path d="M0 4C-12-6-10-22 0-30 10-22 12-6 0 4Z" fill={C.wood} transform={`rotate(${j % 2 ? 24 : -20}) scale(${big ? .9 : .7})`} />}</g>)}
      <Bird x={px} y={by(px) - 134 * b} k={-b} c={t.main} d={t.rich} belly={C.card} s={s} />
      <g style={{ transform: `translate(${end ? px - (big ? 96 : 58) : hereX}px, ${by(hereX) - 134 * b}px)`, transition: 'transform 520ms var(--e-move)' }}><Bird x={0} y={0} k={b} c={C.red} d={C.rust} belly={C.card} s={s} /></g>
      {front(s)}
    </>;
  };
  const bench = (s: S) => {
    const top = 204, x0 = big ? 32 : 12;
    return <>
      {Array.from({ length: Math.ceil(w / 48) }, (_, a) => [100, 144].map((v) => <circle key={`${a}-${v}`} cx={a * 48 + 24} cy={v} r="3" fill={t.far} />))}
      <Birdhouse x={px} y={top + 1} k={big ? .44 : .3} s={s} />
      <rect x="-20" y={top} width={w + 40} height="80" fill={C.kraft} filter={s(2)} />
      <g filter={s(1)}><rect x={x0} y={top - 13} width={Math.max(0, (end ? to : hereX) - x0)} height="13" fill={C.yellow} style={{ transition: 'width 520ms var(--e-move)' }} /></g>
      {places.map((x, j) => <path key={j} d={`M${x} ${on(j) ? top - 13 : top + 6}V${on(j) ? top - 4 : top + 15}`} stroke={on(j) ? C.ink : C.brick} strokeWidth="3" strokeLinecap="round" />)}
      <g style={{ transform: `translate(${end ? to : hereX}px, ${top}px) scale(${k})`, transition: 'transform 520ms var(--e-move)' }}><g filter={s(2)}><path d="M-6 0V-36A26 26 0 0 1 20-62H36A26 26 0 0 1 62-36V0Z" fill={C.teal} /><path d="M28-62H36A26 26 0 0 1 62-36V0H28Z" fill={C.tide} /><circle cx="28" cy="-30" r="15" fill={C.cream} /></g></g>
      {front(s)}
    </>;
  };
  return <div className="lka-way" data-art={motif} ref={el} aria-hidden="true">{w > 0 && <Paper box={`0 0 ${w} ${H}`} fit="xMidYMax meet">{motif === 'boat' ? sea : motif === 'birds' ? branch : motif === 'tools' ? bench : path}</Paper>}</div>;
}
