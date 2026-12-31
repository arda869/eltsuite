import type { ReactNode } from 'react';
import type { SurveyType } from '../../functions/surveys/model.js';

// Each way to answer, drawn as the real thing people press or write in: for choosing a kind in the settings on the right
// (Settings.tsx) and in Add a question (AddQuestion.tsx). The survey's colour (--svy) marks what is chosen.

const P = 'var(--svy)', W = 'var(--ka-sheet)', L = 'var(--ka-line)', E = 'var(--ka-edge)', Y = '#f4bf4f', INK = '#262420';
const tick = (x: number, y: number, s = 1, c = '#fff') => <path d={`M${x - 3 * s} ${y + .2 * s}l${2.2 * s} ${2.2 * s} ${4 * s}-${4.6 * s}`} fill="none" stroke={c} strokeWidth={1.7 * s} strokeLinecap="round" strokeLinejoin="round" />;
const line = (x: number, y: number, w: number, c = L, h = 4) => <rect x={x} y={y - h / 2} width={w} height={h} rx={h / 2} fill={c} />;
const card = (x: number, y: number, w: number, h: number, on = false, r = 5) => <rect x={x} y={y} width={w} height={h} rx={r} fill={on ? P : W} stroke={on ? P : E} />;
/** Three answers under each other, with rings or boxes. */
const list = (on: number[], square: boolean) => [0, 1, 2].map((i) => { const y = 8 + i * 22, yes = on.includes(i); return (
  <g key={i}>{card(16, y, 88, 17, yes)}
    {square ? <rect x="22.500" y={y + 4} width="9" height="9" rx="2.400" fill={yes ? '#fff' : W} stroke={yes ? '#fff' : L} strokeWidth="1.500" /> : <circle cx="27" cy={y + 8.5} r="4.500" fill={yes ? '#fff' : W} stroke={yes ? '#fff' : L} strokeWidth="1.500" />}
    {yes && tick(27, y + 8.5, .9, P)}{line(38, y + 8.5, [36, 48, 29][i], yes ? '#fff' : L)}</g>
); });
const face = (cx: number, mouth: ReactNode, on: boolean) => <g key={cx}><circle cx={cx} cy="38" r={on ? 13 : 9.500} fill={on ? Y : W} stroke={on ? Y : L} strokeWidth="1.500" /><g transform={`translate(${cx} 38) scale(${on ? 1.3 : .95})`} fill="none" stroke={on ? INK : L} strokeWidth="1.500" strokeLinecap="round"><path d="M-3.200-2.400v.4M3.200-2.400v.4" strokeWidth="2.200" />{mouth}</g></g>;

