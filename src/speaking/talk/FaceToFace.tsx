import { memo, useEffect, useRef } from 'react';
import { Body, Brows, Chin, dressOf, Eyes, Head, Mouth, Palm, PEOPLE, Smile } from './people';
import type { Phase } from './useTalk';
import { still, toward as glide, useFrame, type Meter } from './voice';

// The partner across the table. The mouth is the sound of the voice; the eyes, the brows, the head and the hands say whether
// the partner talks, listens or thinks. The sun in the window goes down with the time, and the light becomes evening.
// Each part that moves is a layer of its own, so a frame only puts layers in their places.

const S = ({ children, c = 'ff-svg' }: { children: React.ReactNode; c?: string }) => <svg className={c} viewBox="0 0 640 760" aria-hidden="true">{children}</svg>;
const PANE = 'M40 800V320a280 280 0 0 1 560 0V800Z';
const Room = memo(function Room() {
  const pane = (more: React.ReactNode, c: string) => <svg className={'ff-window ' + c} viewBox="0 0 640 800" aria-hidden="true">{more}</svg>;
  return <div className="ff-room">
    {pane(<><path className="ff-frame" d="M8 800V320a312 312 0 0 1 624 0V800Z" /><path className="ff-air" d={PANE} /></>, '')}
    {pane(<><defs><linearGradient id="ff-dusk" x2="0" y2="1"><stop className="ff-dusk1" /><stop className="ff-dusk2" offset=".75" /></linearGradient></defs><path fill="url(#ff-dusk)" d={PANE} /></>, 'ff-eve')}
    <div className="ff-sunpath"><svg viewBox="-52 -52 104 104" aria-hidden="true"><circle className="ff-sun" r="50" /></svg></div>
    {pane(<><defs><clipPath id="ff-pane"><path d={PANE} /></clipPath></defs><g clipPath="url(#ff-pane)">
      <g className="ff-cloud"><path d="M452 218a27 27 0 0 1 3-54 40 40 0 0 1 76-8 32 32 0 0 1 24 62Z" /><path d="M66 360a22 22 0 0 1 3-44 34 34 0 0 1 64-7 27 27 0 0 1 20 51Z" /></g>
      <path className="ff-h1" d="M0 520C90 420 190 400 290 470S500 420 640 380V800H0Z" /><path className="ff-h2" d="M0 610C120 520 240 560 340 600S540 520 640 500V800H0Z" />
      <g className="ff-tree"><path d="M96 610V500h12v110Z" /><path className="ff-leafy" d="M102 380c46 40 62 96 40 134-20 30-62 30-80 0-22-38-6-94 40-134Z" /><path className="ff-leafy2" d="M102 380c46 40 62 96 40 134-10 15-26 22-40 22Z" /></g></g></>, '')}
    <svg className="ff-plant" viewBox="0 0 320 620" aria-hidden="true"><path className="ff-l1" d="M168 470C150 330 60 300 18 180c96 20 160 110 164 210Z" /><path className="ff-l2" d="M172 470C190 300 280 250 306 110c-104 40-158 170-150 280Z" /><path className="ff-l3" d="M160 480C172 330 130 190 170 40c62 120 60 310 20 440Z" /><path className="ff-l1" d="M176 480c10-90 70-130 124-136-12 74-60 124-112 140Z" /><path className="ff-l2" d="M160 480c-14-60-70-104-130-100 16 56 66 96 118 108Z" /><path className="ff-pot" d="M82 470h180l-22 150H104Z" /><path className="ff-pot2" d="M172 470h90l-22 150h-68Z" /></svg>
  </div>;
});
const Who = memo(function Who({ who, wall }: { who: string; wall: string }) {
  const p = PEOPLE[who] ?? PEOPLE.curls;
  return <div className="ff-who" style={dressOf(who, wall)}>
    {p.back && <div className="ff-part ff-hairs" data-m="hairs"><S>{p.back}</S></div>}
    <div className="ff-part ff-body" data-m="body"><S><Body p={p} /></S></div>
    <div className="ff-part ff-head" data-m="head"><S><Head p={p} /></S>
      <div className="ff-part" data-m="brows"><S><Brows /></S></div><div className="ff-part ff-eyes" data-m="eyes"><S><Eyes /></S></div>
      <div className="ff-part" data-m="smile"><S><Smile /></S></div><div className="ff-part ff-mouth" data-m="mouth"><S><Mouth /></S></div>{p.over && <S c="ff-svg ff-over">{p.over}</S>}</div>
    <div className="ff-part ff-chin" data-m="chin"><S><Chin /></S></div><div className="ff-part ff-palm" data-m="palm"><S><Palm /></S></div>
  </div>;
});

