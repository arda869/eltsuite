import { asksFrom, DARK, rowsFor } from '../classicRules';
import { trayNow } from '../classicKinds';
import { playable } from '../model';
import { markOf, seedOf } from '../rules';
import type { World } from '../world';
import { boards, bloom } from './parts';
import { C, clamp, ease, picsOf, settle, tilt, type Cutter, type Sheet } from './sheet';

// What’s missing, simple: paper jars stand on a shelf with a word on each. Then a blind comes down over them, and when it goes up
// again something has changed. What changes, and when, is as in the other looks (three/missing.ts); it is asked under the picture.

type Jar = { thing: number | null; /** Seconds since it came or went. */ q: number; back: boolean; x: number; y: number };
const DYES: [string, string][] = [[C.teal, C.pine], [C.red, C.rust], [C.yellow, C.gold], [C.purple, C.plum], [C.wood, C.deep], [C.peach, C.hot], [C.wave, C.tide]];
export function missing(s: Sheet): World {
  const { api } = s, { calm } = api, all = playable(api.game.items ?? [], 'missing'), pics = picsOf(api);
  let round = '', phase: 'see' | 'dark' | 'ask' | 'end' = 'see', jars: Jar[] = [], size = { w: 200, h: 180 }, feet: number[] = [330, 640], hidden = 0, won = false, party = 9, fresh = true, list: (number | null)[] = [];
  const show = () => {
    const c = api.now(); if (!c) return false; const tray = trayNow(c.game, seedOf(c.play), c.i), k = markOf(c.play, c.i), g = c.g - c.from, id = `${seedOf(c.play)}:${c.i}`;
    if (id !== round) {
      round = id; const rows = rowsFor(tray.before.length), most = Math.max(...rows), w = Math.min(rows.length > 2 ? 226 : 304, 900 / most - 14); feet = rows.length > 2 ? [240, 466, 692] : [326, 664]; size = { w, h: Math.min(rows.length > 2 ? 172 : 232, w * 1.04) };
      jars = rows.flatMap((many, r) => Array.from({ length: many }, (_, x): Jar => ({ thing: -1, q: 9, back: false, x: 500 + (x - (many - 1) / 2) * (w + (rows.length > 2 ? 12 : 18)), y: feet[r] })));
    }
    const next: typeof phase = c.ended ? 'end' : g < tray.see ? 'see' : g < asksFrom(tray) ? 'dark' : 'ask', part = clamp((g - tray.see) / DARK, 0, 1); hidden = next === 'dark' ? Math.min(ease(part / 0.3), ease((1 - part) / 0.3)) : 0;
    // The change is made while nothing can be seen.
    list = next === 'end' || next === 'see' || (next === 'dark' && part < 0.5) ? tray.before : tray.after;
    list.forEach((x, q) => { const j = jars[q], back = next === 'end' && tray.places.includes(q); if (j.thing !== x) { const first = j.thing === -1; j.thing = x; j.q = first || next === 'dark' || fresh ? 9 : 0; } if (back !== j.back) { j.back = back; j.q = fresh ? 9 : 0; } });
    if (next !== phase) { if (!fresh && next === 'dark') { api.sound('go'); api.say('Something is changing.'); } if (next === 'ask' && !k.n && !k.p && !k.r) api.say('What is different?'); phase = next; }
    if (k.r && !won) party = fresh ? 9 : 0; won = !!k.r; return true;
  };
  const room = (c: Cutter) => {
    const { l, t, r, b } = c.all, floor = 742; c.fill('#cfe5de'); for (let x = Math.floor(l / 84) * 84; x < r; x += 84) { c.rect(x, t - 5, 40, floor - t, '#c1dcd4', 0, 0); }
    // A window at each side, where there is room.
    for (const d of [-1, 1]) { const x = d < 0 ? (l - 20) / 2 : (r + 1020) / 2, w = Math.min(230, (d < 0 ? -l : r - 1000) - 60); if (w < 90) continue; c.rect(x - w / 2 - 10, 150, w + 20, 270, C.cream, 6, 2); c.inside((g) => g.rect(x - w / 2 + 2, 162, w - 4, 246), () => { c.rect(x - w, 160, w * 2, 250, C.sky, 0, 0).disc(x + 20, 230, 28, C.yellow, 1).cloud(x - 10, 280, 0.42).disc(x - 40, 440, 90, C.hill, 1).disc(x + 60, 450, 80, C.wood, 1); }); c.rect(x - 4, 156, 8, 258, C.cream, 0, 1).rect(x - w / 2 - 22, 412, w + 44, 16, C.cream, 4, 2); }
    c.land(C.kraft, () => floor, 2); c.at(0, 0, () => c.inside((g) => g.rect(l - 5, floor, r - l + 10, b - floor + 20), () => boards(c, C.kraft)));
    // The shelf: its back, its sides and its boards.
    c.rect(12, 14, 976, 736, C.clay, 12, 3).rect(34, 34, 932, 706, '#f0d3a4', 4, 0); for (let x = 34 + 78; x < 960; x += 78) c.strip(`M${x} 36V738`, '#e6c48f', 3, 0);
    for (const y of feet) c.rect(34, y - 2, 932, 24, C.brick, 3, 3).rect(34, y - 2, 932, 9, C.clay, 2, 0); c.rect(0, 6, 1000, 26, C.brick, 7, 2);
    const pot = (x: number, y: number, k: number) => c.at(x, y, () => { for (let i = -2; i < 3; i++) bloom(c, i * 13, -48 + Math.abs(i) * 7, 1, [C.red, C.yellow, C.lilac][Math.abs(i)]); c.poly([[-38, -56], [38, -56], [28, 0], [-28, 0]], C.teal, 2).rect(-43, -66, 86, 16, C.pine, 4, 1); }, { size: k }); if (l < -110) c.rect(-114, 700, 14, 48, C.brick, 3, 1).rect(-32, 700, 14, 48, C.brick, 3, 1).rect(-124, 686, 116, 18, C.clay, 6, 2); if (r > 1110) pot(1072, 744, 1.5);
  };
  /** One jar, its foot here. They are all the same but for their colour, which goes with the place, so only the words can tell what has changed. */
  const jar = (n: number, lit: boolean) => { const { w, h } = size; return s.piece(['jar', n % DYES.length, Math.round(w), Math.round(h), lit].join('|'), [-w / 2, -h, w / 2, 4], (c) => {
    const [a, b] = DYES[n % DYES.length], top = h * 0.2; if (lit) c.rect(-w / 2, -h, w, h + 2, C.cream, 18, 2); const k = lit ? 6 : 0; c.rect(-w / 2 + 6 + k, -h + top * 0.72, w - 12 - k * 2, h - top * 0.72 - k * 0.6, a, 20, lit ? 0 : 2).inside((g) => g.roundRect(-w / 2 + 6 + k, -h + top * 0.72, w - 12 - k * 2, h - top * 0.72 - k * 0.6, 20), () => { c.g.globalAlpha = 0.5; c.rect(w * 0.3, -h, w, h * 2, b, 0, 0); c.g.globalAlpha = 1; });
    c.rect(-w * 0.36, -h + k, w * 0.72, top, b, 7, 1).rect(-w * 0.36, -h + k, w * 0.72, top * 0.4, a, 5, 0);
  }); };
  const blind = () => s.piece('blind', [0, -760, 976, 60], (c) => {
    c.cut((g) => { g.moveTo(0, -760); g.lineTo(976, -760); g.lineTo(976, 0); for (let i = 0; i < 12; i++) g.quadraticCurveTo(976 - (i + 0.5) * 81.33, 46, 976 - (i + 1) * 81.33, 0); g.closePath(); }, C.purple, 3); for (let y = -700; y < 0; y += 58) c.strip(`M0 ${y}H976`, C.plum, 4, 0);
    for (let i = 0; i < 26; i++) { const x = 50 + ((i * 197) % 880), y = -730 + ((i * 311) % 690), r = 13 + (i % 3) * 6; c.cut((g) => { for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832 - 1.571, q = k % 2 ? r * 0.46 : r; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }, i % 3 ? C.yellow : C.lilac, 1); }
    c.rect(0, -22, 976, 12, C.plum, 4, 1).strip('M488 36V50', C.cream, 4, 0).disc(488, 52, 8, C.yellow, 1);
  });
  return {
    load: () => {
      const c = api.now(); show(); fresh = false; api.hits([]);
      // What stands there is told to somebody who can't see it, as it is shown to the others.
      if (c && !c.ended) { const tray = trayNow(c.game, seedOf(c.play), c.i); if (c.g - c.from < tray.see) api.say('On the table: ' + tray.before.flatMap((x) => (x === null ? [] : [all[x].w])).join(', ') + '.'); }
    },
    change: (m, before) => { show(); if (m.r && !before.r) api.sound('word'); else if (m.x && !before.x) api.sound('lost'); else if ((m.p ?? 0) > (before.p ?? 0)) api.sound('coin'); else if ((m.n ?? 0) > (before.n ?? 0)) api.sound('wrong'); },
    press: () => {},
    tick: (dt, g) => {
      /* When the game is over there is nothing new to show, but a turned phone still wants the picture. */ if (!show() && !jars.length) return; party += dt; s.scene('room:' + feet.length, room);
      // Whoever plays stands beside the shelf where there is room, and never before it.
      if (s.all.l < -118) s.put(s.face(api.me, 52), -66, 632 - (won && !calm ? Math.abs(Math.sin(g * 6)) * 20 : 0), { turn: calm ? 0 : Math.sin(g * 1.3) * 0.03 });
      jars.forEach((j, n) => {
        // An empty place keeps the round it stood on.
        s.put(s.piece('mat' + Math.round(size.w), [-size.w / 2, -8, size.w / 2, 8], (c) => c.disc(0, 0, size.w * 0.4, C.dune, 0, 6)), j.x, j.y - 1); j.q += dt; if (j.thing === null || j.thing < 0) return;
        const k = calm ? 1 : settle(j.q / 0.5), hop = j.back && !calm ? Math.abs(Math.sin(g * 4)) * 7 : 0, { w, h } = size;
        s.at(j.x, j.y - hop, () => { s.put(jar(n, j.back), 0, 0); s.put(s.label(all[j.thing!].w, w - 26, h * 0.5, { most: 52, sh: 1, lines: 2, r: 6, how: j.back ? 'right' : 'plain', pic: pics(all[j.thing!].p?.[0]) }), 0, -h * 0.38); }, { size: j.back ? 0.9 + 0.16 * k : k || 0.01, turn: tilt(n + 3, 0.008) });
      });
      if (hidden > 0.003) { const { g: x } = s; x.save(); x.beginPath(); x.rect(-20, 30, 1040, 780); x.clip(); s.put(blind(), 12, 30 + hidden * 704); x.restore(); }
      if (hidden > 0.003 || phase === 'see') s.put(s.piece('rail', [0, 0, 1000, 30], (c) => c.rect(0, 0, 1000, 26, C.brick, 7, 2)), 0, 6);
      if (won) s.bits(500, 300, party, { n: 36, r: 420 });
    },
  };
}
