import { beltSeconds, beltX, FIELD, groupAt, groupsOf } from '../more';
import { baseOf, mix, wordsOf } from '../rules';
import type { Hit, World } from '../world';
import { bloom, grass, high, town } from './parts';
import { teller } from './pick';
import { C, clamp, DYES, ease, scatter, shake, type Cutter, type Sheet } from './sheet';

// Speed sort, simple: a parcel with a word comes along a paper belt in a paper town, and goes into the post box of its group.
// The belt runs the same as in the other looks (three/sort.ts, more.ts).

const PARCEL = { w: 465, h: 138 }, FAR = (FIELD.w + 6.2) / 2 + 0.4, BELT = 198, LINE = 103;
export function sort(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), groups = groupsOf(api.game.items).slice(0, 4), n = groups.length, tell = teller(api.hits), two = n > 2;
  const boxes = groups.map((_, i) => { const front = !two || i > 1, alone = n % 2 === 1 && i === n - 1, side = i % 2 ? 1 : -1; return front ? { x: alone ? 500 : 500 + side * 240, y: two ? 604 : 544, w: 442, h: two ? 182 : 246 } : { x: 500 + side * 217, y: 373, w: 399, h: 165 }; }), bump = groups.map(() => 9), no = groups.map(() => 9);
  // How many words came before this one, the same on every screen: it is what the belt's speed comes from.
  const places = words.map((_, i) => i), order = api.game.settings.shuffle ? mix(places, api.seed) : places;
  let index = -1, since = 0, now = 0, seconds = 11, held: [number, number] | null = null, at: [number, number] = [2000, LINE], trip: { to: number; from: [number, number]; q: number; ok: boolean } | null = null, wait = 0, big = 1;
  const onBelt = (): [number, number] => [500 + (calm ? 0 : beltX(now - since, seconds, FAR)) * 75, LINE], right = () => groupAt(groups, words[baseOf(index)].c);
  const send = (to: number, ok: boolean) => { if (boxes[to]) { trip = { to, from: at, q: 0, ok }; held = null; api.sound('hop'); } };
  // A second tap before the first has come back is the same answer: the word is on its way.
  const choose = (i: number) => { if (index >= 0 && !trip && wait <= 0 && boxes[i]) { wait = 1.5; if (i === right()) api.right(); else api.wrong(groups[i]); } };
  const hits = () => {
    const out: Hit[] = [];
    if (index >= 0 && !trip) {
      const w = PARCEL.w / 1000 + 0.02, h = PARCEL.h / 750 + 0.007, x = at[0] / 1000, wide = Math.min(1, x + w / 2) - Math.max(0, x - w / 2), say = { id: 'parcel', label: words[baseOf(index)].w, drag: true };
      if (held) out.push({ ...say, x, y: at[1] / 750, w: 0.45, h: 0.184 }); else if (wide > w * 0.55) out.push({ ...say, x: clamp(x, w / 2, 1 - w / 2), y: LINE / 750, w, h });
      boxes.forEach((b, i) => out.push({ id: `group${i}`, label: groups[i], key: String(i + 1), x: b.x / 1000, y: b.y / 750, w: b.w / 1000, h: b.h / 750 }));
    }
    tell(out);
  };
  const street = (c: Cutter) => {
    const base = two ? 330 : 420, { l, r, b } = c.all; c.fill(C.sky).sun(880, 60, 60); high(c, -90); c.cloud(170, 20, 0.7);
    town(c, base - 18, two ? 0.95 : 1.2, 4); c.land(C.off, () => base - 20, 2); if (two) { c.land(C.dune, () => 446, 1); c.land(C.sand, () => 470, 2); } else c.land(C.sand, () => 640, 2);
    // The street in front, and what grows by it.
    c.land(C.leaf, (x) => 712 + Math.sin(x / 160) * 5, 2); for (let i = 0; i < 18; i++) { const x = l + scatter(i + 3) * (r - l), y = 738 + scatter(i * 5) * Math.min(100, b - 735); if (i % 3) grass(c, x, y, 0.55, C.wood); else bloom(c, x, y, 0.8, [C.peach, C.cream, C.yellow][(i % 9) / 3]); }
    if (b < 860) return;
    c.land(C.slate, () => 870, 2); for (let x = l; x < r; x += 110) c.rect(x, 948, 62, 9, C.cream, 3, 0);
    for (const [x, y, dye, k] of [[230, 925, DYES[0], 1], [760, 1010, DYES[1], -1]] as const) c.at(x, y, () => { c.rect(-92, -52, 184, 46, dye[0], 16, 2).cut('M-54-50Q-44-92-14-92H22Q48-92 60-50Z', dye[1], 1).cut('M-40-52Q-34-80-14-80H-2V-52ZM8-52V-80H20Q38-80 46-52Z', C.cream, 0); for (const q of [-50, 50]) c.disc(q, -6, 21, C.ink, 1).disc(q, -6, 9, C.off, 0); }, { sx: k });
    c.land(C.off, () => 1036, 2).land(C.leaf, (x) => 1070 + Math.sin(x / 150) * 6, 2); for (let i = 0; i < 9; i++) c.tree(l + (i + 0.4) * ((r - l) / 9), 1190 + (i % 2) * 60, 0.95, i % 3 ? [C.wood, C.deep] : [C.yellow, C.gold]);
  };
  const belt = (c: Cutter) => { const { l, r } = c.all; for (let x = Math.floor(l / 460) * 460 + 40; x < r; x += 460) c.rect(x, BELT, 26, two ? 128 : 220, C.gold, 3, 1); c.rect(l - 20, BELT - 24, r - l + 40, 44, C.slate, 0, 2).rect(l - 20, BELT + 12, r - l + 40, 16, C.yellow, 0, 1); };
  const post = (i: number, front = false) => {
    const { w, h } = boxes[i], [light, dark] = DYES[[0, 2, 1, 3][i]];
    return s.piece(`post${front}${i}`, [-w / 2, -h / 2 - 20, w / 2, h / 2 + 60], (c) => {
      const W = w - 40, T = -h / 2, r = Math.min(70, h * 0.36), sy = T + h * 0.2, body = (g: CanvasRenderingContext2D) => g.roundRect(-W / 2, T + 4, W, h - 4, [r, r, 12, 12]), half = () => c.inside(body, () => { c.g.globalAlpha = 0.35; c.rect(0, T, W, h + 9, dark, 0, 0); c.g.globalAlpha = 1; });
      if (!front) { for (const k of [-1, 1]) c.rect(k * W * 0.34 - 14, h / 2 - 8, 28, 50, C.slate, 4, 1); c.cut(body, light, 3); half(); c.rect(-W * 0.31, sy - 11, W * 0.62, 22, C.ink, 11, 0); }
      // The front, which a parcel goes in behind.
      else c.inside((g) => g.rect(-W, sy + 2, W * 2, h), () => { c.cut(body, light, 0); half(); });
      const y = sy + 24, H = h / 2 - 14 - y; c.rect(-W * 0.34, sy + 3, W * 0.68, 13, dark, 6, 1).rect(-W / 2 + 18, y, W - 36, H, C.cream, 8, 1).words(groups[i], 0, y + H / 2, W - 72, H * 0.84, { most: 58, lines: 2 });
    });
  };
  const parcel = () => { const w = words[baseOf(index)].w; return s.piece('parcel|' + w, [-PARCEL.w / 2, -PARCEL.h / 2, PARCEL.w / 2, PARCEL.h / 2], (c) => { const { w: W, h: H } = PARCEL; c.rect(-W / 2, -H / 2, W, H, C.clay, 8, 3).rect(-W / 2, -H / 2, W, 18, C.brick, 8, 0); for (const k of [-1, 1]) c.rect(k * (W / 2 - 42) - 11, -H / 2, 22, H, C.yellow, 0, 1); c.rect(-W / 2 + 26, -H / 2 + 20, W - 52, H - 38, C.cream, 7, 1).words(w, 0, 1, W - 84, H - 50, { most: 60, lines: 2 }); }); };
  return {
    load: (i, from, mark) => { wait = 0; index = i; since = from; seconds = beltSeconds(order.indexOf(baseOf(i)), words[baseOf(i)].w); trip = null; held = null; at = [2000, LINE]; big = 1; if (mark.r || mark.x) send(right(), true); },
    change: (mark, before) => { wait = 0; if (mark.r || mark.x) { if (!trip?.ok) send(right(), true); } else if ((mark.n ?? 0) > (before.n ?? 0)) send(groupAt(groups, mark.w?.[mark.w.length - 1] ?? ''), false); hits(); /* At once, not with the next picture: a box that can't be chosen now takes no press. */ },
    press: (id) => { if (id.startsWith('group')) choose(Number(id.slice(5))); },
    drag: (id, x, y, done) => {
      if (id !== 'parcel' || trip) return; const X = x * 1000, Y = y * 750, on = boxes.findIndex((b) => Math.abs(X - b.x) < b.w / 2 && Math.abs(Y - b.y) < b.h / 2 + 15);
      if (!done) { held = [X, Y]; if (on >= 0) bump[on] = Math.min(bump[on], 0.12); return; }
      held = null; if (on >= 0) { at = [X, Y]; choose(on); }
    },
    tick: (dt, t) => {
      now = t; wait -= dt; s.scene('street:' + n, street);
      const spots = boxes.map((b, i): [number, number] => { bump[i] += dt; no[i] += dt; return [b.x + shake(no[i], calm) * 10, b.y - (bump[i] < 0.5 && !calm ? Math.abs(Math.sin(bump[i] * 6.28)) * 10 : 0)]; });
      boxes.forEach((_, i) => s.put(post(i), ...spots[i])); s.scene('belt', belt);
      if (!calm && index >= 0) { const roll = beltX(now - since, seconds, FAR) * 75, { l, r } = s.all, rib = s.piece('rib', [-6, -14, 6, 14], (c) => c.rect(-3, -11, 6, 22, '#6d7b87', 2, 0)); for (let x = Math.floor(l / 80) * 80 + (((roll % 80) + 80) % 80); x < r; x += 80) s.put(rib, x, BELT - 8); }
      if (index >= 0) {
        let turn = 0, under = -1;
        if (trip) {
          trip.q += dt; const long = calm ? 0.3 : 0.5, k = clamp(trip.q / long, 0, 1), e = ease(k), [x, y] = trip.from, b = boxes[trip.to], X = b.x, Y = b.y - b.h * 0.3;
          if (trip.ok) {
            // Over the box, then down through its slot.
            const down = clamp((trip.q - long) / 0.22, 0, 1); at = [x + (X - x) * e, y + (Y - 40 - y) * e - (calm ? 0 : Math.sin(k * Math.PI) * 60) + down * 110]; big = 1 - e * 0.48; turn = calm ? 0 : Math.sin(k * Math.PI) * -0.12; under = down >= 1 ? -2 : k >= 1 ? trip.to : -1;
            if (down >= 1 && trip.q - dt < long + 0.22) { bump[trip.to] = 0; api.sound('word'); }
            s.bits(b.x, b.y - b.h / 2, trip.q - long - 0.22);
          } else {
            const home = clamp((trip.q - long) / 0.45, 0, 1), h = home > 0 ? 1 - ease(home) : e, B = home > 0 ? onBelt() : trip.from; at = [B[0] + (X - B[0]) * h, B[1] + (Y - 30 - B[1]) * h]; big = 1 - h * 0.4;
            if (k >= 1 && trip.q - dt < long) { no[trip.to] = 0; api.sound('wrong'); } if (home >= 1) trip = null;
          }
        } else { const [x, y] = held ?? onBelt(), f = held || Math.abs(at[0] - x) > 450 ? 1 : Math.min(1, dt * 14); at = [at[0] + (x - at[0]) * f, at[1] + (y - at[1]) * f]; big += ((held ? 0.86 : 1) - big) * Math.min(1, dt * 14); turn = held && !calm ? Math.sin(t * 9) * 0.02 : 0; }
        if (under > -2) s.put(parcel(), at[0], at[1], { size: big, turn }); if (under >= 0) s.put(post(under, true), ...spots[under]);
      }
      hits();
    },
  };
}
