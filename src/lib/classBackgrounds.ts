import { theme } from './themes';

// Three backgrounds for video calls in the class's own colour: sheets of cut paper, drawn here instead of kept as
// a file for every colour. In OKLCH the hue is the class's, the strength of the colour is held low, and every sheet
// has a fixed lightness, so a face stands out in front of any class. Loaded only when one of them is shown.

type Pt = [number, number];
type Rgb = [number, number, number];
const parts = (h: string): Rgb => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (v: number[]) => '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
const rgba = (h: string, a: number) => `rgba(${parts(h)},${a})`;
const mix = (a: string, b: string, t: number) => { const y = parts(b); return hex(parts(a).map((v, i) => v + (y[i] - v) * t)); };
function toLch(h: string): [number, number, number] {
  const [r, g, b] = parts(h).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
// The nearest colour a screen can show, with less colour rather than another lightness.
function lch(L: number, C: number, H: number): string {
  for (let k = 0; ; k++) {
    const a = C * Math.cos(H), b = C * Math.sin(H), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const v = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (k === 39 || v.every((x) => x >= -0.0005 && x <= 1.0005)) return hex(v.map((x) => { x = Math.min(1, Math.max(0, x)); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); }));
    C *= 0.93;
  }
}
const lift = (h: string, by: number) => { const [L, C, H] = toLch(h); return lch(Math.max(0, Math.min(1, L + by)), C, H); };

// Near the hue of skin (60 degrees) the sheets behind the head are greyer (q) and lighter (e).
function ladder(accent: string) {
  const [, c, h] = toLch(accent), k = Math.min(c, 0.095), s = (L: number, m: number) => lch(L, k * m, h);
  const t = Math.min(1, k / 0.04) * Math.max(0, Math.cos(h - Math.PI / 3)), q = 1 - 0.4 * t, e = 0.015 * t;
  return {
    ground: s(0.765 + e, 0.36 * q), edge: s(0.72 + e, 0.4 * q), sun: s(0.7, 1.3), r1: s(0.805 + e * 0.8, 0.4), r2: s(0.835 + e * 0.8, 0.44), r3: s(0.87 + e * 0.6, 0.42),
    w: [s(0.74 + e, 0.55 * q), s(0.71 + e * 0.7, (0.74 * (1 + q)) / 2), s(0.675, 0.92), s(0.61, 1), s(0.53, 1), s(0.445, 0.88)], shade: lch(0.24, 0.03, h),
  };
}

const W = 1920, H = 1080; // the drawings' own measure; every size is made from it
const circle = (x: number, y: number, r: number): Pt[] => Array.from({ length: 96 }, (_, i): Pt => [x + r * Math.cos((i / 48) * Math.PI), y + r * Math.sin((i / 48) * Math.PI)]);
function curve(p: Pt[]): Pt[] {
  const out: Pt[] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < 12; j++) { const t = j / 12; out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)) as Pt); }
  }
  return [...out, p[p.length - 1]];
}
// The grain and fibres of the paper, made once.
let grain: HTMLCanvasElement | null = null;
function paperGrain() {
  if (grain) return grain;
  let seed = 99;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, from = (a: number, b: number) => a + (b - a) * rnd();
  const n = 512, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), x = c.getContext('2d')!, im = x.createImageData(n, n);
  const layers = [[4, 0.1], [16, 0.13], [64, 0.32], [171, 0.55]].map(([g, a]) => ({ g, a, v: Float32Array.from({ length: g * g }, () => rnd() - 0.5) }));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let v = 0;
    for (const { g, a, v: q } of layers) {
      const X = (i / n) * g, Y = (j / n) * g, x0 = X | 0, y0 = Y | 0, fx = (X - x0) ** 2 * (3 - 2 * (X - x0)), fy = (Y - y0) ** 2 * (3 - 2 * (Y - y0)), at = (p: number, r: number) => q[(r % g) * g + (p % g)];
      v += a * ((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy);
    }
    const k = (j * n + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 128 + v * 150; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  x.lineCap = 'round';
  for (let i = 0; i < 175; i++) {
    const a = from(0, 6.3), l = from(8, 26), X = from(0, n), Y = from(0, n), b = a + from(-0.7, 0.7);
    x.strokeStyle = i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.1)'; x.lineWidth = from(0.6, 1.5);
    x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + l * Math.cos(a), Y + l * Math.sin(a), X + l * (Math.cos(a) + Math.cos(b)), Y + l * (Math.sin(a) + Math.sin(b))); x.stroke();
  }
  return (grain = c);
}

