import { beastAt, beastHit, inSight, pastEdge, SAFARI, safariPlan, seenAt, signAt, signSize, signUp, strollAt } from '../places';
import { baseOf, wordsOf, type MiniMark } from '../rules';
import { herd, walkTime, WALK } from '../soundRules';
import type { Hit, World } from '../world';
import { grass } from './parts';
import { C, clamp, ease, scatter, shake, type Cutter, type Sheet } from './sheet';

// Sound safari, simple: paper animals walk across a savannah with their words held up over them, and the one that was heard is
// photographed. Where they walk is worked out in places.ts, the same as in the other looks (three/safari.ts).

type Beast = { coat: string; dark: string; hip: [number, number]; legs: [number, number]; body: (c: Cutter) => void };
const eye = (c: Cutter, x: number, y: number) => c.disc(x, y, 5.6, C.ink, 0).disc(x + 1.8, y - 2, 1.8, C.cream, 0);
/** Each looks to the right, with its feet at 0. hip: where the back and the front legs are; legs: how long and how wide. */
const BEASTS: Beast[] = [
  { coat: '#9db3c4', dark: '#7f97ab', hip: [-58, 34], legs: [72, 38], body: (c) => {
    c.strip('M-92-128Q-118-112-112-80', '#7f97ab', 8, 1).cut('M-98-122C-98-196-40-214 14-204 60-200 72-150 66-96 58-52-66-48-88-74Q-98-92-98-122Z', '#9db3c4', 2);
    c.strip('M96-150Q132-128 126-78 122-44 138-34', '#9db3c4', 25, 1).disc(74, -156, 50, '#9db3c4', 2).cut('M84-122Q104-104 122-112 112-96 92-100Z', C.cream, 1).cut('M44-196C10-206-6-168 8-132 20-104 52-108 58-130 66-156 66-190 44-196Z', '#7f97ab', 1); eye(c, 90, -166); } },
  { coat: C.yellow, dark: C.gold, hip: [-54, 24], legs: [98, 20], body: (c) => {
    c.strip('M-76-138Q-96-118-90-92', C.gold, 6, 1).disc(-90, -88, 8, C.brick, 0).cut('M-82-126C-80-166-20-168 18-164L62-240Q84-252 92-230L58-128C48-92-40-84-66-92Q-82-98-82-126Z', C.yellow, 2);
    for (const [x, y, r] of [[-56, -130, 11], [-28, -146, 9], [-20, -112, 12], [8, -134, 11], [36, -124, 9], [38, -164, 9], [54, -194, 8], [66, -220, 6]]) c.disc(x, y, r, C.brick, 0, r * 0.82);
    c.strip('M72-254L70-272M84-254L86-272', C.brick, 5, 0).cut('M58-240Q52-262 78-262 104-262 122-240 130-222 112-218 82-216 66-222 58-228 58-240Z', C.yellow, 1).cut('M58-252Q36-262 34-246 44-236 60-242Z', C.gold, 1).disc(114, -229, 3, C.brick, 0); eye(c, 88, -244); } },
  { coat: C.cream, dark: C.off, hip: [-54, 34], legs: [80, 21], body: (c) => {
    const skin = 'M-86-120C-86-166-30-168 24-160L54-214Q76-232 92-212L122-176Q126-160 108-158L84-164 70-108C58-74-52-74-72-88Q-86-98-86-120Z';
    c.strip('M-82-136Q-104-120-98-88', C.ink, 7, 1).cut(skin, C.cream, 2).inside(skin, () => { for (let i = 0; i < 7; i++) c.poly([[-74 + i * 21, -176], [-62 + i * 21, -176], [-70 + i * 20, -78]], C.ink, 0); for (let i = 0; i < 4; i++) c.poly([[34 + i * 13, -178 - i * 12], [92, -160 - i * 14], [38 + i * 12, -186 - i * 12]], C.ink, 0); c.disc(116, -166, 19, C.slate, 0); });
    c.cut('M20-164L48-222Q62-240 76-228L62-206 40-160Z', C.ink, 1).poly([[62, -222], [60, -246], [76, -226]], C.cream, 1); eye(c, 90, -190); } },
  { coat: '#e9b04a', dark: C.gold, hip: [-58, 20], legs: [66, 27], body: (c) => {
    c.strip('M-84-116Q-124-124-120-160', '#e9b04a', 8, 1).disc(-120, -166, 13, C.brick, 1).cut('M-88-108C-88-150-40-152 20-146 54-140 56-60 30-56-44-52-70-54-88-74Z', '#e9b04a', 2);
    c.cut((g) => { for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.2832, x = 60 + Math.cos(a) * 48, y = -142 + Math.sin(a) * 48; g.moveTo(x + 23, y); g.arc(x, y, 23, 0, 6.2832); } g.moveTo(110, -142); g.arc(60, -142, 50, 0, 6.2832); }, C.brick, 2);
    c.disc(64, -140, 41, '#f4c464', 1).disc(78, -124, 20, C.cream, 0, 15).poly([[74, -136], [92, -136], [84, -125]], C.ink, 0).strip('M72-117Q80-110 84-120 90-111 97-119', C.ink, 3, 0); eye(c, 52, -148); eye(c, 84, -152); } },
  { coat: C.lilac, dark: C.purple, hip: [-64, 26], legs: [44, 38], body: (c) => {
    c.strip('M-100-100Q-116-96-112-80', C.purple, 7, 1).cut('M-106-92C-106-168-46-172 6-164 52-156 60-90 48-52 30-28-76-26-94-46Z', C.lilac, 2);
    c.cut('M18-160Q34-176 48-172L52-162Q80-166 92-138 128-136 128-104 126-70 78-70 30-72 20-104Z', C.lilac, 2).disc(38, -170, 11, C.purple, 1).disc(108, -124, 4, C.plum, 0).disc(120, -120, 4, C.plum, 0).rect(98, -80, 9, 14, C.cream, 2, 1).strip('M78-84Q104-74 126-90', C.plum, 3.4, 0); eye(c, 70, -140); } },
];
export function safari(s: Sheet): World {
  const { api } = s, { calm } = api, words = wordsOf(api.game);
  type Walker = { word: string; kind: number; hit: Hit; x: number; out: number; shy: number };
  const walkers: Walker[] = Array.from({ length: WALK.most }, (_, i) => ({ word: '', kind: i, x: -1, out: 0, shy: 9, hit: { id: 'a' + i, label: '', x: -1, y: 0.6, w: 0.3, h: 0.5, key: String(i + 1) } }));
  let index = 0, from = 0, walk = 0, start = 0, long = 1, to: 1 | -1 = 1, over: '' | 'right' | 'missed' = '', done = 9, now = 0, tried: string[] = [], mark: MiniMark = {}, aim: { w: Walker; q: number } | null = null, again = 0, ready = false;
  const plan = () => safariPlan(s.tall), past = () => pastEdge(api.zones()), say = () => api.hits(over ? [] : walkers.filter((w, i) => w.word && !tried.includes(w.word) && inSight(i, w.x, s.tall, past())).map((w) => w.hit));
  const place = () => walkers.forEach((w, i) => { if (!w.word) return; w.x = strollAt(i, now - start, to, s.tall, walkers.filter((q) => q.word).length); Object.assign(w.hit, beastHit(i, w.x, s.tall, past())); });
  /** Every word on the walk in one size: as large as the longest can be. */
  const oneFor = (w: number, h: number) => Math.min(96, ...walkers.filter((x) => x.word).map((x) => s.fit(x.word, w - Math.min(26, w * 0.09) * 2, h * 0.82, { most: 96, lines: 2 }).size));
  const setWalk = (k: number) => {
    walk = k; start = from + WALK.lead; for (let j = 0; j < k; j++) start += walkTime(herd(words, index, j, api.seed).signs.length) + WALK.rest;
    const h = herd(words, index, k, api.seed); to = h.to; long = walkTime(h.signs.length);
    walkers.forEach((w, i) => { w.kind = (i + index * 2 + k * 3) % BEASTS.length; w.word = h.signs[i] ?? ''; w.out = 0; w.shy = 9; w.hit.label = w.word; }); place();
  };
  /** One animal, its feet here. t: how far into its steps it is; null: it stands. */
  const animal = (kind: number, x: number, y: number, size: number, way: 1 | -1, t: number | null, turn = 0) => {
    const b = BEASTS[kind], [long, wide] = b.legs, bob = t === null ? 0 : Math.abs(Math.sin(t)) * 4 * size;
    const leg = (far: boolean) => s.piece(`leg${kind}${far}`, [-wide, -14, wide, long + 8], (c) => { c.rect(-wide / 2, -12, wide, long + 12, far ? b.dark : b.coat, wide * 0.3, 1).rect(-wide / 2, long - 11, wide, 11, kind === 0 || kind === 4 ? C.cream : C.slate, 4, 0); });
    for (const far of [true, false]) { if (!far) s.put(s.piece('beast' + kind, [-140, -290, 150, 10], b.body), x, y - bob, { size, sx: way, turn }); b.hip.forEach((h, i) => s.put(leg(far), x + (h + (far ? 20 : 0)) * size * way, y - long * size - (far ? 3 : 0), { size, turn: t === null ? 0 : Math.sin(t + (i ? 0 : 1.6) + (far ? 3.14 : 0)) * 0.26 * way })); }
  };
  const plain = (c: Cutter) => {
    const y0 = seenAt(plan().cam, [0, SAFARI.ground, 0]).y * s.h, { l, r, b } = c.all, hz = s.tall ? 420 : y0 - 160;
    c.fill('#f7dcae').land('#f3cf97', (x) => hz - 200 + Math.sin(x / 240) * 26, 0).disc(s.w * 0.74, hz - 70, 118, C.peach); for (let i = 0; i < 6; i++) if (i % 2 || s.all.t < -50) c.cloud(l + (i + 0.5) * ((r - l) / 6), s.tall ? 120 + (i % 3) * 60 - (i % 2) * 120 : 70 + (i % 3) * 34, 0.6 + (i % 3) * 0.14, C.cream);
    c.land('#d9b77c', (x) => hz - 34 + Math.sin(x / 150 + 1) * 30 + Math.sin(x / 61) * 8).land('#c7cf8a', (x) => hz + 18 + Math.sin(x / 200 + 3) * 16);
    // Flat-topped trees far off.
    const acacia = (x: number, y: number, k: number) => c.at(x, y, () => { c.strip('M0 6Q-6-40 4-70L-34-104M4-70L38-108', C.brick, 9, 1).cut('M-86-104Q-80-136-40-134-20-156 16-146 60-152 70-128 96-122 88-102Z', C.deep, 2).cut('M-58-122Q-40-142-10-136 20-148 50-128Z', C.wood, 0); }, { size: k });
    for (let i = 0; i < 5; i++) { const x = l + (i + 0.35 + scatter(i) * 0.4) * ((r - l) / 5); acacia(x, hz + 26 + (i % 2) * 14, 0.9 + scatter(i + 4) * 0.5); }
    if (s.tall) { const y = seenAt(plan().cam, [0, SAFARI.ground + SAFARI.tall.lanes[1].up, SAFARI.tall.lanes[1].z]).y * s.h; c.land('#e3c06d', (x) => y - 12 + Math.sin(x / 130) * 6); for (let i = 0; i < 14; i++) grass(c, l + scatter(i + 60) * (r - l), y + 30 + scatter(i) * 40, 0.6, '#c9a24c'); }
    c.land(C.yellow, (x) => y0 - 26 + Math.sin(x / 170 + 2) * 6); for (let i = 0; i < 16; i++) grass(c, l + scatter(i + 20) * (r - l), y0 + 14 + scatter(i + 7) * 60, 0.7, i % 3 ? C.gold : C.leaf);
    for (let n = 0, y = y0 + 96; y < b + 40; n++, y += 170) { c.land(['#e5a945', C.clay, C.brick][Math.min(2, n)], (x) => y + Math.sin(x / 150 + n * 2) * 9); for (let i = 0; i < 9; i++) { const x = l + scatter(i + n * 11 + 31) * (r - l), Y = y + 50 + scatter(i * 7 + n) * 90; if (i % 3) grass(c, x, Y, 0.9, [C.leaf, C.gold, C.clay][Math.min(2, n)]); else c.cut((g) => g.ellipse(x, Y, 34, 20, 0, Math.PI, 0), C.off, 1); } }
  };
  const showPhoto = () => { const k = calm ? 1 : ease((done - 0.12) / 0.5), pop = calm ? 1 : 1 + Math.sin(Math.min(1, done / 0.75) * Math.PI) * 0.08, w = walkers.find((x) => x.word === words[baseOf(index)].w), size = (s.tall ? 1.02 : 1) * (0.6 + 0.4 * k) * pop, X = s.w / 2, Y = s.h * 0.5 + (1 - k) * 460, turn = (over === 'right' ? -0.04 : 0.05) + (calm ? 0 : Math.sin(now * 1.6) * 0.008);
    s.at(X, Y, () => {
      s.put(s.piece('photo', [-200, -250, 200, 250], (c) => { c.rect(-196, -246, 392, 492, C.cream, 8, 3).inside((g) => g.rect(-174, -224, 348, 330), () => { c.rect(-174, -224, 348, 330, C.sky, 0, 0).disc(104, -156, 38, C.yellow, 1).cut('M-180 20Q-90-30 0 14T180 0V120H-180Z', C.hill, 1).cut('M-180 72Q-60 46 40 70T180 62V120H-180Z', C.yellow, 1); }); }), 0, 0);
      animal(w?.kind ?? 0, -8, 84, 0.98, 1, null); s.put(s.label(words[baseOf(index)].w, 340, 96, { most: 58, fill: C.cream, sh: 0, r: 0 }), 0, 174); if (over === 'right') s.put(s.piece('tick', [-30, -30, 30, 30], (c) => { c.disc(0, 0, 27, C.wood, 1).strip('M-12 1L-3 11 14-10', C.cream, 7, 0); }), 180, -228);
    }, { turn, size });
    if (over === 'right') s.bits(X, Y - 60, done - 0.4, { n: 34, r: 340 }); };
  return {
    shape: () => { if (!ready) return; place(); say(); },
    load: (i, f, m) => { ready = true; index = i; from = f; mark = m; tried = m.w ?? []; over = m.r ? 'right' : m.x ? 'missed' : ''; done = over ? 1 : 9; aim = null; again = 0; setWalk(m.h ?? 0); say(); },
    change: (m, before) => {
      mark = m; tried = m.w ?? [];
      if ((m.n ?? 0) > (before.n ?? 0)) { const w = walkers.find((x) => x.word === tried[tried.length - 1]); if (w) { w.shy = 0; aim = { w, q: 0 }; } api.sound('wrong'); if (!m.x) again = 0.9; }
      if (m.r && !before.r) { over = 'right'; done = 0; const w = walkers.find((x) => x.word === words[baseOf(index)].w); if (w) aim = { w, q: 0 }; api.sound('word'); again = 0.7; }
      else if (m.x && !before.x) { over = 'missed'; done = 0; api.sound('lost'); again = 0.7; }
      else if ((m.h ?? 0) > (before.h ?? 0)) { api.sound('caught'); setWalk(m.h ?? 0); again = 0.5; }
      say();
    },
    press: (id) => { const w = walkers.find((x) => x.hit.id === id); if (!w?.word || over || tried.includes(w.word)) return; api.sound('shutter'); if (w.word === words[baseOf(index)].w) api.right(); else api.wrong(w.word); },
    tick: (dt, g) => {
      if (!ready) return; now = g;
      // Every one of them has gone by. The screens all see it at the same moment, and it counts once.
      if (!over) { place(); say(); if (now - start > long && (mark.h ?? 0) === walk) api.caught(); }
      s.scene('plain:' + s.tall, plain); const p = plan();
      // Those on the bank behind come first.
      walkers.map((w, i) => ({ w, i })).sort((a, b) => (b.i % p.lanes.length) - (a.i % p.lanes.length)).forEach(({ w, i }) => {
        if (!w.word || (over && w.word === words[baseOf(index)].w) || w.x < -0.5 || w.x > 1.5) return;
        w.shy += dt; w.out += ((tried.includes(w.word) ? 1 : 0) - w.out) * Math.min(1, dt * 5);
        const { at } = beastAt(i, w.x, s.tall), feet = seenAt(p.cam, at), X = feet.x * s.w, Y = feet.y * s.h, b = signAt(i, w.x, s.tall), up = signUp(i, w.x, s.tall, past()), size = signSize(up), sw = (b.r - b.l) * s.w, sh = (b.b - b.t) * s.h, sy = ((b.t + b.b) / 2) * s.h + (1 - up) * 90 + w.out * 24, k = (Y - b.b * s.h) / 262 * 0.98, turn = (calm ? 0 : Math.sin(now * 3.1 + i) * 0.014) + w.out * 0.07 + shake(w.shy, calm) * 0.05;
        if (up > 0.02) for (const q of [-1, 1]) s.put(s.piece('pole', [-6, 0, 6, 150], (c) => c.rect(-5, 0, 10, 150, C.brick, 4, 1)), X + q * sw * 0.2 * size, sy + sh * 0.3 * size, { size: size * Math.min(1, k) });
        animal(w.kind, X, Y, k, to, calm ? 0.4 : now * 5.2 + i, shake(w.shy, calm) * 0.05);
        if (up > 0.02) s.put(s.label(w.word, sw - 6, sh - 6, { how: tried.includes(w.word) ? 'wrong' : 'plain', most: oneFor(sw - 6, sh - 6), sh: 2, lines: 2 }), X, sy, { size, turn, alpha: clamp(up * 3, 0, 1) });
      });
      if (again > 0 && (again -= dt) <= 0) api.listen();
      // The learner, with the camera.
      const R = s.tall ? 50 : 40, fx = R + 26, fy = s.h - R - (s.tall ? 14 : 8) - (over === 'right' && !calm ? Math.abs(Math.sin(done * 7)) * 18 * clamp(2 - done, 0, 1) : 0);
      s.put(s.face(api.me, R), fx, fy); s.put(s.piece('camera', [-46, -34, 46, 34], (c) => { c.rect(-14, -32, 28, 14, C.hot, 4, 1).rect(-42, -24, 84, 54, C.slate, 9, 2).disc(0, 3, 20, C.cream, 1).disc(0, 3, 14, C.sea, 0).disc(-4, -2, 4, C.cream, 0); }), fx + R * 0.55, fy + R * 0.62, { size: R / 56, turn: -0.06 });
      if (aim) {
        aim.q += dt; const h = aim.w.hit, w = Math.min(h.w, 0.4) * s.w, high = h.h * s.h, k = 1 + (1 - ease(aim.q / 0.16)) * 0.3;
        if (aim.q < 0.55) s.at(h.x * s.w, h.y * s.h, () => { const { g: q } = s; q.strokeStyle = C.cream; q.lineWidth = 7; q.lineCap = 'round'; q.beginPath(); for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = (a * w) / 2, y = (b * high) / 2; q.moveTo(x - a * 34, y); q.lineTo(x, y); q.lineTo(x, y - b * 34); } q.stroke(); }, { size: k });
        const lit = calm ? 0 : Math.max(0, 0.42 - Math.abs(aim.q - 0.12) * 3); if (lit) { const a = s.all; s.g.globalAlpha = lit; s.g.fillStyle = '#fff'; s.g.fillRect(a.l, a.t, a.r - a.l, a.b - a.t); s.g.globalAlpha = 1; }
        if (aim.q > 0.8) aim = null;
      }
      if (over) { done += dt; showPhoto(); }
    },
  };
}
