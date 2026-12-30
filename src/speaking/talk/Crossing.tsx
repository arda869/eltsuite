import { memo, useRef } from 'react';
import type { SceneProps } from './TalkStage';
import { still, toward, useFrame } from './voice';

// B: the partner is a paper sun, and every ray is a part of the voice. The learner's voice is the sea: it comes up when it
// is their turn. A boat goes across as the time goes, and lands when the talk is over.

const RAYS = 14;
/** A row of paper waves, each with its crest, that repeats every `w`. */
const crest = (w: number, h: number, n: number) => { let d = `M0 ${h}`; for (let i = 0; i < n; i++) { const x = i * w; d += `C${x + w * 0.22} ${h} ${x + w * 0.42} ${h * 0.72} ${x + w * 0.56} 8C${x + w * 0.62} ${h * 0.5} ${x + w * 0.8} ${h * 0.98} ${x + w} ${h}`; } return d + `V${h + 60}H0Z`; };
const swell = (w: number, h: number, n: number) => { let d = `M0 ${h / 2}`; for (let i = 0; i < n; i++) { const x = i * w; d += `C${x + w * 0.18} ${h * 0.1} ${x + w * 0.32} ${h * 0.1} ${x + w / 2} ${h / 2}S${x + w * 0.82} ${h * 0.9} ${x + w} ${h / 2}`; } return d + `V${h + 60}H0Z`; };
const ROWS = [{ w: 520, h: 40, y: -34, p: swell }, { w: 360, h: 50, y: -8, p: crest }, { w: 460, h: 44, y: 34, p: swell }, { w: 420, h: 62, y: 78, p: crest }] as const;
const Row = memo(function Row({ i }: { i: number }) {
  const { w, h, p } = ROWS[i], n = Math.ceil(3400 / w) + 1;
  return <><svg className="cx-edge" width={w * n} height={h + 60} viewBox={`0 0 ${w * n} ${h + 60}`}><path className="cx-shade" transform="translate(0 -7)" d={p(w, h, n)} /><path className="cx-fill" d={p(w, h, n)} />{i !== 1 && Array.from({ length: n }, (_, k) => <path key={k} className="cx-cut" d={`M${k * w + w * 0.3} ${h + 26}q24 -11 48 0`} />)}</svg><b /></>;
});
const Ray = memo(function Ray({ big, i }: { big: boolean; i: number }) { return <svg viewBox="0 0 80 200"><path className="cx-rs" d="M12 200C8 120 24 60 44 6C66 60 78 120 74 200Z" /><path className={big ? 'cx-r1' : i % 2 ? 'cx-r3' : 'cx-r2'} d="M8 200C6 120 20 56 40 0C60 56 74 120 72 200Z" /><path className="cx-rf" d="M40 0C60 56 74 120 72 200H40Z" /></svg>; });
const Boat = memo(function Boat() {
  return <svg viewBox="0 0 200 150"><g className="ff-cut"><path fill="#fffdf8" d="M100 14 148 88H52Z" /><path fill="#e9e1d3" d="M100 14 148 88H100Z" /><path fill="#fffdf8" d="M8 74 60 84h80l52-10-40 62H48Z" /><path fill="#f3ecdf" d="M100 84h40l52-10-40 62h-52Z" /><path fill="#ddd3c2" d="M60 84 100 66l40 18-40 12Z" /></g><path className="cx-stripe" d="M37 119h126l-6 9H43Z" /></svg>;
});
const Shore = memo(function Shore() {
  return <svg viewBox="0 0 300 260"><g className="ff-cut"><path className="ff-h1" d="M20 260C40 170 110 150 170 160s110 20 130 100Z" /></g><g className="ff-cut"><path fill="#fffdf8" d="M150 54h44l12 128h-68Z" /><path fill="#d9543f" d="M147 86h50l3 30h-56ZM141 146h62l3 32h-68Z" /><path fill="#24505a" d="M144 40h56v16h-56Z" /><path fill="#f0b840" d="M152 18h40v24h-40Z" /><path fill="#24505a" d="M146 20 172 0l26 20Z" /></g><path fill="rgba(30,20,10,.1)" d="M172 0l26 20h-6v20h8v16h-6l12 126h-34Z" /><g className="ff-cut"><path className="ff-h2" d="M0 260c30-60 90-84 150-66s110 20 150 66Z" /></g></svg>;
});
const Cloud = ({ c }: { c: string }) => <svg className={'cx-cloud ' + c} viewBox="0 0 240 110"><path className="cx-rs" transform="translate(0 6)" d="M40 100a34 34 0 0 1 4-68 54 54 0 0 1 100-12 42 42 0 0 1 52 34 24 24 0 0 1 4 46Z" /><path className="cx-white" d="M40 100a34 34 0 0 1 4-68 54 54 0 0 1 100-12 42 42 0 0 1 52 34 24 24 0 0 1 4 46Z" /></svg>;