/** One of the three (k), in a class colour. A small one, for choosing, is drawn without the paper's grain. */
export function drawBackground(k: string, colour: string, width: number, height: number): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d')!, z = width / W, K = ladder(theme(colour).accent), fine = width > 600;
  const texture = fine ? g.createPattern(paperGrain(), 'repeat') : null;
  g.scale(z, height / H);
  // A sheet: its shadow on the one behind, its colour, the grain, and a lit edge.
  const sheet = (p: Pt[], col: string, o: { h?: number; grad?: number; down?: boolean; fill?: CanvasGradient } = {}) => {
    const { h = 5, grad = 0.028 } = o, path = new Path2D(), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    p.forEach((q, i) => (i ? path.lineTo(...q) : path.moveTo(...q)));
    path.closePath();
    g.save();
    g.fillStyle = col;
    // A canvas measures shadows in its own points, whatever the scale.
    if (h) for (const [blur, ox, oy, a] of [[h * 4.2, h * 1.1, h * 1.9, 0.2], [h * 1.3 + 1, h * 0.35, h * 0.62, 0.24]]) { g.save(); g.shadowColor = rgba(K.shade, a); g.shadowBlur = blur * z; g.shadowOffsetX = ox * z; g.shadowOffsetY = oy * z; g.fill(path); g.restore(); }
    let f = o.fill;
    if (!f) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = o.down ? 0 : ((x1 - x0) * 0.55) / 2, dy = (y1 - y0) / 2; f = g.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy); f.addColorStop(0, lift(col, grad)); f.addColorStop(1, lift(col, -grad)); }
    g.fillStyle = f;
    g.fill(path);
    g.clip(path);
    if (texture) {
      g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.34;
      texture.setTransform(new DOMMatrix().translate((x0 * 7.3) % 512, (y0 * 3.1) % 512));
      g.fillStyle = texture; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    if (h) { g.lineWidth = 2.4; g.lineJoin = 'round'; g.translate(0.5, 0.9); g.strokeStyle = rgba(lift(col, 0.11), 0.62); g.stroke(path); g.translate(-1, -1.8); g.lineWidth = 1.6; g.globalCompositeOperation = 'multiply'; g.strokeStyle = rgba(lift(col, -0.06), 0.32); g.stroke(path); }
    g.restore();
  };
  const wall = g.createRadialGradient(960, 430, 80, 960, 460, 1180);
  wall.addColorStop(0, K.ground); wall.addColorStop(0.45, K.ground); wall.addColorStop(1, K.edge);
  sheet([[-20, -20], [W + 20, -20], [W + 20, H + 20], [-20, H + 20]], K.ground, { h: 0, fill: wall });
  const hill = (p: Pt[], i: number, h: number) => sheet([...curve(p), [2000, 1160], [-80, 1160]], K.w[i], { h, down: true, grad: 0.03 });
  const wave = (ys: number[], i: number, h: number) => hill(ys.map((y, n): Pt => [-60 + (2040 * n) / (ys.length - 1), y]), i, h);
  const sun = (x: number, y: number, r: number[]) => { sheet(circle(x, y, r[0]), K.r1, { h: 4 }); sheet(circle(x, y, r[1]), K.r2); sheet(circle(x, y, r[2]), K.sun, { h: 9, grad: 0.03 }); };
  if (k === 'waves') {
    sun(1600, 286, [236, 180, 122]);
    wave([470, 400, 452, 620, 738, 650, 480, 420, 480], 0, 8); wave([600, 560, 570, 730, 838, 800, 660, 560, 540], 1, 10); wave([650, 690, 725, 830, 905, 890, 805, 720, 650], 2, 12);
    wave([840, 790, 810, 900, 955, 945, 885, 840, 850], 3, 13); wave([900, 920, 945, 980, 1005, 1000, 980, 950, 900], 4, 14); wave([1010, 995, 1015, 1050, 1064, 1050, 1025, 1015, 1030], 5, 15);
  } else if (k === 'sunrise') {
    ([[650, mix(K.ground, K.w[0], 0.5)], [545, K.w[0]], [440, K.w[1]], [335, K.r2], [235, K.r3], [145, K.sun]] as [number, string][]).forEach(([r, col], i) => sheet(circle(170, 770, r), col, { h: 5 + i, grad: 0.018 }));
    wave([905, 880, 850, 850, 820, 730, 620, 540, 560], 0, 9); wave([800, 820, 850, 870, 840, 770, 690, 640, 660], 1, 11); wave([880, 870, 890, 920, 910, 860, 790, 750, 750], 2, 12);
    wave([930, 950, 960, 955, 970, 960, 910, 870, 880], 3, 13); wave([1000, 980, 1000, 1030, 1020, 990, 980, 1000, 1010], 4, 14);
  } else {
    sun(1452, 250, [190, 142, 92]);
    hill([[-80, 90], [80, 130], [230, 300], [380, 560], [600, 760], [960, 850], [1280, 760], [1480, 560], [1660, 380], [1820, 300], [2000, 330]], 0, 8);
    hill([[-80, 250], [60, 290], [190, 440], [340, 680], [600, 850], [960, 905], [1300, 850], [1530, 680], [1700, 520], [1840, 450], [2000, 470]], 1, 10);
    hill([[-80, 440], [50, 480], [170, 610], [330, 800], [600, 920], [960, 960], [1330, 920], [1580, 790], [1730, 660], [1860, 600], [2000, 610]], 2, 12);
    hill([[-80, 640], [40, 670], [160, 780], [330, 910], [620, 990], [960, 1010], [1340, 985], [1610, 890], [1750, 790], [1880, 745], [2000, 750]], 3, 13);
    hill([[-80, 820], [40, 845], [170, 930], [360, 1010], [660, 1055], [960, 1062], [1360, 1050], [1640, 980], [1780, 910], [1890, 880], [2000, 885]], 4, 14);
    hill([[-80, 985], [60, 1000], [220, 1050], [420, 1090], [960, 1100], [1500, 1095], [1700, 1050], [1830, 1010], [2000, 1000]], 5, 14);
  }
  return c;
}
