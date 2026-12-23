import * as T from 'three';
import { clamp, type Kit } from './kit';
import type { Stage } from './stage';

// The parts the sentence games share: words painted all at one size, and a board the sentence is written on as it
// grows. Both use our own typeface, and are always flat to the reader.

const FONT = '"Lilita One", Karla, sans-serif';
const pen = document.createElement('canvas').getContext('2d')!;
const measure = (s: string) => { pen.font = `100px ${FONT}`; return pen.measureText(s).width / 100; };

/** A word painted on one line. Its letters are `size` high (in the group's own units) unless that is wider than `room`. */
export function line(kit: Kit, text: string, size: number, room: number, ink: string): T.Mesh {
  const w = Math.max(0.2, measure(text)), k = Math.min(size, room / w), c = document.createElement('canvas'), px = 112;
  c.width = Math.ceil((w + 0.16) * px); c.height = Math.ceil(px * 1.3);
  const x = c.getContext('2d')!; x.font = `${px}px ${FONT}`; x.fillStyle = ink; x.textAlign = 'center'; x.fillText(text, c.width / 2, px * 0.98);
  const t = kit.keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = kit.keep(new T.MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false, depthWrite: false }));
  const o = new T.Mesh(kit.keep(new T.PlaneGeometry((c.width / px) * k, (c.height / px) * k)), m); o.renderOrder = 3;
  return o;
}

/** What is written on the board: words, a gap still to fill, or the mark that closes the sentence. */
export type Piece = { text: string; ink?: string; gap?: boolean; line?: string };
export type Board = T.Group & { write: (pieces: Piece[], like?: string) => void; size: [number, number] };
/** A board of this size with room for two lines. `like`: the longest it will have to hold, so the letters keep one size. */
export function board(kit: Kit, w: number, h: number, { face = '#24524a', edge = '#8a5a34', ink = '#fff6e0', gap = '#ffd23e', frame = true } = {}): Board {
  const c = document.createElement('canvas'), W = 1280, H = Math.round((W * h) / w); c.width = W; c.height = H;
  const x = c.getContext('2d')!, t = kit.keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = kit.keep(new T.MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false, depthWrite: false }));
  const words = new T.Mesh(kit.keep(new T.PlaneGeometry(w, h)), m), g = new T.Group() as Board;
  if (frame) {
    const back = new T.Mesh(kit.box(w + 0.3, h + 0.3, 0.2, 0.12), kit.mat(edge)), front = new T.Mesh(kit.box(w, h, 0.24, 0.1), kit.mat(face, { rough: 0.85, coat: 0 }));
    back.castShadow = back.receiveShadow = front.receiveShadow = true; g.add(back, front); words.position.z = 0.135;
  }
  words.renderOrder = 3; g.add(words); g.size = [w, h];
  const wrap = (pieces: Piece[], size: number) => {
    const rows: Piece[][] = [[]]; let at = 0;
    const wide = (p: Piece) => (p.gap ? 1.6 : measure(p.text)) * size;
    for (const p of pieces) { const n = wide(p), stuck = /^[.,!?;:…]/.test(p.text); if (at && !stuck && at + n > W * 0.95) { rows.push([]); at = 0; } rows[rows.length - 1].push(p); at += n + measure(' ') * size; }
    return rows;
  };
  g.write = (pieces, like = '') => {
    let size = H * 0.52;
    const longest = [...like.split(' ').filter(Boolean).map((text) => ({ text }))];
    const fits = (list: Piece[]) => { const r = wrap(list, size); return r.length * size * 1.16 <= H * 0.98 && r.every((q) => measure(q.map((p) => p.text).join(' ')) * size <= W * 0.95); };
    while (size > 24 && !(fits(longest) && fits(pieces))) size -= 3;
    x.clearRect(0, 0, W, H); x.font = `${size}px ${FONT}`; x.textBaseline = 'alphabetic';
    const rows = wrap(pieces, size), sp = measure(' ') * size;
    rows.forEach((row, r) => {
      const wide = row.reduce((n, p, i) => n + (p.gap ? 1.6 : measure(p.text)) * size + (i && !/^[.,!?;:…]/.test(p.text) ? sp : 0), 0), y = H / 2 + (r - (rows.length - 1) / 2) * size * 1.16 + size * 0.34;
      let at = (W - wide) / 2;
      row.forEach((p, i) => {
        if (i && !/^[.,!?;:…]/.test(p.text)) at += sp;
        const n = (p.gap ? 1.6 : measure(p.text)) * size;
        if (p.gap) { x.fillStyle = gap; x.beginPath(); x.roundRect(at, y - size * 0.02, n, size * 0.12, size * 0.06); x.fill(); } else { x.fillStyle = p.ink ?? ink; x.fillText(p.text, at, y); }
        if (p.line) { x.fillStyle = p.line; x.beginPath(); x.roundRect(at, y + size * 0.1, n, size * 0.08, size * 0.04); x.fill(); }
        at += n;
      });
    });
    t.needsUpdate = true;
  };
  return g;
}

/** Where a box in the frame is in the world, on a plane facing the front: its middle, and how wide and high it is. */
export function spot(stage: Stage, x: number, y: number, w: number, h: number, z: number) {
  const a = stage.point(x - w / 2, y - h / 2, { z }), b = stage.point(x + w / 2, y + h / 2, { z });
  return { at: new T.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, z), w: b.x - a.x, h: a.y - b.y };
}
/** Moves towards a place, a little more each picture, alike at any speed of drawing. */
export const near = (o: T.Vector3, to: T.Vector3, dt: number, pace = 9) => o.lerp(to, clamp(1 - Math.exp(-dt * pace), 0, 1));
