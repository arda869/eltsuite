import { useId, type ReactNode } from 'react';
import { mix, type Art as Pic } from './look';

// Look A: cut-paper scenes, one for each ready-made survey, drawn in 1600 by 1000 with what matters in the left two thirds.
// The sky and the land take the survey's colour; what stands on them keeps the colours of the minigames' box of paper.

export const C = { ink: '#262420', cream: '#fffdf8', card: '#fff6e4', wood: '#5f9c84', deep: '#47806a', pine: '#2f6553', moss: '#a9d3b4', leaf: '#7fb08d', brick: '#a9593a', sand: '#f3dfb8', kraft: '#d9b487', red: '#e4694a', rust: '#c24f33', yellow: '#f4bf4f', gold: '#dda035', teal: '#3f93a0', sea: '#7cc0cc', tide: '#2b7482', peach: '#ef8f6b', slate: '#4d5a66', lilac: '#c9b7e8', purple: '#8b78c6' };
type Pt = [number, number];
/** A smooth line through these points. */
export function curve(p: Pt[]) {
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c; d += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map((v) => v.toFixed(1)).join(' ')}`; }
  return d;
}
/** Places at equal steps along the same smooth line, from its start to its end. */
export function along(p: Pt[], n: number): Pt[] {
  const all: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c, q: Pt = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], r: Pt = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6]; for (let k = 0; k < 24; k++) { const t = k / 24, u = 1 - t; all.push([0, 1].map((x) => u ** 3 * b[x] + 3 * u * u * t * q[x] + 3 * u * t * t * r[x] + t ** 3 * c[x]) as Pt); } }
  all.push(p.at(-1)!);
  const far = [0]; for (let i = 1; i < all.length; i++) far.push(far[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
  return Array.from({ length: n }, (_, k) => { const want = (far.at(-1)! * (k + 1)) / n; return all[Math.max(0, far.findIndex((f) => f >= want - .01))]; });
}
const land = (p: Pt[]) => `${curve(p)}V1100H${p[0][0]}Z`;

/** A sheet to cut from: three soft shadows, for paper that lies close, over or held up. */
export function Paper({ box, className, high, children, fit = 'xMidYMax slice' }: { box: string; className?: string; high?: number; children: (s: (k: 1 | 2 | 3) => string) => ReactNode; fit?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={className} style={high ? { height: high } : undefined} viewBox={box} preserveAspectRatio={fit} aria-hidden="true">
      <defs>{([[1, 2, 2.2, .24], [2, 5, 5, .24], [3, 9, 10, .26]] as const).map(([k, y, b, a]) => <filter key={k} id={`${id}${k}`} x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy={y} stdDeviation={b} floodColor="#2b2118" floodOpacity={a} /></filter>)}</defs>
      {children((k) => `url(#${id}${k})`)}
    </svg>
  );
}
type S = (k: 1 | 2 | 3) => string;
export const Cloud = ({ x, y, s = 1, f, c = C.cream }: { x: number; y: number; s?: number; f: string; c?: string }) => <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M-90 30a34 34 0 0 1 8-66 50 50 0 0 1 92-14 40 40 0 0 1 66 26 28 28 0 0 1 6 54Z" fill={c} filter={f} /></g>;
export const Pine = ({ x, y, s = 1, f, a = C.wood, b = C.deep }: { x: number; y: number; s?: number; f?: string; a?: string; b?: string }) => <g transform={`translate(${x} ${y}) scale(${s})`} filter={f}><rect x="-5" y="-26" width="10" height="30" rx="2" fill={C.brick} />{[[-20, 44], [-58, 36], [-92, 27]].map(([t, w]) => <g key={t}><path d={`M${-w} ${t}L0 ${t - 56}L${w} ${t}Z`} fill={a} /><path d={`M0 ${t}V${t - 56}L${w} ${t}Z`} fill={b} /></g>)}</g>;
export const Tree = ({ x, y, s = 1, f, a = C.wood, b = C.deep }: { x: number; y: number; s?: number; f?: string; a?: string; b?: string }) => <g transform={`translate(${x} ${y}) scale(${s})`} filter={f}><rect x="-6" y="-56" width="12" height="60" rx="3" fill={C.brick} /><circle cy="-92" r="46" fill={a} /><path d="M10-136.900A46 46 0 0 1 10-47.1 62 62 0 0 0 10-136.900Z" fill={b} /></g>;
export const Flag = ({ x, y, s = 1, c, d, f, late }: { x: number; y: number; s?: number; c: string; d: string; f?: string; late?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`} filter={f}><g className={late === undefined ? undefined : 'cut-up'} style={late === undefined ? undefined : { animationDelay: `${late}ms` }}><rect x="-3" y="-74" width="6" height="78" rx="3" fill={C.brick} /><path d="M3-72H56L42-54 56-36H3Z" fill={c} /><path d="M3-72H18V-36H3Z" fill={d} /></g></g>;

/** The sky for each colour, warm where the colour is warm. */
const SKY: Record<string, string> = { '#b4502c': '#fce3ca', '#8c630f': '#fbeac4', '#99503a': '#f8e0d0', '#75529b': '#e8e0ef', '#3f609c': '#d9e5f4', '#1d7478': '#cce6e5' };
export const tones = (tone: string) => { const sky = SKY[tone] ?? mix(tone, '#fffaf2', .84); return { rich: tone, dark: mix(tone, '#1c1410', .28), main: mix(tone, sky, .3), mid: mix(tone, sky, .52), far: mix(tone, sky, .72), haze: mix(tone, sky, .86), sky }; };
export type T = ReturnType<typeof tones>;
type Art = { t: T; s: S; /** How many places there are on the way, and how many are done. */ n: number; done: number; end?: boolean };

export const Rock = ({ t, f }: { t: T; f: string }) => <><path d="M520 340 575 390 612 446 690 532 742 610 830 698 905 806 1010 900 1130 1020H-90L20 902 120 804 190 706 275 620 330 530 400 452 452 396Z" fill={t.main} stroke={t.main} strokeWidth="10" strokeLinejoin="round" filter={f} /><path d="M522 338 578 388 614 444 692 530 745 608 833 696 908 804 1013 898 1130 1020H650L700 900 590 780 640 660 540 540 566 440Z" fill={t.rich} /></>;
export const Snow = ({ f }: { f: string }) => <><path d="M520 333 578 386 616 444 646 478 606 470 580 512 548 470 516 528 484 474 446 512 424 474 384 474 398 450 450 394Z" fill={C.cream} stroke={C.cream} strokeWidth="6" strokeLinejoin="round" filter={f} /><path d="M522 331 581 384 619 442 649 480 606 470 580 512 548 470 534 498 552 420Z" fill="#eedcc4" /></>;
export const TRAIL: Pt[] = [[200, 1000], [420, 930], [700, 890], [806, 826], [640, 776], [400, 742], [318, 690], [430, 636], [612, 606], [640, 560], [530, 528], [470, 500], [500, 470]];
function End({ t, s, n, done, end }: Art) {
  const way = along(TRAIL, n), gone = end ? n : done;
  return <>
    <g className={end ? 'cut-rise' : undefined}><circle cx={end ? 800 : 852} cy={end ? 270 : 372} r="92" fill={C.yellow} filter={s(2)} /></g>
    <Cloud x={196} y={390} s={1.1} f={s(2)} /><Cloud x={1050} y={250} s={.8} f={s(2)} /><Cloud x={1420} y={150} s={1.15} f={s(2)} />
    <path d="M-60 1000V720L70 610 150 664 260 520 420 700 640 780 800 620 905 540 1010 640 1120 560 1290 700 1420 610 1660 760V1000Z" fill={t.far} stroke={t.far} strokeWidth="14" strokeLinejoin="round" filter={s(1)} />
    <path d="M905 540 1010 640 1120 560 1290 700 1420 610 1660 760V1000H980L930 760Z" fill={t.mid} opacity=".45" />
    <Rock t={t} f={s(3)} />
    <path d={curve(TRAIL)} fill="none" stroke={C.sand} strokeWidth="22" strokeLinecap="round" filter={s(1)} /><path d={curve(TRAIL)} fill="none" stroke={t.main} strokeWidth="3.5" strokeDasharray="14 14" />
    <Snow f={s(1)} />
    {way.slice(0, n - 1).map(([x, y], i) => <g key={i}><ellipse cx={x} cy={y} rx="11" ry="7" fill={t.dark} />{i < gone && <Flag x={x} y={y} s={.92} c={i % 2 ? C.teal : C.yellow} d={i % 2 ? C.tide : C.gold} f={s(1)} />}</g>)}
    {end && <Flag x={520} y={344} s={1.9} c={C.teal} d={C.tide} f={s(2)} late={700} />}
    <Pine x={-10} y={905} s={1.3} f={s(1)} /><Pine x={96} y={884} s={1} f={s(1)} /><Pine x={940} y={890} s={1.05} f={s(1)} /><Pine x={1030} y={915} s={1.4} f={s(1)} /><Pine x={1240} y={880} s={1.2} f={s(1)} /><Pine x={1330} y={905} s={1.6} f={s(1)} />
    <path d={land([[-80, 880], [160, 868], [420, 940], [720, 962], [980, 892], [1280, 868], [1700, 900]])} fill={C.wood} filter={s(2)} />
    <path d={land([[-80, 950], [240, 938], [560, 985], [900, 966], [1300, 926], [1700, 960]])} fill={C.deep} filter={s(2)} />
    <Pine x={214} y={968} s={1.15} f={s(1)} /><Pine x={300} y={984} s={.8} f={s(1)} /><Pine x={820} y={984} s={.95} f={s(1)} />
  </>;
}
/** A house for a bird, made on the bench: its foot is at 0, 0 and it is 240 wide. */
export const Birdhouse = ({ x, y, k = 1, s }: { x: number; y: number; k?: number; s: S }) => <g transform={`translate(${x} ${y}) scale(${k})`} filter={s(2)}><rect x="-92" y="-190" width="184" height="190" rx="4" fill={C.sand} /><rect x="14" y="-190" width="78" height="190" rx="4" fill="#e6cc9a" /><path d="M-128-176 0-292 128-176 108-156 0-252-108-156Z" fill={C.red} /><path d="M0-292 128-176 108-156 0-252Z" fill={C.rust} /><path d="M-92-170 0-250 92-170Z" fill={C.sand} /><circle cy="-118" r="36" fill={C.slate} /><rect x="-7" y="-66" width="14" height="30" rx="7" fill={C.brick} /></g>;
/** A balloon with its basket: the basket's floor is at 0, 0. */
export const Balloon = ({ x, y, k = 1, c, d, s }: { x: number; y: number; k?: number; c: string; d: string; s: S }) => <g transform={`translate(${x} ${y}) scale(${k})`}><path d="M-30-66-62-170M30-66 62-170" stroke={C.brick} strokeWidth="5" /><g filter={s(3)}><path d="M0-500C110-500 176-420 176-330 176-240 96-190 50-140H-50C-96-190-176-240-176-330-176-420-110-500 0-500Z" fill={c} /><path d="M0-500C60-500 90-420 90-330 90-240 50-190 26-140H-26C-50-190-90-240-90-330-90-420-60-500 0-500Z" fill={C.cream} /><path d="M0-500C26-500 36-420 36-330 36-240 22-190 12-140H50C96-190 176-240 176-330 176-420 110-500 0-500Z" fill={d} opacity=".28" /></g><path d="M-40-66H40L32 0H-32Z" fill={C.kraft} filter={s(1)} /><path d="M-44-72H44V-56H-44Z" fill={C.brick} /></g>;
const TICK = 'M-34 0-10 24 34-24';
function Needs({ t, s, end }: Art) {
  const board = (y: number, way: 1 | -1, c: string, d: string, pic: ReactNode, turn: number) => <g transform={`translate(500 ${y}) rotate(${turn}) scale(${way} 1)`}><path d="M-70-52H232L296 0 232 52H-70a10 10 0 0 1-10-10V-42a10 10 0 0 1 10-10Z" fill={c} filter={s(3)} /><path d="M-70-52H-28V52H-70a10 10 0 0 1-10-10V-42a10 10 0 0 1 10-10Z" fill={d} /><g transform={`translate(110 0) scale(${way} 1)`}>{pic}</g></g>;
  return <>
    <circle cx="800" cy="300" r="90" fill={C.yellow} filter={s(2)} /><Cloud x={180} y={330} f={s(2)} /><Cloud x={980} y={420} s={.8} f={s(2)} /><Cloud x={1360} y={220} s={1.2} f={s(2)} />
    <path d={land([[-80, 640], [140, 560], [380, 640], [640, 580], [900, 640], [1200, 560], [1700, 660]])} fill={t.far} filter={s(1)} />
    <path d={land([[-80, 720], [220, 690], [520, 740], [820, 670], [1140, 720], [1700, 690]])} fill={t.mid} filter={s(2)} />
    {[[70, 716, .8], [150, 704, 1], [820, 690, .9], [900, 700, 1.150], [1240, 720, 1]].map(([x, y, k]) => <Tree key={x} x={x} y={y} s={k} f={s(1)} />)}
    <path d={land([[-80, 800], [260, 822], [560, 780], [900, 810], [1300, 780], [1700, 810]])} fill={C.wood} filter={s(2)} />
    <path d="M330 1100C360 960 440 900 470 842 440 800 250 800-80 760V716C260 752 470 750 520 800 640 760 860 760 1100 716 1300 690 1500 694 1700 680V724C1500 738 1300 734 1100 762 860 796 640 806 585 852 640 910 760 980 800 1100Z" fill={C.sand} filter={s(1)} />
    <path d="M486 270a14 14 0 0 1 28 0V880H486Z" fill={C.brick} filter={s(2)} /><path d="M501 256a14 14 0 0 1 13 14V880H501Z" fill="#8c452b" />
    {end && <g className="cut-up"><g filter={s(3)}><circle cx="500" cy="212" r="74" fill={C.wood} /></g><path d={TICK} transform="translate(500 212) scale(1.150)" fill="none" stroke={C.cream} strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" /></g>}
    {board(356, 1, C.red, C.rust, <path d="M-58 8 30-6 6-44H24L62-10 88-14c14-2 16 12 2 16L-34 26Z" fill={C.cream} />, -2)}
    {board(482, -1, C.yellow, C.gold, <path d="M-44-26C-22-34-8-30 0-22 8-30 22-34 44-26V24C22 18 8 20 0 28-8 20-22 18-44 24Z" fill={C.cream} />, 2)}
    {board(608, 1, C.teal, C.tide, <path d="M-34-32H34a10 10 0 0 1 10 10V8a10 10 0 0 1-10 10H-6L-26 34V18H-34a10 10 0 0 1-10-10V-22a10 10 0 0 1 10-10Z" fill={C.cream} />, -1)}
    {end && <g transform="translate(330 890)" filter={s(2)}><path d="M-38-128V-150a14 14 0 0 1 14-14H24a14 14 0 0 1 14 14V-128" fill="none" stroke={C.brick} strokeWidth="11" /><rect x="-96" y="-130" width="192" height="130" rx="14" fill={C.peach} /><rect x="-62" y="-130" width="22" height="130" fill={C.brick} /><rect x="40" y="-130" width="22" height="130" fill={C.brick} /></g>}
    <path d={land([[-80, 930], [180, 900], [360, 960], [420, 1010]])} fill={C.deep} filter={s(2)} /><path d={land([[700, 1020], [820, 950], [1100, 900], [1400, 930], [1700, 900]])} fill={C.deep} filter={s(2)} />
  </>;
}
function Lesson({ t, s, end }: Art) {
  const wave = (y: number, a: number, step: number, off: number) => { const p: Pt[] = []; for (let x = -120 + off, k = 0; x < 1760; x += step, k++) p.push([x, y + (k % 2 ? a : -a)]); return land(p); };
  return <>
    <circle cx="520" cy="560" r="250" fill={C.yellow} filter={s(1)} /><circle cx="520" cy="560" r="190" fill="#f8d27a" />
    <Cloud x={150} y={300} s={1.1} f={s(2)} /><Cloud x={940} y={360} s={.95} f={s(2)} /><Cloud x={1340} y={200} s={1.2} f={s(2)} />
    {end && <g fill={C.yellow} opacity=".62"><path d="M800 228-200 40V330Z" /><path d="M800 228 1800 60V360Z" /></g>}
    <g transform={end ? 'translate(-320 0)' : undefined}><path d="M1010 1000V560L1070 520H1180L1260 590 1660 620V1000Z" fill={t.main} filter={s(2)} /><path d="M1086 250H1154L1172 528H1068Z" fill={C.cream} filter={s(1)} /><path d="M1080 330H1160L1164 392H1076ZM1072 454H1168L1172 516H1068Z" fill={C.red} /><rect x="1080" y="204" width="80" height="48" rx="6" fill={C.yellow} filter={s(1)} /><path d="M1072 206 1120 160 1168 206Z" fill={C.rust} /></g>
    <path d={wave(664, 9, 90, 0)} fill={C.sea} filter={s(1)} />
    <path d={wave(738, 12, 110, 30)} fill={C.teal} filter={s(2)} />
    <g transform={end ? 'translate(-170 0)' : undefined}>{end && <Flag x={512} y={336} s={1.3} c={C.teal} d={C.tide} late={500} />}<g filter={s(2)}><rect x="506" y="330" width="12" height="452" rx="4" fill={C.brick} /><path d="M530 350C640 470 700 600 716 724H530Z" fill={C.cream} /><path d="M530 560 684 600C704 650 712 690 716 724H530Z" fill={C.red} /><path d="M494 410C430 510 370 620 342 724H494Z" fill={C.card} /><path d="M300 756H748C730 830 690 866 640 866H410C350 866 318 826 300 756Z" fill={t.dark} /><path d="M300 756H748L742 780H308Z" fill={C.cream} /></g></g>
    <path d={wave(846, 14, 120, 0)} fill={C.tide} filter={s(2)} /><path d={wave(930, 16, 140, 50)} fill="#215f6c" filter={s(2)} />
  </>;
}
function Parents({ t, s, n, done, end }: Art) {
  const lit = (k: number) => (end || k < Math.max(2, Math.round((done / Math.max(1, n)) * 9)) ? C.yellow : '#fbe9c4');
  const house = (x: number, y: number, w: number, h: number, a: string, b: string, roof: string, k: number) => <g filter={s(2)}><rect x={x} y={y - h} width={w} height={h + 60} fill={a} /><rect x={x + w * .56} y={y - h} width={w * .44} height={h + 60} fill={b} /><path d={`M${x - 26} ${y - h + 4}L${x + w / 2} ${y - h - w * .5}L${x + w + 26} ${y - h + 4}Z`} fill={roof} /><rect x={x + w / 2 - 26} y={y - 104} width="52" height="164" rx="26" fill={C.brick} />{[0, 1].map((c) => <rect key={c} x={x + w * (c ? .68 : .14)} y={y - h + 44} width={w * .18} height="66" rx="4" fill={lit(k + c)} />)}{h > 300 && [0, 1].map((c) => <rect key={c} x={x + w * (c ? .68 : .14)} y={y - h + 154} width={w * .18} height="66" rx="4" fill={lit(k + c + 2)} />)}</g>;
  return <>
    <circle cx="190" cy="300" r="80" fill={C.yellow} filter={s(2)} /><Cloud x={820} y={270} s={1.1} f={s(2)} /><Cloud x={1290} y={180} s={1} f={s(2)} /><Cloud x={60} y={440} s={.8} f={s(2)} />
    <path d={land([[-80, 620], [200, 560], [500, 610], [820, 540], [1100, 600], [1700, 560]])} fill={t.far} filter={s(1)} /><path d={land([[-80, 700], [300, 660], [700, 690], [1200, 650], [1700, 700]])} fill={t.mid} filter={s(1)} />
    {house(30, 800, 220, 240, C.moss, '#94c4a2', C.deep, 4)}{house(800, 800, 230, 262, C.sand, '#e6cc9a', C.rust, 6)}{house(1130, 800, 220, 330, C.peach, C.red, C.slate, 8)}{house(1400, 800, 230, 240, C.moss, '#94c4a2', C.deep, 9)}
    <rect x="610" y="270" width="58" height="150" fill={C.rust} filter={s(1)} />{house(330, 810, 390, 380, C.cream, '#f3e6cf', t.rich, 0)}<circle cx="525" cy="356" r="30" fill={C.yellow} />
    {end && <g filter={s(1)}><path d="M-80 400Q130 520 330 432M720 432Q940 540 1190 400T1700 380" fill="none" stroke={C.brick} strokeWidth="5" />{([[-30, 428], [50, 462], [130, 478], [210, 472], [285, 450], [770, 452], [850, 474], [930, 482], [1010, 472], [1090, 446], [1165, 414], [1260, 372], [1350, 352], [1440, 348], [1530, 354]] as const).map(([x, y], i) => <path key={x} d={`M${x - 26} ${y - 4}H${x + 26}L${x} ${y + 48}Z`} fill={[C.red, C.yellow, C.teal, C.cream][i % 4]} />)}</g>}
    <Tree x={290} y={850} s={1.75} f={s(2)} /><Tree x={770} y={846} s={1.3} f={s(2)} a={C.yellow} b={C.gold} /><Tree x={1080} y={850} s={1.6} f={s(2)} />
    <path d={land([[-80, 840], [300, 850], [700, 846], [1200, 850], [1700, 840]])} fill={C.wood} filter={s(2)} /><path d="M486 844H564L700 1100H350Z" fill={C.sand} /><path d={land([[-80, 960], [160, 930], [330, 1000], [400, 1080]])} fill={C.deep} filter={s(2)} /><path d={land([[660, 1080], [760, 990], [1000, 930], [1300, 950], [1700, 920]])} fill={C.deep} filter={s(2)} />
  </>;
}
export const Bird = ({ x, y, k, c, d, belly, s }: { x: number; y: number; k: number; c: string; d: string; belly: string; s: S }) => <g transform={`translate(${x} ${y}) scale(${k} ${Math.abs(k)})`} filter={s(2)}><path d="M-26 100V136M14 100V136" stroke={C.brick} strokeWidth="8" strokeLinecap="round" /><path d="M-92 34-236 118-214 130-196 156-60 92Z" fill={d} /><path d="M84-94C138-90 150-40 128 14 106 74 44 112-20 108-84 104-118 66-116 24-60 16-10-20 14-56 30-82 54-96 84-94Z" fill={c} /><path d="M128 14C106 74 44 112-20 108 10 84 40 60 60 24 76-4 112-14 128 14Z" fill={belly} /><path d="M-140 50C-90 40-40 0 26-6 44 34 14 76-34 82-74 86-116 76-140 50Z" fill={d} /><path d="M136-62 184-46 134-32Z" fill={C.gold} /><circle cx="98" cy="-54" r="9" fill={C.ink} /><circle cx="101" cy="-57" r="3" fill={C.cream} /></g>;
const Leaf = ({ x, y, r, s = 1, c, d }: { x: number; y: number; r: number; s?: number; c: string; d: string }) => <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><path d="M0 0C30-46 96-50 132 0 96 50 30 46 0 0Z" fill={c} /><path d="M0 0C30 46 96 50 132 0Z" fill={d} /></g>;
export const Blossom = ({ x, y, k = 1, f }: { x: number; y: number; k?: number; f?: string }) => <g transform={`translate(${x} ${y}) scale(${k})`} filter={f}>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="0" cy="-17" rx="13" ry="17" fill="#f7c9bd" transform={`rotate(${r})`} />)}<circle r="9" fill={C.yellow} /></g>;
function Observation({ t, s, end }: Art) {
  return <>
    <circle cx="520" cy="500" r="300" fill={C.cream} filter={s(1)} /><circle cx="520" cy="500" r="232" fill={C.yellow} filter={s(1)} />
    <Cloud x={960} y={330} s={1} f={s(2)} /><Cloud x={100} y={330} s={.8} f={s(2)} /><Cloud x={1370} y={210} s={1.2} f={s(2)} />
    <path d={land([[-80, 800], [200, 740], [520, 800], [900, 730], [1300, 790], [1700, 740]])} fill={t.far} filter={s(1)} /><path d={land([[-80, 890], [260, 840], [700, 890], [1160, 830], [1700, 880]])} fill={t.mid} filter={s(2)} />
    <g filter={s(2)}><path d="M-80 700C160 660 420 690 640 664 820 644 960 600 1180 610L1184 630C980 634 850 690 660 712 430 738 160 712-80 760Z" fill={C.brick} /><path d="M760 660C830 700 880 770 960 790L956 804C860 800 800 740 720 690Z" fill={C.brick} /></g>
    <g filter={s(1)}><Leaf x={30} y={690} r={-60} c={C.wood} d={C.deep} /><Leaf x={120} y={716} r={50} s={.9} c={C.leaf} d={C.wood} /><Leaf x={900} y={640} r={-50} s={1.1} c={C.wood} d={C.deep} /><Leaf x={1010} y={614} r={-20} c={C.leaf} d={C.wood} /><Leaf x={1100} y={618} r={30} s={1.1} c={C.wood} d={C.deep} /><Leaf x={948} y={796} r={-14} c={C.leaf} d={C.wood} /><Leaf x={900} y={780} r={70} s={.9} c={C.wood} d={C.deep} /></g>
    <Bird x={330} y={546} k={1.02} c={C.red} d={C.rust} belly={C.card} s={s} /><Bird x={740} y={536} k={-.92} c={t.main} d={t.rich} belly={C.card} s={s} />
    {end && <>{([[-20, 706, 1.3], [90, 676, 1], [196, 690, 1.2], [470, 676, 1.1], [600, 672, 1.3], [860, 650, 1.1], [960, 622, 1.4], [1080, 616, 1.1], [860, 760, 1.2], [930, 782, 1]] as const).map(([x, y, k]) => <Blossom key={x + y} x={x} y={y} k={k} f={s(1)} />)}<Bird x={536} y={606} k={.5} c={C.yellow} d={C.gold} belly={C.card} s={s} /></>}
  </>;
}
function Workshop({ t, s, end }: Art) {
  return <>
    <rect x="-80" y="0" width="1760" height="1000" fill={t.haze} />{Array.from({ length: 26 }, (_, i) => Array.from({ length: 9 }, (_, k) => <circle key={`${i}-${k}`} cx={20 + i * 64} cy={190 + k * 64} r="5" fill={t.mid} />))}
    <g transform="translate(236 230) rotate(-6)" filter={s(3)}><rect x="-16" y="60" width="32" height="330" rx="14" fill={C.yellow} /><rect x="0" y="60" width="16" height="330" rx="8" fill={C.gold} /><path d="M-92 0H56C84 0 100 18 104 44H70L56 66H-92a12 12 0 0 1-12-12V12A12 12 0 0 1-92 0Z" fill={C.slate} /></g>
    <g transform="translate(520 236)" filter={s(3)}><path d="M-22 196-64 10C-68-14-40-14-34 4L14 180Z" fill="#e9edf0" /><path d="M22 196 64 10C68-14 40-14 34 4L-14 180Z" fill="#cfd8dd" /><circle cy="188" r="11" fill={C.slate} /><path d="M-16 200C-50 210-92 250-84 306-78 352-26 356-8 312 4 280 2 240 6 208ZM-34 240C-16 250-18 316-42 318-66 316-62 262-34 240Z" fill={C.red} fillRule="evenodd" /><path d="M16 200C50 210 92 250 84 306 78 352 26 356 8 312-4 280-2 240-6 208ZM34 240C16 250 18 316 42 318 66 316 62 262 34 240Z" fill={C.rust} fillRule="evenodd" /></g>
    <g transform="translate(800 226) rotate(5)" filter={s(3)}><rect x="-20" y="160" width="40" height="230" rx="16" fill={C.teal} /><rect x="0" y="160" width="20" height="230" rx="10" fill={C.tide} /><rect x="-46" y="104" width="92" height="66" rx="6" fill="#cfd8dd" /><path d="M-46 108C-44 50-30 20 0-14 30 20 44 50 46 108Z" fill={C.card} /><path d="M-32 46C-22 20-12 0 0-14 12 0 22 20 32 46Z" fill={C.red} /></g>
    <rect x="-80" y="760" width="1760" height="60" fill={C.kraft} filter={s(3)} /><rect x="-80" y="816" width="1760" height="260" fill={t.rich} />{[0, 1, 2, 3].map((k) => <g key={k}><rect x={60 + k * 400} y="852" width="340" height="120" rx="10" fill={t.main} /><rect x={190 + k * 400} y="900" width="80" height="20" rx="10" fill={C.yellow} /></g>)}
    <g filter={s(2)}><path d="M60 700 420 700 420 764H60Z" fill={C.moss} /><path d="M88 640H396V702H88Z" fill={C.peach} /><rect x="110" y="654" width="60" height="34" rx="4" fill={C.cream} /><rect x="86" y="716" width="60" height="32" rx="4" fill={C.cream} /></g>
    {end ? <><Birdhouse x={690} y={764} k={1.12} s={s} /><Bird x={700} y={400} k={.46} c={t.main} d={t.rich} belly={C.card} s={s} /></> : <>
    <g filter={s(2)}><path d="M640 610H760L748 764H652Z" fill={C.cream} /><path d="M700 610H760L748 764H700Z" fill="#efe3cd" /></g><g filter={s(1)}><rect x="656" y="500" width="16" height="116" fill={C.yellow} /><path d="M656 500 664 474 672 500Z" fill={C.ink} /><rect x="690" y="470" width="16" height="146" fill={C.red} transform="rotate(4 698 600)" /><rect x="722" y="510" width="16" height="106" fill={C.teal} transform="rotate(10 730 600)" /></g>
    <path d="M640 610H760L757 650H643Z" fill={C.cream} />
    <path d="M860 764A70 70 0 0 1 1000 764Z" fill={C.yellow} filter={s(2)} /><path d="M930 694A70 70 0 0 1 1000 764H930Z" fill={C.gold} />
    </>}
  </>;
}
function Plain({ t, s, end }: Art) {
  return <>
    <circle cx={end ? 820 : 700} cy={end ? 260 : 380} r="110" fill={C.yellow} filter={s(2)} /><Cloud x={240} y={340} s={1.2} f={s(2)} /><Cloud x={980} y={300} s={.9} f={s(2)} /><Cloud x={1370} y={200} s={1.2} f={s(2)} />
    <path d={land([[-80, 640], [200, 540], [520, 650], [860, 560], [1200, 640], [1700, 560]])} fill={t.far} filter={s(1)} /><path d={land([[-80, 720], [320, 690], [640, 740], [1000, 660], [1300, 720], [1700, 680]])} fill={t.main} filter={s(2)} />
    {[[150, 740, 1.4], [260, 760, 1], [860, 730, 1.5], [980, 740, 1.1]].map(([x, y, k]) => <Tree key={x} x={x} y={y} s={k} f={s(1)} />)}
    <path d={land([[-80, 810], [300, 770], [700, 830], [1100, 780], [1700, 820]])} fill={C.wood} filter={s(2)} /><path d={land([[-80, 920], [400, 900], [800, 950], [1200, 890], [1700, 930]])} fill={C.deep} filter={s(2)} />
    {end && <g className="cut-rise"><Balloon x={500} y={760} k={1.12} c={C.red} d={C.rust} s={s} /></g>}
  </>;
}
const SCENES: Record<Pic, (a: Art) => ReactNode> = { mountain: End, signpost: Needs, boat: Lesson, houses: Parents, birds: Observation, tools: Workshop, hills: Plain };

export function Scene({ motif, tone, box, fit, n = 8, done = 0, end, className, high }: { /** How tall, when its style sheet doesn't say. */ high?: number; motif: Pic; tone: string; box: string; fit?: string; n?: number; done?: number; end?: boolean; className?: string }) {
  const t = tones(tone), Draw = SCENES[motif];
  return <Paper box={box} fit={fit} className={className} high={high}>{(s) => <><rect x="-400" y="-400" width="2400" height="1800" fill={t.sky} /><Draw t={t} s={s} n={n} done={done} end={end} /></>}</Paper>;
}