export function FaceToFace({ phase, theirs, mine, gone, who, wall, muted }: { phase: Phase | 'before' | 'after'; theirs: Meter; mine: Meter; /** How much of the time has gone, 0 to 1. */ gone: () => number; who: string; wall: string; muted: boolean }) {
  const root = useRef<HTMLDivElement>(null), parts = useRef<Record<string, HTMLElement>>({}), was = useRef<Record<string, string>>({});
  const s = useRef({ open: 0, wide: 0, mean: 0, lean: 0, tilt: 0, gx: 0, gy: 0, brow: 0, palm: 1, chin: 1, sun: -1, blink: 0, next: 2, nod: 0, tick: 0 });
  useEffect(() => { parts.current = Object.fromEntries([...root.current!.querySelectorAll<HTMLElement>('[data-m], .ff-sunpath, .ff-eve, .ff-late')].map((e) => [e.dataset.m ?? e.classList[e.classList.length - 1], e])); was.current = {}; }, [who]);
  useFrame((ms, dt) => {
    const a = s.current, q = still(), toward = q ? (_: number, to: number) => to : glide, t = ms / 1000, live = q ? 0 : 1, talk = phase === 'speaking' || phase === 'closing', hear = phase === 'hearing', mineNow = hear || phase === 'yours', think = phase === 'thinking' || phase === 'connecting' || phase === 'lost', bye = phase === 'closing' || phase === 'after';
    const set = (n: string, v: string) => { const e = parts.current[n]; if (e && was.current[n] !== v) { was.current[n] = v; e.style.transform = v; } }, fade = (n: string, v: number) => { const e = parts.current[n], x = v.toFixed(2); if (e && was.current[n + 'o'] !== x) { was.current[n + 'o'] = x; e.style.opacity = x; } };
    const loud = talk ? (theirs.real ? theirs.level : 0.35 + 0.3 * Math.sin(t * 11) * Math.sin(t * 3.1)) : 0;
    a.open = toward(a.open, loud, dt, talk ? 0.13 : 0.08); a.wide = toward(a.wide, theirs.real ? theirs.bands[5] : 0.3, dt, 0.2); a.mean = toward(a.mean, loud, dt, 2.4);
    // The words that are said louder than the ones around them lift the brows and bring the head forward, as in talk.
    const stress = q ? 0 : Math.max(0, a.open - a.mean);
    a.lean = toward(a.lean, hear ? 1 : talk ? 0.35 + stress * 0.6 : 0.6, dt, talk ? 0.35 : 0.7); a.tilt = toward(a.tilt, hear ? 5 : think ? -4 : talk ? -1.5 + Math.sin(t * 1.3) * 1.6 * live : 3, dt, 0.8);
    a.nod = toward(a.nod, hear && !muted ? Math.max(0, Math.sin(t * 2.2)) * mine.level * live : 0, dt, 0.4);
    a.gx = toward(a.gx, think ? 9 : talk ? Math.sin(t * 0.7) * 3 * live : 0, dt, 0.35); a.gy = toward(a.gy, think ? -10 : hear ? 3 : 0, dt, 0.35); a.brow = toward(a.brow, hear ? 0.8 : think ? 0.8 : phase === 'yours' ? 1 : talk ? Math.min(1.5, stress * 4) : 0.3, dt, 0.25);
    a.palm = toward(a.palm, talk && phase !== 'closing' ? 0 : bye ? -0.08 : 1, dt, 0.6); a.chin = toward(a.chin, mineNow ? 0 : 1, dt, 0.65);
    if ((a.next -= dt) < 0) { a.blink = 1; a.next = 2.2 + Math.random() * 3; } a.blink = Math.max(0, a.blink - dt * 6);
    const lid = q ? 1 : 1 - Math.sin(Math.min(1, a.blink) * Math.PI) * 0.9, air = Math.sin(t * 1.5) * live, head = `translate(${(a.tilt * 0.35).toFixed(2)}%, ${(a.lean * 1.4 + a.nod * 1.6 - air * 0.25 - a.open * 0.6 * live).toFixed(2)}%) rotate(${a.tilt.toFixed(2)}deg) scale(${(1 + a.lean * 0.025).toFixed(3)})`;
    set('hairs', head); set('head', head); set('body', `translateY(${(0.5 - air * 0.35).toFixed(2)}%) scaleY(${(1 + air * 0.006).toFixed(4)})`);
    set('eyes', `translate(${(a.gx * 0.16).toFixed(2)}%, ${(a.gy * 0.12).toFixed(2)}%) scaleY(${lid.toFixed(2)})`); set('brows', `translateY(${(-a.brow * 1.7).toFixed(2)}%)`);
    const o = Math.max(0, a.open - 0.05), show = Math.min(1, o * 14); set('mouth', `scale(${(0.74 + a.wide * 0.32).toFixed(2)}, ${(0.3 + o * 0.8).toFixed(2)})`); fade('mouth', show); fade('smile', 1 - show);
    const wave = bye ? Math.sin(t * 6.5) * 9 * live * (phase === 'after' ? 0.6 : 1) : Math.sin(t * 1.7) * 2 * live;
    set('palm', `translate(${(a.palm * 8 - 8).toFixed(2)}%, ${((bye ? -3 : 5) + a.palm * 52 - a.open * 3.5 * live).toFixed(2)}%) rotate(${((bye ? 6 : 16) + a.palm * 14 + a.open * 5 * live + wave).toFixed(2)}deg)`); set('chin', `translate(${(-a.chin * 6).toFixed(2)}%, ${(a.chin * 52 + a.nod).toFixed(2)}%) rotate(${(-a.chin * 10).toFixed(2)}deg)`);
    // The sky changes slowly: four times a second is enough.
    if (a.sun >= 0 && ++a.tick % 15) return;
    const g = phase === 'after' ? Math.max(0.9, gone()) : phase === 'before' ? 0.12 : gone(), e = Math.max(0, Math.min(1, (g - 0.5) / 0.45)); a.sun = g;
    set('ff-sunpath', `translate(${(92 + g * 308).toFixed(0)}%, ${(66 + 482 * g ** 2).toFixed(0)}%)`); fade('ff-eve', e); fade('ff-late', e * 0.26);
  });
  return <div className="ff" ref={root} aria-hidden="true"><div className="ff-set"><Room /><div className="ff-late" /><Who who={who} wall={wall} /></div>
    <div className="ff-table"><svg className="ff-cup" viewBox="0 0 220 150"><g className="ff-cut"><ellipse className="ff-plate" cx="100" cy="128" rx="96" ry="18" /></g><g className="ff-cut"><path className="ff-mug2" d="M150 46c50-14 62 52 4 62l-4-16c30-6 28-36 0-30Z" /><path className="ff-mug" d="M40 34h122c0 56-14 92-38 94H78C54 126 40 90 40 34Z" /></g><path className="ff-mug2" d="M101 34h61c0 56-14 92-38 94h-23Z" /><ellipse className="ff-tea" cx="101" cy="35" rx="60" ry="9" /></svg></div>
  </div>;
}
