import * as T from 'three';
import type { Kit } from '../../minigames/three/kit';
import { MINI } from './layout';

// The cards of the 3D table: a real card, with a thickness, a slight bend and round corners, a face painted from its
// pictures and a back of our own. One unit wide and 1.4 high.
export const CARD_H = 1.4;

/** Face, back and edge are three groups, so each has a material of its own. */
export function cardShape(kit: Kit, bend: number) {
  const W = 0.5, H = CARD_H / 2, R = 0.085, t = 0.011, xs: number[] = [];
  for (let i = 0; i <= 6; i++) xs.push(-W + R * (1 - Math.cos((i / 6) * Math.PI / 2)));
  for (let i = 1; i < 12; i++) xs.push(-W + R + ((2 * W - 2 * R) * i) / 12);
  for (let i = 6; i >= 0; i--) xs.push(W - R * (1 - Math.cos((i / 6) * Math.PI / 2)));
  const top = (x: number) => { const d = Math.abs(x) - (W - R); return d <= 0 ? H : H - R + Math.sqrt(Math.max(0, R * R - d * d)); }, z = (x: number) => -bend * x * x;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], g = new T.BufferGeometry();
  const add = (x: number, y: number, zz: number, flip: boolean) => { pos.push(x, y, zz); uv.push(flip ? 0.5 - x : x + 0.5, y / CARD_H + 0.5); return pos.length / 3 - 1; };
  for (const front of [true, false]) {
    const from = idx.length, a = xs.map((x) => [add(x, top(x), z(x) + (front ? t : -t), !front), add(x, -top(x), z(x) + (front ? t : -t), !front)]);
    for (let i = 1; i < a.length; i++) { const [p, q] = a[i - 1], [r, s] = a[i]; if (front) idx.push(p, q, r, q, s, r); else idx.push(p, r, q, q, r, s); }
    g.addGroup(from, idx.length - from, front ? 0 : 1);
  }
  // Round the edge.
  const ring = [...xs.map((x) => [x, top(x)]), ...[...xs].reverse().map((x) => [x, -top(x)])], from = idx.length, e = ring.map(([x, y]) => [add(x, y, z(x) + t, false), add(x, y, z(x) - t, false)]);
  for (let i = 0; i < e.length; i++) { const [a, b] = e[i], [c, d] = e[(i + 1) % e.length]; idx.push(a, c, b, b, c, d); }
  g.addGroup(from, idx.length - from, 2);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return kit.keep(g);
}

