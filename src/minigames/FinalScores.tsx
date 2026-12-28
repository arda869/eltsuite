import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { onSteps, ordinal, placed, unitOf, type FinalLine, type MiniFinal, type Row } from './final';
import type { MiniGame, MiniLook } from './model';
import type { Sound } from './sound';
import { serverNow } from '../lib/serverTime';
import './minigames.css';
import './simple.css';
import './final-scores.css';

// The last screen of a minigame played in class: everybody's score, or every group's, best first. It lies over the
// game, in the game's own look, for the whole class and for the teacher at the same time. The names and scores come
// first; the steps, flags and paper round them are drawn smaller. MiniTask.tsx says when it is there.

/** The whole screen for a game, and whether it has it now (MiniPlayer.tsx). */
export type Whole = { on: boolean; set: (on: boolean) => void };
type Props = {
  game: MiniGame; look: MiniLook; title: string; final: MiniFinal;
  /** Plays with the game's sound setting. */ sound?: (s: Sound) => void;
  /** Groups play, so “you” are a group. */ groups?: boolean;
  /** The teacher: off everyone's screen, and as large as the screen, for a projector. */ onHide?: () => void; whole?: Whole;
  /** A learner: back to what is under it, and what the button says. */ onLeave?: () => void; leave?: string;
};
const FRESH = 8000, LEADS = [2700, 2150, 1600, 1600];
const calmNow = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** When a line rises, in ms: from the last to the first, which come one by one. */
const riseAt = (i: number, n: number) => (i < 4 && i < Math.max(3, Math.min(n, 4)) ? LEADS[i] : 250 + Math.round(((n - 1 - i) / Math.max(1, n - 4)) * 1100));
const CROSS = 'M6 6l12 12M18 6L6 18', BIG = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', SMALL = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

