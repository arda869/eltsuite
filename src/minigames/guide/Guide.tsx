import type { CSSProperties, ReactNode } from 'react';
import type { MiniKind } from '../model';
import './guide.css';

// How a game is played, shown with no words: small pictures that move, the same in every game, look and place. A shape stands
// for a word: the star on the card is answered with the star. Somebody who reads no English can follow them. With less motion
// asked for, each picture stands still at its end. The words are there for a screen reader (kinds.ts, touch).

type Shape = 'star' | 'dot' | 'tri';
const SHAPES: Record<Shape, string> = { star: 'M0-8.500 2.500-3 8.500-2.600 3.800 1.500 5.300 7.300 0 4 -5.300 7.300-3.800 1.500-8.500-2.600-2.500-3z', dot: 'M-6.500 0a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0z', tri: 'M0-7.500 8 6.500H-8z' };
const at = (x: number, y: number) => `translate(${x} ${y})`;
const vars = (v: Record<string, number>) => Object.fromEntries(Object.entries(v).map(([k, n]) => [`--${k}`, `${n}px`])) as CSSProperties;
const S = ({ k, x = 0, y = 0, s = 1 }: { k: Shape; x?: number; y?: number; s?: number }) => <path className={`gd-${k}`} d={SHAPES[k]} transform={`${at(x, y)} scale(${s})`} />;
/** Something that can be pressed, with its shape on it. `ok`: the one that is pressed, and is right. */
const Tile = ({ k, x, y, w = 28, h = 26, ok, as = 'tile', children }: { k?: Shape; x: number; y: number; w?: number; h?: number; ok?: boolean; as?: 'tile' | 'balloon' | 'fruit'; children?: ReactNode }) => (
  <g transform={at(x, y)}>
    {as === 'balloon' && <path className="gd-line" d="M0 13v9" />}{as === 'fruit' && <path className="gd-line" d="M0-13q1-5 6-6" />}
    {as === 'tile' ? <rect className={'gd-tile' + (ok ? ' gd-ok' : '')} x={-w / 2} y={-h / 2} width={w} height={h} rx="6" /> : <circle className={'gd-tile' + (ok ? ' gd-ok' : '')} r="14" />}
    {k && <S k={k} />}{children}
  </g>
);
const Tick = ({ x, y, late }: { x: number; y: number; late?: boolean }) => <g className={'gd-tick' + (late ? ' is-late' : '')} transform={at(x, y)}><circle r="9" /><path d="M-4 .5-1 3.500 4.500-3" /></g>;
export const HAND = 'M17 33V9a5 5 0 0 1 10 0v17l2.500-.6a4.500 4.500 0 0 1 5.300 3l.4 1.200 1.300-.2a4.500 4.500 0 0 1 5.100 4.200l.6 9.400c.3 8.400-5.200 15-14 15h-3.700c-4.700 0-8.500-2-11.200-5.800L5.600 41.500a4.700 4.700 0 0 1 7.200-6z';
/** A hand with its fingertip where it is put. `how`: the way it moves (guide.css). */
const Hand = ({ how, ...v }: { how: string } & Record<string, number | string>) => <g className={`gd-hand is-${how}`} style={vars(v as Record<string, number>)}><circle className="gd-touch" r="8" /><path transform="scale(.62) translate(-22 -5)" d={HAND} /></g>;
const Tap = ({ x, y }: { x: number; y: number }) => <Hand how="tap" x={x} y={y} />;
/** Pressed one after another. */
const Taps = ({ p }: { p: [number, number][] }) => <Hand how="three" x1={p[0][0]} y1={p[0][1]} x2={p[1][0]} y2={p[1][1]} x3={p[2][0]} y3={p[2][1]} />;
const Card = ({ k = 'star' }: { k?: Shape }) => <g transform={at(60, 16)}><rect className="gd-card" x="-24" y="-12" width="48" height="24" rx="5" /><S k={k} /></g>;
const TURN = { right: 0, down: 90, left: 180, up: 270 };
const Arrow = ({ to, x, y, how = '' }: { to: keyof typeof TURN; x: number; y: number; how?: string }) => <g transform={`${at(x, y)} rotate(${TURN[to]})`}><path className={'gd-arrow ' + how} d="M-8 0H7M1-6 7 0 1 6" /></g>;
const Runner = ({ how }: { how: string }) => <g className={`gd-run is-${how}`}><circle className="gd-head" cy="-17" r="5.500" /><path className="gd-body" d="M0-11V0M0-7l-7 5M0-7l7 5M0 0l-5 9M0 0l5 9" /></g>;
const Sound = ({ x, y }: { x: number; y: number }) => <g transform={at(x, y)}><path className="gd-speaker" d="M-13-5h6l8-7v24l-8-7h-6z" /><path className="gd-wave" d="M6-5q5 5 0 10" /><path className="gd-wave is-2" d="M11-9q9 9 0 18" /></g>;
const Coin = ({ x, y, how = '' }: { x: number; y: number; how?: string }) => <g transform={at(x, y)}><circle className={'gd-coin ' + how} r="7" /></g>;
const Face = ({ x, y }: { x: number; y: number }) => <g transform={at(x, y)}><circle className="gd-face" r="13" /><path className="gd-look" d="M-5-3v2M5-3v2M-5 5q5 4 10 0" /></g>;

