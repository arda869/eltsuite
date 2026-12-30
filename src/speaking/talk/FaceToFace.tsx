import { memo, useRef } from 'react';
import type { SceneProps } from './TalkStage';
import { petals } from './TalkStage';
import { still, toward, useFrame } from './voice';

// A: the partner is a paper person across the table. The mouth is the voice; the eyes, the brows, the head and the hand say
// whether the partner talks, listens or thinks. The sun in the window goes down as the time goes.

const Art = memo(function Art() {
  return <>
    <div className="ff-room"><svg className="ff-window" viewBox="0 0 640 800" aria-hidden="true">
      <defs><clipPath id="ff-pane"><path d="M40 800V320a280 280 0 0 1 560 0V800Z" /></clipPath></defs>
      <path className="ff-frame" d="M8 800V320a312 312 0 0 1 624 0V800Z" />
      <g clipPath="url(#ff-pane)"><rect className="ff-air" width="640" height="800" />
        <g className="ff-sunpath"><circle className="ff-sun" r="50" /></g>
        <g className="ff-cloud"><path d="M452 218a27 27 0 0 1 3-54 40 40 0 0 1 76-8 32 32 0 0 1 24 62Z" /></g><g className="ff-cloud"><path d="M66 360a22 22 0 0 1 3-44 34 34 0 0 1 64-7 27 27 0 0 1 20 51Z" /></g>
        <path className="ff-h1" d="M0 520C90 420 190 400 290 470S500 420 640 380V800H0Z" /><path className="ff-h2" d="M0 610C120 520 240 560 340 600S540 520 640 500V800H0Z" />
        <g className="ff-tree"><path d="M96 610V500h12v110Z" /><path className="ff-leafy" d="M102 380c46 40 62 96 40 134-20 30-62 30-80 0-22-38-6-94 40-134Z" /><path className="ff-leafy2" d="M102 380c46 40 62 96 40 134-10 15-26 22-40 22Z" /></g>
      </g></svg>
      <svg className="ff-plant" viewBox="0 0 320 620" aria-hidden="true"><g>
        <path className="ff-l1" d="M168 470C150 330 60 300 18 180c96 20 160 110 164 210Z" /><path className="ff-l2" d="M172 470C190 300 280 250 306 110c-104 40-158 170-150 280Z" /><path className="ff-l3" d="M160 480C172 330 130 190 170 40c62 120 60 310 20 440Z" /><path className="ff-l1" d="M176 480c10-90 70-130 124-136-12 74-60 124-112 140Z" /><path className="ff-l2" d="M160 480c-14-60-70-104-130-100 16 56 66 96 118 108Z" />
        <path className="ff-pot" d="M82 470h180l-22 150H104Z" /><path className="ff-pot2" d="M172 470h90l-22 150h-68Z" /></g></svg>
    </div>
  </>;
});
const S = ({ c, children }: { c: string; children: React.ReactNode }) => <svg className={c} viewBox="0 0 640 760" aria-hidden="true">{children}</svg>;
const HAIR = petals(15, 168, 142);
const Body = memo(function Body() {
  return <S c="ff-svg"><g className="ff-cut"><path className="ff-top" d="M86 800C80 650 130 556 262 530h116c132 26 182 120 176 270Z" /></g><path className="ff-top2" d="M320 530h58c132 26 182 120 176 270H320Z" />
    <g className="ff-cut"><path className="ff-skin2" d="M270 430h100v88c0 62-100 62-100 0Z" /></g><path className="ff-collar" d="M242 526c22 74 134 74 156 0l24 10c-22 112-182 112-204 0Z" /></S>;
});
const Hair = memo(function Hair() { return <S c="ff-svg"><g className="ff-cut"><path className="ff-hair" transform="translate(320 258) scale(1.12 1.1)" d={HAIR} /></g><g className="ff-cut"><circle className="ff-hair" cx="320" cy="82" r="62" /></g><path className="ff-tie" d="M276 118c26 16 62 16 88 0l6 18c-30 18-70 18-100 0Z" /></S>; });
const Head = memo(function Head() {
  return <S c="ff-svg">
    <g className="ff-cut"><circle className="ff-skin2" cx="206" cy="326" r="26" /><circle className="ff-skin2" cx="434" cy="326" r="26" /></g>
    <g className="ff-cut"><path className="ff-skin" d="M208 270c0-78 48-122 112-122s112 44 112 122v42c0 88-54 150-112 150s-112-62-112-150Z" /></g>
    <path className="ff-half" d="M320 148c64 0 112 44 112 122v42c0 88-54 150-112 150Z" />
    <g className="ff-cut"><path className="ff-hair" d="M200 292c-6-104 50-160 120-160s126 56 120 160c-18-30-26-58-30-88-40 14-88 12-126-12-22 30-46 60-84 100Z" /></g>
    <path className="ff-nose" d="M320 292l24 58c-6 10-18 12-24 10Z" />
    <circle className="ff-cheek" cx="248" cy="366" r="21" /><circle className="ff-cheek" cx="392" cy="366" r="21" />
    <g className="ff-cut"><path className="ff-ring" d="M196 356l18 22-18 22-18-22Z" /><path className="ff-ring" d="M444 356l18 22-18 22-18-22Z" /></g></S>;
});
const Palm = memo(function Palm() {
  return <S c="ff-svg"><g className="ff-cut"><path className="ff-top" d="M560 800c-34-60-40-130-30-196l76 8c4 70 28 124 60 188Z" /></g>
    <g className="ff-cut"><path className="ff-skin" d="M532 612c-10-34-26-52-42-74-12-18 8-34 24-20l20 22-10-78c-2-22 26-26 32-4l14 62 4-74c2-22 32-20 32 0l0 76 16-60c6-20 34-14 30 8l-14 74 12-22c10-18 34-6 28 14-12 40-22 56-62 80Z" /></g><path className="ff-cuff" d="M524 604c30 14 58 16 88 8l2 26c-30 10-62 8-94-4Z" /></S>;
});
const Chin = memo(function Chin() {
  return <S c="ff-svg"><g className="ff-cut"><path className="ff-top" d="M150 800c-10-90 10-180 58-262l74 34c-40 76-46 150-34 228Z" /></g>
    <g className="ff-cut"><path className="ff-skin" d="M214 540c-14-40-6-74 20-92 20-14 52-16 74-6 18 8 14 28-4 30 14 6 14 26-2 30 10 8 6 26-10 28-6 18-14 30-24 38Z" /></g><path className="ff-slit" d="M262 470c14-4 28-4 42 2M262 500c14-2 26-1 40 2M260 528c10-1 20 0 32 2" /><path className="ff-cuff" d="M200 528c26 6 54 20 80 38l-10 26c-28-18-58-32-86-40Z" /></S>;
});

