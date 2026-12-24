import * as T from 'three';
import { clamp, ease, group, mesh, type Kit } from '../../minigames/three/kit';
import type { Light } from '../../minigames/three/open';
import type { Stage } from '../../minigames/three/stage';
import type { Sound } from '../../minigames/sound';
import { backTexture, CARD_H, cardShape, Faces, type Face } from './cards';
import { eveningSetting } from './evening';
import { jettySetting } from './jetty';
import { handPlaces, type Box, type TableLayout } from './layout';

// A card table in 3D, for Go fish: the other players round it with their cards, and your own in front of you. It knows
// nothing of the rules. It is told how things stand (`show`) and moves the cards from where they were to where they
// are now; what is said, chosen and pressed is laid over it by FishTable.tsx, at the places it says (`placed`).
// Two settings share it: a table on a jetty (jetty.ts) and one at a café in the evening (evening.ts).

export type SeatView = { id: string; name: string; note: string; wins: number; cards: number; /** Whose move it is, and who is being asked. */ now: boolean; asked: boolean; face: CanvasImageSource | null; colour: string };
export type TableView = {
  round: number; /** The cards have just been dealt. */ fresh: boolean; seats: SeatView[];
  hand: string[]; chosen: string; /** The family on the table at the end of a round. */ family: string[]; winner: string;
  /** Who is speaking: everyone looks at them. '' is the person here. */ speaker: string | null;
  /** What somebody has just said or done, once for each `key`. */ mood: { key: string; seat: string; is: 'yes' | 'no' | 'win' } | null;
};
export type TableApi = { calm: boolean; accent: string; sound: (s: Sound) => void; face: (id: string) => { key: string; face: Face }; /** Where each player is on the screen: all of them, and the middle of their face. */ placed: (seats: Record<string, Box & { fx: number; fy: number }>) => void };
export type TableWorld = { lay: (l: TableLayout) => void; show: (v: TableView) => void; repaint: () => void; tick: (dt: number, now: number) => void };
/** Somebody at the table, or their chair. */
export type Sitter = { g: T.Object3D; look?: (at: T.Vector3 | null, here: T.Vector3, turn: number) => void; mood?: (m: 'yes' | 'no' | 'win' | 'still') => void; tick?: (dt: number, now: number) => void };
export type Setting = {
  sitter: (n: number) => Sitter; /** Where the cards and the name stand in front of a player, from their seat. */
  fan: { y: number; z: number; tilt: number; size: number }; tag: { z: number; tilt: number; board: (w: number, h: number) => T.Object3D };
  /** How high the middle and the top of a face are. */ face: number; top: number; /** Half as wide as they are. */ wide: number; ring: number;
  bend: number; lit: number; cheer: (at: T.Vector3) => void; tick: (dt: number, now: number) => void;
};
type Slot = { p: T.Vector3; q: T.Quaternion; s: number };
type Card = { o: T.Mesh; id: string; from: Slot; to: Slot; k: number; wait: number; long: number; arc: number; early: boolean; loud: boolean };

const Q = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z)), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
const turnOn = (axis: T.Vector3, a: number) => new T.Quaternion().setFromAxisAngle(axis, a);

export const TABLES: Record<'young' | 'adult', Light & { look: 'young' | 'adult'; make: (stage: Stage<TableApi>) => TableWorld }> = {
  young: { look: 'young', glow: [0.14, 0.5, 0.97], around: 0.24, make: (s) => cardTable(s, jettySetting(s)) },
  adult: { look: 'adult', glow: [0.26, 0.55, 1.02], around: 0.1, make: (s) => cardTable(s, eveningSetting(s)) },
};