/** See it on the card, press the same one. */
const Choose = ({ as }: { as?: 'balloon' | 'fruit' }) => <><Card />{(['dot', 'star', 'tri'] as const).map((k, i) => <g key={k} className={as ? `gd-${as === 'fruit' ? 'fall' : 'float'} is-${i}` : ''}><Tile k={k} x={24 + i * 36} y={48} ok={k === 'star'} as={as} /></g>)}<Tap x={62} y={54} /><Tick x={78} y={33} /></>;
/** Pressed in their order, and each goes to its place. */
const Order = ({ train }: { train?: boolean }) => <>
  {[0, 1, 2].map((i) => <g key={i} transform={at(26 + i * 34, 20)}><rect className="gd-slot" x="-14" y="-12" width="28" height="24" rx="5" />{train && <path className="gd-wheels" d="M-7 15h.01M7 15h.01" />}</g>)}
  {[[60, 0], [94, 1], [26, 2]].map(([x, i]) => <g key={i} className={`gd-put is-${i + 1}`} style={vars({ x, y: 58, tx: 26 + i * 34, ty: 20 })}><rect className="gd-tile" x="-13" y="-11" width="26" height="22" rx="5" /><text className="gd-n" y="5.500">{i + 1}</text></g>)}
  <Taps p={[[62, 58], [96, 58], [28, 58]]} />
</>;
const GRID = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [38 + c * 22, 20 + r * 22]));
const Grid = ({ children }: { children?: ReactNode }) => <>{GRID.map(([x, y], i) => <rect key={i} className="gd-tile" x={x - 10} y={y - 10} width="20" height="20" rx="4" />)}{children}</>;
const O = ({ x, y, how = '' }: { x: number; y: number; how?: string }) => <circle className={'gd-o ' + how} cx={x} cy={y} r="5.500" />;
const Bug = ({ x, y }: { x: number; y: number }) => <g transform={at(x, y)}><path className="gd-legs" d="M-7-3l3 2M-7 3h3M7-3l-3 2M7 3H4M-2-6l-2-3M2-6l2-3" /><ellipse className="gd-bug" rx="4.500" ry="6" /></g>;
const Truck = ({ k, x, ok }: { k: Shape; x: number; ok?: boolean }) => <g transform={at(x, 58)}><rect className={'gd-tile' + (ok ? ' gd-ok is-late' : '')} x="-22" y="-14" width="30" height="24" rx="4" /><path className="gd-cab" d="M9-6h8l6 7v9H9z" /><path className="gd-wheels" d="M-12 13h.01M13 13h.01" /><S k={k} x={-7} y={-2} /></g>;

