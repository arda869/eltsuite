import type { CSSProperties, ReactNode } from 'react';
import './partners.css';

// The partners, cut from paper. They share one way of being made (a face with a fold down the middle and a darker half) and
// one set of moving parts, so each of them talks, listens and thinks equally well. functions/speaking/partners.js says who has which voice.

export function petals(n: number, out: number, dip: number) {
  let d = ''; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI, m = (a + b) / 2, f = (r: number, x: number) => `${(r * Math.cos(x)).toFixed(1)} ${(r * Math.sin(x)).toFixed(1)}`; d += (i ? '' : `M${f(dip, a)}`) + `Q${f(out * 1.12, m)} ${f(dip, b)}`; } return d + 'Z';
}
type Person = {
  skin: [string, string]; hair: string; lip?: string; brow?: string; gem?: string; trim: string;
  /** What they can wear: the one that stands out most from the wall is worn. */ tops: string[]; wide?: number;
  back?: ReactNode; front: ReactNode; neck: ReactNode; face?: ReactNode; over?: ReactNode; jaw?: string;
};
const hair = (d: string, more?: object) => <path className="ff-hair" d={d} {...more} />;
const SOFT = 'M208 270c0-78 48-122 112-122s112 44 112 122v42c0 88-54 150-112 150s-112-62-112-150Z', SQUARE = 'M208 268c0-76 46-120 112-120s112 44 112 120v58c0 82-48 142-112 142s-112-60-112-142Z';
const CREW = <path className="ff-trim" d="M242 526c22 74 134 74 156 0l24 10c-22 112-182 112-204 0Z" />;
export const PEOPLE: Record<string, Person> = {
  curls: {
    skin: ['#bd7750', '#a4623f'], hair: '#2a2422', trim: '#f7e8c8', gem: '#f0b840', tops: ['#2f8390', '#c4503c', '#6b7f3a'],
    back: <><g className="ff-cut">{hair(petals(15, 168, 142), { transform: 'translate(320 258) scale(1.12 1.1)' })}</g><g className="ff-cut"><circle className="ff-hair" cx="320" cy="82" r="62" /></g><path className="ff-gem" d="M276 118c26 16 62 16 88 0l6 18c-30 18-70 18-100 0Z" /></>,
    front: hair('M200 292c-6-104 50-160 120-160s126 56 120 160c-18-30-26-58-30-88-40 14-88 12-126-12-22 30-46 60-84 100Z'), neck: CREW,
    face: <g className="ff-cut"><path className="ff-gem" d="M196 356l18 22-18 22-18-22Z" /><path className="ff-gem" d="M444 356l18 22-18 22-18-22Z" /></g>,
  },
  bob: {
    skin: ['#f0c8a2', '#d9a982'], hair: '#1f2129', trim: '#f3d27a', gem: '#c4503c', tops: ['#c4503c', '#2f6f7c', '#e0a42e'],
    back: <g className="ff-cut">{hair('M178 262C172 134 238 88 320 88s148 46 142 174l12 166c-18 26-62 26-84 6V300H250v134c-22 20-66 20-84-6Z')}</g>,
    front: hair('M202 300c-8-106 48-166 118-166s126 60 118 166c-6-26-12-44-20-58-62 16-134 16-196 0-8 14-14 32-20 58Z'),
    neck: <><path className="ff-trim" d="M262 480c36 16 80 16 116 0l10 66c-42 24-94 24-136 0Z" /><path className="ff-half" d="M320 492c20 0 40-4 58-12l10 66c-20 12-44 18-68 18Z" /></>,
    face: <g className="ff-cut"><circle className="ff-gem" cx="202" cy="360" r="11" /><circle className="ff-gem" cx="438" cy="360" r="11" /></g>,
  },
  glasses: {
    skin: ['#e8b792', '#cf9a75'], hair: '#c9c2ba', brow: '#8f867d', trim: '#fdf3df', gem: '#d9614a', tops: ['#4d6a3a', '#2f5f86', '#a63f52'],
    back: <g className="ff-cut">{hair(petals(11, 150, 131), { transform: 'translate(320 246) scale(1.03 1)' })}</g>,
    front: hair('M200 296c-10-100 44-166 124-168 74 0 126 62 116 168-10-36-26-66-52-84-54 26-120 20-154 4-18 22-28 48-34 80Z'),
    neck: <><path className="ff-skin2" d="M268 524h104l-52 66Z" /><path className="ff-trim" d="M250 524l18-4 52 70 52-70 18 4-70 96Z" /><g className="ff-cut">{[[252, 542], [270, 566], [294, 584], [320, 590], [346, 584], [370, 566], [388, 542]].map(([x, y]) => <circle key={x} className="ff-gem" cx={x} cy={y} r="10" />)}</g></>,
    face: <path className="ff-line" d="M226 338c-6 4-10 8-12 14M414 338c6 4 10 8 12 14M250 392c-6 6-8 14-6 22M390 392c6 6 8 14 6 22" />,
    over: <g className="ff-glass"><rect x="224" y="278" width="80" height="66" rx="30" /><rect x="336" y="278" width="80" height="66" rx="30" /><path d="M304 304q16-10 32 0M224 302l-18-8M416 302l18-8" /></g>,
  },
  beard: {
    skin: ['#cb9065', '#b1764d'], hair: '#33241d', trim: '#fdf3df', tops: ['#345f8a', '#b3472f', '#3d7d68'], wide: 1.07, jaw: SQUARE,
    front: hair('M202 286C188 158 250 104 330 104c84 2 122 68 108 182l-12 2c0-42-8-68-30-88-54 12-116 6-150-6-22 22-30 52-30 94Z'),
    neck: <><path className="ff-skin2" d="M270 516h100l-50 66Z" /><g className="ff-cut"><path className="ff-trim" d="M264 506l56 78-40 34-44-88Z" /><path className="ff-trim" d="M376 506l-56 78 40 34 44-88Z" /></g></>,
    face: hair('M206 306c-2 120 54 176 114 176s116-56 114-176c-6 58-24 84-46 92-12 46-124 46-136 0-22-8-40-34-46-92Z'),
  },
  moustache: {
    skin: ['#86503a', '#6e3f2c'], hair: '#8d8781', brow: '#5c5651', lip: '#43100f', trim: '#fdf3df', tops: ['#d89a2b', '#2f7b78', '#a63f52'], wide: 1.09, jaw: SQUARE,
    front: hair('M204 270c-6-100 44-154 116-154s122 54 116 154l-12-8c-6-50-40-74-104-74s-98 24-104 74Z'),
    neck: <><path className="ff-skin2" d="M270 516h100l-50 60Z" /><path className="ff-trim" d="M246 520l26-8 48 62 48-62 26 8-74 110Z" /></>,
    face: <>{hair('M262 376c14-24 44-26 58-14 14-12 44-10 58 14-22 6-40 4-58-4-18 8-36 10-58 4Z')}<path className="ff-line" d="M288 226h64M296 208h48" /></>,
  },
  freckles: {
    skin: ['#f5cfb4', '#dfae90'], hair: '#b8552a', trim: '#fdf3df', tops: ['#3d7d68', '#e0a42e', '#345f8a'], wide: 1.03,
    front: hair('M200 288c-16-72 2-140 58-164 10-30 60-40 88-20 42-16 92 14 98 72 6 42 0 78-6 112-6-36-16-60-34-76-10 12-24 16-38 12 4-8 4-16 0-24-34 26-74 30-108 16 6-8 8-14 6-22-34 18-52 50-64 94Z'),
    neck: <><path className="ff-trim" d="M236 530c30 66 138 66 168 0l28 16c-28 104-196 104-224 0Z" /><path className="ff-tie" d="M288 596v62M352 596v62" /></>,
    face: <g className="ff-dots">{[[240, 346], [256, 354], [270, 344], [370, 344], [384, 354], [400, 346], [248, 336], [392, 336]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="3.4" />)}</g>,
  },
};
const rgb = (hex: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [217, 143, 99]; };
/** What they wear: never the colour of the wall. */
function top(p: Person, wall: string) {
  const w = rgb(wall), far = (c: string) => { const x = rgb(c), m = (x[0] + w[0]) / 2; return (2 + m / 256) * (x[0] - w[0]) ** 2 + 4 * (x[1] - w[1]) ** 2 + (2 + (255 - m) / 256) * (x[2] - w[2]) ** 2; };
  // The first is theirs; another only when that one is close to the wall.
  return far(p.tops[0]) > 42000 ? p.tops[0] : [...p.tops].sort((a, b) => far(b) - far(a))[0];
}
export const dressOf = (id: string, wall: string) => { const p = PEOPLE[id] ?? PEOPLE.curls; return { '--skin': p.skin[0], '--skin2': p.skin[1], '--hair': p.hair, '--brow': p.brow ?? p.hair, '--lip': p.lip ?? '#6e1f1c', '--gem': p.gem ?? '#f0b840', '--trim': p.trim, '--top': top(p, wall) } as CSSProperties; };

