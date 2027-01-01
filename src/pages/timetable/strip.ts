import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { lessMotion } from '../../lib/motion';
import { coast, type Spring } from '../../lib/spring';
import { useSwipe } from '../../lib/touch';

// Days or months side by side without an end, moved by a finger. Each has its own place for good (day 0, 1, 2…), and only the
// whole strip moves: so nothing is ever put back to the middle, and more can be drawn beside it without a jump. The browser's own
// sideways scrolling has an end, and moving it back from there stops a flick on some phones.
// Let go, it goes on at the finger's speed and rests exactly on an edge (coast, lib/spring.ts). The browser plays that by itself,
// so the days that come into sight are drawn meanwhile.

/** What buttons and dates do with a strip. */
export type StripHandle = { /** To this time's place. */ to: (t: number) => void; /** So many places on, from where it is going. */ step: (n: number) => void; /** To the present hour. */ start?: () => void };
type Opts = {
  /** What the finger is on. */ el: RefObject<HTMLElement>;
  /** What moves, and its translate when `at` is at the left edge. No layout is read here. */ draw: (at: number) => [HTMLElement | null, string][];
  /** Px from one place to the next. Read when a finger comes down. */ wide: () => number;
  /** How far a flick goes: as far as the finger would in so many ms, and never more than `most` places. */ throws: number; most: number;
  /** How long it may take. */ longest: number;
  /** Nearer than this a button's way is shown. */ near: number;
  /** These places are, or will be, at the left edge: have them drawn. */ need: (first: number, last: number) => void;
  starts?: () => void;
  /** It passes here, under a finger or after it. */ passes?: (at: number) => void;
  /** It rests here. */ rests: (at: number) => void;
};
const RESTS = 0.15; // px a ms: slower, and the finger has stopped

export function useStrip(on: boolean, o: Opts) {
  const now = useRef(o);
  now.current = o;
  const s = useRef({ at: 0, base: 0, wide: 1, goal: 0, moving: false, run: null as null | { from: number; to: number; how: Spring; runs: Animation[]; frame: number; timer: number } }).current;
  const api = useRef({
    /** Where it is going, or is. */ goal: () => s.goal,
    paint: () => { for (const [el, translate] of now.current.draw(s.at)) if (el) el.style.translate = translate; },
    /** Takes hold of it: it is where it is seen. */
    stop: () => {
      const r = s.run;
      if (!r) return;
      const p = r.runs[0]?.effect?.getComputedTiming().progress;
      s.at = r.from + (r.to - r.from) * (p == null ? 1 : r.how.at(p * r.how.ms));
      s.run = null; cancelAnimationFrame(r.frame); window.clearTimeout(r.timer);
      api.paint();
      for (const a of r.runs) a.cancel();
    },
    go: (to: number, speed: number, tells = false) => {
      api.stop();
      const { at } = s, far = Math.abs(to - at) * s.wide, main = now.current.draw(at)[0]?.[0];
      s.goal = to;
      if (far < 0.5 || !main?.animate || lessMotion(main)) return api.rest(to);
      begin();
      const how = coast(far, speed * Math.sign(to - at), now.current.longest), n = Math.max(2, Math.ceil(how.ms / 12));
      const ways = Array.from({ length: n + 1 }, (_, i) => now.current.draw(at + (to - at) * how.at((how.ms * i) / n)));
      s.at = to; api.paint();
      const runs = ways[0].flatMap(([el], k) => (el ? [el.animate(ways.map((w) => ({ translate: w[k][1] })), { duration: how.ms })] : []));
      const run = (s.run = { from: at, to, how, runs, frame: 0, timer: 0 });
      const end = () => { if (s.run !== run) return; cancelAnimationFrame(run.frame); window.clearTimeout(run.timer); s.run = null; api.rest(to); };
      runs[0].onfinish = end; run.timer = window.setTimeout(end, how.ms + 400); // a page nobody sees plays nothing
      let drawn = false;
      const along = () => {
        if (s.run !== run) return;
        // It is on its way: now what it comes to is drawn.
        if (!drawn) { drawn = true; window.setTimeout(() => { if (s.run === run) now.current.need(Math.floor(Math.min(at, to)), Math.ceil(Math.max(at, to))); }); }
        const p = runs[0].effect?.getComputedTiming().progress;
        if (tells && p != null) now.current.passes?.(at + (to - at) * how.at(p * how.ms));
        run.frame = requestAnimationFrame(along);
      };
      run.frame = requestAnimationFrame(along);
    },
    rest: (to: number) => { s.at = s.goal = to; api.paint(); s.moving = false; now.current.rests(to); },
    /** Straight there. */
    put: (to: number) => { api.stop(); api.rest(to); },
    /** By a button: shown when it is near. */
    to: (to: number) => { now.current.passes?.(to); s.wide = now.current.wide() || 1; if (Math.abs(to - s.at) > now.current.near && !s.run) api.put(to); else api.go(to, 0); },
  }).current;
  const begin = () => { if (!s.moving) { s.moving = true; now.current.starts?.(); } };

  useSwipe(o.el as RefObject<HTMLElement>, on, {
    axis: 'x',
    quiet: true,
    size: 300, // only for the far-enough of a page; measured each time it would ask for the layout
    hold: () => {
      if (!s.run) return null;
      api.stop();
      if (Math.abs(s.at - s.goal) * s.wide < 2) { api.rest(s.goal); return null; } // as good as there: a tap is a tap
      s.base = s.at;
      return { at: 0, leaves: true };
    },
    may: () => { s.base = s.at; s.wide = now.current.wide() || 1; return true; },
    move: (d) => {
      begin();
      s.at = s.base - d / s.wide;
      api.paint();
      now.current.need(Math.floor(s.at), Math.ceil(s.at));
      now.current.passes?.(s.at);
    },
    end: (_, __, speed) => {
      const { throws, most } = now.current, v = -speed / s.wide, on = Math.sign(v), { at } = s;
      let to = Math.round(at);
      // A flick goes to the next edge at least.
      if (Math.abs(speed) >= RESTS) { const next = on > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1; to = on * Math.max(on * next, on * Math.round(at + v * throws)); if (Math.abs(to - at) > most) to = on > 0 ? Math.floor(at + most) : Math.ceil(at - most); }
      api.go(to, -speed, true);
    },
  });
  useLayoutEffect(() => { if (on) api.paint(); }); // what is drawn anew stands where the strip is
  useEffect(() => () => { const r = s.run; s.run = null; if (r) { cancelAnimationFrame(r.frame); window.clearTimeout(r.timer); for (const a of r.runs) a.cancel(); } }, [s]);
  return api;
}
