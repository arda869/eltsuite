import { drumHit, DRUMS, drumsPlan, seenAt } from '../places';
import { baseOf, wordsOf, type MiniMark, type MiniSteer } from '../rules';
import { beatsOf, rhythm, tapOnto, tapsIn, tapsSaid, verdict, type Beat, type Tap } from '../soundRules';
import type { Hit, World } from '../world';
import { COAT, friend } from './parts';
import { C, clamp, ease, scatter, shake, type Cutter, type Sheet } from './sheet';

// Stress drums, simple: a paper stage with two paper drums, a small one for the light beats and a big one for the strong beat.
// Then the word is played as it should go, and each syllable jumps as it is heard. The taps are shared as in the other looks (three/drums.ts).

const WHO = ['rabbit', 'bear'] as const, DYE = [[C.teal, C.pine], [C.red, C.rust]] as const;
export function drums(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game), struck = [99, 99];
  const hits: Hit[] = [{ id: 'small', label: 'Small drum: a light beat', x: 0, y: 0, w: 0, h: 0, key: '1' }, { id: 'big', label: 'Big drum: the strong beat', x: 0, y: 0, w: 0, h: 0, key: '2' }];
  let beats: Beat[] = [], mark: MiniMark = {}, over: '' | 'right' | 'missed' = '', taps: Tap[] = [], steer: MiniSteer | null = null, shown = 0, by = '', told = -1, now = 0, lit: number[] = [], play: { q: number; at: number[]; n: number } | null = null, wait = 0, sad = 0, party = 9, ready = false;
  const stand = () => hits.forEach((h, i) => Object.assign(h, drumHit(!!i, s.tall))), clean = () => { taps = []; };
  /** Where a drum is: the middle of its skin, how wide and how deep that is, and its foot. */
  const drumAt = (i: number) => { const p = drumsPlan(s.tall), d = i ? p.big : p.small, Y = DRUMS.floor + d.h, at = (x: number, y: number, z: number) => { const q = seenAt(p.cam, [x, y, z]); return [q.x * s.w, q.y * s.h]; }, [x, y] = at(d.x, Y, d.z); return { x, y, rx: at(d.x + d.r, Y, d.z)[0] - x, ry: (at(d.x, Y, d.z + d.r)[1] - at(d.x, Y, d.z - d.r)[1]) / 2, high: at(d.x, DRUMS.floor, d.z)[1] - y }; };
  const row = () => { const p = drumsPlan(s.tall), q = seenAt(p.cam, [0, p.row, 0.5]); return { y: q.y * s.h, u: s.h / q.high, most: p.most }; };
  const strike = (big: boolean) => { struck[big ? 1 : 0] = 0; api.sound(big ? 'boom' : 'tok'); }, perform = (after: number) => { lit = beats.map(() => 9); play = { q: -after, at: rhythm(beats).at, n: 0 }; };
  const settle = () => { const k = mark.n ?? 0; if (over || told === k) return; const r = verdict(steer, api.me, k, beats, now); if (r.state === 'going') return; told = k; if (r.state === 'right') api.right(); else api.wrong(tapsSaid(taps)); };
  const tap = (big: boolean) => { if (over || told === (mark.n ?? 0)) return; const more = tapOnto(steer, api.me, mark.n ?? 0, beats, big, now); if (more) api.steer(more); };
  const stage = (c: Cutter) => {
    const { l, t, r, b } = c.all, mid = s.w / 2, d = drumAt(1), foot = d.y + d.high, floor = foot - d.high * 0.42, W = s.w, reach = Math.max(r - mid, mid - l);
    // Rays of paper behind the band.
    c.fill('#f6cf78'); for (let i = 0; i < 24; i += 2) { const a = (i / 24) * 6.2832, k = 2400; c.poly([[mid, floor - 60], [mid + Math.cos(a) * k, floor - 60 + Math.sin(a) * k], [mid + Math.cos(a + 0.2618) * k, floor - 60 + Math.sin(a + 0.2618) * k]], C.yellow, 0); }
    c.disc(mid, floor - 40, W * 0.34, C.peach, 1).disc(mid, floor - 40, W * 0.26, '#f4a37f', 0);
    c.land(C.clay, () => floor, 2); for (let i = 0; i < 9; i++) c.strip((g) => { g.moveTo(l, floor + 26 + i * i * 9); g.lineTo(r, floor + 26 + i * i * 9); }, '#cb7a4d', 3, 0);
    const front = s.h + (s.tall ? 6 : 0); if (b > front) { c.land(C.brick, () => front, 2); for (let x = Math.floor(l / 90) * 90 + 45; x < r; x += 90) c.disc(x, front + 34, 14, C.yellow, 1);
      // Those who came to listen.
      c.land(C.plum, () => front + 78, 2); for (let q = 0; q < 6; q++) for (let x = l - 40 + (q % 2) * 62; x < r + 60; x += 124) { const y = front + 160 + q * 104; if (y > b + 80) break; const n = Math.round(x + q * 7), k = scatter(n); if (k > 0.5) for (const e of [-1, 1]) if (k > 0.75) c.disc(x + e * 30, y - 34, 15, ['#5c4d93', '#7565b3'][q % 2], 1); else c.poly([[x + e * 40, y - 10], [x + e * 36, y - 58], [x + e * 8, y - 36]], ['#5c4d93', '#7565b3'][q % 2], 1); c.disc(x, y, 43, ['#5c4d93', '#7565b3'][q % 2], 1).rect(x - 52, y + 34, 104, 90, ['#5c4d93', '#7565b3'][q % 2], 34, 0); } }
    // The curtains at both sides, in folds, and the one along the top.
    const inner = s.tall ? W * 0.47 : W * 0.5, wide = Math.max(70, reach - inner + 30);
    for (const k of [-1, 1]) for (let i = 0; i < Math.ceil(wide / 44); i++) { const x = mid + k * (reach + 20 - i * 44), sway = Math.max(0, i - wide / 44 + 2) * 16; c.cut((g) => { g.moveTo(x + k * 40, t - 10); g.lineTo(x - k * 26, t - 10); g.quadraticCurveTo(x - k * (24 + sway), (t + foot) / 2, x - k * 14, foot + 20); g.lineTo(x + k * 40, foot + 20); g.closePath(); }, i % 2 ? C.red : C.rust, 1); }
    const top = s.tall ? -30 : -34; c.cut((g) => { g.moveTo(l - 10, t - 10); g.lineTo(l - 10, top); for (let x = l - 10; x < r + 90; x += 90) g.quadraticCurveTo(x + 45, top + 62, x + 90, top); g.lineTo(r + 90, t - 10); g.closePath(); }, C.rust, 3); c.strip((g) => { g.moveTo(l - 10, top); for (let x = l - 10; x < r + 90; x += 90) g.quadraticCurveTo(x + 45, top + 62, x + 90, top); }, C.yellow, 9, 1);
  };
  const drum = (i: number) => { const { rx, ry, high } = drumAt(i), [light, dark] = DYE[i]; return s.piece(`drum${i}${s.tall}`, [-rx - 16, -ry - 12, rx + 16, high + ry + 16], (c) => {
    const side = (g: CanvasRenderingContext2D) => { g.moveTo(-rx, 0); g.lineTo(-rx, high); g.ellipse(0, high, rx, ry, 0, Math.PI, 0, true); g.lineTo(rx, 0); g.closePath(); };
    c.cut(side, light, 3).inside(side, () => { c.g.globalAlpha = 0.55; c.rect(0, -ry, rx, high + ry * 3, dark, 0, 0); c.g.globalAlpha = 1; for (let k = -4; k < 5; k++) c.strip((g) => { const X = (n: number) => Math.sin((n / 5) * 1.571) * rx, Y = (n: number) => Math.cos((n / 5) * 1.571) * ry; g.moveTo(X(k), Y(k) + 12); g.lineTo(X(k + 0.5), high + Y(k + 0.5) - 8); g.lineTo(X(k + 1), Y(k + 1) + 12); }, C.cream, 4.5, 0); });
    const ring = (y: number) => (g: CanvasRenderingContext2D) => { g.ellipse(0, y, rx + 2, ry, 0, Math.PI, 0, true); }; c.strip(ring(high - 4), C.yellow, 16, 1).strip(ring(6), C.yellow, 18, 1).disc(0, 0, rx + 8, C.yellow, 1, ry + 5).disc(0, 0, rx - 5, C.card, 0, ry - 5);
    c.rect(-rx * 0.8, high * 0.5 + ry * 0.62 - 36, rx * 1.6, 78, C.cream, 8, 1).words(i ? 'strong' : 'light', 0, high * 0.5 + ry * 0.62 + 3, rx * 1.5, 70, { most: 58 });
  }); };
  return {
    shape: () => { if (!ready) return; stand(); api.hits(over ? [] : hits); },
    load: (i, _from, m) => { ready = true; stand(); beats = beatsOf(words[baseOf(i)].c); mark = m; over = m.r ? 'right' : m.x ? 'missed' : ''; clean(); steer = null; shown = 0; told = -1; play = null; wait = 0; sad = 0; party = 9; lit = beats.map(() => 9); api.hits(over ? [] : hits); },
    steer: (m) => {
      const next = tapsIn(m, mark.n ?? 0); if (over || !m || !next.length) return;
      // Two people began at once: the one that is kept is played from its start.
      if (m.u !== by) shown = 0; steer = m; by = m.u; taps = next; for (let i = shown; i < taps.length; i++) strike(taps[i].big); shown = taps.length;
    },
    change: (m, before) => {
      mark = m; if ((m.n ?? 0) > (before.n ?? 0)) { sad = 0.01; shown = 0; if (!m.x) { api.sound('wrong'); wait = 1; } }
      if (m.r && !before.r) { over = 'right'; api.sound('word'); perform(0.45); } else if (m.x && !before.x) { over = 'missed'; api.sound('lost'); perform(0.6); }
      if (over) api.hits([]);
    },
    press: (id) => tap(id === 'big'), move: (to) => { if (to === 'left') tap(false); if (to === 'right') tap(true); },
    tick: (dt, g) => {
      if (!ready) return; now = g; party += dt; settle();
      if (wait > 0 && (wait -= dt) <= 0 && !over) { clean(); sad = 0; api.listen(); } if (sad && (sad += dt) > 1.1) { sad = 0; if (!shown) clean(); }
      if (play) {
        play.q += dt; while (play.n < play.at.length && play.q >= play.at[play.n]) { lit[play.n] = 0; strike(!!beats[play.n]?.strong); play.n++; }
        if (play.n >= play.at.length && play.q > play.at[play.at.length - 1] + 0.55) { play = null; api.listen(); if (over === 'right') party = 0; }
      }
      s.scene('stage:' + s.tall, stage); const { y, u, most } = row();
      [0, 1].forEach((i) => {
        struck[i] += dt; const { x, y: Y, rx, ry } = drumAt(i), k = struck[i] < 0.3 ? 1 - struck[i] / 0.3 : 0, size = (i ? 1.12 : 0.98) * (s.tall ? 0.86 : 1) * 0.9, who = WHO[i], glad = over === 'right' && !calm ? Math.abs(Math.sin(now * 7 + i)) * 12 : 0, head = Y - ry - 46 * size - glad;
        s.put(s.piece('player' + i, [-90, -130, 90, 262], (c) => friend(c, who, 110)), x, head, { size, turn: sad && !calm ? shake(sad * 0.45, false) * 0.12 : calm ? 0 : Math.sin(now * 2 + i * 2) * 0.03 });
        s.put(drum(i), x, Y + k * 5, { sx: 1 + k * 0.025, sy: 1 - k * 0.03 });
        if (struck[i] < 0.5) { const q = struck[i] / 0.5; s.g.save(); s.g.globalAlpha = (1 - q) * 0.9; s.g.strokeStyle = C.cream; s.g.lineWidth = 9 * (1 - q) + 2; s.g.beginPath(); s.g.ellipse(x, Y, rx * (0.3 + q * 0.9), ry * (0.3 + q * 0.9), 0, 0, 6.2832); s.g.stroke(); s.g.restore(); }
        // The sticks, and the paws that hold them.
        for (const h of [-1, 1]) { const down = k * (h > 0 ? 1 : 0.5), px = x + h * 66 * size, py = Y - ry - 4 - 14 * size - glad * 0.5; s.put(s.piece('stick' + i, [-10, -14, 14, 96], (c) => { c.rect(-4, 0, 8, 74, C.brick, 4, 1).disc(0, 78, 11, i ? C.cream : C.yellow, 1).disc(0, 0, 14, COAT[who][0], 1); }), px, py, { size: size * (i ? 1.05 : 0.9), turn: h * (1.05 - down * 0.62) }); }
      });
      // A counter for each tap, or the syllables of the word with the strong one larger.
      if (!over) { const n = taps.length, step = Math.min(1.9, (most * 0.78) / Math.max(1, n)) * u; taps.forEach((t, i) => { const age = Math.max(0, now - t.t), k = calm ? 1 : Math.min(1, age / 0.12) * (1 + Math.max(0, 0.35 - age) * 1.2), R = (t.big ? 0.46 : 0.27) * u * 1.5; s.put(s.piece('beat' + t.big + s.tall, [-R, -R, R, R], (c) => { const [a, b] = DYE[t.big ? 1 : 0]; c.disc(0, 0, R, C.cream, 2).disc(0, 0, R * 0.8, a, 0).inside((q) => q.arc(0, 0, R * 0.8, 0, 6.2832), () => { c.g.globalAlpha = 0.55; c.rect(0, -R, R, R * 2, b, 0, 0); c.g.globalAlpha = 1; }); }), s.w / 2 + (i - (n - 1) / 2) * step + (sad && !calm ? Math.sin(sad * 45) * 5 * clamp(1 - sad * 2, 0, 1) : 0), y + (sad ? ease(sad / 0.9) * 40 : 0), { size: k, alpha: sad ? 1 - ease((sad - 0.4) / 0.5) : 1 }); }); }
      else {
        const wide = beats.map((b) => Math.max(1.15, 0.62 * b.s.length + 0.5) * (b.strong ? 1.3 : 1)), all = wide.reduce((a, b) => a + b, 0) + (beats.length - 1) * 0.16, k = Math.min(1, most / all); let x = s.w / 2 - (all * k * u) / 2;
        beats.forEach((b, i) => { lit[i] += dt; const w = wide[i] * k * u, h = (b.strong ? 1.5 : 1.02) * Math.min(1, k + 0.15) * u * 1.12, up = lit[i] < 0.5 ? Math.sin((lit[i] / 0.5) * Math.PI) : 0; s.put(s.piece(`syllable${b.s}${b.strong}${Math.round(w)}`, [-w / 2, -h / 2, w / 2, h / 2], (c) => { c.rect(-w / 2, -h / 2, w, h, b.strong ? C.red : C.teal, 10, 3).rect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, b.strong ? '#fbe0a0' : C.cream, 6, 0).words(b.s, 0, 0, w - 26, h - 18, { most: (b.strong ? 74 : 52) * 1.4 }); }), x + w / 2, y - (calm ? 0 : up * 26), { size: 1 + up * (calm ? 0.05 : 0.16), turn: (scatter(i + 2) - 0.5) * 0.05 }); x += w + 0.16 * k * u; });
        if (over === 'right') s.bits(s.w / 2, y, party, { n: 34, r: 340 });
      }
    },
  };
}