const cut = (x: ReactNode) => <g className="ff-cut">{x}</g>;
export const Body = ({ p }: { p: Person }) => <><g transform={`translate(${320 - 320 * (p.wide ?? 1)} 0) scale(${p.wide ?? 1} 1)`}>{cut(<path className="ff-top" d="M86 800C80 650 130 556 262 530h116c132 26 182 120 176 270Z" />)}<path className="ff-top2" d="M320 530h58c132 26 182 120 176 270H320Z" /></g>{cut(<path className="ff-skin2" d="M270 430h100v88c0 62-100 62-100 0Z" />)}{p.neck}</>;
export const Head = ({ p }: { p: Person }) => <>
  {cut(<><circle className="ff-skin2" cx="206" cy="326" r="26" /><circle className="ff-skin2" cx="434" cy="326" r="26" /></>)}
  {cut(<path className="ff-skin" d={p.jaw ?? SOFT} />)}<path className="ff-half" d={p.jaw ? 'M320 148c66 0 112 44 112 120v58c0 82-48 142-112 142Z' : 'M320 148c64 0 112 44 112 122v42c0 88-54 150-112 150Z'} />
  <circle className="ff-cheek" cx="248" cy="366" r="21" /><circle className="ff-cheek" cx="392" cy="366" r="21" />
  {p.face}{cut(p.front)}<path className="ff-nose" d="M320 292l24 58c-6 10-18 12-24 10Z" /></>;
