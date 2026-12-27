import type { MiniMark, MiniPlay } from './rules';
import type { MiniKind, MiniLook } from './model';
import type { Hit } from './world';

// What a right or a wrong answer feels like, over the picture and in the same way in every game: the picture leans in,
// a ring opens where it was touched, and stars fly from there to the score. The thing itself answers in impact.ts, and the
// sounds are in sound.ts. All of it is drawn with the browser's own animations, which cost a weak tablet nearly nothing.

/** How long after an answer the hit lands, in ms, in a game where something has to travel first: a hammer, a paw. */
const LANDS: Partial<Record<`${MiniKind}:${MiniLook}`, number>> = { 'popup:adult': 70, 'popup:young': 50, 'popup:simple': 50 };
export const landsIn = (game: MiniKind, look: MiniLook) => LANDS[`${game}:${look}`] ?? 0;

/** Where a right one lands, across and down the frame, when that isn't where it was pressed. */
export const LANDS_AT: Partial<Record<MiniKind, { x: number; y: number }>> = { fruit: { x: 0.5, y: 0.76 } };

/** Right the first time, how many in a row, the newest last. */
export function streakOf(play: MiniPlay): number {
  const done = Object.values(play.a).filter((m) => (m.r || m.x) && !m.c).sort((a, b) => (b.t ?? 0) - (a.t ?? 0)); let n = 0;
  for (const m of done) { if (!m.r || m.n || m.h) break; n++; }
  return n;
}
export type Said = 'right' | 'wrong' | 'lost' | 'part' | null;
/** What happened to the word being asked. */
export const whatOf = (mark: MiniMark, was: MiniMark): Said => (mark.r && !was.r ? 'right' : mark.x && !was.x ? 'lost' : (mark.n ?? 0) > (was.n ?? 0) || (mark.h ?? 0) > (was.h ?? 0) ? 'wrong' : (mark.p ?? 0) > (was.p ?? 0) ? 'part' : null);
/** Which of the things in the picture it happened to: the one with that word on it, or the one that was pressed last. */
export function struckIn(hits: Hit[], word: string | undefined, pressed: string | null): Hit | null {
  const same = (h: Hit) => h.label.toLocaleLowerCase('en') === word?.toLocaleLowerCase('en');
  return hits.find((h) => h.id === pressed && (!word || same(h))) ?? (word ? hits.find(same) : undefined) ?? hits.find((h) => h.id === pressed) ?? null;
}

type Spot = { x: number; y: number };
const STAR = 'M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 17.900l-6.2 3.4 1.3-7L2 9.400l7-.9z';
/** How long a star flies, and how long after the one before it. */
export const FLY = 480, EACH = 70, WAIT = 120;

export class Feel {
  private flying = 0; private due = 0; private wait: (() => void)[] = []; private gone = false;
  constructor(private root: () => HTMLElement | null, private calm: () => boolean) {}
  close() { this.gone = true; this.land(true); }
  private land(all = false) { if (!all && (this.flying || this.due)) return; if (all) { this.flying = 0; window.clearTimeout(this.due); this.due = 0; } const w = this.wait; this.wait = []; w.forEach((f) => f()); }
  /** When the stars that are on their way have come. At once when there are none. */
  after(f: () => void) { if (this.flying || this.due) this.wait.push(f); else f(); }
  /** An answer is on its way to where it is judged: the score and the tries wait until it is there. */
  expect() { if (this.calm()) return; window.clearTimeout(this.due); this.due = window.setTimeout(() => this.come(), 2600); }
  /** It is there. */
  come() { window.clearTimeout(this.due); this.due = 0; this.land(); }
  private add(name: string, x: number, y: number) { const r = this.root(), layer = r?.querySelector('.mini-feel'); if (!layer || this.gone) return null; const e = document.createElement('i'); e.className = name; e.style.left = `${x}px`; e.style.top = `${y}px`; layer.append(e); return e; }
  private canvas() { return this.root()?.querySelector<HTMLElement>('.mini-canvas') ?? null; }

