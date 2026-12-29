import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { lessMotion } from '../lib/motion';
import { Schwa, type Moving } from './engine.js';
import { follow } from './gaze';
import { takePose } from './live';
import { find, pickedCount, PLACES, readStep, type Step } from './places';
import { usePhone } from '../lib/useMedia';
import { useGiveWay } from './giveWay';
import { rest, schwa, setSchwa, useSchwa, type About } from './store';

// Show me: Schwa walks to the real button and points at it, one step at a time. The teacher presses; Schwa never
// does, and changes nothing. If a button isn't there it says so, and points at nothing.

type Leg = Step & { there?: () => boolean };
const LOST = 'I can’t show the next step here. It may be switched off, or you may need a wider window.';
const SIZE = 44;
/** How long a page may take to open before Schwa says it can’t find something. A slow computer needs a while. */
const OPENING = 60_000;

export function Tour({ steps, about, title, onEnd }: { steps: string[]; about: About; title: string; onEnd: (whole: boolean) => void }) {
  const navigate = useNavigate(), { spot } = useSchwa();
  const [legs, setLegs] = useState<Leg[]>([]);
  const [i, setI] = useState(0);
  const [lost, setLost] = useState('');
  const phone = usePhone(), [low, setLow] = useState(false); // on a phone the line is at the foot of the screen, or at the top when the button is there
  const layer = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), me = useRef<Moving>();
  const at = useRef({ legs: [] as Leg[], i: 0, lost: false, over: false, moved: Date.now(), missing: 0, back: 0, opening: 0, rect: '', el: null as HTMLElement | null, keys: false, seen: null as HTMLElement | null, place: null as null | { name: string; ready: boolean } });

  // Home, and back to sleep: unless Schwa was asked something else on the way.
  const mine = useRef(schwa().now), sleep = () => { if (schwa().now === mine.current) rest(); };
  const end = useRef((whole: boolean) => { void whole; });
  end.current = (whole) => {
    const a = at.current;
    if (a.over) return;
    a.over = true;
    onEnd(whole);
    if (ring.current) ring.current.hidden = true;
    const home = schwa().spot?.getBoundingClientRect(), s = me.current;
    if (!s || !home || lessMotion()) return sleep();
    if (whole) s.to('happy');
    window.setTimeout(() => { s.go(home.left + home.width / 2, home.bottom, { size: 34, then: 'rest' }); window.setTimeout(sleep, 800); }, whole ? 700 : 0);
  };
  // The place first: where to go, and what of the teacher's own to open there.
  useEffect(() => {
    const a = at.current, place = steps[0]?.startsWith('@') ? PLACES[steps[0].slice(1).trim()] : null, rest_ = steps.slice(place ? 1 : 0).map(readStep) as Leg[];
    const set = (list: Leg[]) => { a.legs = list; setLegs(list); };
    const go = (to: string) => { if (location.pathname !== to) navigate(to); a.moved = Date.now(); };
    if (!place || place.at()) return set(rest_);
    const to = place.to(about), own = /^\/(class\/[^/]+|doc)\b/.test(to);
    if (place.open && !own) {
      const [target, say, none, noneSay] = place.open, opener: Leg = { kind: 'css', name: target, say, there: place.at }, maker: Leg = { ...readStep(none), say: noneSay, there: place.at };
      set([{ ...opener, kind: 'open', name: JSON.stringify([target, none]) }, ...rest_]);
      a.place = { name: maker.say, ready: false };
    } else set(rest_);
    go(to);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const a = at.current, el = layer.current!, from = schwa().spot?.getBoundingClientRect();
    takePose();
    const quiet = lessMotion(), s = (me.current = Schwa(el, { x: from ? from.left + from.width / 2 : innerWidth - 60, y: from ? from.bottom : 60, size: 34, state: 'happy', less: quiet }));
    const eyes = follow(s, () => (a.el && !a.lost && !a.over ? [a.el] : []), { less: quiet });
    const look = (leg: Leg | undefined): HTMLElement | null => {
      if (!leg) return null;
      if (leg.kind !== 'open') return find(leg, about);
      const [target, none] = JSON.parse(leg.name) as [string, string];
      const own = find({ kind: 'css', name: target, say: '' }, about);
      if (own) return own;
      // Nothing of theirs there yet: how to make one. Lists take a moment, so wait before saying so.
      if (Date.now() - a.moved < 3500) return null;
      const make = find(readStep(none), about);
      if (make && a.place && leg.say !== a.place.name) { leg.say = a.place.name; setLegs([...a.legs]); }
      return make;
    };
    const next = (to: number) => { a.i = to; a.moved = Date.now(); a.missing = a.opening = 0; a.rect = ''; a.el = null; if (to >= a.legs.length) return end.current(true); setI(to); };
    const done = (leg: Leg) => (leg.there ? leg.there() : leg.done === 'one' ? pickedCount() >= 1 : leg.done === 'more' ? pickedCount() >= 2 : false);
    const tick = () => {
      if (a.over) return;
      if (!a.legs.length) { if (Date.now() - a.moved > 1200) end.current(true); return; }
      const leg = a.legs[a.i], after = a.legs[a.i + 1];
      if (done(leg)) return next(a.i + 1);
      // Already open further on (the menu, the panel): carry on from there.
      if (after && !leg.there && !after.there && (leg.done === 'press' || leg.done === 'type') && look(after)) return next(a.i + 1);
      // Schwa had gone back a step, and what it waited for came after all: a window can take a moment to open.
      if (a.back > a.i && look(a.legs[a.back])) return next(a.back);
      const target = look(leg);
      if (!target) {
        if (ring.current) ring.current.hidden = true;
        a.rect = '';
        a.missing ||= Date.now();
        if (a.lost) return;
        // The page is still opening (its bar isn’t there yet): nothing on it is missing, only late.
        if (!schwa().spot && Date.now() - (a.opening ||= Date.now()) < OPENING) { a.moved = Date.now(); a.missing = 0; return; }
        const gone = Date.now() - a.missing;
        // The menu was closed: back to where it is opened.
        if (gone > 900) for (let j = a.i - 1; j >= 0; j--) if (!a.legs[j].there && look(a.legs[j])) { a.back = Math.max(a.back, a.i); return next(j); }
        if (gone > (Date.now() - a.moved < 20_000 && a.i <= 1 ? 15_000 : 6000)) { a.lost = true; setLost(LOST); s.to('think'); }
        return;
      }
      a.missing = 0;
      // It came after all.
      if (a.lost) { a.lost = false; setLost(''); }
      a.el = target;
      const r = target.getBoundingClientRect();
      // Off the screen, or under a phone's bar at the foot (looked at once for each thing: some are in that bar).
      const over = a.seen === target ? null : document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      a.seen = target;
      if (r.top < 0 || r.bottom > innerHeight || (over && !target.contains(over) && !over.contains(target) && !layer.current?.contains(over))) { if (r.height < innerHeight) target.scrollIntoView({ block: 'center' }); }
      const b = target.getBoundingClientRect(), key = [b.left, b.top, b.width, b.height].map(Math.round).join();
      if (key === a.rect) return;
      const first = !a.rect;
      a.rect = key;
      setLow(b.bottom > innerHeight - 220);
      const g = ring.current!;
      g.hidden = false;
      Object.assign(g.style, { left: `${b.left - 4}px`, top: `${b.top - 4}px`, width: `${b.width + 8}px`, height: `${b.height + 8}px`, borderRadius: `${Math.min(24, (parseFloat(getComputedStyle(target).borderRadius) || 6) + 4)}px` });
      // Beside it at the right, pointing left; with no room there, below it, pointing up.
      const wide = b.right + 10 + SIZE * 0.95 < innerWidth, x = wide ? b.right + 10 + SIZE * 0.46 : Math.min(innerWidth - SIZE * 0.55, b.left + b.width / 2 + SIZE * 0.5), y = Math.min(innerHeight - 4, wide ? b.top + Math.min(b.height / 2, 60) + SIZE * 0.72 : b.bottom + 10 + SIZE);
      s.go(x, y, { size: SIZE, then: 'point' }); eyes.aim();
      if (first && a.keys && leg.kind === 'button') target.focus({ preventScroll: true });
    };
    const timer = window.setInterval(tick, 150);
    const press = (e: Event) => {
      const leg = a.legs[a.i];
      if (a.over || !leg || leg.there || leg.done !== 'press') return;
      if (look(leg)?.contains(e.target as Node) || a.el?.contains(e.target as Node)) window.setTimeout(() => { if (a.legs[a.i] === leg) next(a.i + 1); }, 60);
    };
    const type = (e: Event) => { if (a.legs[a.i]?.kind === 'names' && look(a.legs[a.i]) === e.target) end.current(true); };
    const drop = () => { if (a.legs[a.i]?.done === 'drag') window.setTimeout(() => end.current(true), 60); };
    const key = (e: KeyboardEvent) => { a.keys = true; if (e.key === 'Escape') end.current(false); };
    const mouse = () => { a.keys = false; };
    document.addEventListener('click', press, true); document.addEventListener('input', type, true); document.addEventListener('drop', drop, true); document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', mouse, true);
    return () => { window.clearInterval(timer); eyes.stop(); s.end(); document.removeEventListener('click', press, true); document.removeEventListener('input', type, true); document.removeEventListener('drop', drop, true); document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', mouse, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lineBox = useRef<HTMLDivElement>(null);
  useGiveWay(lineBox, `${i}/${legs.length}${lost}`);
  const leg = legs[i], stop = <button type="button" className="sw-no" onClick={() => end.current(false)}>{lost ? 'Close' : 'Stop'}</button>;
  const line = (
    <div className={'sw-line is-steps' + (phone ? ' is-phone' + (low ? ' is-high' : '') : spot ? '' : ' is-loose')} ref={lineBox} role="group" aria-label={`Schwa is showing: ${title}`}>
      <span className="sw-says" role="status">{lost ? <span className="sw-lost">{lost}</span> : leg ? <>{legs.length > 1 && <span className="sw-n">{i + 1} of {legs.length}</span>} {leg.say}</> : 'Here it is.'}</span>
      {lost && <button type="button" className="btn small-btn" onClick={() => setSchwa({ now: { mode: 'open' } })}>Ask again</button>}
      {stop}
    </div>
  );
  return <>
    {createPortal(<div className="sw-layer" ref={layer} aria-hidden="true"><div className="sw-ring" ref={ring} hidden /></div>, document.body)}
    {spot && !phone ? createPortal(line, spot) : createPortal(line, document.body)}
  </>;
}