export function FinalScores({ game, look, title, final, sound, groups = false, onHide, whole, onLeave, leave = 'Back to the game' }: Props) {
  const id = useId(), root = useRef<HTMLElement>(null), area = useRef<HTMLDivElement>(null);
  const { rows, still } = placed(final.l ?? []), unit = unitOf(game), teacher = !!onHide, mine = rows.find((r) => r.me), waiting = still.find((l) => l.me);
  const [rising, setRising] = useState(() => !calmNow() && serverNow() - final.t < FRESH), [said, setSaid] = useState('');
  const play = useRef(sound); play.current = sound;
  const you = groups && mine?.w ? 'Your group' : 'You';
  const own = waiting ? (groups && waiting.w ? 'Your group is still playing' : 'You’re still playing') : !mine ? '' : mine.place <= 3 ? `${you} came ${ordinal(mine.place)}, with ${unit.say(mine.s)}` : `Your ${groups && mine.w ? 'group’s ' : ''}score: ${unit.say(mine.s)}`;

  // The places rise from the last to the first. Any press ends it.
  useEffect(() => {
    if (!rising) return;
    const n = rows.length, at = [2, 1].filter((i) => i < n).map((i) => window.setTimeout(() => play.current?.('place'), LEADS[i])), done = () => setRising(false);
    at.push(window.setTimeout(() => play.current?.('end'), n ? LEADS[0] : 0), window.setTimeout(done, 3400));
    document.addEventListener('pointerdown', done, true); document.addEventListener('keydown', done, true);
    return () => { at.forEach((t) => window.clearTimeout(t)); document.removeEventListener('pointerdown', done, true); document.removeEventListener('keydown', done, true); };
  }, [rising]); // eslint-disable-line react-hooks/exhaustive-deps

  // Said once. A learner who isn't busy somewhere else is brought to it; the teacher stays where they are.
  useEffect(() => {
    const first = rows[0], tell = window.setTimeout(() => setSaid(`Final scores. ${own || (first ? `1st: ${rows.filter((r) => r.place === 1).map((r) => r.n).join(', ')}, ${unit.say(first.s)}` : '')}.`), 150);
    const e = root.current!, on = document.activeElement, busy = !!on && on !== document.body && !e.parentElement?.contains(on);
    if (!teacher && !busy) e.focus({ preventScroll: true });
    if (!busy || teacher) e.scrollIntoView({ block: 'nearest' });
    return () => window.clearTimeout(tell);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // What lies under it can't be pressed or read out meanwhile.
  useEffect(() => {
    const e = root.current!, box = e.parentElement; if (!box) return;
    const all = new Set<Element>(), shut = () => { for (const x of box.children) if (x !== e && !x.hasAttribute('inert')) { x.setAttribute('inert', ''); all.add(x); } };
    shut(); const watch = new MutationObserver(shut); watch.observe(box, { childList: true });
    return () => { watch.disconnect(); all.forEach((x) => x.removeAttribute('inert')); };
  }, []);

  // Escape leaves the full screen first, then takes it away, for the teacher: from the screen itself or when nothing else has the keyboard.
  const hide = useRef(onHide), big = useRef(whole); hide.current = onHide; big.current = whole;
  useEffect(() => {
    if (!teacher) return;
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented) return; const on = document.activeElement; if (on && on !== document.body && !root.current?.contains(on)) return; e.preventDefault(); e.stopPropagation(); if (big.current?.on) big.current.set(false); else hide.current?.(); };
    document.addEventListener('keydown', esc, true); return () => document.removeEventListener('keydown', esc, true);
  }, [teacher]);

  const fit = useFit(area, JSON.stringify(final.l ?? []));
  const steps = fit.steps ? onSteps(rows) : 0, list = rows.slice(steps), rise = (i: number) => (rising ? { '--at': `${riseAt(i, rows.length)}ms` } : {}) as CSSProperties;
  const who = (r: FinalLine) => <span className="mf-name"><b>{r.n}{r.me && <em>{groups && r.w ? 'Your group' : 'You'}</em>}</b>{!!r.w?.length && <small>{r.w.join(', ')}</small>}</span>;
  const score = (r: Row) => <span className="mf-score">{unit.show(r.s)}<span className="mini-said"> {unit.say(r.s).replace(/^\S+\s*/, '')}</span></span>;
  const line = (r: Row) => ({ className: `mf-line is-${Math.min(r.place, 4)}${r.me ? ' is-me' : ''}`, 'data-place': r.place });
  const place = (r: Row) => <span className="mf-place"><span className="mini-said">{ordinal(r.place)} place: </span><span aria-hidden="true">{r.place}</span></span>;
  return (
    <section ref={root} className={'mini-final' + (rising ? ' is-rising' : '')} data-steps={steps || undefined} role="region" aria-labelledby={id} tabIndex={-1} onClick={(e) => e.stopPropagation()}
      onKeyDown={(e: KeyboardEvent) => { if (e.key !== 'Escape') e.stopPropagation(); else if (onLeave) { e.stopPropagation(); onLeave(); } }}>
      <Ground look={look} />
      <Dress look={look} rising={rising} />
      <header className="mf-top"><h2 id={id}>Final scores</h2><p>{own || title}</p></header>
      <div ref={area} className="mf-area" tabIndex={fit.scrolls ? 0 : undefined} role={fit.scrolls ? 'group' : undefined} aria-label={fit.scrolls ? 'All the scores' : undefined}
        style={{ '--f': `${fit.f}px`, '--rows': Math.ceil(list.length / fit.cols), '--cols': fit.cols } as CSSProperties} data-wrap={fit.wrap || undefined} data-scrolls={fit.scrolls || undefined}>
        {steps > 0 && <ol className={'mf-steps' + (list.length ? '' : ' is-alone')}>{rows.slice(0, steps).map((r, i) => <li key={i} {...line(r)} style={{ ...rise(i), order: [2, 1, 3, 4][i] }}><div className="mf-plate">{who(r)}{score(r)}</div><div className="mf-step">{place(r)}</div></li>)}</ol>}
        {list.length > 0 && <ol className="mf-rows" start={steps + 1}>{list.map((r, i) => <li key={i} {...line(r)} style={rise(steps + i)}>{place(r)}{who(r)}{score(r)}</li>)}</ol>}
        {!rows.length && <p className="mf-none">The scores will be here when somebody finishes.</p>}
      </div>
      {still.length > 0 && <p className="mf-still"><b>Still playing</b>{still.map((l, i) => <span key={i} className={l.me ? 'is-me' : undefined}>{l.n}<i>{unit.show(l.s)}<span className="mini-said"> {unit.say(l.s).replace(/^\S+\s*/, '')} so far</span></i></span>)}</p>}
      {onLeave && <div className="mf-foot"><button type="button" className="mini-other" onClick={onLeave}>{leave}</button></div>}
      {onHide && <div className="mf-tools">
        {whole && <button type="button" className="mini-pill mini-round" aria-label={whole.on ? 'Leave full screen' : 'Full screen'} title={whole.on ? 'Leave full screen' : 'Full screen'} onClick={() => whole.set(!whole.on)}><Icon d={whole.on ? SMALL : BIG} /></button>}
        <button type="button" className="mini-pill mini-round" aria-label="Hide the final scores" title="Hide the final scores" onClick={onHide}><Icon d={CROSS} /></button>
      </div>}
      <p className="mini-said" role="status" aria-live="polite">{said}</p>
    </section>
  );
}