  /** The picture answers: nearer for a moment, or knocked aside. Then a ring where it was, or a darker edge. */
  hit(how: 'right' | 'wrong', { x, y }: Spot, strength = 1) {
    if (this.calm()) return;
    const c = this.canvas(), dim = this.root()?.querySelector('.mini-dim');
    if (c?.animate) {
      const o = `${x}px ${y}px`, k = 0.02 * strength + 0.01;
      if (how === 'right') c.animate([{ transform: 'none', transformOrigin: o }, { transform: `scale(${1 + k})`, transformOrigin: o, offset: 0.26, easing: 'ease-in-out' }, { transform: 'none', transformOrigin: o }], { duration: 350, easing: 'ease-out' });
      else c.animate([0, 1, -0.7, 0.4, -0.15, 0].map((v, i) => ({ transform: i && i < 5 ? `scale(1.02) translate(${v * 0.75 * strength}%, ${Math.abs(v) * 0.25 * strength}%)` : 'none' })), { duration: 240, easing: 'ease-out' });
    }
    if (how === 'wrong') { dim?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 320 }); return; }
    const ring = this.add('mini-ring', x, y);
    ring?.animate([{ transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.95 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }).finished.then(() => ring.remove(), () => ring.remove());
  }

  /** Stars from here to the score, one after another. `came`: each as it arrives. */
  stars(n: number, { x, y }: Spot, came: (k: number) => void) {
    const r = this.root(), to = r?.querySelector<HTMLElement>('.mini-score') ?? null;
    if (!r || !to || this.calm() || !to.animate) { this.come(); return; }
    const a = r.getBoundingClientRect(), b = to.getBoundingClientRect(), X = b.left + Math.min(24, b.width / 2) - a.left, Y = b.top + b.height / 2 - a.top;
    for (let k = 0; k < n; k++) {
      const out = this.add('mini-fly', x, y); if (!out) return;
      out.innerHTML = `<b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></b>`; this.flying++;
      // Out to one side first, then over: across on one curve and up on another.
      const side = (k - (n - 1) / 2) * 34, time = { duration: FLY, delay: WAIT + k * EACH, fill: 'both' as const }, done = () => {
        out.remove(); if (this.flying) this.flying--; if (this.gone) return;
        to.animate([{ scale: 1 }, { scale: 1.18, offset: 0.35 }, { scale: 1 }], { duration: 180 }); came(k); this.land();
      };
      out.firstElementChild!.animate([{ transform: 'translateY(0) scale(0.2)', opacity: 0 }, { transform: `translateY(${-26 - Math.abs(side) * 0.4}px) scale(1.25)`, opacity: 1, offset: 0.28, easing: 'ease-in-out' }, { transform: `translateY(${Y - y}px) scale(0.7)`, opacity: 1 }], time);
      out.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${side}px)`, offset: 0.28, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translateX(${X - x}px)` }], time).finished.then(done, done);
    }
    this.come();
  }
  /** What was pressed on a card or in the plain version answers too: squashed and back, or shaken. */
  press(e: Element, how: 'right' | 'wrong') {
    if (this.calm() || !(e as HTMLElement).animate) return;
    const keys = how === 'right' ? ['1.04 0.92', '0.97 1.09', '1.02 0.98', '1 1'].map((scale) => ({ scale })) : [0, -7, 6, -4, 2, 0].map((x) => ({ translate: `${x}px 0` }));
    e.animate(keys, { duration: how === 'right' ? 360 : 320, easing: 'ease-out' });
  }
  /** The scene opens: from a little nearer back to its place. */
  open() { if (!this.calm()) this.canvas()?.animate?.([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' }); }
  /** A new clue: dropped into its place. At the very start it lands large in the middle first, long enough to be read. */
  clue(e: HTMLElement, large: boolean) {
    const r = this.root(); if (this.calm() || !e.animate || !r) return;
    // Its own place is made with a transform too, so what moves it comes round that one.
    const own = getComputedStyle(e).transform, at = (x: number, y: number, k: number) => `translate(${x}px, ${y}px) ${own === 'none' ? '' : own} scale(${k})`;
    if (!large) { e.animate([{ transform: at(0, -14, 0.94), opacity: 0 }, { transform: at(0, 2, 1.03), opacity: 1, offset: 0.7 }, { transform: at(0, 0, 1), opacity: 1 }], { duration: 300, easing: 'ease-out' }); return; }
    const a = e.getBoundingClientRect(), b = r.getBoundingClientRect(), x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height * 0.46 - a.top - a.height / 2, k = Math.max(1, Math.min(1.6, (b.width - 48) / a.width));
    e.animate([{ transform: at(x, y, k * 0.6), opacity: 0 }, { transform: at(x, y, k * 1.06), opacity: 1, offset: 0.16 }, { transform: at(x, y, k), opacity: 1, offset: 0.24 }, { transform: at(x, y, k), opacity: 1, offset: 0.76, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: at(0, 0, 1), opacity: 1 }], { duration: 1350, delay: 250, fill: 'backwards' });
  }
  /** Bits of paper over the whole game, for the end of a good round. */
  party(colours: string[], n = 60) {
    const r = this.root(); if (!r || this.calm()) return;
    const w = r.clientWidth, h = r.clientHeight;
    for (let i = 0; i < n; i++) {
      const burst = i % 3, e = this.add('mini-bit' + (i % 4 ? '' : ' is-round'), w * [0.5, 0.24, 0.76][burst], h * [0.34, 0.42, 0.42][burst]); if (!e) return;
      const q = (i * 137.5 * Math.PI) / 180, far = Math.min(w, 760) * (0.12 + ((i * 7919) % 97) / 97 * 0.3), dx = Math.cos(q) * far, dy = Math.sin(q) * far * 0.7 - h * 0.12, spin = 200 + (i % 5) * 160;
      e.style.background = colours[i % colours.length];
      e.animate([{ transform: 'translate(0, 0) scale(0.3)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${spin * 0.5}deg) rotateX(180deg)`, opacity: 1, offset: 0.35, easing: 'cubic-bezier(.4,0,.9,.7)' }, { transform: `translate(${dx * 1.25}px, ${dy + h * 0.72}px) rotate(${spin}deg) rotateX(900deg)`, opacity: 0.9 }], { duration: 1500 + (i % 7) * 90, delay: burst * 160, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }).finished.then(() => e.remove(), () => e.remove());
    }
  }
}