const SWIPES = <><Arrow to="up" x={60} y={14} how="is-up" /><Arrow to="down" x={60} y={70} how="is-down" /><Arrow to="left" x={26} y={42} how="is-left" /><Arrow to="right" x={94} y={42} how="is-right" /><g transform={at(60, 40)}><Hand how="four" /></g></>;
const LISTEN = <><Sound x={48} y={42} /><g className="gd-said"><S k="star" x={88} y={42} s={1.3} /></g></>;
/** The three games that are played round a table, in a lesson or downloaded. */
export type TableKind = 'goFish' | 'ships' | 'secretPicture';
const Say = ({ x, y, w = 36, children }: { x: number; y: number; w?: number; children: ReactNode }) => <g className="gd-talk" transform={at(x, y)}><path className="gd-card" d={`M6 0H${w - 6}a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H18l-9 8 2-8H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z`} />{children}</g>;
const Sheet = ({ x, y, k, children }: { x: number; y: number; k?: Shape; children?: ReactNode }) => <g transform={at(x, y)}><rect className="gd-tile" x="-11" y="-15" width="22" height="30" rx="4" />{k && <S k={k} />}{children}</g>;
const Sea = ({ children }: { children?: ReactNode }) => <>{[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} className="gd-sea" x={18 + c * 22} y={9 + r * 22} width="20" height="20" rx="3" />))}{children}</>;
const Ship = () => <path className="gd-ship" d="M-19-6H12l8 6-8 6h-31z" />;
const Hit = ({ x, y, how = '' }: { x: number; y: number; how?: string }) => <path className={'gd-hit ' + how} transform={at(x, y)} d="M-5-5 5 5M5-5-5 5" />;
const DOTS = [[30, 62], [60, 18], [90, 62]], Dots = () => <>{[18, 40, 62].flatMap((y) => [30, 60, 90].map((x) => <circle key={`${x}${y}`} className="gd-point" cx={x} cy={y} r="3.500" />))}</>;
const STEPS: Record<MiniKind | TableKind, ReactNode[]> = {
  goFish: [<><Sheet x={26} y={60} k="star" /><Sheet x={50} y={60} k="dot" /><Sheet x={74} y={60} k="tri" /><Tap x={28} y={64} /><Face x={98} y={24} /></>, <><Face x={24} y={54} /><Say x={34} y={8} w={40}><S k="star" x={15} y={14} /><path className="gd-look is-ask" d="M27 11q0-4 4-4t4 3.500q0 2.500-4 4.500M31 20h.01" /></Say><Face x={98} y={54} /></>, <><Face x={98} y={42} /><g className="gd-carry" style={vars({ x: 78, y: 42, tx: 34, ty: 42 })}><rect className="gd-tile" x="-11" y="-15" width="22" height="30" rx="4" /><S k="star" /></g></>, <>{[0, 1, 2, 3].map((i) => <Sheet key={i} x={24 + i * 24} y={48} k="star" />)}<Tick x={106} y={26} /></>],
  ships: [<Sea><g className="gd-carry" style={vars({ x: 40, y: 63, tx: 62, ty: 41 })}><Ship /></g><Hand how="carry" x={40} y={67} tx={62} ty={45} /></Sea>, <><Sea /><Tap x={52} y={22} /></>, <><Face x={24} y={54} /><Say x={34} y={8} w={66}><path className="gd-words" d="M12 10h42M12 19h26" /></Say></>, <Sea><g transform={at(62, 41)}><Ship /></g><Hit x={50} y={41} /><Hit x={72} y={41} how="gd-tick is-bare" /><Tick x={104} y={18} /></Sea>],
  secretPicture: [<><Dots /><path className="gd-draw" d={`M${DOTS.map((d) => d.join(' ')).join('L')}Z`} /><Taps p={DOTS as [number, number][]} /></>, <><Face x={24} y={54} /><Say x={34} y={8} w={66}><path className="gd-words" d="M12 10h42M12 19h26" /></Say></>, <><Dots /><circle className="gd-point is-on" cx="60" cy="18" r="6" /><Tap x={62} y={22} /></>, <><S k="tri" x={60} y={44} s={3} /><Tick x={92} y={22} /></>],
  popup: [<Choose />], balloon: [<Choose as="balloon" />], fruit: [<Choose as="fruit" />],
  bridge: [<Order />], train: [<Order train />],
  echo: [<><Sound x={56} y={36} /><Tap x={58} y={44} /></>, <Order />],
  safari: [LISTEN, <>{(['tri', 'star', 'dot'] as const).map((k, i) => <Tile key={k} k={k} x={24 + i * 36} y={40} ok={k === 'star'} />)}<Tap x={62} y={46} /><Tick x={78} y={25} /></>],
  maze: [SWIPES, <><path className="gd-path" d="M18 66H62V26H100" /><g transform={at(100, 26)}><circle className="gd-tile gd-ok is-late" r="12" /><S k="star" /></g><g transform={at(26, 20)}><rect className="gd-card" x="-18" y="-12" width="36" height="24" rx="5" /><S k="star" /></g><circle className="gd-chaser" r="6" /><circle className="gd-dot-run" r="7" /></>],
  track: [
    <><path className="gd-lanes" d="M24 4v76M48 4v76M72 4v76M96 4v76" /><Arrow to="left" x={36} y={16} how="is-first" /><Arrow to="right" x={84} y={16} how="is-second" /><g transform={at(60, 46)}><Runner how="side" /></g><g transform={at(60, 54)}><Hand how="side" /></g></>,
    <><path className="gd-lanes" d="M6 68h108" /><rect className="gd-block is-low" x="-7" y="54" width="14" height="14" rx="3" /><rect className="gd-block is-high" x="-8" y="22" width="16" height="18" rx="3" /><g transform={at(52, 58)}><Runner how="hop" /></g><Arrow to="up" x={100} y={18} how="is-first" /><Arrow to="down" x={100} y={42} how="is-second" /><g transform={at(84, 34)}><Hand how="updown" /></g></>,
    <><Card />{(['dot', 'star', 'tri'] as const).map((k, i) => <Tile key={k} k={k} x={24 + i * 36} y={44} ok={k === 'star'} h={22} />)}<g transform={at(60, 74)}><Runner how="through" /></g><Tick x={78} y={31} /></>,
  ],
  sort: [<><path className="gd-lanes" d="M8 30h104" /><Truck k="dot" x={32} /><Truck k="star" x={92} ok /><g className="gd-carry" style={vars({ x: 34, y: 17, tx: 85, ty: 54 })}><rect className="gd-tile" x="-13" y="-11" width="26" height="22" rx="5" /><S k="star" /></g><Hand how="carry" x={38} y={22} tx={89} ty={59} /><Tick x={104} y={38} late /></>],
  ladder: [<><Card />{(['dot', 'star', 'tri', 'dot'] as const).map((k, i) => <Tile key={i} k={k} x={32 + (i % 2) * 56} y={42 + (i >> 1) * 25} w={48} h={21} ok={k === 'star'} />)}<Tap x={92} y={46} /><Tick x={110} y={30} /></>, <><path className="gd-stairs" d="M10 74h24V60h24V46h24V32h28" /><g className="gd-climb"><circle className="gd-coin" r="8" /></g></>],
  double: [<Choose />, <><Tick x={18} y={22} /><Coin x={44} y={22} /><Arrow to="right" x={63} y={22} /><Coin x={84} y={22} /><Coin x={102} y={22} how="is-more" /><g transform={at(18, 60)}><circle className="gd-no" r="9" /><path className="gd-x" d="M-3.500-3.500 3.500 3.500M3.500-3.500-3.500 3.500" /></g><Coin x={44} y={60} /><Arrow to="right" x={63} y={60} /><circle className="gd-none" cx="93" cy="60" r="7" /></>, <><g className="gd-save is-1"><circle className="gd-coin" r="7" /></g><g className="gd-save is-2"><circle className="gd-coin" r="7" /></g><path className="gd-chest" d="M34 42h52v28a4 4 0 0 1-4 4H38a4 4 0 0 1-4-4z" /><path className="gd-lock" d="M60 52v8" /><Tap x={72} y={56} /></>],
  drums: [<>{[0, 1, 2].map((i) => <circle key={i} className={`gd-beat is-${i + 1}`} cx={36 + i * 24} cy="16" r={i === 1 ? 9 : 5} />)}<g transform={at(32, 56)}><ellipse className="gd-drum" cy="10" rx="15" ry="8" /><path className="gd-drum" d="M-15 0v10h30V0z" /><ellipse className="gd-skin" rx="15" ry="7" /></g><g transform={at(84, 50)}><ellipse className="gd-drum" cy="16" rx="24" ry="11" /><path className="gd-drum" d="M-24 0v16h48V0z" /><ellipse className="gd-skin" rx="24" ry="10" /></g><Taps p={[[34, 56], [86, 50], [34, 56]]} /></>],
  potato: [<><Face x={32} y={52} /><g className="gd-talk"><path className="gd-card" d="M48 14h50a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H60l-10 8 2-8h-4a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" /><path className="gd-words" d="M54 24h38M54 34h24" /></g></>, <><Face x={22} y={34} /><Face x={98} y={34} /><path className="gd-arc" d="M28 14Q60-6 90 14" /><g className="gd-pass"><ellipse className="gd-potato" rx="11" ry="8.500" /></g><Tap x={26} y={60} /></>],
  bugs: [<>{(['dot', 'tri', 'dot'] as const).map((k, i) => <Tile key={i} k={k} x={24 + i * 36} y={34} />)}<Bug x={72} y={20} /><Tap x={62} y={40} /></>, <>{(['dot', 'dot', 'dot'] as const).map((k, i) => <g key={i} className={i === 1 ? 'gd-tick is-bare' : ''}><Tile k={k} x={24 + i * 36} y={20} /></g>)}<rect className="gd-slot" x="46" y="7" width="28" height="26" rx="6" /><Tile k="tri" x={42} y={60} /><Tile k="dot" x={78} y={60} ok /><Tap x={80} y={66} /></>],
  noughts: [<Grid><Tap x={62} y={44} /></Grid>, <Choose />, <Grid><O x={38} y={64} /><O x={60} y={42} /><O x={82} y={20} how="gd-tick is-bare" /><path className="gd-win gd-tick is-bare" d="M30 72 90 12" /></Grid>],
  odd: [<>{(['star', 'star', 'tri', 'star'] as const).map((k, i) => <Tile key={i} k={k} x={36 + (i % 2) * 48} y={24 + (i >> 1) * 36} w={36} h={28} ok={k === 'tri'} />)}<Tap x={38} y={66} /><Tick x={56} y={48} /></>],
  missing: [<><path className="gd-eye" d="M38 18q22-20 44 0q-22 20-44 0z" /><circle className="gd-pupil" cx="60" cy="18" r="5" />{(['star', 'dot', 'tri'] as const).map((k, i) => <Tile key={k} k={k} x={24 + i * 36} y={58} />)}</>, <>{(['star', 'dot', 'tri'] as const).map((k, i) => <g key={k} className={i === 1 ? 'gd-gone' : ''}><Tile k={k} x={24 + i * 36} y={42} /></g>)}<rect className="gd-slot" x="46" y="29" width="28" height="26" rx="6" /></>, <><Tile k="tri" x={36} y={36} /><Tile k="dot" x={84} y={36} ok /><Tap x={86} y={42} /><Tick x={102} y={21} /></>],
};
const KEY = [[60, 28, 270], [32, 56, 180], [60, 56, 90], [88, 56, 0]];
/** The four arrow keys, where a game is steered: only where there is a keyboard. */
const KEYS = <>{KEY.map(([x, y, a], i) => <g key={i} className={`gd-key is-${['up', 'left', 'down', 'right'][i]}`} transform={at(x, y)}><rect x="-12" y="-12" width="24" height="24" rx="5" /><path transform={`rotate(${a})`} d="M-4-5 3 0-4 5" /></g>)}</>;
export const ArrowKeys = () => <svg viewBox="0 0 120 84" aria-hidden="true" className="gd is-keys">{KEYS}</svg>;
export const Swipes = () => <svg viewBox="0 0 120 84" aria-hidden="true" className="gd">{SWIPES}</svg>;

export function Guide({ game, children }: { game: MiniKind | TableKind; /** The same in words, for a screen reader. */ children: ReactNode }) {
  const steps = [...STEPS[game].map((s) => ({ s, keys: false })), ...(game === 'track' || game === 'maze' ? [{ s: KEYS, keys: true }] : [])];
  return (
    <div className="gd-row" data-many={steps.length > 2 || undefined}><p className="gd-alt">{children}</p>
      {steps.map(({ s, keys }, i) => <span key={i} className={'gd-step' + (keys ? ' is-keys' : '')} aria-hidden="true">{i > 0 && <svg className="gd-next" viewBox="0 0 10 16"><path d="M2 2l6 6-6 6" /></svg>}<svg className="gd" viewBox="0 0 120 84">{s}</svg></span>)}
    </div>
  );
}