const FW = 560, FH = Math.round(FW * CARD_H);
const picture = (c: T.Texture) => { c.colorSpace = T.SRGBColorSpace; c.anisotropy = 8; return c; };
const round = (x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
export type Art = { image: CanvasImageSource & { width: number; height: number } | null; word: string };
/** What a card shows: its picture, and the other three small, ticked where they are held and ringed when asked for. */
export type Face = { main: Art; rest: { art: Art; have: boolean; want: boolean }[]; words: boolean };

function draw(x: CanvasRenderingContext2D, a: Art, l: number, t: number, w: number, h: number, small: boolean) {
  if (a.image) { const k = Math.min(w / a.image.width, h / a.image.height), iw = a.image.width * k, ih = a.image.height * k; try { x.drawImage(a.image, l + (w - iw) / 2, t + (h - ih) / 2, iw, ih); return; } catch { /* a picture that can't be read shows its word */ } }
  x.fillStyle = '#262420'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const words = a.word.split(' '), size = (() => { for (let n = small ? 40 : 92; n > 14; n -= 2) { x.font = `600 ${n}px Fraunces, serif`; if (Math.max(...words.map((y) => x.measureText(y).width)) <= w && words.length * n * 1.1 <= h) return n; } return 14; })();
  words.forEach((y, i) => x.fillText(y, l + w / 2, t + h / 2 + (i - (words.length - 1) / 2) * size * 1.1));
}
export function paintFace(canvas: HTMLCanvasElement, f: Face, accent: string) {
  canvas.width = FW; canvas.height = FH;
  const x = canvas.getContext('2d')!, paper = x.createLinearGradient(0, 0, FW * 0.3, FH); paper.addColorStop(0, '#fffefb'); paper.addColorStop(1, '#f8f2e6');
  x.fillStyle = paper; x.fillRect(0, 0, FW, FH);
  x.strokeStyle = 'rgba(60,48,34,.13)'; x.lineWidth = 3; round(x, 15, 15, FW - 30, FH - 30, 34); x.stroke();
  const line = FH * MINI.line, word = f.words && f.main.image ? 62 : 0;
  draw(x, f.main, FW * 0.13, FH * 0.07, FW * 0.74, line - FH * 0.115 - word, false);
  if (word) { x.fillStyle = '#262420'; x.textAlign = 'center'; x.textBaseline = 'middle'; let n = 52; do { x.font = `600 ${n}px Fraunces, serif`; n -= 2; } while (n > 20 && x.measureText(f.main.word).width > FW * 0.84); x.fillText(f.main.word, FW / 2, line - 48); }
  if (f.rest.length) { x.strokeStyle = 'rgba(60,48,34,.24)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(FW * 0.07, line); x.lineTo(FW * 0.93, line); x.stroke(); }
  f.rest.slice(0, 3).forEach((r, i) => {
    const s = FW * MINI.w, l = FW * MINI.x[i] - s / 2, t = FH * MINI.y - s / 2;
    if (r.want) { x.fillStyle = '#ffffff'; round(x, l, t, s, s, 24); x.fill(); x.globalAlpha = 0.16; x.fillStyle = accent; x.fill(); x.globalAlpha = 1; x.strokeStyle = accent; x.lineWidth = 9; x.stroke(); }
    x.globalAlpha = r.have ? 0.4 : 1; draw(x, r.art, l + s * 0.11, t + s * 0.11, s * 0.78, s * 0.78, true); x.globalAlpha = 1;
    if (r.have) { const cx = l + s * 0.82, cy = t + s * 0.82; x.fillStyle = accent; x.beginPath(); x.arc(cx, cy, 27, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 7.5; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(cx - 12, cy + 1); x.lineTo(cx - 3, cy + 10); x.lineTo(cx + 13, cy - 10); x.stroke(); }
  });
}
/** The back. Young learner: waves of scales with a fish in a ring. Adult: a fine lattice with a gold line. */
export function backTexture(kit: Kit, look: 'young' | 'adult', accent: string) {
  const c = document.createElement('canvas'), W = 420, H = Math.round(W * CARD_H), x = c.getContext('2d')!; c.width = W; c.height = H;
  const deep = new T.Color(accent), hsl = { h: 0, s: 0, l: 0 }; deep.getHSL(hsl, T.SRGBColorSpace);
  const tone = (l: number, s = hsl.s) => '#' + new T.Color().setHSL(hsl.h, Math.min(1, s), l, T.SRGBColorSpace).getHexString();
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, W, H);
  const m = look === 'young' ? 24 : 20; x.save(); round(x, m, m, W - 2 * m, H - 2 * m, 30); x.clip();
  if (look === 'young') {
    x.fillStyle = tone(0.46, Math.max(hsl.s, 0.6)); x.fillRect(0, 0, W, H); const r = 34;
    for (let j = -1; j < H / (r * 0.9) + 1; j++) for (let i = -1; i < W / (r * 2) + 1; i++) { const cx = i * r * 2 + (j % 2 ? r : 0), cy = j * r * 0.9; x.fillStyle = j % 2 ? tone(0.5, Math.max(hsl.s, 0.62)) : tone(0.43, Math.max(hsl.s, 0.6)); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r - 3, 0.15, Math.PI - 0.15); x.stroke(); }
  } else {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, tone(0.25, Math.min(0.5, hsl.s))); g.addColorStop(1, tone(0.16, Math.min(0.5, hsl.s))); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(224,180,104,.42)'; x.lineWidth = 2; const s = 38;
    for (let i = -14; i < 26; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s + H, H); x.moveTo(i * s, 0); x.lineTo(i * s - H, H); x.stroke(); }
    x.fillStyle = 'rgba(236,196,122,.75)'; for (let j = 0; j * s / 2 < H; j++) for (let i = 0; i < 13; i++) { x.beginPath(); x.arc(i * s + (j % 2 ? s / 2 : 0), j * s / 2, 3, 0, 7); x.fill(); }
  }
  x.restore();
  x.strokeStyle = look === 'young' ? '#ffffff' : '#e0b468'; x.lineWidth = look === 'young' ? 6 : 4; round(x, m + 12, m + 12, W - 2 * m - 24, H - 2 * m - 24, 22); x.stroke();
  // The fish in the middle.
  const cx = W / 2, cy = H / 2, R = W * 0.2; x.fillStyle = look === 'young' ? '#fffaf0' : tone(0.15, Math.min(0.5, hsl.s)); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.strokeStyle = look === 'young' ? '#ffc93d' : '#e0b468'; x.lineWidth = look === 'young' ? 12 : 5; x.stroke();
  x.fillStyle = look === 'young' ? tone(0.5, Math.max(hsl.s, 0.65)) : '#ecc47a'; x.beginPath(); x.ellipse(cx - R * 0.1, cy, R * 0.48, R * 0.3, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(cx + R * 0.26, cy); x.lineTo(cx + R * 0.68, cy - R * 0.32); x.quadraticCurveTo(cx + R * 0.52, cy, cx + R * 0.68, cy + R * 0.32); x.fill();
  x.fillStyle = look === 'young' ? '#fffaf0' : tone(0.15, Math.min(0.5, hsl.s)); x.beginPath(); x.arc(cx - R * 0.32, cy - R * 0.07, R * 0.07, 0, 7); x.fill();
  return kit.keep(picture(new T.CanvasTexture(c)));
}

/** The faces of the cards that can be seen, painted when they are first needed and again when a tick or ring changes. */
export class Faces {
  private had = new Map<string, { c: HTMLCanvasElement; t: T.Texture; m: T.Material; k: string }>();
  constructor(private kit: Kit, private face: (id: string) => { key: string; face: Face }, private accent: string, private lit: number, private tint = '#ffffff') {}
  material(id: string) {
    let h = this.had.get(id);
    if (!h) { const c = document.createElement('canvas'), t = this.kit.keep(picture(new T.CanvasTexture(c))); c.width = FW; c.height = FH; h = { c, t, k: '', m: this.kit.keep(new T.MeshLambertMaterial({ map: t, color: this.tint, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: this.lit })) }; this.had.set(id, h); this.paint(id); }
    return h.m;
  }
  private paint(id: string) { const h = this.had.get(id)!, f = this.face(id); if (f.key === h.k) return; h.k = f.key; paintFace(h.c, f.face, this.accent); h.t.needsUpdate = true; }
  again() { for (const id of this.had.keys()) this.paint(id); }
}
