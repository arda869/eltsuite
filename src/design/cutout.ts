// Cutting out the subject of a picture (D10), on the teacher's own device: nothing is sent anywhere.
// Pure work on pixels (RGBA, row by row), so it is checked in Node.
//
// The background is found from the picture's edges: the colours there, and every colour like them
// that can be reached from the edges without crossing a clear edge in the picture. So a white shirt
// in front of a pale wall stays, as long as there is any line between them, and so do the frames of
// a pair of glasses and anything inside them. The mask is kept apart from the picture: 255 keeps a
// pixel, 0 takes it away. Brushes change the mask, never the picture, so everything can be restored.

export type Px = Uint8ClampedArray | Uint8Array;
export type Box = { x: number; y: number; w: number; h: number };
export type SubjectOptions = {
  // Only what is inside this box can be the subject; everything outside it is background.
  box?: Box;
  // How close a colour must be to the background's colours to count as background (0–255).
  near?: number;
  // How big a change from one pixel to the next stops the background spreading (0–255).
  step?: number;
};

const d2 = (px: Px, i: number, r: number, g: number, b: number) => (px[i] - r) ** 2 + (px[i + 1] - g) ** 2 + (px[i + 2] - b) ** 2;

// The background's colours: a few groups of the colours along the edges (or outside the box).
export function edgeColours(px: Px, w: number, h: number, box?: Box): [number, number, number][] {
  const samples: number[] = [];
  const take = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (px[i + 3] > 8) samples.push(i);
  };
  const stepX = Math.max(1, Math.floor(w / 160));
  const stepY = Math.max(1, Math.floor(h / 160));
  if (box) {
    for (let x = Math.max(0, box.x); x < Math.min(w, box.x + box.w); x += stepX) {
      if (box.y > 0) take(x, box.y - 1);
      if (box.y + box.h < h) take(x, box.y + box.h);
    }
    for (let y = Math.max(0, box.y); y < Math.min(h, box.y + box.h); y += stepY) {
      if (box.x > 0) take(box.x - 1, y);
      if (box.x + box.w < w) take(box.x + box.w, y);
    }
  }
  if (!samples.length) {
    // The top, and the top two thirds of each side: where a background usually is. The bottom is
    // left out, as a person or a thing often stands on it.
    for (let x = 0; x < w; x += stepX) take(x, 0);
    for (let y = 0; y < Math.ceil(h * 0.67); y += stepY) (take(0, y), take(w - 1, y));
  }
  const groups: { r: number; g: number; b: number; n: number }[] = [];
  for (const i of samples) {
    const near = groups.find((c) => d2(px, i, c.r, c.g, c.b) < 24 * 24);
    if (near) {
      near.n++;
      near.r += (px[i] - near.r) / near.n;
      near.g += (px[i + 1] - near.g) / near.n;
      near.b += (px[i + 2] - near.b) / near.n;
    } else groups.push({ r: px[i], g: px[i + 1], b: px[i + 2], n: 1 });
  }
  return groups
    .filter((c) => c.n >= Math.max(2, samples.length * 0.03))
    .sort((a, b) => b.n - a.n)
    .slice(0, 8)
    .map((c) => [Math.round(c.r), Math.round(c.g), Math.round(c.b)]);
}