function cardTable(stage: Stage<TableApi>, set: Setting): TableWorld {
  const { scene, kit, api, cam } = stage, shape = cardShape(kit, set.bend), faces = new Faces(kit, api.face, api.accent, set.lit);
  const back = kit.keep(new T.MeshStandardMaterial({ map: backTexture(kit, kit.look, api.accent), roughness: 0.5, envMapIntensity: 0.6 })), edge = kit.mat('#fff8ea', { rough: 0.8, coat: 0 }), blank = edge;
  const zones = new Map<string, Card[]>(), players = new Map<string, { s: Sitter; tag: Tag; at: T.Vector3; turn: number; angle: number }>(), sitters: Sitter[] = [];
  let l: TableLayout | null = null, v: TableView | null = null, mood = '', order = '', tw = 1.7;

  // Cards --------------------------------------------------------------------------------
  const deck = (n: number): Slot => ({ p: new T.Vector3(0, 0.03 + n * 0.022, 0.9), q: Q(Math.PI / 2, 0, 0.12), s: 0.8 });
  const make = (at: Slot): Card => { const o = new T.Mesh(shape, [blank, back, edge]); o.castShadow = o.receiveShadow = true; o.position.copy(at.p); o.quaternion.copy(at.q); o.scale.setScalar(at.s); scene.add(o); return { o, id: '', from: at, to: at, k: 1, wait: 0, long: 1, arc: 0, early: false, loud: false }; };
  const face = (c: Card, id: string) => { c.id = id; (c.o.material as T.Material[])[0] = id ? faces.material(id) : blank; };
  const go = (c: Card, to: Slot, long: number, arc: number, wait = 0, loud = false, early = false) => {
    if (c.to.p.distanceToSquared(to.p) < 1e-6 && Math.abs(c.to.s - to.s) < 1e-4 && Math.abs(c.to.q.dot(to.q)) > 0.99999) return;
    c.from = { p: c.o.position.clone(), q: c.o.quaternion.clone(), s: c.o.scale.x }; Object.assign(c, { to, k: 0, wait, long, arc, loud, early });
    if (api.calm) { c.k = 0; c.long = 0.01; c.wait = 0; c.arc = 0; }
  };
  /** A place on the screen, this far from the eye, turned to face it: the cards in your own hand. */
  const held = (x: number, y: number, w: number, far: number, turn = 0): Slot => {
    const u = (2 * far * Math.tan((cam.fov * Math.PI) / 360)) / l!.h, p = new T.Vector3((x - l!.w / 2) * u, -(y - l!.h / 2) * u, -far).applyMatrix4(cam.matrixWorld);
    return { p, q: cam.quaternion.clone().multiply(turnOn(Z, turn)), s: w * u };
  };
  const slots = (zone: string, n: number): Slot[] => {
    if (!l || !v) return [];
    if (zone === 'me') { const chosen = v.hand.indexOf(v.chosen); return handPlaces(l, n, chosen).map((p, i) => held(p.x, p.y, p.w, i === chosen ? 1.7 : 1.9 - i * 0.006, i === chosen ? 0 : -(i - (n - 1) / 2) * 0.012)); }
    if (zone === 'family') {
      if (l.how !== 'tall') return handPlaces(l, n, -1).map((p, i) => { const s = held(p.x, p.y, p.w, 1.9 - i * 0.004); s.q.multiply(turnOn(X, -0.1)); return s; });
      const w = Math.min(130, (l.w - 40) / 4.24, (l.talk.y + l.talk.h - l.plate.y - l.plate.h) / 1.75), y = l.talk.y + l.talk.h - w * 0.72;
      return Array.from({ length: n }, (_, i) => { const s = held(l!.w / 2 + (i - (n - 1) / 2) * w * 1.07, y, w, 2.6 - i * 0.004); s.q.multiply(turnOn(X, -0.16)); return s; });
    }
    const who = players.get(zone); if (!who) return [];
    const { fan } = set, step = Math.min(0.2, 0.86 / Math.max(1, n)), seat = turnOn(Y, who.turn), reach = 1.5 * fan.size * CARD_H, gap = 0.012 + set.bend * 0.25 * fan.size; // far enough apart for the bend, so no card cuts through the next
    return Array.from({ length: n }, (_, i) => {
      const a = -(i - (n - 1) / 2) * step, q = seat.clone().multiply(turnOn(X, -fan.tilt));
      const p = new T.Vector3(-Math.sin(a) * reach, Math.cos(a) * reach - reach, gap * i).applyQuaternion(q).add(new T.Vector3(0, fan.y, fan.z).applyQuaternion(seat)).add(who.at);
      return { p, q: q.multiply(turnOn(Z, a)).multiply(turnOn(Y, Math.PI)), s: fan.size };
    });
  };
  const settle = (moved: Set<Card>, dealing: boolean) => {
    const mine = zones.get('me') ?? [], others = [...zones].filter(([z]) => z !== 'me' && z !== 'family'), at = new Map<Card, number>();
    if (dealing) { let n = 0; const all = [...others.map(([, c]) => c), mine]; for (let r = 0; r < 9; r++) for (const h of all) if (h[r]) at.set(h[r], n++); }
    for (const [zone, cards] of zones) slots(zone, cards.length).forEach((s, i) => { const c = cards[i], m = moved.has(c); c.o.receiveShadow = zone !== 'me' && zone !== 'family'; go(c, s, dealing ? 0.55 : m ? (zone === 'family' ? 0.9 : 1) : 0.32, dealing ? 0.5 : m ? 0.4 : 0, dealing ? 0.25 + (at.get(c) ?? 0) * 0.085 : zone === 'family' ? i * 0.16 : 0, dealing || m, zone === 'me' || zone === 'family'); });
  };

  // Players -------------------------------------------------------------------------------
  const seatAll = () => {
    if (!v || !l) return;
    const n = v.seats.length, half = l.how === 'tall' ? [0, 0.42, 0.6, 0.72, 0.86, 0.95][Math.min(5, n - 1)] : [0, 0.62, 1.02, 1.18, 1.26, 1.32][Math.min(5, n - 1)], R = set.ring;
    v.seats.forEach((x, i) => {
      const a = n > 1 ? -half + (2 * half * i) / (n - 1) : 0; let p = players.get(x.id);
      if (!p) { const s = sitters.find((y) => ![...players.values()].some((z) => z.s === y)) ?? (() => { const y = set.sitter(sitters.length); sitters.push(y); return y; })(); p = { s, tag: makeTag(kit, set), at: new T.Vector3(), turn: 0, angle: 0 }; players.set(x.id, p); scene.add(s.g, p.tag.o); }
      p.angle = a; p.at.set(Math.sin(a) * R, 0, -Math.cos(a) * R); p.turn = -a * 0.72; p.s.g.position.copy(p.at); p.s.g.rotation.y = p.turn;
    });
    for (const [id, p] of players) if (!v.seats.some((x) => x.id === id)) { scene.remove(p.s.g, p.tag.o); sitters.splice(sitters.indexOf(p.s), 1); players.delete(id); }
  };
  /** Stands the camera so that everyone fits in their part of the screen, and says where they are. */
  const look = () => {
    if (!v || !l) return;
    cam.fov = l.how === 'tall' ? 44 : 40; cam.aspect = l.w / l.h; cam.updateProjectionMatrix();
    const b = l.seats, box = { left: 0.03, right: 0.97, top: b.y / l.h, bottom: (b.y + b.h) / l.h }, dir: [number, number, number] = [0, l.how === 'tall' ? 0.42 : 0.33, 1];
    tw = l.how === 'tall' ? 1.9 : 1.7;
    // The names are read at any size: the boards grow as the picture gets smaller.
    for (let i = 0; i < 2; i++) {
      const pts: [number, number, number][] = [];
      for (const p of players.values()) { const t = tagAt(p); pts.push([p.at.x, set.top, p.at.z], [p.at.x - set.wide, 0.4, p.at.z], [p.at.x + set.wide, 0.4, p.at.z], [t.x - tw / 2, t.y - tw * 0.16, t.z], [t.x + tw / 2, t.y - tw * 0.16, t.z]); }
      if (!pts.length) pts.push([-4, 2, -3], [4, 0, 0]);
      stage.frame(pts, dir, box);
      const unit = Math.min(...[...players.values()].map((p) => { const t = tagAt(p); return Math.abs(stage.place(new T.Vector3(t.x + 0.5, t.y, t.z)).x - stage.place(new T.Vector3(t.x - 0.5, t.y, t.z)).x) * l!.w; }));
      const gap = players.size > 1 ? Math.min(...[...players.values()].map((p, k, all) => (k ? Math.abs(tagAt(p).x - tagAt(all[k - 1]).x) : 99))) : 9;
      tw = clamp(132 / Math.max(1, unit), 1.5, Math.min(2.6, gap * 0.96));
    }
    const out: Record<string, Box & { fx: number; fy: number }> = {}, px = (x: number, y: number, z: number) => { const s = stage.place(new T.Vector3(x, y, z)); return { x: s.x * l!.w, y: s.y * l!.h }; };
    for (const [id, p] of players) {
      const t = tagAt(p); p.tag.o.position.copy(t); p.tag.o.rotation.set(-set.tag.tilt, p.turn * 0.35, 0); p.tag.o.scale.setScalar(tw);
      const a = px(p.at.x, set.top, p.at.z), f = px(p.at.x, set.face, p.at.z), c = px(t.x, t.y - tw * 0.17, t.z), wide = Math.max(tw * 0.54, 0.95), r = px(t.x + wide, t.y, t.z), q = px(t.x - wide, t.y, t.z);
      out[id] = { x: q.x, y: a.y, w: r.x - q.x, h: c.y - a.y, fx: f.x, fy: f.y };
    }
    api.placed(out);
  };
  const tagAt = (p: { at: T.Vector3; turn: number }) => new T.Vector3(0, 0.03 + tw * 0.155, set.tag.z).applyQuaternion(turnOn(Y, p.turn)).add(p.at);
  const watch = () => {
    if (!v) return;
    const eye = v.speaker === null ? null : v.speaker === '' ? cam.position.clone().setY(1.6) : players.get(v.speaker)?.at.clone().setY(set.face) ?? null;
    for (const [id, p] of players) { const turn = v.seats.find((x) => x.id === id)?.now, asked = v.seats.find((x) => x.asked); p.s.look?.(id === v.speaker ? (asked && asked.id !== id ? players.get(asked.id)?.at.clone().setY(set.face) ?? null : cam.position.clone().setY(1.6)) : eye ?? (turn ? cam.position.clone().setY(1.6) : null), p.at, p.turn); }
  };

  return {
    lay: (next) => { l = next; seatAll(); look(); settle(new Set(), false); watch(); },
    repaint: () => { faces.again(); if (v) for (const x of v.seats) players.get(x.id)?.tag.set(x, api.accent, l?.how === 'tall'); },
    show: (next) => {
      const first = !v, dealt = !v || v.round !== next.round, ids = next.seats.map((x) => x.id).join('|') + (l?.how ?? ''); v = next;
      if (order !== ids) { order = ids; seatAll(); look(); }
      const moved = new Set<Card>(), pool: Card[] = [], want = new Map<string, string[] | number>([['me', next.hand], ['family', next.family], ...next.seats.map((x) => [x.id, x.cards] as [string, number])]);
      if (dealt) for (const cards of zones.values()) { cards.forEach((c) => scene.remove(c.o)); cards.length = 0; }
      for (const [zone, cards] of zones) { const w = want.get(zone); const keep = Array.isArray(w) ? cards.filter((c) => w.includes(c.id)) : cards.slice(0, w ?? 0); for (const c of cards) if (!keep.includes(c)) pool.push(c); zones.set(zone, keep); }
      for (const [zone, w] of want) {
        const cards = zones.get(zone) ?? [], take = (id: string) => { const at = pool.findIndex((c) => id && c.id === id), n = at >= 0 ? at : pool.findIndex((c) => !id || !c.id); const c = n >= 0 ? pool.splice(n, 1)[0] : make(deck(dealt ? 12 : 0)); if (id) face(c, id); moved.add(c); return c; };
        if (Array.isArray(w)) { const have = new Map(cards.map((c) => [c.id, c])); zones.set(zone, w.map((id) => have.get(id) ?? take(id))); } else { while (cards.length < w) cards.push(take('')); zones.set(zone, cards); }
      }
      pool.forEach((c) => scene.remove(c.o)); faces.again();
      settle(moved, dealt && next.fresh); if (first && !next.fresh) for (const cards of zones.values()) for (const c of cards) { c.k = c.long; c.wait = 0; place(c, 1); }
      for (const x of next.seats) players.get(x.id)?.tag.set(x, api.accent, l?.how === 'tall');
      watch();
      if (next.mood && next.mood.key !== mood) { mood = next.mood.key; if (!first) players.get(next.mood.seat)?.s.mood?.(next.mood.is); if (next.mood.is === 'win') { for (const [id, p] of players) if (id !== next.mood.seat) p.s.mood?.('still'); if (!first && !api.calm) set.cheer(new T.Vector3(0, 1.6, 0)); } }
    },
    tick: (dt, now) => {
      for (const cards of zones.values()) for (const c of cards) {
        if (c.k >= c.long && c.wait <= 0) continue;
        if (c.wait > 0) { c.wait -= dt; continue; }
        if (c.k === 0 && c.loud) api.sound('card');
        c.k = Math.min(c.long, c.k + dt); place(c, c.k / c.long);
      }
      for (const p of players.values()) p.s.tick?.(dt, now);
      set.tick(dt, now);
    },
  };
  // A card for you turns its face to you at once; one you give away turns over as it reaches the other person.
  function place(c: Card, k: number) { const e = ease(k); c.o.position.lerpVectors(c.from.p, c.to.p, e); c.o.position.y += Math.sin(e * Math.PI) * c.arc; c.o.quaternion.slerpQuaternions(c.from.q, c.to.q, c.early ? Math.min(1, e * 2.2) : Math.max(0, e * 2.2 - 1.2)); c.o.scale.setScalar(c.from.s + (c.to.s - c.from.s) * e); if (k >= 1) c.k = c.long; }
}