export function FaceToFace({ phase, voices, gone }: SceneProps) {
  const root = useRef<HTMLDivElement>(null), s = useRef({ open: 0, wide: 0, lean: 0, tilt: 0, gx: 0, gy: 0, brow: 0, palm: 1, chin: 1, sun: -1, blink: 0, next: 2, nod: 0, t: 0 });
  useFrame((ms, dt) => {
    const r = root.current; if (!r) return; const a = s.current, q = still(), t = ms / 1000, talk = phase === 'speaking' || phase === 'closing', hear = phase === 'hearing', think = phase === 'thinking' || phase === 'connecting';
    const set = (n: string, v: string) => { const e = r.querySelector<HTMLElement>('.' + n); if (e) e.style.transform = v; };
    const v = voices.theirs, m = voices.mine.level, loud = talk ? (v.real ? v.level : 0.35 + 0.3 * Math.sin(t * 11) * Math.sin(t * 3.1)) : 0, high = v.real ? v.bands[5] : 0.3, slow = q ? 0 : 1;
    a.open = toward(a.open, loud, dt, 0.13); a.wide = toward(a.wide, high, dt, 0.2); a.lean = toward(a.lean, hear ? 1 : talk ? 0.35 : 0.6, dt, 0.7);
    a.tilt = toward(a.tilt, (hear ? 5 : think ? -4 : talk ? -1.5 + Math.sin(t * 1.3) * 1.6 * slow : 3), dt, 0.8); a.nod = toward(a.nod, hear && !q ? Math.max(0, Math.sin(t * 2.2)) * (0.4 + m) : 0, dt, 0.4);
    a.gx = toward(a.gx, think ? 9 : talk ? Math.sin(t * 0.7) * 3 * slow : 0, dt, 0.35); a.gy = toward(a.gy, think ? -10 : hear ? 3 : 0, dt, 0.35); a.brow = toward(a.brow, hear ? 1 : think ? 0.8 : phase === 'yours' ? 1 : a.open * 0.9, dt, 0.3);
    a.palm = toward(a.palm, talk ? 0 : 1, dt, 0.6); a.chin = toward(a.chin, hear || phase === 'yours' ? 0 : 1, dt, 0.65);
    if ((a.next -= dt) < 0) { a.blink = 1; a.next = 2.2 + Math.random() * 3; } a.blink = Math.max(0, a.blink - dt * 6); const lid = q ? 1 : 1 - Math.sin(Math.min(1, a.blink) * Math.PI) * 0.9;
    const air = Math.sin(t * 1.5) * slow, head = `translate(${(a.tilt * 0.35).toFixed(2)}%, ${(a.lean * 1.4 + a.nod * 1.1 - air * 0.25 - a.open * 0.6).toFixed(2)}%) rotate(${a.tilt.toFixed(2)}deg) scale(${(1 + a.lean * 0.025).toFixed(3)})`;
    set('ff-hairs', head); set('ff-head', head); set('ff-body', `translateY(${(0.5 - air * 0.35).toFixed(2)}%) scaleY(${(1 + air * 0.006).toFixed(4)})`);
    set('ff-eyes', `translate(${(a.gx * 0.16).toFixed(2)}%, ${(a.gy * 0.12).toFixed(2)}%) scaleY(${lid.toFixed(2)})`); set('ff-brows', `translateY(${(-a.brow * 1.7).toFixed(2)}%)`);
    const o = Math.max(0, a.open - 0.05); set('ff-mouth', `scale(${(0.74 + a.wide * 0.32).toFixed(3)}, ${(0.3 + o * 0.8).toFixed(3)})`); const mo = r.querySelector<HTMLElement>('.ff-mouth'), sm = r.querySelector<HTMLElement>('.ff-smile'); if (mo && sm) { const show = Math.min(1, o * 14); mo.style.opacity = String(show); sm.style.opacity = String(1 - show); }
    set('ff-palm', `translate(${(a.palm * 8 - 8).toFixed(2)}%, ${(5 + a.palm * 52 - a.open * 3.5).toFixed(2)}%) rotate(${(16 + a.palm * 14 + a.open * 5 + Math.sin(t * 1.7) * 2 * slow).toFixed(2)}deg)`); set('ff-chin', `translate(${(-a.chin * 6).toFixed(2)}%, ${(a.chin * 52 + a.nod).toFixed(2)}%) rotate(${(-a.chin * 10).toFixed(2)}deg)`);
    const g = gone(); a.sun = a.sun < 0 ? g : toward(a.sun, g, dt, 1); const sun = r.querySelector<SVGGElement>('.ff-sunpath'); if (sun) sun.style.transform = `translate(${(150 + a.sun * 400).toFixed(1)}px, ${(150 + 330 * a.sun ** 2).toFixed(1)}px)`;
  });
  return <div className="ff" ref={root} aria-hidden="true"><Art />
    <div className="ff-who"><div className="ff-part ff-hairs"><Hair /></div><div className="ff-part ff-body"><Body /></div>
      <div className="ff-part ff-head"><Head />
        <div className="ff-part ff-brows"><S c="ff-svg"><path className="ff-hair" d="M234 268c14-16 38-18 56-8l-3 11c-16-8-34-6-48 7ZM406 268c-14-16-38-18-56-8l3 11c16-8 34-6 48 7Z" /></S></div>
        <div className="ff-part ff-eyes"><S c="ff-svg"><ellipse className="ff-eye" cx="264" cy="310" rx="13" ry="17" /><ellipse className="ff-eye" cx="376" cy="310" rx="13" ry="17" /><circle fill="#fff" cx="269" cy="303" r="4.500" /><circle fill="#fff" cx="381" cy="303" r="4.500" /></S></div>
        <div className="ff-part ff-smile"><S c="ff-svg"><path className="ff-lip" d="M272 388c26 26 70 26 96 0 4 8 0 14-4 18-24 22-64 22-88 0-4-4-8-10-4-18Z" /></S></div>
        <div className="ff-part ff-mouth"><S c="ff-svg"><path className="ff-lip" d="M262 380q58 16 116 0c4 44-22 76-58 76s-62-32-58-76Z" /><path fill="#fffdf8" d="M270 382q50 12 100 0c0 8-2 14-6 20-28 8-60 8-88 0-4-6-6-12-6-20Z" /><path className="ff-tongue" d="M286 440c10-20 58-20 68 0-20 20-48 20-68 0Z" /></S></div>
      </div>
      <div className="ff-part ff-chin"><Chin /></div><div className="ff-part ff-palm"><Palm /></div></div>
    <div className="ff-table"><svg className="ff-cup" viewBox="0 0 220 150"><g className="ff-cut"><ellipse className="ff-plate" cx="100" cy="128" rx="96" ry="18" /></g><g className="ff-cut"><path className="ff-mug2" d="M150 46c50-14 62 52 4 62l-4-16c30-6 28-36 0-30Z" /><path className="ff-mug" d="M40 34h122c0 56-14 92-38 94H78C54 126 40 90 40 34Z" /></g><path className="ff-mug2" d="M101 34h61c0 56-14 92-38 94h-23Z" /><ellipse className="ff-tea" cx="101" cy="35" rx="60" ry="9" /></svg></div>
  </div>;
}