const ART: Record<SurveyType, ReactNode> = {
  single: list([1], false),
  multi: list([0, 1], true),
  yesno: <>{card(14, 20, 44, 36, true, 8)}{tick(36, 38, 2.3)}{card(62, 20, 44, 36, false, 8)}<path d="m79 33 10 10m0-10-10 10" stroke={L} strokeWidth="3.400" strokeLinecap="round" /></>,
  picture: <>{card(14, 14, 44, 48, false, 7)}<path d="M18 48c7-9 12-9 18-2s10 4 18-5v12a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4Z" fill="#5f9c84" /><circle cx="45" cy="27" r="5.500" fill={Y} />
    <rect x="62" y="14" width="44" height="48" rx="7" fill={W} stroke={P} strokeWidth="2.600" /><path d="M66.500 47h35v6a4.500 4.500 0 0 1-4.500 4.500H71a4.500 4.500 0 0 1-4.500-4.500Z" fill="#7cc0cc" /><path d="M84 21v24H72Z" fill="#e4694a" /><path d="M86 26v19h10Z" fill={Y} /><path d="M70 47h28l-5 6H75Z" fill={INK} /><circle cx="103" cy="17" r="8" fill={P} />{tick(103, 17, 1.1)}</>,
  rank: [0, 1, 2].map((i) => { const y = 8 + i * 22; return <g key={i}>{card(16, y, 88, 17)}<circle cx="27" cy={y + 8.5} r="6" fill={P} opacity={[1, .72, .5][i]} /><text x="27" y={y + 11.400} textAnchor="middle" fontSize="8" fontWeight="800" fontFamily="Karla, sans-serif" fill="#fff">{i + 1}</text>{line(39, y + 8.5, [44, 32, 38][i])}</g>; }),
  scale: <>{[1, 2, 3, 4, 5].map((n, i) => <g key={n}>{card(12 + i * 19.6, 25, 17.5, 20, n === 4, 4)}<text x={20.75 + i * 19.6} y="39" textAnchor="middle" fontSize="11" fontWeight="600" fontFamily="Fraunces, serif" fill={n === 4 ? '#fff' : 'var(--ka-ink)'}>{n}</text></g>)}{line(12, 55, 20)}{line(86, 55, 22)}</>,
  nps: <>{Array.from({ length: 11 }, (_, i) => { const h = 9 + i * 3.7; return <rect key={i} x={13 + i * 8.7} y={60 - h} width="6.800" height={h} rx="2" fill={i === 8 ? P : W} stroke={i === 8 ? P : E} />; })}</>,
  emoji: <>{face(18, <path d="M-4 5c2-3 6-3 8 0" />, false)}{face(41, <path d="M-3 3.500h6" />, false)}{face(69, <path d="M-4 2.500c2 3 6 3 8 0" />, true)}{face(99, <path d="M-4 2c1 5 7 5 8 0Z" />, false)}</>,
  thumbs: <>{([[34, 1, true], [86, -1, false]] as const).map(([x, w, on]) => <g key={x}><circle cx={x} cy="38" r="19" fill={on ? P : W} stroke={on ? P : E} /><path transform={`translate(${x} 38) scale(1 ${w})`} d="M-9-1h4.500v11H-9zM-3-1.500 1-9.500c2.500 0 3.600 1.600 3.200 3.600L3.500-2H8c1.800 0 3 1.500 2.600 3.200L9.400 7.400C9 9 7.800 10 6.200 10H-3Z" fill={on ? '#fff' : L} /></g>)}</>,
  grid: <>{card(12, 10, 96, 56, false, 7)}{[0, 1, 2].map((r) => <g key={r}>{r > 0 && <path d={`M12 ${10 + r * 18.700}h96`} stroke={E} />}{line(19, 19.500 + r * 18.700, [30, 24, 33][r])}{[0, 1, 2].map((c) => { const on = [2, 1, 2][r] === c; return <circle key={c} cx={66 + c * 16} cy={19.500 + r * 18.700} r="4.600" fill={on ? P : W} stroke={on ? P : L} strokeWidth="1.500" />; })}</g>)}</>,
  short: <>{card(14, 26, 92, 24, false, 6)}{line(23, 38, 34, 'var(--ka-ink)')}<path d="M62 31v14" stroke={P} strokeWidth="2.400" strokeLinecap="round" /></>,
  text: <>{card(14, 10, 92, 56, false, 7)}{line(23, 23, 74, 'var(--ka-ink)')}{line(23, 34, 66, 'var(--ka-ink)')}{line(23, 45, 40, 'var(--ka-ink)')}<path d="M68 38.500v13" stroke={P} strokeWidth="2.400" strokeLinecap="round" /></>,
  number: <>{card(24, 20, 48, 36, false, 7)}<text x="48" y="46.500" textAnchor="middle" fontSize="24" fontWeight="600" fontFamily="Fraunces, serif" fill={P}>12</text>{line(80, 38, 20)}</>,
  date: <><rect x="32" y="12" width="56" height="54" rx="7" fill={W} stroke={E} /><path d="M32 19a7 7 0 0 1 7-7h42a7 7 0 0 1 7 7v7H32Z" fill={P} /><path d="M46 8v8M74 8v8" stroke={L} strokeWidth="3" strokeLinecap="round" />{Array.from({ length: 12 }, (_, i) => { const x = 42.500 + (i % 4) * 11.700, y = 35 + Math.floor(i / 4) * 10.500; return i === 6 ? <circle key={i} cx={x} cy={y} r="5.500" fill={P} /> : <circle key={i} cx={x} cy={y} r="2.300" fill={L} />; })}</>,
};
export const KindArt = ({ kind }: { kind: SurveyType }) => <svg className="ka" viewBox="0 0 120 76" aria-hidden="true">{ART[kind]}</svg>;
