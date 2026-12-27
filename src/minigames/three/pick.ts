import * as T from 'three';
import { FIELD, pickPace, PICKS, type Place } from '../more';
import { choicesFor, orderOf, wordsOf, type MiniMark } from '../rules';
import { kindOf } from '../kinds';
import type { Hit, World } from '../world';
import { clamp, type Sign } from './kit';
import type { Stage } from './stage';

// Balloon pop and Fruit catch are one game in two worlds: words move past, and the learner picks the one that fits.
// This holds the game; the world says how its things look and move (balloon.ts, fruit.ts).

export const stand = (stage: Stage) => stage.aim(new T.Vector3(), [0, 0, 1], FIELD.h / 2 / Math.tan((stage.cam.fov * Math.PI) / 360));
/** Where a board of this size is, as a hit. null when too little of it is in the frame to be pressed. */
export function hitOf(stage: Stage, c: T.Vector3, w: number, h: number): Pick<Hit, 'x' | 'y' | 'w' | 'h'> | null {
  const a = stage.place(new T.Vector3(c.x - w / 2, c.y + h / 2, c.z)), b = stage.place(new T.Vector3(c.x + w / 2, c.y - h / 2, c.z));
  const x0 = Math.max(0, a.x), x1 = Math.min(1, b.x), y0 = Math.max(0, a.y), y1 = Math.min(1, b.y);
  if (x1 - x0 < (b.x - a.x) * 0.55 || y1 - y0 < (b.y - a.y) * 0.65) return null;
  // At the edge the place to press stays whole, just inside.
  const W = Math.min(1, b.x - a.x), H = Math.min(1, b.y - a.y);
  return { x: clamp((a.x + b.x) / 2, W / 2, 1 - W / 2), y: clamp((a.y + b.y) / 2, H / 2, 1 - H / 2), w: W, h: H };
}
/** Says the hits again only when they have moved enough to see. */
export function teller(stage: Stage) {
  let told = '';
  return (list: Hit[], again = false) => { const k = JSON.stringify(list.map((o) => [o.id, o.label, Math.round(o.x * 500), Math.round(o.y * 500), Math.round(o.w * 500), Math.round(o.h * 500)])); if (again || k !== told) { told = k; stage.api.hits(list); } };
}

export type Choice = { i: number; g: T.Group; sign: Sign };
export type PickLook = {
  picks: Choice[];
  /** Where the sign of choice i is this long after the word came. null: not in the picture. */
  at: (t: number, i: number, calm: boolean) => Place | null;
  /** Where it is when a wrong one goes, or the rest go when the word is over, q seconds since then. */
  gone: (from: Place, q: number, i: number, wrong: boolean) => Place;
  /** The right one, q seconds after the word was over. It stands where it was. */
  won: (p: Choice, from: Place, q: number, dt: number) => void;
  /** A new word: everything as at the start. */
  fresh: () => void;
  /** The clouds, the creatures and the rest. */
  tick: (dt: number, now: number) => void;
  /** Something was wrong. */
  oops: () => void;
  /** The right one was picked. */
  got: () => void;
};

/** Puts a thing where it is. */
export const put = (g: T.Object3D, p: Place) => { g.position.set(p.x, p.y, p.z); g.rotation.z = p.lean; g.scale.setScalar(p.size); };

export function pickWorld(stage: Stage, look: PickLook): World {
  const { api } = stage, words = wordsOf(api.game), kind = kindOf(api.game.game), tell = teller(stage);
  let index = -1, list: string[] = [], since = 0, pace = 1, last: (Place | null)[] = [], gone = new Map<string, number>(), end: { q: number; right: boolean } | null = null;
  const answer = () => kind.answer(words[index]);
  stand(stage);
  const over = (m: MiniMark) => { if (!end && (m.r || m.x)) end = { q: 0, right: !!m.r }; };
  const hits = () => {
    const out: Hit[] = [];
    if (index >= 0 && !end) look.picks.forEach((p, i) => {
      if (!p.g.visible || !list[i] || gone.has(list[i])) return;
      const [w, h] = p.sign.size, c = p.sign.getWorldPosition(new T.Vector3()); c.z += 0.1;
      const at = hitOf(stage, c, w + 0.12, h + 0.12);
      if (at) out.push({ id: `pick${i}`, label: list[i], key: String(i + 1), ...at, body: p.g });
    });
    tell(out);
  };
  // A second tap on the same one, before the first has come back, is the same answer.
  let sent = '', wait = 0;
  return {
    load: (i, from, mark) => {
      sent = '';
      index = i; since = from; end = null;
      list = choicesFor(api.game, i, PICKS, api.seed); { const c = api.now(), order = c ? orderOf(c.game, c.play) : words.map((_, k) => k); pace = pickPace(api.game.game, order.indexOf(i), order.length, list); } gone = new Map((mark.w ?? []).map((w) => [w, 99]));
      last = [];
      look.fresh();
      look.picks.forEach((p, n) => { p.g.visible = false; if (list[n]) p.sign.say(list[n]); });
      over(mark);
    },
    change: (mark, before) => {
      (mark.w ?? []).forEach((w) => { if (!gone.has(w) && list.includes(w)) gone.set(w, 0); });
      if ((mark.n ?? 0) > (before.n ?? 0)) { api.sound('wrong'); look.oops(); }
      if (mark.r && !before.r) look.got();
      over(mark);
    },
    press: (id) => {
      const w = list[Number(id.replace('pick', ''))];
      if (!w || end || gone.has(w) || (sent === w && wait > 0)) return;
      sent = w; wait = 1.5;
      if (w === answer()) api.right(); else api.wrong(w);
    },
    tick: (dt, now) => {
      look.tick(dt, now); wait -= dt;
      if (index < 0) return;
      if (end) end.q += dt;
      look.picks.forEach((p, i) => {
        const w = list[i];
        if (!w) { p.g.visible = false; return; }
        const here = last[i] ?? null, q = gone.get(w);
        if (end && w === answer()) { p.g.visible = true; look.won(p, here ?? { ...look.at(0, i, true)!, y: 0 }, end.right ? end.q : Math.max(0, end.q - 0.6), dt); return; }
        if (q !== undefined) gone.set(w, q + dt);
        if (q !== undefined || end) {
          const t = q ?? end!.q; p.g.visible = !!here && t < 1.2; if (!here) return;
          if (api.calm) { put(p.g, { ...here, size: Math.max(0.001, 1 - t * 2.5) }); return; }
          put(p.g, look.gone(here, t, i, q !== undefined)); return;
        }
        const at = last[i] = look.at(Math.max(0, now - since) * pace, i, api.calm); p.g.visible = !!at; if (at) put(p.g, at);
      });
      hits();
    },
  };
}