type Fit = { f: number; cols: number; steps: boolean; wrap: boolean; scrolls: boolean };
/** The largest letters that hold every line at once, tried in the page itself: in how many columns, and with steps for the
 * first or without. Where even small letters don't fit (a phone), one column that scrolls. */
function useFit(area: React.RefObject<HTMLDivElement>, of: string): Fit {
  const [fit, setFit] = useState<Fit>({ f: 18, cols: 1, steps: true, wrap: true, scrolls: false }), [, look] = useState(0), fonts = useRef(false);
  // Tried again whenever its room changes, and once our letters have loaded.
  useLayoutEffect(() => {
    let on = true; const again = () => { if (on) look((n) => n + 1); }, w = new ResizeObserver(again); w.observe(area.current!);
    void document.fonts?.ready.then(() => { fonts.current = true; again(); });
    return () => { on = false; w.disconnect(); };
  }, [area]);
  // The steps are drawn or not by React, so each is tried in its own turn: with them first.
  const [turn, setTurn] = useState({ of: '', n: 0 });
  useLayoutEffect(() => {
    const e = area.current!, w = e.clientWidth, h = e.clientHeight, key = `${of}|${w}x${h}|${fonts.current}`; if (!w || !h) return;
    const roomy = w >= 520 && h >= 270, first = turn.of !== key;
    if (first && fit.steps !== roomy) { setTurn({ of: key, n: 0 }); setFit((x) => ({ ...x, steps: roomy })); return; }
    if (turn.of === key && turn.n > 1) return;
    const n = e.querySelectorAll('.mf-rows > li').length, most = Math.min(44, Math.max(20, h / 11));
    const small = w < 520 ? 14 : 17, least = Math.min(small, 15);
    let best: Fit | null = null, worth = 0;
    const put = (f: number, cols: number, wrap: boolean) => { e.style.setProperty('--f', `${f}px`); e.style.setProperty('--cols', String(cols)); e.style.setProperty('--rows', String(Math.ceil(n / cols))); e.toggleAttribute('data-wrap', wrap); };
    // Where the lines will stand, also while they are still rising.
    const high = () => { const all = [...e.children] as HTMLElement[]; return all.length ? all[all.length - 1].offsetTop + all[all.length - 1].offsetHeight - all[0].offsetTop : 0; };
    const holds = (wrap: boolean) => high() <= h - 8 && (wrap || [...e.querySelectorAll<HTMLElement>('.mf-name > b')].every((x) => x.scrollWidth <= x.clientWidth + 1));
    e.removeAttribute('data-scrolls');
    for (const wrap of [false, true]) for (let cols = 1; cols <= Math.max(1, Math.min(5, Math.floor(w / 170), Math.ceil(n / 3))); cols++) {
      let lo = least, hi = most; put(lo, cols, wrap); if (!holds(wrap)) continue;
      while (hi - lo > 0.6) { const f = (lo + hi) / 2; put(f, cols, wrap); if (holds(wrap)) lo = f; else hi = f; }
      // Names on one line are easier to read than larger ones broken in two, and fewer columns than more.
      const is = lo * (wrap ? 0.88 : 1) * (1 - cols * 0.03); if (is > worth) { worth = is; best = { f: Math.floor(lo * 2) / 2, cols, wrap, steps: fit.steps, scrolls: false }; }
    }
    if ((!best || best.f < small) && fit.steps) { setTurn({ of: key, n: 1 }); setFit((x) => ({ ...x, steps: false })); return; }
    const next: Fit = best ?? { f: 17, cols: w < 520 ? 1 : w < 860 ? 2 : 3, wrap: true, steps: false, scrolls: true };
    put(next.f, next.cols, next.wrap); e.toggleAttribute('data-scrolls', next.scrolls);
    setTurn({ of: key, n: 2 }); setFit((x) => (JSON.stringify(x) === JSON.stringify(next) ? x : next));
  });
  return fit;
}

