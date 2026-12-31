import { useId, useRef, type ReactNode } from 'react';
import { useBeside, type Art, type CoverProps, type DashProps, type LookParts, type PageProps, type PicProps } from './look';
import { Bird, C, Paper, tones } from './scenes';
import './look-letter.css';

// Letter: a survey comes in an envelope. Its questions are printed cards, drawn out of it one at a time, and at
// the end the envelope is closed and postmarked. Each ready-made survey has a stamp of its own; its value is the time it takes.

type S = (k: 1 | 2 | 3) => string;
const Tulip = ({ x, y, r, c, d, s }: { x: number; y: number; r: number; c: string; d: string; s: S }) => <g transform={`translate(${x} ${y}) rotate(${r})`}><path d="M0 0V190" stroke={C.pine} strokeWidth="9" strokeLinecap="round" /><path d="M0 150C-44 130-52 70-46 40-20 60 0 100 0 150Z" fill={C.wood} filter={s(1)} /><g filter={s(1)}><path d="M0-78C26-60 30-20 0 8-30-20-26-60 0-78Z" fill={d} /><path d="M-38-70C-10-52 4-26 2 12-36 14-50-26-38-70Z" fill={c} /><path d="M38-70C10-52-4-26-2 12 36 14 50-26 38-70Z" fill={c} /></g></g>;
const PIC: Record<Art, (s: S, t: ReturnType<typeof tones>) => ReactNode> = {
  mountain: (s) => <><Tulip x={66} y={122} r={-13} c={C.yellow} d={C.gold} s={s} /><Tulip x={150} y={128} r={13} c={C.peach} d={C.red} s={s} /><Tulip x={108} y={98} r={0} c={C.cream} d="#f3dcc0" s={s} /><path d="M54 214H162L152 292H64Z" fill={C.teal} filter={s(2)} /><path d="M108 214H162L152 292H108Z" fill={C.tide} /></>,
  signpost: (s, t) => <><circle cx="108" cy="126" r="78" fill={C.cream} filter={s(2)} /><circle cx="108" cy="126" r="60" fill={t.sky} />{[0, 90, 180, 270].map((r) => <rect key={r} x="104" y="54" width="8" height="16" rx="3" fill={C.slate} transform={`rotate(${r} 108 126)`} />)}<g transform="rotate(32 108 126)" filter={s(1)}><path d="M108 66 126 126H90Z" fill={C.red} /><path d="M108 66 126 126H108Z" fill={C.rust} /><path d="M108 186 90 126H126Z" fill={C.cream} /><path d="M108 186 126 126H108Z" fill="#e3dccf" /></g><circle cx="108" cy="126" r="8" fill={C.slate} /></>,
  boat: (s) => <><path d="M20 226H196C190 250 160 256 108 256 56 256 26 250 20 226Z" fill={C.card} filter={s(1)} /><path d="M150 134C196 126 204 190 146 200L148 182C176 176 174 146 150 152Z" fill={C.cream} filter={s(1)} /><path d="M48 118H160C162 180 146 226 104 226 62 226 46 180 48 118Z" fill={C.cream} filter={s(2)} /><path d="M104 118H160C162 180 146 226 104 226 130 200 124 150 104 118Z" fill="#f0e2ca" /><path d="M84 96C70 78 98 66 84 44M118 96C104 78 132 66 118 44" fill="none" stroke={C.cream} strokeWidth="9" strokeLinecap="round" filter={s(1)} /></>,
  houses: (s) => <><path d="M-20 214C40 196 160 196 240 214V320H-20Z" fill={C.wood} /><rect x="138" y="58" width="20" height="50" fill={C.rust} /><rect x="50" y="118" width="118" height="104" fill={C.cream} filter={s(2)} /><rect x="112" y="118" width="56" height="104" fill="#f0e2ca" /><path d="M32 124 109 52 186 124Z" fill={C.red} filter={s(1)} /><path d="M109 52 186 124H109Z" fill={C.rust} /><rect x="94" y="168" width="30" height="54" rx="15" fill={C.brick} /><rect x="64" y="138" width="22" height="24" rx="2" fill={C.yellow} /><rect x="132" y="138" width="22" height="24" rx="2" fill={C.yellow} /></>,
  birds: (s) => <><circle cx="108" cy="120" r="72" fill={C.yellow} filter={s(1)} /><path d="M-20 214C60 196 120 210 240 188V200C130 226 60 214-20 230Z" fill={C.brick} filter={s(1)} /><g transform="translate(116 142)"><Bird x={0} y={0} k={.46} c={C.red} d={C.rust} belly={C.cream} s={s} /></g></>,
  tools: (s) => <g transform="translate(108 34) scale(.68) rotate(8)" filter={s(2)}><path d="M-22 196-64 10C-68-14-40-14-34 4L14 180Z" fill="#f2f4f5" /><path d="M22 196 64 10C68-14 40-14 34 4L-14 180Z" fill="#d6dee2" /><path d="M-16 200C-50 210-92 250-84 306-78 352-26 356-8 312 4 280 2 240 6 208ZM-34 240C-16 250-18 316-42 318-66 316-62 262-34 240Z" fill={C.yellow} fillRule="evenodd" /><path d="M16 200C50 210 92 250 84 306 78 352 26 356 8 312-4 280-2 240-6 208ZM34 240C16 250 18 316 42 318 66 316 62 262 34 240Z" fill={C.gold} fillRule="evenodd" /><circle cy="188" r="11" fill={C.slate} /></g>,
  hills: (s) => <><path d="M30 88H186V200H30Z" fill={C.cream} filter={s(2)} /><path d="M30 88 108 154 186 88Z" fill="#f0e2ca" filter={s(1)} /></>,
};
function Stamp({ motif, tone, mins, marked, org = '' }: { motif: Art; tone: string; mins?: number; marked?: boolean; org?: string }) {
  const t = tones(tone), id = useId().replace(/:/g, ''), holes: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { holes.push([i * 20.5, 0], [i * 20.5, 324]); } for (let i = 0; i <= 16; i++) { holes.push([0, i * 20.25], [246, i * 20.25]); }
  return (
    <span className="lkc-stamp">
      <Paper box="0 0 246 324" fit="xMidYMid meet">{(s) => <>
        <defs><mask id={`${id}m`}><rect width="246" height="324" fill="#fff" />{holes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6.2" fill="#000" />)}</mask><clipPath id={`${id}c`}><rect x="0" y="0" width="216" height="294" /></clipPath></defs>
        <g filter={s(2)}><rect width="246" height="324" fill="#fffefb" mask={`url(#${id}m)`} /></g>
        <g transform="translate(15 15)" clipPath={`url(#${id}c)`}><rect width="216" height="294" fill={tone} />{mins ? <g transform="translate(15 42) scale(.86)">{PIC[motif](s, t)}</g> : PIC[motif](s, t)}{!!mins && <text x="14" y="42" fill="#fff" fontFamily="Karla, sans-serif" fontWeight="800" fontSize="38">{mins}<tspan fontSize="29" dx="6">min</tspan></text>}</g>
      </>}</Paper>
      {marked && <Postmark org={org} tone={t.dark} />}
    </span>
  );
}
function Postmark({ org, tone }: { org: string; tone: string }) {
  const id = useId().replace(/:/g, '');
  return <svg className="lkc-mark" viewBox="0 0 520 220" aria-hidden="true"><defs><path id={id} d="M42 110A68 68 0 0 1 178 110" /></defs><g fill="none" stroke={tone} strokeWidth="6" strokeLinecap="round"><circle cx="110" cy="110" r="100" /><circle cx="110" cy="110" r="54" strokeWidth="4" />{[50, 80, 110, 140, 170].map((y) => <path key={y} d={`M226 ${y}q24-20 48 0t48 0 48 0 48 0 48 0`} />)}</g><path d="M82 112 102 132 140 90" fill="none" stroke={tone} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" /><text fill={tone} fontFamily="Karla, sans-serif" fontWeight="800" fontSize="34" letterSpacing="3"><textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{org.toUpperCase().slice(0, 20)}</textPath></text></svg>;
}
const look = (tone: string) => { const t = tones(tone); return { ['--desk' as string]: t.far, ['--stripe' as string]: tone, ['--pale' as string]: t.sky }; };
function Page({ tone, motif, at }: PageProps) {
  const el = useRef<HTMLDivElement>(null), { top } = useBeside(el, '.svy-end', at);
  return <><div ref={el} className="lkc-back" style={look(tone)} aria-hidden="true" />{at === 'end' && top >= 0 && <div className="lkc-letter" style={{ top }} aria-hidden="true"><Stamp motif={motif} tone={tone} marked org="Sent" /></div>}</>;
}
const Cover = ({ motif, tone, mins }: CoverProps) => <Stamp motif={motif} tone={tone} mins={mins} />;
const Dash = ({ motif, tone, title }: DashProps) => <div className="lkc-dash" aria-hidden="true" style={look(tone)}><b>{title}</b><Stamp motif={motif} tone={tone} marked org="Answers" /></div>;
const Pic = ({ motif, tone }: PicProps) => <span className="lkc-pic" style={look(tone)}><Stamp motif={motif} tone={tone} /></span>;
export const LOOK_PARTS: LookParts = { Page, Cover, Dash, Pic, names: { mountain: 'Tulips', signpost: 'Compass', boat: 'Cup', houses: 'House', birds: 'Bird', tools: 'Scissors', hills: 'Envelope' } };