export function Crossing({ phase, voices, gone }: SceneProps) {
  const root = useRef<HTMLDivElement>(null), s = useRef({ sea: 0.62, sun: 0.4, run: 0, wind: 0, mine: 0, x: -1, rays: new Float32Array(RAYS * 2), t: 0 });
  useFrame((ms, dt) => {
    const r = root.current; if (!r) return; const a = s.current, q = still(), t = q ? 0 : ms / 1000, H = r.clientHeight, W = r.clientWidth, phone = W < 640;
    const at = <T extends HTMLElement>(sel: string) => r.querySelectorAll<T>(sel), talk = phase === 'speaking' || phase === 'closing', turn = phase === 'yours' || phase === 'hearing', think = phase === 'thinking' || phase === 'connecting';
    a.mine = toward(a.mine, phase === 'hearing' ? voices.mine.level : 0, dt, 0.22);
    a.sea = q ? (turn ? 0.5 : 0.66) : toward(a.sea, turn || phase === 'thinking' ? (phone ? 0.47 : 0.53) : talk ? (phone ? 0.63 : 0.7) : 0.6, dt, 1.1);
    a.run += dt * (q ? 0 : 14 + a.mine * 90); a.wind += dt * (q ? 0 : 1);
    const sea = a.sea * H;
    at('.cx-row').forEach((e, i) => { const { w, y } = ROWS[i], dir = i % 2 ? -1 : 1, x = -((((a.run * (0.55 + i * 0.22) * dir) % w) + w) % w); e.style.transform = `translate3d(${x.toFixed(1)}px, ${(sea + y * (phone ? 0.8 : 1) + Math.sin(t * 0.9 + i * 1.4) * 4 - a.mine * (46 - i * 8)).toFixed(1)}px, 0)`; (e.firstElementChild as HTMLElement).style.transform = `scaleY(${(0.66 + a.mine * (1.5 - i * 0.12)).toFixed(3)})`; });
    // The sun: up and open while it talks, down on the water and folded in while it listens.
    const R = Math.min(phone ? 76 : 128, H * 0.15); a.sun = toward(a.sun, talk ? 0.62 : turn ? 0.18 : 0.4, dt, 1);
    const sun = at('.cx-sun')[0]; sun.style.transform = `translate3d(${W / 2}px, ${(sea - 26 - R * a.sun + Math.sin(t * 1.4) * 3).toFixed(1)}px, 0) scale(${(R / 100).toFixed(3)})`;
    at('.cx-ray').forEach((e, i) => {
      const k = i % RAYS, big = i < RAYS, m = Math.abs(((k + 0.5) / RAYS) * 2 - 1), b = voices.theirs, v = b.real ? b.bands[Math.min(b.many - 1, Math.floor((big ? m : 1 - m) * b.many))] * 0.65 + b.level * 0.5 : 0.4 + 0.25 * Math.sin(t * 8 + k * 1.7);
      const to = talk ? 0.42 + v * (big ? 0.95 : 0.7) : think ? 0.34 + 0.42 * Math.max(0, Math.sin(t * 2.6 - k * 0.62)) ** 3 : 0.3 + 0.05 * Math.sin(t * 1.4 + k) + (turn ? 0.02 : 0);
      a.rays[i] = toward(a.rays[i], to, dt, talk ? 0.16 : 0.45); const deg = -90 + ((k + (big ? 0 : 0.5)) / RAYS) * 360 + (q ? 0 : a.wind * 1.2);
      e.style.transform = `rotate(${deg.toFixed(2)}deg) translateY(-84px) scale(${big ? 0.62 : 0.46}, ${(a.rays[i] * (big ? 0.78 : 0.62)).toFixed(3)})`;
    });
    const g = gone(); a.x = a.x < 0 ? g : toward(a.x, g, dt, 1); const B = phone ? 0.42 : 0.62, from = phone ? 0.1 : 0.12, x = W * (from + (0.79 - from) * a.x);
    at('.cx-boat')[0].style.transform = `translate3d(${x.toFixed(1)}px, ${(sea + 12 + Math.sin(t * 1.3) * 5 - a.mine * 48).toFixed(1)}px, 0) rotate(${(Math.sin(t * 1.1) * 3 + a.mine * 5 * Math.sin(t * 2.4)).toFixed(2)}deg) scale(${B})`;
    at('.cx-shore')[0].style.transform = `translate3d(${W}px, ${(sea + 14).toFixed(1)}px, 0) scale(${phone ? 0.42 : 0.86})`;
    at('.cx-cloud').forEach((e, i) => { e.style.transform = `translate3d(${(Math.sin(t * 0.05 + i * 2) * 30).toFixed(1)}px, 0, 0)`; });
  });
  return <div className="cx" ref={root} aria-hidden="true"><Cloud c="c1" /><Cloud c="c2" /><Cloud c="c3" />
    <div className="cx-row r0"><Row i={0} /></div>
    <div className="cx-sun">{[true, false].map((big) => Array.from({ length: RAYS }, (_, i) => <div key={String(big) + i} className={'cx-ray' + (big ? ' big' : '')}><Ray big={big} i={i} /></div>))}<svg className="cx-disc" viewBox="-110 -110 220 220"><circle className="cx-rs" cx="0" cy="6" r="102" /><circle className="cx-d1" r="100" /><path className="cx-rf" d="M0-100a100 100 0 0 1 0 200Z" /><circle className="cx-d2" r="72" /><path className="cx-rf" d="M0-72a72 72 0 0 1 0 144Z" /></svg></div>
    <div className="cx-shore"><Shore /></div>
    <div className="cx-row r1"><Row i={1} /></div><div className="cx-boat"><Boat /></div><div className="cx-row r2"><Row i={2} /></div><div className="cx-row r3"><Row i={3} /></div>
  </div>;
}
