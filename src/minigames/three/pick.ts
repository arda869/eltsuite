import * as T from 'three';
import { PICKS } from '../more';
import { choicesFor, wordsOf, type MiniMark } from '../rules';
import { kindOf } from '../kinds';
import type { Hit, World } from '../world';
import type { Sign } from './kit';
import type { Stage } from './stage';

// Balloon pop and Fruit catch are one game in two worlds: words move past, and the learner picks the one that fits.
// This holds the game; the world says how its things look and move (balloon.ts, fruit.ts).

/** The frame in world units: it stands facing the viewer, its middle at 0, 0. */
export const FIELD = { w: 40 / 3, h: 10 };
export const stand = (stage: Stage) => stage.aim(new T.Vector3(), [0, 0, 1], FIELD.h / 2 / Math.tan((stage.cam.fov * Math.PI) / 360));
/** Where a board of this size is, as a hit. null when too little of it is in the frame to be pressed. */
export function hitOf(stage: Stage, c: T.Vector3, w: number, h: number): Pick<Hit, 'x' | 'y' | 'w' | 'h'> | null {
  const a = stage.place(new T.Vector3(c.x - w / 2, c.y + h / 2, c.z)), b = stage.place(new T.Vector3(c.x + w / 2, c.y - h / 2, c.z));
  const x0 = Math.max(0, a.x), x1 = Math.min(1, b.x), y0 = Math.max(0, a.y), y1 = Math.min(1, b.y);
  return x1 - x0 < (b.x - a.x) * 0.55 || y1 - y0 < (b.y - a.y) * 0.7 ? null : { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
/** Says the hits again only when they have moved enough to see. */
export function teller(stage: Stage) {
  let told = '';
  return (list: Hit[], again = false) => { const k = JSON.stringify(list.map((o) => [o.id, o.label, Math.round(o.x * 500), Math.round(o.y * 500), Math.round(o.w * 500), Math.round(o.h * 500)])); if (again || k !== told) { told = k; stage.api.hits(list); } };
}

export type Choice = { i: number; g: T.Group; sign: Sign };
export type PickLook = {
  picks: Choice[];
  /** Puts choice i where it is this long after the word came, and says whether it is in the picture. */
  move: (p: Choice, t: number, calm: boolean) => boolean;
  /** A wrong one goes, or the rest go when the word is over. q: seconds since then. */
  leave: (p: Choice, q: number, dt: number) => void;
  /** The right one, q seconds after the word was over. */
  won: (p: Choice, q: number, dt: number) => void;
  /** A new word: everything as at the start. */
  fresh: () => void;
  /** The clouds, the creatures and the rest. */
  tick: (dt: number, now: number) => void;
  /** Something was wrong. */
  oops: () => void;
  /** The right one was picked. */
  gone: () => void;
};

export function pickWorld(stage: Stage, look: PickLook): World {
  const { api } = stage, words = wordsOf(api.game), kind = kindOf(api.game.game), tell = teller(stage);
  let index = -1, list: string[] = [], since = 0, gone = new Map<string, number>(), end: { q: number; right: boolean } | null = null;
  const answer = () => kind.answer(words[index]);
  stand(stage);
  const over = (m: MiniMark) => { if (!end && (m.r || m.x)) end = { q: 0, right: !!m.r }; };
  const hits = () => {
    const out: Hit[] = [];
    if (index >= 0 && !end) look.picks.forEach((p, i) => {
      if (!p.g.visible || !list[i] || gone.has(list[i])) return;
      const [w, h] = p.sign.size, c = p.sign.getWorldPosition(new T.Vector3()); c.z += 0.1;
      const at = hitOf(stage, c, w + 0.12, h + 0.12);
      if (at) out.push({ id: `pick${i}`, label: list[i], key: String(i + 1), ...at });
    });
    tell(out);
  };
  return {
    load: (i, from, mark) => {
      index = i; since = from; end = null;
      list = choicesFor(api.game, i, PICKS, api.seed); gone = new Map((mark.w ?? []).map((w) => [w, 99]));
      look.fresh();
      look.picks.forEach((p, n) => { p.g.visible = false; if (list[n]) p.sign.say(list[n]); });
      over(mark);
    },
    change: (mark, before) => {
      (mark.w ?? []).forEach((w) => { if (!gone.has(w) && list.includes(w)) gone.set(w, 0); });
      if ((mark.n ?? 0) > (before.n ?? 0)) { api.sound('wrong'); look.oops(); }
      if (mark.r && !before.r) look.gone();
      over(mark);
    },
    press: (id) => {
      const w = list[Number(id.replace('pick', ''))];
      if (!w || end || gone.has(w)) return;
      if (w === answer()) api.right(); else api.wrong(w);
    },
    tick: (dt, now) => {
      look.tick(dt, now);
      if (index < 0) return;
      if (end) end.q += dt;
      look.picks.forEach((p, i) => {
        const w = list[i];
        if (!w) { p.g.visible = false; return; }
        if (end && w === answer()) { p.g.visible = true; look.won(p, end.right ? end.q : Math.max(0, end.q - 0.6), dt); return; }
        const q = gone.get(w);
        if (q !== undefined) gone.set(w, q + dt);
        if (q !== undefined || end) { const t = q ?? end!.q; if (t < 2) look.leave(p, t, dt); else p.g.visible = false; return; }
        p.g.visible = look.move(p, Math.max(0, now - since), api.calm);
      });
      hits();
    },
  };
}