// The names --------------------------------------------------------------------------------
type Tag = { o: T.Group; set: (x: SeatView, accent: string, small: boolean) => void };
const TW = 720, TH = 230;
/** A board with a name on it, one unit wide: a disc with their picture or first letter, their name, and rounds won. */
function makeTag(kit: Kit, set: Setting): Tag {
  const c = document.createElement('canvas'), t = kit.keep(new T.CanvasTexture(c)), adult = kit.look === 'adult'; c.width = TW; c.height = TH; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  const m = kit.keep(new T.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: adult ? 0.12 : 0.06 })), front = mesh(kit.keep(new T.PlaneGeometry(1, TH / TW)), m, 0, 0, 0.034); front.castShadow = false;
  const o = group(set.tag.board(1, TH / TW), front); let had = '';
  return { o, set: (x, accent, small) => {
    const key = [x.name, x.note, x.wins, x.now, x.asked, !!x.face, accent, small].join('|'); if (key === had) return; had = key;
    const p = c.getContext('2d')!, dark = x.asked, ground = dark ? accent : x.now ? (adult ? '#f3d9a4' : '#ffe08a') : adult ? '#fbf6ea' : '#fff4da', ink = dark ? '#ffffff' : adult ? '#2a2320' : '#43264a';
    p.fillStyle = ground; p.fillRect(0, 0, TW, TH);
    if (adult) { p.strokeStyle = dark ? '#ecc47a' : '#b98a3c'; p.lineWidth = 5; p.strokeRect(14, 14, TW - 28, TH - 28); }
    const r = 76, cx = 34 + r, cy = TH / 2, sub = [x.note, x.wins ? `★ ${x.wins}` : ''].filter(Boolean).join('  '), font = (k: number) => (adult ? `600 ${k}px Fraunces, serif` : `${k}px "Lilita One", Karla, sans-serif`);
    /** The name as large as fits, and the line under it. */
    const write = (left: number, room: number, most: number, under: number) => { let n = most, name = x.name; do { p.font = font(n); n -= 3; } while (n > 44 && p.measureText(name).width > room); while (name.length > 3 && p.measureText(name).width > room) name = name.slice(0, -2).trimEnd() + '…'; p.fillStyle = ink; p.textBaseline = 'middle'; p.fillText(name, left, sub ? cy - under * 0.62 : cy + 5); if (sub) { p.font = `700 ${under}px Karla, sans-serif`; p.fillText(sub, left, cy + under * 1.12); } };
    // On a phone held upright the boards are small: the name has all of it, and the person's colour is a line along the foot.
    if (small) { p.fillStyle = dark ? '#ffffff' : x.colour; p.fillRect(adult ? 26 : 0, TH - (adult ? 40 : 24), adult ? TW - 52 : TW, adult ? 14 : 24); p.textAlign = 'center'; write(TW / 2, TW - 70, sub ? 118 : 150, 62); t.needsUpdate = true; return; }
    p.save(); p.beginPath(); p.arc(cx, cy, r, 0, 7); p.fillStyle = x.colour; p.fill(); p.clip(); p.textAlign = 'center'; p.textBaseline = 'middle';
    if (x.face) p.drawImage(x.face, cx - r, cy - r, 2 * r, 2 * r); else { p.fillStyle = '#fff'; p.font = adult ? '600 88px Fraunces, serif' : '92px "Lilita One", Karla, sans-serif'; p.fillText((x.name[0] ?? '?').toUpperCase(), cx, cy + 5); }
    p.restore(); p.beginPath(); p.arc(cx, cy, r, 0, 7); p.strokeStyle = adult ? (dark ? '#ecc47a' : '#b98a3c') : '#ffffff'; p.lineWidth = adult ? 5 : 9; p.stroke();
    p.textAlign = 'left'; write(cx + r + 26, TW - cx - r - 54, sub ? 92 : 108, 50);
    t.needsUpdate = true;
  } };
}