// What the scores stand in: hills under the sun, a dark room with one soft light, or hills of cut paper.
const HILLS = ['M0 96C160 30 300 40 470 92S820 150 1000 60V200H0Z', 'M0 140C190 80 350 150 540 128S860 70 1000 128V200H0Z'];
const Ground = ({ look }: { look: MiniLook }) => <div className="mf-back" aria-hidden="true">{look !== 'adult' && <svg viewBox="0 0 1000 200" preserveAspectRatio="none">{HILLS.map((d, i) => <path key={i} d={d} fill={(look === 'young' ? ['#8fd67c', '#5fbd63'] : ['#a9d3b4', '#7fb894'])[i]} />)}</svg>}</div>;
// What is drawn round the scores: flags and falling paper in the bright look and the paper one, a thin gold garland in the grown-up one.
const FLAGS: Record<MiniLook, string[]> = { young: ['#ff6f61', '#ffd23e', '#3fb6a8', '#5b7ff0', '#c06be0'], simple: ['#d9603f', '#f4bf4f', '#47806a', '#6f8fc4', '#b58bc9'], adult: ['#f0c27c'] };
function Dress({ look, rising }: { look: MiniLook; rising: boolean }) {
  const all = FLAGS[look];
  const garland = (flip: boolean) => {
    // Hung at both ends, and slack between them.
    const at = (t: number) => ({ x: t * 240, y: 2 + 34 * 4 * t * (1 - t) });
    const pts = Array.from({ length: 13 }, (_, i) => at(i / 12)), rope = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
    return <svg className={'mf-flags' + (flip ? ' is-right' : '')} viewBox="0 0 240 70" aria-hidden="true">
      <path d={rope} fill="none" stroke={look === 'adult' ? '#f0c27c' : look === 'simple' ? '#8a7d69' : '#ffffff'} strokeWidth={look === 'adult' ? 1 : 2.5} />
      {[1, 3, 5, 7, 9, 11].map((k, i) => { const p = at(k / 12), q = at((k + 0.9) / 12), r = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
        return look === 'adult' ? <path key={k} transform={`translate(${p.x} ${p.y}) rotate(${r + 90})`} d="M0 0C5 3 7 9 0 18C-7 9 -5 3 0 0Z" fill="#f0c27c" opacity={0.75} /> : <path key={k} transform={`translate(${p.x} ${p.y}) rotate(${r})`} d="M-11 0H11L0 25Z" fill={all[i % all.length]} />; })}
    </svg>;
  };
  return <div className="mf-dress" aria-hidden="true">
    {garland(false)}{garland(true)}
    {look !== 'adult' && rising && Array.from({ length: 22 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 9) % 100}%`, background: all[i % all.length], '--at': `${2700 + ((i * 97) % 380)}ms`, '--r': `${(i * 71) % 360}deg`, '--x': `${((i * 53) % 60) - 30}px` } as CSSProperties} />)}
  </div>;
}
export default FinalScores;