export const Brows = () => <path className="ff-brow" d="M234 268c14-16 38-18 56-8l-3 11c-16-8-34-6-48 7ZM406 268c-14-16-38-18-56-8l3 11c16-8 34-6 48 7Z" />;
export const Eyes = () => <><ellipse className="ff-eye" cx="264" cy="310" rx="13" ry="17" /><ellipse className="ff-eye" cx="376" cy="310" rx="13" ry="17" /><circle fill="#fff" cx="269" cy="303" r="4.5" /><circle fill="#fff" cx="381" cy="303" r="4.5" /></>;
export const Smile = () => <path className="ff-lip" d="M272 388c26 26 70 26 96 0 4 8 0 14-4 18-24 22-64 22-88 0-4-4-8-10-4-18Z" />;
export const Mouth = () => <><path className="ff-lip" d="M262 380q58 16 116 0c4 44-22 76-58 76s-62-32-58-76Z" /><path fill="#fffdf8" d="M270 382q50 12 100 0c0 8-2 14-6 20-28 8-60 8-88 0-4-6-6-12-6-20Z" /><path className="ff-tongue" d="M286 440c10-20 58-20 68 0-20 20-48 20-68 0Z" /></>;
export const Palm = () => <>{cut(<path className="ff-top" d="M560 800l50 200h130L666 800c-32-64-56-118-60-188l-76-8c-10 66-4 136 30 196Z" />)}{cut(<path className="ff-skin" d="M532 612c-10-34-26-52-42-74-12-18 8-34 24-20l20 22-10-78c-2-22 26-26 32-4l14 62 4-74c2-22 32-20 32 0l0 76 16-60c6-20 34-14 30 8l-14 74 12-22c10-18 34-6 28 14-12 40-22 56-62 80Z" />)}<path className="ff-trim" d="M524 604c30 14 58 16 88 8l2 26c-30 10-62 8-94-4Z" /></>;
export const Chin = () => <>{cut(<path className="ff-top" d="M150 800c-10-90 10-180 58-262l74 34c-40 76-46 150-34 228Z" />)}{cut(<path className="ff-skin" d="M214 540c-14-40-6-74 20-92 20-14 52-16 74-6 18 8 14 28-4 30 14 6 14 26-2 30 10 8 6 26-10 28-6 18-14 30-24 38Z" />)}<path className="ff-slit" d="M262 470c14-4 28-4 42 2M262 500c14-2 26-1 40 2M260 528c10-1 20 0 32 2" /><path className="ff-trim" d="M200 528c26 6 54 20 80 38l-10 26c-28-18-58-32-86-40Z" /></>;

/** A partner who sits still: in the settings, before the conversation and beside what they said. */
export function Portrait({ id, wall = '#d98f63', className = '' }: { id: string; wall?: string; className?: string }) {
  const p = PEOPLE[id] ?? PEOPLE.curls;
  return <svg className={'ff-still ' + className} viewBox="70 0 500 640" preserveAspectRatio="xMidYMax slice" style={dressOf(id, wall)} aria-hidden="true">{p.back}<Body p={p} /><Head p={p} /><Brows /><Eyes /><Smile />{p.over}</svg>;
}