export function findSubject(px: Px, w: number, h: number, o: SubjectOptions = {}): Uint8Array {
  const near = (o.near ?? 30) ** 2;
  const step = (o.step ?? 14) ** 2;
  const box = o.box ? { x: Math.max(0, Math.round(o.box.x)), y: Math.max(0, Math.round(o.box.y)), w: Math.round(o.box.w), h: Math.round(o.box.h) } : { x: 0, y: 0, w, h };
  const x1 = Math.min(w, box.x + box.w);
  const y1 = Math.min(h, box.y + box.h);
  const model = edgeColours(px, w, h, o.box);
  const bg = new Uint8Array(w * h);
  const likeBg = (k: number) => {
    const i = k * 4;
    if (px[i + 3] <= 8) return true; // already see-through
    for (const [r, g, b] of model) if (d2(px, i, r, g, b) <= near) return true;
    return false;
  };
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (x < box.x || x >= x1 || y < box.y || y >= y1) bg[k] = 1;
      else if ((x === box.x || x === x1 - 1 || y === box.y || y === y1 - 1) && likeBg(k)) (bg[k] = 1), (queue[tail++] = k);
    }
  while (head < tail) {
    const k = queue[head++];
    const x = k % w;
    const y = (k - x) / w;
    const i = k * 4;
    const go = (q: number) => {
      if (bg[q]) return;
      const j = q * 4;
      if ((px[i] - px[j]) ** 2 + (px[i + 1] - px[j + 1]) ** 2 + (px[i + 2] - px[j + 2]) ** 2 > step) return;
      if (!likeBg(q)) return;
      bg[q] = 1;
      queue[tail++] = q;
    };
    if (x > box.x) go(k - 1);
    if (x < x1 - 1) go(k + 1);
    if (y > box.y) go(k - w);
    if (y < y1 - 1) go(k + w);
  }
  const mask = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) mask[k] = bg[k] ? 0 : 255;
  dropSpecks(mask, w, h, Math.max(12, Math.round(w * h * 0.0004)));
  return mask;
}

// Tiny islands kept by mistake (dust, noise in a wall) go with the background.
export function dropSpecks(mask: Uint8Array, w: number, h: number, min: number) {
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || mask[s] < 128) continue;
    const part: number[] = [];
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const k = stack.pop()!;
      part.push(k);
      const x = k % w;
      for (const q of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w])
        if (q >= 0 && q < w * h && !seen[q] && mask[q] >= 128) (seen[q] = 1), stack.push(q);
    }
    if (part.length < min) for (const k of part) mask[k] = 0;
  }
}

// A brush on the mask: `keep` 255 restores the picture under it, 0 takes it away. A soft brush fades
// towards its edge, for fine edges like hair.
export function brush(mask: Uint8Array, w: number, h: number, cx: number, cy: number, r: number, keep: 0 | 255, soft = 0.5) {
  const R = Math.max(0.5, r);
  for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(h - 1, Math.ceil(cy + R)); y++)
    for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(w - 1, Math.ceil(cx + R)); x++) {
      const d = Math.hypot(x - cx, y - cy) / R;
      if (d > 1) continue;
      const inner = 1 - Math.max(0, Math.min(1, soft));
      const a = d <= inner ? 1 : 1 - (d - inner) / (1 - inner || 1);
      const k = y * w + x;
      mask[k] = Math.round(mask[k] + (keep - mask[k]) * a);
    }
}
// A brush along a line, so a quick stroke leaves no gaps.
export function brushLine(mask: Uint8Array, w: number, h: number, from: { x: number; y: number }, to: { x: number; y: number }, r: number, keep: 0 | 255, soft = 0.5) {
  const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, r / 3)));
  for (let i = 1; i <= n; i++) brush(mask, w, h, from.x + ((to.x - from.x) * i) / n, from.y + ((to.y - from.y) * i) / n, r, keep, soft);
}

// A softer edge: the mask blurred by `r` pixels where it changes, left as it is elsewhere.
export function feather(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r < 1) return mask.slice();
  const tmp = new Float32Array(w * h);
  const out = new Uint8Array(w * h);
  const R = Math.round(r);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -R; x <= R; x++) s += mask[y * w + Math.max(0, Math.min(w - 1, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / (2 * R + 1);
      s += mask[y * w + Math.min(w - 1, x + R + 1)] - mask[y * w + Math.max(0, x - R)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -R; y <= R; y++) s += tmp[Math.max(0, Math.min(h - 1, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = Math.round(s / (2 * R + 1));
      s += tmp[Math.min(h - 1, y + R + 1) * w + x] - tmp[Math.max(0, y - R) * w + x];
    }
  }
  return out;
}

// The picture with the mask applied: the same colours, see-through where the mask takes them away.
export function applyMask(px: Px, mask: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px);
  for (let k = 0; k < mask.length; k++) out[k * 4 + 3] = Math.round((px[k * 4 + 3] * mask[k]) / 255);
  return out;
}

// How much of the picture is kept, 0–1.
export const kept = (mask: Uint8Array) => mask.reduce((n, v) => n + v, 0) / (255 * Math.max(1, mask.length));
