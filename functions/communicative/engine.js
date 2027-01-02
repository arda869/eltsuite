// Generated from src/communicative. Run node scripts/sync-communicative-engine.mjs.
// src/communicative/ladders.ts
var f = (n) => n.toFixed(2);
var laddersCols = (count) => count <= 16 ? 4 : count <= 40 ? 5 : count <= 54 ? 6 : count <= 70 ? 7 : count <= 88 ? 8 : 9;
function laddersLayout(count) {
  const cols = laddersCols(count), rows = Math.ceil(count / cols);
  const cells = Array.from({ length: count }, (_, n) => {
    const up = Math.floor(n / cols), k = n % cols;
    return { up, col: up % 2 ? cols - 1 - k : k };
  });
  return { rows, cols, cells };
}
function laddersPieces(count) {
  const { rows, cols, cells } = laddersLayout(count), at = (up, col) => cells.findIndex((c2) => c2.up === up && c2.col === col);
  const out = [], used = /* @__PURE__ */ new Set([0, count - 1]);
  const place = (kind, lo, hi, g, aSide, bSide) => {
    const aUp = kind === "snake" ? hi : lo, bUp = kind === "snake" ? lo : hi, a = at(aUp, g + aSide), b = at(bUp, g + bSide);
    if (a < 0 || b < 0 || used.has(a) || used.has(b) || (kind === "snake" ? a <= b : a >= b)) return false;
    if (out.some((t) => t.g === g && lo <= t.hi && hi >= t.lo)) return false;
    if (kind === "snake" && [at(aUp, g - 1), at(aUp, g)].includes(count - 1)) return false;
    if (kind === "snake" && out.some((t) => Math.abs(t.g - g) === 1 && (t.a.up === aUp || t.b.up === aUp)) && out.some((t) => Math.abs(t.g - g) === 1 && t.kind === "snake")) return false;
    used.add(a);
    used.add(b);
    out.push({ kind, g, lo, hi, from: a, to: b, a: { up: aUp, side: aSide ? -1 : 1 }, b: { up: bUp, side: bSide ? -1 : 1 } });
    return true;
  };
  const want = (kind, most, spans, lines2) => {
    const sides = kind === "snake" ? [[-1, 0], [0, -1], [-1, -1], [0, 0]] : [[-1, 0], [0, -1], [0, 0], [-1, -1]];
    for (const [lo, hi] of spans) {
      if (out.filter((p) => p.kind === kind).length >= most) return;
      const g = lines2.find((line) => line >= 1 && line < cols && sides.some(([a, b]) => place(kind, lo, hi, line, a, b)));
      if (g !== void 0) lines2 = [...lines2.filter((q) => q !== g), g];
    }
  };
  const top = rows - 1, many = rows >= 6 ? 3 : rows >= 4 ? 2 : 1, mid = Math.ceil(cols / 2);
  want("snake", many, [[Math.max(0, top - 3), top], [0, Math.min(2, top - 1)], [Math.max(0, top - 4), top - 2], [1, 3]].filter(([l, h]) => h > l), [mid, 1, cols - 1, mid - 1]);
  want("ladder", many, [[0, 1], [top - 2, top - 1], [1, 3], [2, 3], [top - 3, top - 1], [1, 2]].filter(([l, h]) => l >= 0 && h > l && h <= top), [cols - 1, mid + 1, mid - 1, 1, mid]);
  return out;
}
var smooth = (pts) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, q = (a, b, c2, d) => 0.5 * (2 * b + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (3 * b - a - 3 * c2 + d) * t * t * t);
      out.push({ x: q(p0.x, p1.x, p2.x, p3.x), y: q(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(pts[pts.length - 1]);
  const len = [0];
  for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y));
  const L2 = len[len.length - 1], N = Math.max(40, Math.round(L2 / 0.8));
  let j = 0;
  return { L: L2, pts: Array.from({ length: N + 1 }, (_, i) => {
    const d = L2 * i / N;
    while (j < len.length - 2 && len[j + 1] < d) j++;
    const t = (d - len[j]) / (len[j + 1] - len[j] || 1);
    return { x: out[j].x + (out[j + 1].x - out[j].x) * t, y: out[j].y + (out[j + 1].y - out[j].y) * t };
  }) };
};
function snakeArt(p, W, H, rows, u) {
  const x = p.g * W, yOf = (up) => (rows - 1 - up) * H, s = p.a.side, e = p.b.side;
  const top = yOf(p.a.up), low2 = yOf(p.b.up), headY = top + u * 1.25;
  const pts = [{ x: x + s * W * 0.5, y: headY + u * 0.3 }, { x: x + s * W * 0.27, y: headY - u * 0.12 }, { x: x + s * u * 0.75, y: headY + u * 0.55 }];
  const y0 = headY + u * 2.2, y1 = low2 + H - u * 2.5, n = Math.max(2, Math.round((y1 - y0) / (u * 3.6)));
  for (let i = 0; i <= n; i++) pts.push({ x: x + (i % 2 ? -1 : 1) * s * u * 0.3, y: y0 + (y1 - y0) * i / n });
  pts.push({ x: x + e * u * 0.9, y: y1 + u * 1.7 }, { x: x + e * u * 2.3, y: y1 + u * 1.75 }, { x: x + e * u * 2.75, y: y1 + u * 0.7 });
  const { pts: P2, L: L2 } = smooth(pts), N = P2.length - 1;
  const at = (i) => {
    const a = P2[Math.max(0, i - 1)], b = P2[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: P2[i].x, y: P2[i].y, tx: (b.x - a.x) / l, ty: (b.y - a.y) / l };
  };
  const half = (k) => u / 2 * (k < 0.06 ? 0.74 + 0.26 * (k / 0.06) : 1) * Math.min(1, Math.pow((1 - k) / 0.3, 0.8) + 0.03);
  const side = (q) => P2.map((_, i) => {
    const a = at(i), h = half(i / N);
    return `${f(a.x - a.ty * h * q)} ${f(a.y + a.tx * h * q)}`;
  });
  let marks = "";
  const mm = N / L2, step = u * 1.5 * mm;
  for (let i = u * 2 * mm; i < N * 0.86; i += step) {
    const c2 = Math.round(i), a = at(c2), w = half(c2 / N) * 0.56, l = Math.round(u * 0.46 * mm), A = at(Math.max(0, c2 - l)), B = at(Math.min(N, c2 + l));
    marks += `<path class="sn-mark" d="M${f(A.x)} ${f(A.y)}L${f(a.x - a.ty * w)} ${f(a.y + a.tx * w)}L${f(B.x)} ${f(B.y)}L${f(a.x + a.ty * w)} ${f(a.y - a.tx * w)}Z"/>`;
  }
  const h0 = at(0), ang = Math.atan2(-h0.ty, -h0.tx) * 180 / Math.PI, flip = -h0.tx > 0 ? 1 : -1;
  const head = `<g transform="translate(${f(P2[0].x)} ${f(P2[0].y)}) rotate(${f(ang)}) scale(${f(u)} ${f(u * flip)})"><path class="sn-tongue" d="M1.12 .1C1.3 .1 1.4 .02 1.55 .04M1.55 .04L1.75 -.08M1.55 .04L1.74 .17"/><path class="sn-head" d="M-.3 -.37C-.05 -.4 .1 -.62 .48 -.6C.88 -.58 1.2 -.3 1.2 -.02C1.2 .3 .85 .5 .48 .52C.1 .54 -.05 .4 -.3 .37"/><path class="sn-smile" d="M1.17 .08C.98 .24 .78 .28 .6 .22"/><circle class="sn-eye" cx=".52" cy="-.2" r=".15"/><circle class="sn-pupil" cx=".57" cy="-.19" r=".07"/><circle class="sn-pupil" cx="1.02" cy="-.1" r=".035"/></g>`;
  return `<g class="snake"><path class="sn-body" d="M${side(1).join("L")}L${side(-1).reverse().join("L")}Z"/>${marks}${head}</g>`;
}
function ladderArt(p, W, H, rows, u) {
  const x = p.g * W, yOf = (up) => (rows - 1 - up) * H, lean = p.a.side === p.b.side ? 0 : 1;
  const ax = x + p.a.side * (lean ? W * 0.13 : u * 0.2), bx = x + p.b.side * (lean ? W * 0.13 : u * 0.2), ay = yOf(p.a.up) + H * (p.hi - p.lo > 1 ? 0.5 : 0.56), by = yOf(p.b.up) + H * (p.hi - p.lo > 1 ? 0.5 : 0.42);
  const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux, w = u * 0.5, r = u * 0.13;
  const bar = (q) => {
    const P2 = (d, z) => `${f(ax + ux * d + nx * (q * w + z))} ${f(ay + uy * d + ny * (q * w + z))}`;
    return `<path class="lad-rail" d="M${P2(0, -r)}L${P2(len, -r)}A${f(r)} ${f(r)} 0 0 1 ${P2(len, r)}L${P2(0, r)}A${f(r)} ${f(r)} 0 0 1 ${P2(0, -r)}Z"/>`;
  };
  const n = Math.max(3, Math.round(len / (u * 0.78))), rungs = Array.from({ length: n }, (_, i) => {
    const d = len * (i + 0.5) / n, P2 = (z, o) => `${f(ax + ux * (d + o) + nx * z)} ${f(ay + uy * (d + o) + ny * z)}`;
    return `<path class="lad-rung" d="M${P2(-w, -r * 0.75)}L${P2(w, -r * 0.75)}L${P2(w, r * 0.75)}L${P2(-w, r * 0.75)}Z"/>`;
  }).join("");
  return `<g class="ladder"><path class="lad-gap" d="M${f(ax - nx * w)} ${f(ay - ny * w)}L${f(bx - nx * w)} ${f(by - ny * w)}L${f(bx + nx * w)} ${f(by + ny * w)}L${f(ax + nx * w)} ${f(ay + ny * w)}Z"/>${rungs}${bar(-1)}${bar(1)}</g>`;
}
function laddersArt(count, W, H, u) {
  const { rows } = laddersLayout(count);
  return [...laddersPieces(count)].sort((a, b) => Number(a.kind === "snake") - Number(b.kind === "snake")).map((p) => p.kind === "snake" ? snakeArt(p, W, H, rows, u) : ladderArt(p, W, H, rows, u * 0.98)).join("");
}

// src/communicative/maze.ts
var SOUND_TURNS = { "/j/": -1, "/w/": 0, "/r/": 1 };
var curly = (text) => `\u2018${text}\u2019`;
var openKey = (a, b) => a < b ? `${a}-${b}` : `${b}-${a}`;
function parseOpen(key) {
  const m = /^(\d+)-(\d+)$/.exec(key);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
function neighbours(i, rows, cols) {
  return [i >= cols ? i - cols : -1, i % cols < cols - 1 ? i + 1 : -1, i + cols < rows * cols ? i + cols : -1, i % cols ? i - 1 : -1];
}
function headingOf(from, to, cols) {
  const dx = to % cols - from % cols, dy = Math.floor(to / cols) - Math.floor(from / cols);
  return dx === 0 && dy === -1 ? 0 : dx === 1 && dy === 0 ? 1 : dx === 0 && dy === 1 ? 2 : dx === -1 && dy === 0 ? 3 : -1;
}
var turnOf = (facing, heading) => {
  const t = (heading - facing + 4) % 4;
  return t === 3 ? -1 : t;
};
var norm = (text) => text.trim().normalize("NFKC").toLowerCase();
function mazeSquareFit(rows, cols) {
  const width = 180 / cols, height = Math.min(width, 190 / rows);
  const perLine = Math.max(4, Math.floor((width - 5) / 1.85));
  const lines2 = Math.max(1, Math.floor((height - 7) / 5.4));
  return { perLine, lines: lines2 };
}
function mazeProblems(l, o = {}) {
  const out = [];
  const { rows, cols, cells, route } = l;
  const word = (i) => curly((o.label ?? ((k) => k))(cells[i] ?? "").trim() || `square ${i + 1}`);
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 2 || cols < 2 || rows > 8 || cols > 8 || cells.length !== rows * cols) return [{ check: "route", message: "The maze grid is incomplete. Make the maze again.", squares: [] }];
  const active = cells.map((k, i) => k === null ? -1 : i).filter((i) => i >= 0);
  const seen2 = /* @__PURE__ */ new Map();
  for (const i of active) {
    const n = norm((o.label ?? ((k) => k))(cells[i]));
    if (!n) out.push({ check: "words", message: `Square ${i + 1} has no word. Type one in it.`, squares: [i] });
    else if (seen2.has(n)) out.push({ check: "words", message: `${word(i)} is in the maze twice. Use each word once.`, squares: [seen2.get(n), i] });
    else seen2.set(n, i);
  }
  const edges = [], keys = /* @__PURE__ */ new Set();
  for (const key of l.open) {
    const e = parseOpen(key);
    if (!e || e[0] >= cells.length || e[1] >= cells.length || headingOf(e[0], e[1], cols) < 0 || keys.has(openKey(...e))) {
      out.push({ check: "route", message: "An opening joins squares that don\u2019t touch. Make the maze again.", squares: [] });
      continue;
    }
    keys.add(openKey(...e));
    if (cells[e[0]] === null || cells[e[1]] === null) {
      const w = cells[e[0]] === null ? e[1] : e[0];
      out.push({ check: "wrong", message: `There is an opening into an empty square next to ${word(w)}. Close it.`, squares: [e[0], e[1]] });
      continue;
    }
    edges.push(e);
  }
  const isOpen = (a, b) => keys.has(openKey(a, b));
  const onRoute = new Set(route);
  if (route.length < 2 || onRoute.size !== route.length || route.some((i) => !Number.isInteger(i) || i < 0 || i >= cells.length || cells[i] === null)) out.push({ check: "route", message: "The way out needs at least two squares, each used once. Make the maze again.", squares: [] });
  else {
    for (let n = 1; n < route.length; n++) if (!isOpen(route[n - 1], route[n])) out.push({ check: "route", message: `The way out is blocked between ${word(route[n - 1])} and ${word(route[n])}. Open the wall between them.`, squares: [route[n - 1], route[n]] });
    for (const [a, b] of edges) if (onRoute.has(a) && onRoute.has(b) && Math.abs(route.indexOf(a) - route.indexOf(b)) !== 1) out.push({ check: "route", message: `There\u2019s a shortcut between ${word(a)} and ${word(b)}. Close one opening or choose another layout.`, squares: [a, b] });
    if (l.kind === "sounds" && l.sounds && Number.isInteger(l.heading)) {
      let facing = l.heading;
      for (let n = 1; n < route.length; n++) {
        const step = headingOf(route[n - 1], route[n], cols), sound = l.sounds[n - 1];
        if (!sound || step < 0 || turnOf(facing, step) !== SOUND_TURNS[sound]) {
          out.push({ check: "route", message: `The turn after ${word(route[n - 1])} doesn\u2019t match its sound${sound ? ` ${sound}` : ""}. Change the sound or choose another layout.`, squares: [route[n - 1], route[n]] });
          break;
        }
        facing = step;
      }
    }
  }
  const finish = route[route.length - 1];
  for (const i of active.filter((i2) => !onRoute.has(i2))) {
    const links = edges.filter(([a, b]) => a === i || b === i).map(([a, b]) => a === i ? b : a);
    if (!links.length) out.push({ check: "wrong", message: `Learners can\u2019t reach ${word(i)}. Open one wall between it and a square on the way out.`, squares: [i] });
    else if (links.length > 1 || !onRoute.has(links[0])) out.push({ check: "wrong", message: `${word(i)} isn\u2019t a dead end. Close walls around it until it has one opening, onto the way out.`, squares: [i, ...links] });
    else if (links[0] === finish) out.push({ check: "wrong", message: `${word(i)} opens onto Finish. Join it to a square earlier on the way out.`, squares: [i, finish] });
  }
  if (o.wrong) {
    const off = new Set(active.filter((i) => !onRoute.has(i)).map((i) => cells[i]));
    const missing = o.wrong.filter((k) => !off.has(k));
    if (missing.length || off.size !== o.wrong.length) out.push({ check: "wrong", message: "Not every wrong turn is in the maze. Make the maze again.", squares: [] });
  }
  if (!out.length && edges.length !== active.length - 1) out.push({ check: "route", message: "There is more than one way through. Close an opening or choose another layout.", squares: [] });
  if (o.fit) {
    const { perLine, lines: lines2 } = mazeSquareFit(rows, cols);
    for (const i of active) {
      const text = (o.label ?? ((k) => k))(cells[i]).trim();
      const longest = Math.max(...text.split(/\s+/).map((w) => w.length));
      if (longest > perLine || text.length > perLine * lines2) {
        out.push({ check: "fit", message: `${word(i)} is too long for a square on paper. Use a shorter phrase${cols > 5 ? ", or choose Small for bigger squares" : ""}.`, squares: [i] });
        break;
      }
    }
  }
  return out;
}
function layoutOf(m, path) {
  return { rows: m.rows, cols: m.cols, cells: [...m.cells], open: [...m.open], route: path.map((id) => m.cells.indexOf(id)), kind: m.kind, seed: m.seed, ...m.kind === "sounds" ? { heading: m.heading, sounds: m.sounds && [...m.sounds] } : {} };
}

// src/lib/snake.ts
var clean = (w) => String(w ?? "").toUpperCase().replace(/[^A-ZÀ-ÖØ-Þ]/g, "");
function seeded(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 1831565813;
    let t = h;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var DECOYS = ["MY", "HELLO", "ARE", "THE", "BOOK", "NAME", "FROM", "AND", "HER", "YOU", "RED", "SUN", "BIG", "PEN", "CUP", "TOP", "DOG", "BUS", "MILK", "BLUE", "DESK", "TREE", "FISH", "LAMP"];
var ODD = "BCDFGJKLMPQVXZ";
function layoutSnake(items, decoys, seed) {
  const words3 = items.map((x) => ({ word: clean(x.word), clue: String(x.clue ?? "") })).filter((x) => x.word.length > 1);
  const uniq = words3.filter((w, i) => words3.findIndex((x) => x.word === w.word) === i);
  const own = String(decoys ?? "").split(/[\s,;/|]+/).map(clean).filter((w) => w.length > 1);
  const safe = (d) => !uniq.some((w) => d.includes(w.word) || w.word.includes(d));
  const pool = (own.length ? own : DECOYS).filter(safe);
  for (let attempt = 0; attempt < 60; attempt++) {
    const rand = seeded(seed + ":" + attempt);
    const pick2 = (list2) => list2[Math.floor(rand() * list2.length)];
    const order = uniq.map((w) => ({ w, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.w);
    const deck = pool.map((w) => ({ w, r: rand() })).sort((x, y) => x.r - y.r).map((x) => x.w);
    let used = -1;
    let letters3 = "";
    const placed2 = [];
    const filler = () => {
      if (attempt > 40 || !pool.length) return Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick2(ODD.split(""))).join("");
      const tease = rand() < 0.22 ? pick2(uniq).word : "";
      if (tease.length > 3) return tease.slice(0, Math.max(2, tease.length - 1 - Math.floor(rand() * 2)));
      used = (used + 1) % deck.length;
      return deck[used];
    };
    letters3 += filler();
    for (const w of order) {
      placed2.push({ start: letters3.length, word: w.word, clue: w.clue });
      letters3 += w.word;
      letters3 += filler();
      if (rand() < 0.35) letters3 += filler();
    }
    if (placed2.every((p) => letters3.indexOf(p.word) === p.start && letters3.lastIndexOf(p.word) === p.start)) {
      const back = items.map((x) => clean(x.word));
      placed2.sort((a, b) => back.indexOf(a.word) - back.indexOf(b.word));
      return { letters: letters3, placed: placed2 };
    }
  }
  let letters2 = "Q";
  const placed = uniq.map((w) => {
    const p = { start: letters2.length, word: w.word, clue: w.clue };
    letters2 += w.word + "Z";
    return p;
  });
  return { letters: letters2, placed };
}

// src/lib/plainI.ts
var plainI = (s) => s.replace(/ı/g, "i").replace(/İ/g, "I").replace(/([iI])\u0307/g, "$1");

// src/lib/pack.ts
function shuffle(list2, seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h += 1831565813;
    let t = h;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const a = [...list2];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a.every((x, i) => x === list2[i])) a.push(a.shift());
  return a;
}
var norm2 = (s) => {
  const t = plainI(String(s ?? "").normalize("NFKC")).replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').replace(/[‐-―]/g, "-").toLowerCase().replace(/\s+/g, " ").trim();
  return t.replace(/[.!?,;:]+$/, "").trim() || t;
};
var words = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean);
var bareWord = (w) => w.replace(/^[“"‘'(]+|[.,!?;:…”"’')]+$/g, "") || w;
var plainWord = (w) => norm2(bareWord(w));
function wordsAt(toks, wrong, near) {
  const want = wrong.map(plainWord), at = !want.length ? [] : toks.map((_, i) => i).filter((i) => want.every((w, k) => plainWord(toks[i + k] ?? "") === w));
  return typeof near === "number" ? at.reduce((best, i) => best < 0 || Math.abs(i - near) < Math.abs(best - near) ? i : best, -1) : at[0] ?? -1;
}
var clean2 = (l) => Array.isArray(l) ? l.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
function tokenise(text) {
  const toks = [];
  const groups = [];
  const tight = [], lines2 = [];
  const re = /\{\{([^}]*)\}\}/g;
  let last = 0;
  let space = "";
  const push = (s) => {
    for (const part of s.split(/(\s+)/)) {
      if (!part) continue;
      if (!part.trim()) {
        space += part;
        continue;
      }
      const breaks = space.split("\n").length - 1;
      if (toks.length && !space) tight.push(toks.length);
      for (let i = 0; toks.length && i < breaks; i++) lines2.push(toks.length);
      toks.push(part);
      space = "";
    }
  };
  for (const m of text.matchAll(re)) {
    push(text.slice(last, m.index));
    const from = toks.length;
    push(m[1]);
    if (toks.length > from) groups.push(toks.slice(from).map((_, k) => from + k));
    last = m.index + m[0].length;
  }
  push(text.slice(last));
  return { toks, groups, tight, lines: lines2 };
}
var cleanWord = (w) => String(w ?? "").toUpperCase().replace(/[^A-ZÀ-ÿ]/g, "");
function layoutCrossword(items) {
  const ws = items.map((x) => ({ word: cleanWord(x.word), clue: String(x.clue ?? "") })).filter((x) => x.word.length > 1).sort((a, b) => b.word.length - a.word.length);
  if (!ws.length) return { placed: [], rows: 0, cols: 0 };
  const grid = /* @__PURE__ */ new Map();
  const placed = [];
  const at = (r, c2) => grid.get(r + "," + c2);
  const put = (p) => {
    for (let i = 0; i < p.word.length; i++) grid.set((p.dir === "across" ? p.row : p.row + i) + "," + (p.dir === "across" ? p.col + i : p.col), p.word[i]);
    placed.push(p);
  };
  const fits2 = (word, row, col, dir) => {
    let crosses = 0;
    for (let i = 0; i < word.length; i++) {
      const r = dir === "across" ? row : row + i;
      const c2 = dir === "across" ? col + i : col;
      const cur = at(r, c2);
      if (cur && cur !== word[i]) return -1;
      if (cur) crosses++;
      else {
        if (dir === "across" && (at(r - 1, c2) || at(r + 1, c2))) return -1;
        if (dir === "down" && (at(r, c2 - 1) || at(r, c2 + 1))) return -1;
      }
    }
    const br = dir === "across" ? row : row - 1;
    const bc = dir === "across" ? col - 1 : col;
    const ar = dir === "across" ? row : row + word.length;
    const ac = dir === "across" ? col + word.length : col;
    if (at(br, bc) || at(ar, ac)) return -1;
    return crosses;
  };
  put({ word: ws[0].word, clue: ws[0].clue, row: 0, col: 0, dir: "across" });
  const leftovers = [];
  for (const w of ws.slice(1)) {
    let best = null;
    let bestScore = 0;
    for (const p of placed) {
      for (let i = 0; i < p.word.length; i++) {
        for (let j = 0; j < w.word.length; j++) {
          if (p.word[i] !== w.word[j]) continue;
          const dir = p.dir === "across" ? "down" : "across";
          const row = p.dir === "across" ? p.row - j : p.row + i;
          const col = p.dir === "across" ? p.col + i : p.col - j;
          const sc = fits2(w.word, row, col, dir);
          if (sc > bestScore) bestScore = sc, best = { word: w.word, clue: w.clue, row, col, dir };
        }
      }
    }
    if (best) put(best);
    else leftovers.push(w);
  }
  let bottom = Math.max(...placed.map((p) => p.dir === "down" ? p.row + p.word.length : p.row + 1));
  const left = Math.min(...placed.map((p) => p.col));
  for (const w of leftovers) {
    bottom += 1;
    put({ word: w.word, clue: w.clue, row: bottom, col: left, dir: "across" });
    bottom += 1;
  }
  const minR = Math.min(...placed.map((p) => p.row));
  const minC = Math.min(...placed.map((p) => p.col));
  for (const p of placed) p.row -= minR, p.col -= minC;
  const starts = [...new Set(placed.map((p) => p.row + "," + p.col))].sort((a, b) => {
    const [ar, ac] = a.split(",").map(Number);
    const [br, bc] = b.split(",").map(Number);
    return ar - br || ac - bc;
  });
  for (const p of placed) p.n = starts.indexOf(p.row + "," + p.col) + 1;
  const rows = Math.max(...placed.map((p) => p.dir === "down" ? p.row + p.word.length : p.row + 1));
  const cols = Math.max(...placed.map((p) => p.dir === "across" ? p.col + p.word.length : p.col + 1));
  return { placed, rows, cols };
}
var DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
function layoutWordSearch(items, seed) {
  const ws = items.map((x) => ({ word: cleanWord(x.word), clue: String(x.clue ?? "") })).filter((x) => x.word.length > 1).sort((a, b) => b.word.length - a.word.length);
  const longest = Math.max(0, ...ws.map((w) => w.word.length));
  const size = Math.max(8, Math.min(16, Math.max(longest, Math.ceil(Math.sqrt(ws.reduce((n, w) => n + w.word.length, 0) * 2.2)))));
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h += 1831565813;
    let t = h;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const cells = Array(size * size).fill("");
  const placed = [];
  for (const w of ws) {
    if (w.word.length > size) continue;
    let done = false;
    for (let tries = 0; tries < 200 && !done; tries++) {
      const [dr, dc] = DIRS[Math.floor(rand() * (tries < 100 ? 4 : 8))];
      const row = Math.floor(rand() * size);
      const col = Math.floor(rand() * size);
      const er = row + dr * (w.word.length - 1);
      const ec = col + dc * (w.word.length - 1);
      if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
      let ok = true;
      for (let i = 0; i < w.word.length && ok; i++) {
        const cur = cells[(row + dr * i) * size + col + dc * i];
        if (cur && cur !== w.word[i]) ok = false;
      }
      if (!ok) continue;
      for (let i = 0; i < w.word.length; i++) cells[(row + dr * i) * size + col + dc * i] = w.word[i];
      placed.push({ word: w.word, clue: w.clue, row, col, dir: `${dr},${dc}` });
      done = true;
    }
  }
  if (placed.length !== ws.length) {
    const n = Math.max(8, longest, ws.length), grid = Array(n * n).fill(""), all = [];
    const rows = shuffle(ws.map((_, i) => i), seed + "_fallback");
    for (const [i, w] of ws.entries()) {
      const reverse = rand() < 0.5, start = Math.floor(rand() * (n - w.word.length + 1));
      const col = reverse ? start + w.word.length - 1 : start, dc = reverse ? -1 : 1;
      for (let k = 0; k < w.word.length; k++) grid[rows[i] * n + col + dc * k] = w.word[k];
      all.push({ word: w.word, clue: w.clue, row: rows[i], col, dir: "0," + dc });
    }
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = alphabet[Math.floor(rand() * 26)];
    return { grid, size: n, placed: all };
  }
  const letters2 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < cells.length; i++) if (!cells[i]) cells[i] = letters2[Math.floor(rand() * 26)];
  return { grid: cells, size, placed };
}
function highlightScript(text) {
  const toks = [], groups = [], tight = [], turns = [];
  for (const line of text.split(/\r?\n/).filter((x) => x.trim())) {
    const match = /^\s*([^:{}\n]{1,60}):\s*(.*)$/.exec(line);
    const part = tokenise(match ? match[2] : line), start = toks.length;
    toks.push(...part.toks);
    groups.push(...part.groups.map((g) => g.map((i) => i + start)));
    tight.push(...part.tight.map((i) => i + start));
    turns.push({ speaker: match?.[1].trim() || "", start, end: toks.length });
  }
  return { toks, groups, tight, turns };
}
var sameWords = (list2) => {
  const words3 = list2.map((x) => String(x ?? "").trim().replace(/\s+/g, " "));
  return new Set(words3).size === words3.length ? {} : { same: words3.map((x) => words3.indexOf(x)) };
};
function wordSearchLines(r) {
  const out = /* @__PURE__ */ new Set();
  for (const x of Array.isArray(r) ? r : []) {
    const [row, col, dr, dc, len] = String(x).split(",").map(Number);
    out.add(dr < 0 || dr === 0 && dc < 0 ? (len ? [row + dr * (len - 1), col + dc * (len - 1), -dr || 0, -dc || 0, len] : [row, col, dr, dc]).join(",") : [row, col, dr, dc, ...len ? [len] : []].join(","));
  }
  return [...out];
}
function otherSpots(grid, size, p) {
  const own = wordSearchLines([`${p.row},${p.col},${p.dir},${p.word.length}`])[0], out = /* @__PURE__ */ new Set();
  for (let i = 0; i < grid.length; i++) for (const [dr, dc] of DIRS) {
    const row = Math.floor(i / size), col = i % size, er = row + dr * (p.word.length - 1), ec = col + dc * (p.word.length - 1);
    if (er < 0 || er >= size || ec < 0 || ec >= size || [...p.word].some((ch, k) => grid[(row + dr * k) * size + col + dc * k] !== ch)) continue;
    const line = wordSearchLines([`${row},${col},${dr},${dc},${p.word.length}`])[0];
    if (line !== own) out.add(line.split(",").slice(0, 4).join(","));
  }
  return [...out];
}
var typedWords = (d) => ({ typed: (d.words ?? []).map((w) => ({ word: String(w?.word ?? ""), clue: String(w?.clue ?? "") })) });
function splitPack(t, d, id) {
  switch (t) {
    case "fix": {
      const toks = words(d.sentence);
      const wrong = words(d.wrong);
      const at = wordsAt(toks, wrong, d.at);
      const range = at < 0 ? [] : wrong.map((_, k) => at + k);
      return { pub: { toks }, key: { range, fixes: clean2(d.fixes) } };
    }
    case "categorise": {
      const cats = (d.cats ?? []).map((c2) => ({ name: String(c2.name ?? ""), items: clean2(c2.items).sort() }));
      const all = cats.flatMap((c2, ci) => c2.items.map((w) => ({ w, ci })));
      const mixed2 = shuffle(all, id);
      return { pub: { cats: cats.map((c2) => c2.name), items: mixed2.map((x) => x.w) }, key: { map: mixed2.map((x) => x.ci), ...sameWords(mixed2.map((x) => x.w)) } };
    }
    case "transform":
      return { pub: { first: d.first ?? "", keyWord: String(d.keyWord ?? "").toUpperCase(), before: d.before ?? "", after: d.after ?? "", min: d.min ?? null, max: d.max ?? null }, key: { answers: clean2(d.answers) } };
    case "highlight": {
      const script = d.format === "dialogue" || d.format !== "text" && String(d.text ?? "").split(/\r?\n/).filter((line) => /^\s*[^:{}\n]{1,60}:\s*\S/.test(line)).length >= 2 ? highlightScript(d.text ?? "") : null;
      const read2 = script ?? tokenise(d.text ?? ""), { toks, groups, tight } = read2, lines2 = "lines" in read2 ? read2.lines : [];
      return { pub: { instruction: d.instruction ?? "", toks, tight, ...lines2.length ? { lines: lines2 } : {}, penalty: !!d.penalty, ...script ? { format: "dialogue", turns: script.turns } : {} }, key: { groups: groups.map((tokens) => ({ tokens })), penalty: !!d.penalty } };
    }
    case "sentences": {
      const items = clean2(d.items);
      const order = shuffle(items.map((_, i) => i), id);
      return { pub: { items: order.map((i) => items[i]) }, key: { order: items.map((_, i) => order.indexOf(i)), ...sameWords(order.map((i) => items[i])) } };
    }
    case "label": {
      const pts = (d.points ?? []).filter((p) => String(p.label ?? "").trim());
      const unnamed = (d.points ?? []).map((p, at) => ({ at, x: p.x, y: p.y, named: !!String(p.label ?? "").trim() })).filter((p) => !p.named).map(({ at, x, y }) => ({ at, x, y }));
      const labels = shuffle([...pts.map((p) => p.label.trim()), ...clean2(d.extras).sort()], id);
      const used = /* @__PURE__ */ new Set();
      const map = pts.map((p) => {
        const i = labels.findIndex((l, k) => l === p.label.trim() && !used.has(k));
        used.add(i);
        return i;
      });
      return { pub: { image: d.image ?? "", ...d.imageSize ? { imageSize: d.imageSize } : {}, points: pts.map((p) => ({ x: p.x, y: p.y })), labels }, key: { map, ...sameWords(labels), ...unnamed.length ? { unnamed } : {} } };
    }
    case "odd": {
      const ws = (d.words ?? []).map((w) => String(w ?? "").trim());
      const keep = ws.map((w, i) => ({ w, i })).filter((x) => x.w).sort((a, b) => a.w < b.w ? -1 : a.w > b.w ? 1 : a.i - b.i);
      const mixed2 = shuffle(keep, id);
      return { pub: { words: mixed2.map((x) => x.w), reason: !!d.reason }, key: { odd: mixed2.findIndex((x) => x.i === d.odd), ...keep.length < ws.length ? { typed: ws, at: Number(d.odd ?? -1) } : {} } };
    }
    case "gapped": {
      const removed = (d.removed ?? []).map((x) => String(x ?? "").trim());
      const extras = clean2(d.extras).sort();
      const opts = shuffle([...removed.map((r, i) => ({ r, i })), ...extras.map((r) => ({ r, i: -1 }))].filter((x) => x.r), id);
      return { pub: { text: d.text ?? "", options: opts.map((x) => x.r), gaps: removed.length }, key: { map: removed.map((_, i) => opts.findIndex((x) => x.i === i)), ...sameWords(opts.map((x) => x.r)) } };
    }
    case "matching": {
      const st = (d.statements ?? []).filter((s) => String(s.text ?? "").trim());
      return { pub: { options: d.options ?? [], names: d.names ?? [], statements: st.map((s) => s.text) }, key: { map: st.map((s) => s.answer) } };
    }
    case "speaking":
      return { pub: d, key: null };
    case "dictation":
      return { pub: { say: d.sentence ?? "", replays: Number(d.replays) || 2, accent: d.accent ?? "RP", count: words(d.sentence ?? "").length }, key: { sentence: d.sentence ?? "" } };
    case "pairs": {
      const items = (d.items ?? []).map((it) => ({ say: String(it.say ?? "").trim(), options: clean2(it.options).sort() })).filter((it) => it.say && it.options.length > 1);
      return { pub: { items: items.map((it, i) => ({ say: it.say, options: shuffle(it.options, id + i) })), accent: d.accent ?? "RP" }, key: { map: items.map((it, i) => shuffle(it.options, id + i).findIndex((o) => norm2(o) === norm2(it.say))) } };
    }
    case "crossword": {
      const { placed, rows, cols } = layoutCrossword(d.words ?? []);
      return { pub: { rows, cols, clues: placed.map((p) => ({ n: p.n, dir: p.dir, row: p.row, col: p.col, len: p.word.length, clue: p.clue })) }, key: { words: placed.map((p) => p.word), layout: placed, ...typedWords(d) } };
    }
    case "wordsearch": {
      const { grid, size, placed } = layoutWordSearch(d.words ?? [], id);
      return { pub: { grid, size, clues: placed.map((p) => ({ clue: p.clue, len: p.word.length })) }, key: { placed: placed.map((p) => ({ row: p.row, col: p.col, dir: p.dir, word: p.word, ...((also) => also.length ? { also } : {})(otherSpots(grid, size, p)) })), ...typedWords(d) } };
    }
    case "snake": {
      const { letters: letters2, placed } = layoutSnake(d.words ?? [], d.decoys ?? "", id);
      return { pub: { letters: letters2, count: placed.length, clues: placed.some((p) => p.clue.trim()) ? placed.map((p) => ({ clue: p.clue, len: p.word.length })) : [] }, key: { placed: placed.map((p) => ({ start: p.start, word: p.word, clue: p.clue })), decoys: d.decoys ?? "", ...typedWords(d) } };
    }
  }
}

// src/communicative/gameModel.ts
var GAME_KINDS = ["backToBoard", "pairedCrossword", "hangman"];
var GAME_LABELS = { backToBoard: "Back to the board", pairedCrossword: "Paired crossword", hangman: "Hangman" };
var isGameKind = (kind) => GAME_KINDS.includes(kind);
var DEFAULT_LIVES = 6;
var MIN_LIVES = 3;
var MAX_LIVES = 10;
var livesOf = (c2) => c2.settings.lives ?? DEFAULT_LIVES;
var GAME_KEYED = ["pairedCrossword", "hangman"];
var wordOf = (item) => (item?.title ?? "").replace(/\s+/g, " ").trim();
var letterKey = (ch) => {
  const k = ch.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  return /^[A-Z]/.test(k) ? k[0] : "";
};
var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
var lettersIn = (word) => [...new Set([...word.normalize("NFC")].map(letterKey).filter(Boolean))];
var hangmanPattern = (word, guessed) => [...word.normalize("NFC")].map((ch) => {
  const k = letterKey(ch);
  return !k || guessed.includes(k) ? ch : "";
});
var hangmanSolved = (word, guessed) => lettersIn(word).every((k) => guessed.includes(k));
var crosswordLetters = (word) => String(word ?? "").toUpperCase().replace(/[^A-ZÀ-ÿ]/g, "");
function crosswordOf(items) {
  const { placed, rows, cols } = layoutCrossword(items.map((item) => ({ word: wordOf(item), clue: item.id })));
  return { rows, cols, slots: placed.map((p) => ({ item: p.clue, n: p.n ?? 0, dir: p.dir === "down" ? "down" : "across", row: p.row, col: p.col, len: p.word.length })) };
}
var slotCells = (slot) => Array.from({ length: slot.len }, (_, i) => slot.dir === "across" ? `${slot.row},${slot.col + i}` : `${slot.row + i},${slot.col}`);
var sideOf = (role) => role === "a" ? "across" : "down";
function validateTeamGame(c2, issue) {
  if (!isGameKind(c2.kind)) return;
  if (c2.kind === "backToBoard") {
    if (c2.items.length < 1 || c2.items.length > 100) issue("items", "Use between 1 and 100 words.");
    c2.items.forEach((item, n) => {
      if (!wordOf(item)) issue(`items.${n}`, `Write the word for card ${n + 1}. The guesser never sees it.`);
    });
  }
  if (c2.kind === "pairedCrossword") {
    if (c2.items.length < 2 || c2.items.length > 30) issue("items", "Use between 2 and 30 words.");
    c2.items.forEach((item, n) => {
      if (crosswordLetters(wordOf(item)).length < 2) issue(`items.${n}`, `Word ${n + 1} needs at least two letters.`);
    });
    const keys = c2.items.map((item) => crosswordLetters(wordOf(item)));
    if (new Set(keys).size !== keys.length) issue("items", "Use each word once.");
    const { slots } = crosswordOf(c2.items);
    if (c2.items.length >= 2 && (!slots.some((s) => s.dir === "across") || !slots.some((s) => s.dir === "down"))) issue("items", "Add words that share some letters, so they cross each other. Learner A explains the across words and learner B the down words.");
  }
  if (c2.kind === "hangman") {
    if (c2.items.length < 1 || c2.items.length > 50) issue("items", "Use between 1 and 50 words.");
    c2.items.forEach((item, n) => {
      const word = wordOf(item);
      if (!lettersIn(word).length) issue(`items.${n}`, `Word ${n + 1} needs at least one letter from A to Z.`);
      else if (word.length > 40) issue(`items.${n}`, `Keep word ${n + 1} to 40 characters.`);
    });
    const lives = livesOf(c2);
    if (!Number.isInteger(lives) || lives < MIN_LIVES || lives > MAX_LIVES) issue("lives", `Choose from ${MIN_LIVES} to ${MAX_LIVES} wrong guesses.`);
  }
}

// src/communicative/pairModel.ts
var PAIR_KINDS = ["sealedBids", "compareAccounts", "findPartner", "caseConference", ...GAME_KINDS];
var PAIR_LABELS = {
  sealedBids: "Sealed bids",
  compareAccounts: "Compare two accounts",
  findPartner: "Find your partner",
  caseConference: "Case conference",
  ...GAME_LABELS
};
var isPairKind = (kind) => PAIR_KINDS.includes(kind);
var DEFAULT_BUDGET = 300;
var budgetOf = (c2) => c2.settings.budget ?? DEFAULT_BUDGET;
var isEvidence = (item) => item.cardType === "evidence";
var PAIR_KEYED = ["sealedBids", "findPartner", ...GAME_KEYED];
var textOf = (item) => {
  const walk = (nodes = []) => nodes.map((n) => n.text ?? walk(n.content)).join(" ");
  return (item.title || walk(item.content)).replace(/\s+/g, " ").trim();
};
function validatePairActivity(c2, issue) {
  if (!isPairKind(c2.kind)) return;
  if (isGameKind(c2.kind)) return validateTeamGame(c2, issue);
  if (c2.kind === "sealedBids") {
    const budget = budgetOf(c2);
    if (!Number.isSafeInteger(budget) || budget < 1 || budget > 1e5) issue("budget", "Choose an opening budget from 1 to 100,000 points.");
    if (c2.items.length < 1 || c2.items.length > 30) issue("items", "Use between 1 and 30 sentences.");
    c2.items.forEach((item, n) => {
      if (item.verdict !== "correct" && item.verdict !== "incorrect") issue(`items.${n}.verdict`, `Say whether sentence ${n + 1} is correct or incorrect.`);
      if (item.verdict === "incorrect" && !item.correction?.trim()) issue(`items.${n}.correction`, `Write the correct version of sentence ${n + 1}.`);
    });
  }
  if (c2.kind === "compareAccounts") {
    if (c2.items.length < 1 || c2.items.length > 20) issue("items", "Use between 1 and 20 questions.");
  }
  if (c2.kind === "findPartner") {
    if (c2.items.length < 2 || c2.items.length > 50) issue("items", "Add between 2 and 50 pairs.");
    c2.items.forEach((item, n) => {
      if (!item.match?.trim() && !item.matchPicture?.src) issue(`items.${n}.match`, `Pair ${n + 1} needs a second half. Add the partner\u2019s card under \u201CPairs\u201D.`);
    });
    if (new Set(c2.items.map((item) => [textOf(item).toLowerCase(), item.picture?.src ?? "", (item.match ?? "").trim().toLowerCase(), item.matchPicture?.src ?? ""].join("\0"))).size !== c2.items.length) issue("items", "Make each pair different, so every card has one right partner.");
  }
  if (c2.kind === "caseConference") {
    if (!c2.items.some(isEvidence)) issue("items", "Add at least one piece of evidence for everyone to read.");
    if (c2.items.filter((item) => !isEvidence(item)).length < 2) issue("items", "Add at least two roles, one for each learner in a group.");
    const options = c2.settings.caseOptions ?? [];
    if (options.some((x) => !x.trim()) || new Set(options.map((x) => x.trim())).size !== options.length) issue("caseOptions", "Make each possible decision different, without blank lines.");
    if (options.length === 1) issue("caseOptions", "Give at least two possible decisions, or none for a free answer.");
  }
}

// src/lib/shortForms.ts
var set = (s) => new Set(s.split(" "));
var PRONOUN = set("i you he she it we they that there here this who what where when why how everyone everybody someone somebody anyone anybody no-one nobody everything something anything nothing one");
var SMALL = set("not just already never ever always also still only really now recently finally probably so very too often usually");
var PERFECT = set("just already never ever always recently finally");
var VERY = set("so very too");
var PARTICIPLE = set("been got had gone done seen made taken given known said told thought bought brought caught taught found lost left kept felt met paid sent spent built heard held read written spoken broken chosen driven eaten fallen forgotten flown frozen grown hidden ridden risen shown stolen swum sung sunk drunk begun rung run come become won worn torn born drawn thrown blown put cut set hit let hurt shut cost quit spread slept swept wept dreamt learnt burnt spelt spilt understood stood sat sold shaken woken beaten bitten led fed fought forgiven laid lain lent lit proven shot stuck struck sworn swung bent bet bound dealt dug hung");
var EITHER = set("put cut set hit let hurt shut cost quit spread read come become run bet");
var NOT_ED = set("need feed speed succeed proceed exceed bleed breed seed weed red bed");
var MAIN = set("a an the to no some any my your his her its our their this that these those");

// src/lib/calendar.ts
var newId = () => Math.random().toString(36).slice(2, 10);
var WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
var SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
var newCalendar = () => ({
  type: "calendar",
  attrs: { id: newId(), title: "", view: "week", start: "", days: 5, weekday: 0, from: 9, to: 17, step: 60, mode: "read", shared: false, review: false, slots: [], expect: [] }
});
var calAttrs = (a) => ({
  ...newCalendar().attrs,
  ...a ?? {},
  slots: Array.isArray(a?.slots) ? a.slots : [],
  expect: Array.isArray(a?.expect) ? a.expect : []
});
var pad = (n) => String(n).padStart(2, "0");
var parseDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
};
var addDays = (d, n) => new Date(d.getTime() + n * 864e5);
var weekdayOf = (d) => (d.getUTCDay() + 6) % 7;
function calDays(a) {
  const start = parseDate(a.start);
  if (a.view === "month") {
    if (start) {
      const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      const gridStart = addDays(first, -weekdayOf(first));
      return Array.from({ length: 42 }, (_, i) => {
        const d = addDays(gridStart, i);
        return { label: `${WEEKDAYS[weekdayOf(d)]} ${d.getUTCDate()}`, short: String(d.getUTCDate()), date: d, outside: d.getUTCMonth() !== first.getUTCMonth() };
      });
    }
    return Array.from({ length: 35 }, (_, i) => ({ label: `Week ${Math.floor(i / 7) + 1}, ${WEEKDAYS[i % 7]}`, short: String(i + 1) }));
  }
  const count = a.view === "day" ? 1 : Math.max(1, Math.min(7, a.days || 5));
  return Array.from({ length: count }, (_, i) => {
    if (start) {
      const d = addDays(start, i);
      return { label: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }), short: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), date: d };
    }
    const w = a.view === "day" ? (a.weekday || 0) % 7 : i % 7;
    return { label: WEEKDAYS[w], short: SHORT[w] };
  });
}
function calTimes(a) {
  if (a.view === "month") return [""];
  const step = a.step === 30 ? 30 : 60;
  const out = [];
  for (let m = Math.max(0, a.from) * 60; m < Math.min(24, Math.max(a.from + 1, a.to)) * 60; m += step) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  return out;
}
var timeLabel = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const hh = h % 12 || 12;
  return `${hh}${m ? "." + pad(m) : ""} ${h < 12 ? "am" : "pm"}`;
};
var onCalendar = (a, at, exact = false) => at.day >= 0 && at.day < calDays(a).length && (a.view === "month" && !exact || calTimes(a).includes(at.time));
function calKeyOf(a) {
  const off = [...a.slots.filter((s) => s.blank && !s.example && !onCalendar(a, s)).map((s) => s.id), ...a.expect.filter((x) => x.at.length && !x.at.some((at) => onCalendar(a, at, true))).map((x) => x.id)];
  return { kind: "calendar", slots: Object.fromEntries(a.slots.filter((x) => x.blank && !x.example).map((x) => [x.id, (x.answers ?? []).filter((v) => v.trim())])), expect: a.expect, review: !!a.review, ...off.length ? { off } : {} };
}

// src/lib/clock.ts
function parseTime(value) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(value ?? ""));
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 24 || min > 59) return null;
  return { h: h % 12, m: min };
}
var formatTime = (t) => `${t.h === 0 ? 12 : t.h}:${String(t.m).padStart(2, "0")}`;
var normaliseTime = (value) => {
  const t = parseTime(value);
  return t ? formatTime(t) : "";
};

// src/lib/richWordsKey.ts
var KEY_FIELDS = ["hint", "feedback", "model"];
function splitRichWords(attrs) {
  const all = attrs?.richWords ?? {};
  const learner = {};
  const key = {};
  for (const [k, v] of Object.entries(all)) (KEY_FIELDS.includes(k.split(".")[0]) ? key : learner)[k] = v;
  return { learner: sortedRich(Object.keys(learner).length ? learner : null), key };
}
function sortedRich(rich) {
  return rich ? Object.fromEntries(Object.entries(rich).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : null;
}

// src/lib/recordingPart.ts
var LEAST = 0.5;
var round = (t) => Math.round(t * 100) / 100;
function spanOf(x) {
  const { a, b } = x && typeof x === "object" ? x : {};
  return typeof a === "number" && typeof b === "number" && a >= 0 && b < Infinity && b - a >= LEAST - 1e-3 ? { a: round(a), b: round(b) } : null;
}
function heardOf(x) {
  const at = spanOf(x), media = x?.media;
  return at && typeof media === "string" && media ? { media, ...at } : null;
}

// functions/ai/guides.js
var c = (name, max, looks, marks, teacher = false, task = false) => ({ name, max, looks, marks, ...teacher ? { teacher: true } : {}, ...task ? { task: true } : {} });
var READY_GUIDES = [
  { id: "ielts-writing", kind: "write", name: "IELTS essay", about: "Bands 0 to 9", scale: "bands", criteria: [
    c("Task response", 9, "Is every part of the question answered, with a clear opinion and reasons?", [[8, "every part answered fully, with ideas that are explained and backed up"], [7, "every part answered and a clear opinion; an idea or two could go further"], [6, "the question is answered, but some ideas are thin or not clearly linked to it"], [5, "only part of the question is answered, or there is little to back the ideas up"], [4, "the answer is very short, or mostly about something else"]], false, true),
    c("Coherence and cohesion", 9, "Can you follow it easily? Paragraphs, order and linking words.", [[8, "you never have to read a sentence twice; the links do their job quietly"], [7, "a sensible order, one point to a paragraph, with a small slip in linking here and there"], [6, "you can see the plan; some links are missing, or the same few are used again and again"], [5, "some order, but ideas jump or paragraphs are unclear"], [4, "hard to see how the ideas fit together"]]),
    c("Vocabulary", 9, "Is there enough range, and are the words the right ones?", [[8, "exact words, well chosen, and hardly ever a wrong one"], [7, "some well-chosen, less usual words, with the odd one that doesn\u2019t fit"], [6, "says what is needed; more ambitious words are sometimes wrong but you still understand"], [5, "the same words come back, and wrong ones stand out"], [4, "basic words only, and mistakes make some parts hard to understand"]]),
    c("Grammar", 9, "Are there different kinds of sentence, and how many are correct?", [[8, "sentences are varied, and you have to look for a mistake"], [7, "short and long sentences, with more right than wrong"], [6, "short sentences are safe and longer ones are tried; the mistakes don\u2019t hide the meaning"], [5, "the same sentence shape most of the time, with mistakes that sometimes make you stop"], [4, "mostly short simple sentences, with mistakes in most of them"]])
  ] },
  { id: "b2-writing", kind: "write", name: "B2 First essay", about: "Out of 20", scale: "points", criteria: [
    c("Content", 5, "Is everything the task asks for there?", [[5, "all the points in the task are there, each with something said about it"], [3, "most of it is there; something small is missing or off the point"], [1, "a lot is missing or about something else"]], false, true),
    c("Communicative achievement", 5, "Is it right for its reader and its kind of text?", [[5, "you want to keep reading, and it sounds right for its reader from start to finish"], [3, "it mostly sounds right for its reader, and the main ideas arrive"], [1, "the style often doesn\u2019t fit the task"]]),
    c("Organisation", 5, "Is it well ordered and well linked?", [[5, "well ordered, with a variety of linking"], [3, "generally well ordered, with common linking words"], [1, "simple linking only, and the order is not always clear"]]),
    c("Language", 5, "Range and accuracy of words and grammar.", [[5, "varied words and sentences; a slip doesn\u2019t slow you down"], [3, "safe, common language used well; you understand it even where it goes wrong"], [1, "basic language, and mistakes sometimes hide the meaning"]])
  ] },
  { id: "ielts-speaking", kind: "talk", name: "IELTS speaking", about: "Bands 0 to 9", scale: "bands", criteria: [
    c("Fluency", 9, "Can they keep going, and do their answers hang together? You hear this, so you mark it.", [[8, "talks easily and builds on each idea; any pause is for thinking, not for English"], [7, "gives long answers comfortably, going back now and then to fix something"], [6, "tries to say more than the minimum, and now and then the point gets lost"], [5, "gets there, but with many stops, repeats and new starts"], [4, "one-line answers, joined with \u201Cand\u201D or not joined"]], true),
    c("Vocabulary", 9, "Is there enough range to say what they mean?", [[8, "a word for almost everything, and an easy way round when there isn\u2019t"], [7, "some well-chosen, less usual words, with the odd one that doesn\u2019t fit"], [6, "can explain most things, even without the exact word"], [5, "fine for daily life; stuck when the topic changes"], [4, "common words only, with gaps where a word is missing"]]),
    c("Grammar", 9, "Are there different kinds of sentence, and how many are correct?", [[8, "sentences are varied, and mistakes are rare"], [7, "longer sentences come easily, and more are right than wrong"], [6, "tries longer sentences too; the slips in them seldom confuse"], [5, "short sentences are mostly right; longer ones usually go wrong"], [4, "mostly simple sentences, with frequent mistakes"]]),
    c("Pronunciation", 9, "Is it easy to understand them? You hear this, so you mark it.", [], true)
  ] },
  { id: "b2-speaking", kind: "talk", name: "B2 First speaking", about: "Out of 20", scale: "points", criteria: [
    c("Grammar and vocabulary", 5, "Range and control of words and grammar.", [[5, "short sentences are right and many longer ones too, with words for more than daily life"], [3, "short sentences are right, with words for daily life"], [1, "some short sentences are right, with words for a few well-known subjects"]]),
    c("Longer answers", 5, "Do answers go further, stay on the point and hang together?", [[5, "gives full answers that stay with the question, one idea leading to the next"], [3, "says more than a phrase, and mostly about the question"], [1, "answers are short, with a lot of repeating"]]),
    c("Pronunciation", 5, "Is it easy to understand them? You hear this, so you mark it.", [], true),
    c("Working together", 5, "Do they start, answer and keep the conversation moving?", [[5, "asks as well as answers, and takes the talk somewhere new"], [3, "answers what is asked, and seldom needs a push"], [1, "waits to be asked, and needs help to go on"]])
  ] }
];

// functions/ai/feedback-choice.js
var givesMark = (f2) => f2?.kind === "mark";

// src/training/developmentForms.ts
var OBSERVE_CRITERIA = [
  { g: "Planning", items: [{ id: "p1", t: "Clear, achievable aims" }, { id: "p2", t: "Stages that build towards the aim" }, { id: "p3", t: "Realistic timing" }] },
  { g: "Language", items: [{ id: "l1", t: "Accurate analysis of the target language" }, { id: "l2", t: "Meaning checked clearly (concept questions, timelines)" }, { id: "l3", t: "Pronunciation modelled and drilled" }] },
  { g: "Teaching", items: [{ id: "t1", t: "Clear instructions, checked" }, { id: "t2", t: "Monitoring and support during tasks" }, { id: "t3", t: "Useful feedback and error correction" }] },
  { g: "Learners", items: [{ id: "s1", t: "Participation and teacher input serve the lesson aims" }, { id: "s2", t: "Interaction patterns fit the task and include everyone" }, { id: "s3", t: "Rapport, and every learner included" }] }
];

// src/training/whoFills.ts
var CRITERION_IDS = OBSERVE_CRITERIA.flatMap((g) => g.items.map((c2) => c2.id));
var OWN = {
  analysis: ["target", "context", "meaning", "form", "pron", "appropriacy", "ccqs", "problems"],
  plan: ["aim", "subaims", "level", "assume", "stages"],
  observe: ["who", "by", "when", ...CRITERION_IDS, "strengths", "actions"]
};
var OBSERVER_FILLS = ["by", ...CRITERION_IDS, "strengths", "actions"];

// src/lib/keptPlaces.ts
var PACK = {
  categorise: { how: "map", rows: "items", cols: "cats" },
  label: { how: "map", rows: "points", cols: "labels" },
  gapped: { how: "map", cols: "options" },
  matching: { how: "map", rows: "statements", cols: "options" },
  sentences: { how: "order", rows: "items" },
  odd: { how: "odd", rows: "words" },
  pairs: { how: "each", rows: "items" },
  highlight: { how: "words" },
  fix: { how: "fix" }
};
var howOfNode = (n) => n.type === "choice" || n.type === "mcq" ? "one" : n.type === "match" ? "map" : n.type === "randomPick" ? "cards" : n.type === "reflect" ? "items" : n.type === "pq" ? PACK[String(n.attrs?.kind)]?.how : void 0;
var howOfEntry = (e) => e.kind === "mcq" || e.kind === "multi" ? "one" : e.kind === "match" ? "map" : e.kind === "pack" ? PACK[String(e.t)]?.how : void 0;
var places = (p, list2) => p?.at ?? list2.map((_, i) => i);
var inOrder = (p, list2) => p ? p.at.map((s) => list2[s]) : list2;
var spread = (p, list2, empty) => {
  if (!p) return list2;
  const out = Array.from({ length: p.n }, () => empty);
  p.at.forEach((s, i) => {
    out[s] = list2[i] ?? empty;
  });
  return out;
};
var toShown = (p, s) => typeof s !== "number" ? -1 : p ? p.at.indexOf(s) : s;
var toStored = (p, i) => typeof i !== "number" ? -1 : p ? p.at[i] ?? -1 : i;
var samePlaces = (p, same2, to) => !p ? same2 : to === "shown" ? p.at.map((s) => p.at.indexOf(same2[s])) : spread(p, same2.map((g) => p.at[g]), -1).map((g, i) => g < 0 ? i : g);
var mark = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
function common(a, b) {
  const out = [];
  let from = 0, endA = a.length, endB = b.length;
  while (from < endA && from < endB && a[from] === b[from]) out.push([from, from++]);
  const tail = [];
  while (endA > from && endB > from && a[endA - 1] === b[endB - 1]) tail.push([--endA, --endB]);
  const n = endA - from, m = endB - from;
  if (n && m && n * m <= 4e6) {
    const best = new Uint32Array((n + 1) * (m + 1)), w = m + 1;
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i * w + j] = a[from + i] === b[from + j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    for (let i = 0, j = 0; i < n && j < m; ) {
      if (a[from + i] === b[from + j]) out.push([from + i++, from + j++]);
      else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
      else j++;
    }
  }
  return [...out, ...tail];
}
var POINT = /^-?[\d.]+,-?[\d.]+$/;
function alike(a, b) {
  if (POINT.test(a) && POINT.test(b)) return true;
  const [x, y] = [a, b].map((s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  if (x.startsWith(y) || y.startsWith(x)) return true;
  const pairs = (s) => Array.from({ length: s.length - 1 }, (_, i) => s.slice(i, i + 2)), left = pairs(x), right = pairs(y), all = left.length + right.length;
  let both2 = 0;
  for (const p of left) {
    const at = right.indexOf(p);
    if (at >= 0) {
      both2++;
      right.splice(at, 1);
    }
  }
  return both2 * 4 >= all;
}
function settle(before, was, now, sort) {
  const old = places(before, was), words3 = sort === "text" ? was : inOrder(before, was), gone = { ...before?.gone };
  let n = Math.max(before?.n ?? 0, was.length);
  const at = now.map(() => -1), from = now.map(() => -1);
  const free2 = new Set(old.map((_, i) => i));
  const take = (i, k) => {
    at[i] = old[k];
    from[i] = k;
    free2.delete(k);
  };
  if (sort === "text") for (const [k, i] of common(words3, now)) take(i, k);
  else now.forEach((w, i) => {
    if (!w.trim()) return;
    for (const k of free2) if (words3[k] === w) {
      take(i, k);
      return;
    }
  });
  if (sort !== "text") now.forEach((w, i) => {
    if (at[i] >= 0 || !w.trim()) return;
    const back = Object.keys(gone).find((s) => gone[s] === mark(w));
    if (back !== void 0) {
      at[i] = Number(back);
      delete gone[back];
    }
  });
  if (sort === "mixed") {
    const left = now.flatMap((_, i) => at[i] < 0 ? [i] : []);
    if (left.length === 1 && free2.size === 1 && alike(words3[[...free2][0]], now[left[0]])) take(left[0], [...free2][0]);
  } else if (free2.size) for (let i = 0; i < now.length; i++) {
    if (at[i] >= 0) continue;
    let end = i;
    while (end + 1 < now.length && at[end + 1] < 0) end++;
    const a = i ? from[i - 1] : -1, b = end + 1 < now.length ? from[end + 1] : words3.length, size = end - i + 1;
    const whole = i === 0 && end === now.length - 1;
    if ((i === 0 || a >= 0) && (end + 1 === now.length || b >= 0) && b - a - 1 === size && (!whole || size === 1) && Array.from({ length: size }, (_, k) => free2.has(a + 1 + k) && !!now[i + k].trim() && !!words3[a + 1 + k].trim() && alike(words3[a + 1 + k], now[i + k])).every(Boolean)) for (let k = 0; k < size; k++) take(i + k, a + 1 + k);
    i = end;
  }
  now.forEach((_, i) => {
    if (at[i] < 0) {
      for (const k of free2) if (!words3[k].trim()) {
        take(i, k);
        break;
      }
    }
  });
  now.forEach((_, i) => {
    if (at[i] < 0) at[i] = n++;
  });
  if (sort !== "text") {
    for (const k of free2) if (words3[k].trim()) gone[old[k]] = mark(words3[k]);
  }
  if (n === at.length && at.every((s, i) => s === i)) return void 0;
  return { at, n, ...Object.keys(gone).length ? { gone } : {} };
}
var UNSEEN = "\u200B";
var CARD = { type: "pickCard", attrs: { title: "" }, content: [{ type: "paragraph" }] };
var strings = (x) => Array.isArray(x) ? x.map((v) => String(v ?? "")) : [];
var cardWords = (n) => {
  const { attrs, content } = n;
  return JSON.stringify([attrs?.title ?? "", content ?? []]);
};
var aroundGaps = (text, count) => {
  const out = Array.from({ length: count }, () => ""), parts2 = text.split(/\{\{(\d+)\}\}/);
  for (let i = 1; i < parts2.length; i += 2) {
    const g = Number(parts2[i]) - 1;
    if (g >= 0 && g < count) out[g] = [parts2[i - 1].trimEnd().slice(-24), parts2[i + 1].trimStart().slice(0, 24)].join("_");
  }
  return out;
};
var gapsAt = (text, to) => text.replace(/\{\{(\d+)\}\}/g, (all, d) => {
  const g = to(Number(d) - 1);
  return g >= 0 ? `{{${g + 1}}}` : all;
});
var richAt = (rich, list2, to) => !rich ? rich : Object.fromEntries(Object.entries(rich).flatMap(([k, v]) => {
  const m = new RegExp(`^${list2}\\.(\\d+)$`).exec(k);
  if (!m) return [[k, v]];
  const i = to(Number(m[1]));
  return i >= 0 ? [[`${list2}.${i}`, v]] : [];
}));
function partsOf(n) {
  const a = n.attrs ?? {}, d = a.data ?? {};
  if (n.type === "match") return { rows: strings(a.left), cols: strings(a.right), sort: { rows: "list", cols: "mixed" } };
  if (n.type === "randomPick") return { rows: (n.content ?? []).map((c2) => cardWords(shownContent(c2))), sort: { rows: "list", cols: "list" } };
  if (n.type !== "pq") return { cols: strings(a.options), sort: { rows: "list", cols: "list" } };
  switch (a.kind) {
    case "categorise":
      return { rows: strings(d.items), cols: strings(d.cats), sort: { rows: "mixed", cols: "list" } };
    case "label":
      return { rows: (d.points ?? []).map((p) => `${p?.x},${p?.y}`), cols: strings(d.labels), sort: { rows: "list", cols: "mixed" } };
    case "gapped":
      return { rows: aroundGaps(String(d.text ?? ""), Number(d.gaps) || 0), cols: strings(d.options), sort: { rows: "list", cols: "mixed" } };
    case "matching":
      return { rows: strings(d.statements), cols: strings(d.options).map((o, i) => String(d.names?.[i] ?? "").trim() || o), sort: { rows: "list", cols: "list" } };
    case "sentences":
      return { rows: strings(d.items), sort: { rows: "mixed", cols: "list" } };
    case "odd":
      return { rows: strings(d.words), sort: { rows: "mixed", cols: "list" } };
    case "pairs":
      return { rows: (d.items ?? []).map((x) => String(x?.say ?? "")), each: (d.items ?? []).map((x) => strings(x?.options)), sort: { rows: "list", cols: "mixed" } };
    default:
      return { rows: strings(d.toks), sort: { rows: "text", cols: "list" } };
  }
}
function lists(n, k, to) {
  const a = { ...n.attrs }, move = (p, list2, empty) => to === "shown" ? inOrder(p, list2 ?? []) : spread(p, list2 ?? [], empty);
  const index = (p) => (i) => to === "shown" ? toShown(p, i) : toStored(p, i);
  delete a.kept;
  if (to === "stored") a.kept = k;
  if (n.type === "randomPick") return { ...n, attrs: a, content: move(k.rows, n.content, CARD) };
  if (n.type === "match") return { ...n, attrs: { ...a, left: move(k.rows, a.left, ""), right: move(k.cols, a.right, "") } };
  if (n.type !== "pq") return { ...n, attrs: { ...a, options: move(k.cols, a.options, ""), ...a.richWords ? { richWords: richAt(a.richWords, "options", index(k.cols)) } : {} } };
  const d = { ...a.data }, about = PACK[String(a.kind)];
  if (about?.cols) d[about.cols] = move(k.cols, d[about.cols], "");
  if (a.kind === "pairs") {
    if (to === "shown") d.items = inOrder(k.rows, d.items ?? []).map((x, i) => ({ ...x, options: inOrder(k.each?.[i], x?.options ?? []) }));
    else d.items = spread(k.rows, (d.items ?? []).map((x, i) => ({ ...x, options: spread(k.each?.[i], x.options ?? [], "") })), { say: "", options: [] });
  } else if (a.kind === "gapped") {
    d.text = gapsAt(String(d.text ?? ""), index(k.rows));
    d.gaps = k.rows ? to === "shown" ? k.rows.at.length : k.rows.n : d.gaps;
  } else if (about?.rows) d[about.rows] = move(k.rows, d[about.rows], a.kind === "label" ? { x: -50, y: -50 } : "");
  if (a.kind === "matching") {
    d.names = move(k.cols, d.names, "");
    if (a.richWords) a.richWords = richAt(a.richWords, "names", index(k.cols));
  }
  return { ...n, attrs: { ...a, data: d } };
}
function keyLists(e, k, to) {
  const how = howOfEntry(e), out = { ...e };
  delete out.kept;
  if (to === "stored") out.kept = k;
  const col = (i) => i < 0 ? i : to === "shown" ? toShown(k.cols, i) : toStored(k.cols, i), row = (i) => i < 0 ? i : to === "shown" ? toShown(k.rows, i) : toStored(k.rows, i);
  const rows = (list2) => to === "shown" ? inOrder(k.rows, list2) : spread(k.rows, list2, -1);
  if (how === "one") {
    out.correct = Array.isArray(e.correct) ? e.correct.map(col).filter((i) => i >= 0) : col(e.correct);
    if (e.optFb) out.optFb = to === "shown" ? inOrder(k.cols, e.optFb).map((x) => x ?? "") : spread(k.cols, e.optFb, "");
    if (e.richWords) out.richWords = richAt(e.richWords, "feedback", (i) => col(i));
  } else if (e.kind === "match") {
    out.map = rows((e.map ?? []).map(col));
    if (e.same) out.same = samePlaces(k.cols, e.same, to);
  } else if (e.kind === "pack") {
    const x = { ...e.k };
    if (how === "map") {
      x.map = rows((x.map ?? []).map(col));
      if (x.same) x.same = samePlaces(e.t === "categorise" ? k.rows : k.cols, x.same, to);
    } else if (how === "order") {
      x.order = (x.order ?? []).map(row);
      if (x.same) x.same = samePlaces(k.rows, x.same, to);
    } else if (how === "odd") x.odd = row(x.odd);
    else if (how === "each") {
      const each = (i, v) => v < 0 ? v : to === "shown" ? toShown(k.each?.[i], v) : toStored(k.each?.[i], v);
      x.map = to === "shown" ? inOrder(k.rows, x.map ?? []).map((v, i) => each(i, v)) : rows((x.map ?? []).map((v, i) => each(i, v)));
    }
    out.k = x;
  }
  return out;
}
var CHOOSE = ["choice", "checklist", "single", "multi", "rank"];
var seen = (type, list2) => strings(list2).filter((o) => type === "reflect" ? !!o : !!o.trim());
function settleItem(type, now, was) {
  if (!was || !CHOOSE.includes(String(now.type)) || !CHOOSE.includes(String(was.type))) return now;
  const options = seen(type, now.options), kept = settle(was.kept, seen(type, was.options), options, "list");
  if (!kept) return now;
  const points = now.points && (now.options ?? []).flatMap((o, i) => o.trim() ? [now.points[i] ?? null] : []);
  return { ...now, options: spread(kept, options, UNSEEN), ...points ? { points: spread(kept, points, null) } : {}, kept };
}
var shownItem = (q) => {
  if (!q.kept) return q;
  const { kept, ...rest } = q;
  return { ...rest, options: inOrder(kept, q.options ?? []), ...q.points ? { points: inOrder(kept, q.points) } : {} };
};
var eachNode = (n, see) => {
  see(n);
  n.content?.forEach((c2) => eachNode(c2, see));
};
var same = (a, b) => (a.type === b.type || howOfNode(a) === "one" && howOfNode(b) === "one") && a.attrs?.kind === b.attrs?.kind;
function keepPlaces(content, key, before, reworded = false) {
  if (!before) return { content, key };
  const was = /* @__PURE__ */ new Map();
  eachNode(before, (n) => {
    if (n.attrs?.id && (howOfNode(n) || n.type === "survey") && !was.has(String(n.attrs.id))) was.set(String(n.attrs.id), n);
  });
  if (!was.size) return { content, key };
  const nextKey = { ...key };
  const walk = (n) => {
    const inside2 = n.content ? { ...n, content: n.content.map(walk) } : n;
    const id = n.attrs?.id ? String(n.attrs.id) : "", old = id ? was.get(id) : void 0, how = howOfNode(n);
    if (!old || n.attrs?.example || old.attrs?.example || !same(n, old)) return inside2;
    if (n.type === "survey" || n.type === "reflect") {
      const list2 = n.type === "survey" ? "questions" : "items", items = n.attrs[list2] ?? [], olds = old.attrs[list2] ?? [];
      const next2 = items.map((q) => settleItem(n.type, q, olds.find((x) => x.id === q.id)));
      return next2.some((q, i) => q !== items[i]) ? { ...inside2, attrs: { ...n.attrs, [list2]: next2 } } : inside2;
    }
    if (!how || how !== "cards" && !key[id]) return inside2;
    const kept0 = old.attrs?.kept, a = partsOf(old), b = partsOf(how === "cards" ? n : inside2), kept = {};
    const rows = b.rows && settle(kept0?.rows, a.rows ?? [], b.rows, b.sort.rows), cols = b.cols && (reworded && how === "one" && places(kept0?.cols, a.cols ?? []).length === b.cols.length ? kept0?.cols : settle(kept0?.cols, a.cols ?? [], b.cols, b.sort.cols));
    if (rows) kept.rows = rows;
    if (cols) kept.cols = cols;
    if (b.each) {
      const place = places(rows, b.rows), wasAt = places(kept0?.rows, a.rows ?? []);
      const each = b.each.map((list2, i) => {
        const s = place[i], k = wasAt.indexOf(s);
        return k < 0 ? null : settle(kept0?.each?.[k], a.each?.[s] ?? [], list2, "mixed") ?? null;
      });
      if (each.some(Boolean)) kept.each = each;
    }
    if (!kept.rows && !kept.cols && !kept.each) return inside2;
    if (key[id]) nextKey[id] = keyLists(key[id], kept, "stored");
    return lists(inside2, kept, "stored");
  };
  return { content: walk(content), key: nextKey };
}
var holdsKept = (n) => !!n.attrs?.kept || n.type === "survey" && !!n.attrs?.questions?.some((q) => q.kept) || n.type === "reflect" && !!n.attrs?.items?.some((q) => q.kept) || !!n.content?.some(holdsKept);
function shownContent(content, { key, surveys = true } = {}) {
  if (!content || !holdsKept(content)) return content;
  const walk = (n) => {
    const out = n.content ? { ...n, content: n.content.map(walk) } : n, a = n.attrs;
    if (n.type === "survey") return surveys && a?.questions ? { ...out, attrs: { ...a, questions: a.questions.map(shownItem) } } : out;
    if (n.type === "reflect") return a?.items ? { ...out, attrs: { ...a, items: a.items.map(shownItem) } } : out;
    if (!a?.kept || key && n.type !== "randomPick" && !key[String(a.id)]) return out;
    return lists(out, a.kept, "shown");
  };
  return walk(content);
}

// src/lib/questions.ts
function shuffle2(list2, seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h += 1831565813;
    let t = h;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const a = [...list2];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function mixed(list2, seed) {
  const a = shuffle2(list2, seed);
  if (a.length > 1 && a.every((x, i) => x === list2[i])) a.push(a.shift());
  return a;
}
var matchOptions = (rights, extras, id) => {
  const a = shuffle2([...rights.filter((r) => r.trim()), ...extras.filter((x) => x.trim()).sort()], id);
  rights.forEach((r, i) => {
    if (!r.trim() || a[i] !== r) return;
    const from = a.findIndex((_, k) => a[(i + 1 + k) % a.length] !== r && r !== rights[(i + 1 + k) % a.length]), j = (i + 1 + from) % a.length;
    if (from >= 0) [a[i], a[j]] = [a[j], a[i]];
  });
  return a;
};
var teachersBox = (n) => n.type === "pdfBox" && !!n.attrs?.key && !n.attrs.sealed;
var printOf = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + s.length.toString(36);
};
var splitWords = (s) => s.trim().split(/\s+/).filter(Boolean);
var pairOn = (a) => a.mode === "slots" && !!a.pair && typeof a.pair === "object" && a.pair.off !== true;
function splitKey(content, keepActivities = false, before, reworded = false) {
  const key = {};
  const activities = {};
  const dropAnswers = [];
  const walk = (n) => {
    const out = { ...n };
    const a = n.attrs ?? {};
    const id = a.id;
    if (n.type === "communicativeActivity" && id && !keepActivities) {
      activities[id] = structuredClone(n);
      return { type: n.type, attrs: { id, kind: a.kind, instruction: a.instruction ?? "", sealed: true }, content: [] };
    }
    if (teachersBox(n) && !keepActivities) {
      const sealed = "box-" + printOf(JSON.stringify(n));
      activities[sealed] = structuredClone(n);
      return { type: n.type, attrs: { page: a.page ?? 0, key: true, sealed }, content: [{ type: "paragraph" }] };
    }
    if (n.type === "mediaBrief" && id) {
      key[id] = { kind: "brief", brief: structuredClone(a.brief ?? {}) };
      return { type: n.type, attrs: { id } };
    }
    if (n.type === "picture" && a.generatedBrief) {
      const assetId = id || "brief-" + Math.random().toString(36).slice(2, 12);
      key[assetId] = { kind: "brief", brief: structuredClone(a.generatedBrief) };
      out.attrs = { ...a, id: assetId };
      delete out.attrs.generatedBrief;
    }
    if (id && !a.example) {
      if (n.type === "gap") {
        const also = (a.also ?? []).filter((x) => x.trim() && a.answers?.includes(x));
        key[id] = { kind: "gap", answers: (a.answers ?? []).filter((x) => x.trim()), ...also.length ? { also } : {}, ...a.caseSensitive ? { cs: true } : {}, ...a.exactForms ? { exact: true } : {} };
        out.attrs = { ...a, answers: [] };
        delete out.attrs.caseSensitive;
        delete out.attrs.exactForms;
        delete out.attrs.also;
      } else if (n.type === "mcq" || n.type === "choice") {
        const optFb = (a.optFeedback ?? []).some((x) => x?.trim()) ? a.optFeedback : void 0;
        if (a.multi) {
          key[id] = { kind: "multi", correct: Array.isArray(a.correct) ? a.correct : [], ...optFb ? { optFb } : {} };
          out.attrs = { ...a, correct: [] };
        } else {
          key[id] = { kind: "mcq", correct: typeof a.correct === "number" ? a.correct : -1, ...optFb ? { optFb } : {} };
          out.attrs = { ...a, correct: -1 };
        }
        delete out.attrs.optFeedback;
      } else if (n.type === "match") {
        const pairs = (a.pairs ?? []).filter((p) => p.left.trim() || p.right.trim());
        const extras = (a.extras ?? []).filter((x) => x.trim());
        const rights = matchOptions(pairs.map((p) => p.right), extras, id);
        const used = /* @__PURE__ */ new Set();
        const map = pairs.map((p) => {
          if (!p.right.trim()) return -1;
          const i = rights.findIndex((r, k) => r === p.right && !used.has(k));
          used.add(i);
          return i;
        });
        key[id] = { kind: "match", map, ...sameWords(rights) };
        out.attrs = { id, left: pairs.map((p) => p.left), right: rights, ...a.richWords ? { richWords: a.richWords } : {} };
      } else if (n.type === "dropgap") {
        key[id] = { kind: "drop", answer: (a.answer ?? "").trim() };
        if ((a.answer ?? "").trim()) dropAnswers.push(a.answer.trim());
        out.attrs = { id };
      } else if (n.type === "order") {
        const sentence = (a.sentence ?? "").trim();
        key[id] = { kind: "order", answer: sentence };
        out.attrs = { id, words: mixed(splitWords(sentence), id) };
      } else if (n.type === "pq") {
        const { pub: pub2, key: k } = splitPack(a.kind, a.data ?? {}, id);
        if (k) key[id] = { kind: "pack", t: a.kind, k };
        out.attrs = { id, kind: a.kind, data: pub2, ...a.kind === "odd" && a.data?.reason ? { reason: true } : {}, ...a.richWords ? { richWords: a.richWords } : {} };
      } else if (n.type === "calendar" && (a.mode ?? "read") !== "read") {
        const slots = a.slots ?? [];
        key[id] = calKeyOf(calAttrs(a));
        const examples = slots.filter((slot) => slot.blank && slot.example && slot.answers);
        if (examples.length) {
          const entry = key[id];
          entry.examples = Object.fromEntries(examples.map((slot) => [slot.id, { text: slot.text, answers: slot.answers }]));
        }
        out.attrs = { ...a, slots: slots.map((slot) => {
          if (!slot.blank) return slot;
          const { answers, ...visible } = slot;
          if (slot.example && answers?.length) visible.text = answers[0];
          return visible;
        }), expect: [] };
        if (pairOn(a)) key[id].pair = true;
      } else if (n.type === "clock" && a.mode !== "show") {
        key[id] = { kind: "clock", answer: normaliseTime(a.answer) };
        out.attrs = { ...a, answer: "", ...normaliseTime(a.time) === normaliseTime(a.answer) ? { time: "12:00" } : {} };
      } else if (n.type === "writing") {
        key[id] = { kind: "writing", model: a.model ?? "" };
        out.attrs = { id, minWords: a.minWords ?? null, maxWords: a.maxWords ?? null, rich: !!a.rich, spellcheck: !!a.spellcheck, points: a.points ?? 5, genre: a.genre ?? "", rubric: a.rubric ?? "none", criteria: a.criteria ?? [], ...a.getsBack ? { getsBack: a.getsBack } : {} };
        if (a.getsBack && !givesMark(a.getsBack)) Object.assign(key[id], { ungraded: true, practise: true });
      }
      if (key[id]) {
        if (a.noCorrectAnswer === true) {
          key[id].ungraded = true;
          out.attrs = { ...out.attrs, noCorrectAnswer: true };
        }
        if (a.spellingOverride === true) out.attrs = { ...out.attrs, spellingOverride: true };
        if (a.feedback?.trim()) key[id].feedback = a.feedback.trim();
        if (a.hint?.trim()) key[id].hint = a.hint.trim();
        const heard = heardOf(a.heard);
        if (heard) key[id].heard = heard;
        if (a.richWords && typeof a.richWords === "object") {
          const kept = !!out.attrs && "richWords" in out.attrs;
          const { learner, key: inKey } = splitRichWords(a);
          const toKey = kept ? inKey : a.richWords;
          if (Object.keys(toKey).length) key[id].richWords = toKey;
          if (kept && out.attrs) {
            if (learner) out.attrs = { ...out.attrs, richWords: learner };
            else {
              const { richWords: _r, ...rest } = out.attrs;
              out.attrs = rest;
            }
          }
        }
        if (out.attrs) {
          const { feedback: _f, hint: _h, heard: _at, ...rest } = out.attrs;
          out.attrs = rest;
        }
      }
    }
    if (n.type === "calendar" && id && a.pair && typeof a.pair === "object" && !keepActivities) {
      activities["cal-" + id] = { type: "calendarPair", attrs: { id, free: { A: [...a.pair.free?.A ?? []], B: [...a.pair.free?.B ?? []] }, ...pairOn(a) ? {} : { off: true } } };
      out.attrs = { ...out.attrs ?? a, pair: pairOn(a) ? {} : null };
    }
    if (n.content) out.content = n.content.map(walk);
    return out;
  };
  const pub = walk(content);
  const fillBanks = (n) => {
    const out = { ...n };
    if (n.type === "wordbank") {
      const extras = (n.attrs?.extras ?? []).filter((x) => x.trim());
      const { extras: _extras, ...rest } = n.attrs ?? {};
      out.attrs = { ...rest, words: [...dropAnswers, ...extras].sort() };
    }
    if (n.content) out.content = n.content.map(fillBanks);
    return out;
  };
  return { ...keepPlaces(fillBanks(pub), key, before, reworded), activities };
}
var noEndStop = (s) => s.replace(/[.!?,;:]+$/, "").trim() || s;
function normalise(s) {
  return noEndStop(plainI(s.normalize("NFKC")).replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').replace(/[‐-―]/g, "-").toLowerCase().replace(/\s+/g, " ").trim());
}

// src/communicative/sameCard.ts
var wordsKey = (v) => v.trim().toLocaleLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
function cardFace(item, side = "a") {
  if (!item) return "";
  const words3 = side === "a" ? item.title.trim() || plainText(item.content) : item.match ?? "", picture = side === "a" ? item.picture : item.matchPicture;
  return wordsKey(words3) || (picture?.src ? `picture:${picture.src}` : `${item.id}:${side}`);
}
var facesPair = (items, x, y) => items.some((item) => {
  const a = cardFace(item, "a"), b = cardFace(item, "b");
  return a === x && b === y || a === y && b === x;
});
var sameOrder = (items, order) => order.length === items.length && order.every((id, n) => cardFace(items.find((item) => item.id === id)) === cardFace(items[n]));
function calledCards(c2, called) {
  const faces = new Set(c2.items.filter((item) => called.includes(item.id)).map((item) => cardFace(item)));
  return [.../* @__PURE__ */ new Set([...called, ...c2.items.filter((item) => faces.has(cardFace(item))).map((item) => item.id)])];
}
function tilesJoin(items, left, right) {
  const n = items.findIndex((item) => item.id === left), next2 = items.find((item) => item.id === right);
  return n >= 0 && !!next2 && facesPair(items, cardFace(items[(n + 1) % items.length]), cardFace(next2, "b"));
}
function openLine(items, line, rest) {
  if (!line.length || !rest.length || rest.some((id) => tilesJoin(items, line[line.length - 1], id) || tilesJoin(items, id, line[0]))) return [...line];
  if (!tilesJoin(items, line[line.length - 1], line[0])) return null;
  const at = line.findIndex((id, n) => rest.some((tile) => tilesJoin(items, id, tile) || tilesJoin(items, tile, line[(n + 1) % line.length])));
  return at < 0 ? null : [...line.slice(at + 1), ...line.slice(0, at + 1)];
}
var cardWonBy = (s, id) => s.taken ? s.taken[id] : s.won[s.deckMap?.[id]?.itemId ?? id.slice(0, -2)];

// src/communicative/teamGames.ts
var GAME_ACTIONS = ["boardShow", "boardGot", "boardSkip", "boardGuesser", "cwFill", "cwDone", "hangGuess", "hangSuggest", "hangShow", "hangSkip", "hangNext"];
var GAME_PERSONAL_COMMANDS = ["cwFill", "cwDone", "hangGuess", "hangSuggest", "hangNext"];
var GAME_REVEAL_LABEL = { pairedCrossword: "Show both halves" };
var teamOfPerson = (s, id) => {
  const p = s.people.find((x) => x.id === id);
  return p ? p.teamId ?? p.id : "";
};
function guesserOrder(people) {
  const teams = /* @__PURE__ */ new Map();
  for (const p of people) {
    const t = p.teamId ?? p.id;
    teams.set(t, [...teams.get(t) ?? [], p.id]);
  }
  const lists2 = [...teams.values()], out = [];
  for (let n = 0; n < Math.max(0, ...lists2.map((l) => l.length)); n++) for (const list2 of lists2) if (list2[n]) out.push(list2[n]);
  return out;
}
function nextGuesser(people, current) {
  const order = guesserOrder(people), at = order.indexOf(current);
  return order[(at + 1) % Math.max(1, order.length)] ?? "";
}
var boardShowing = (b) => !!b && !b.done && b.shown !== false;
function cellsToFill(cw, role) {
  const mine = new Set(cw.slots.filter((s) => s.dir === sideOf(role)).flatMap(slotCells));
  return [...new Set(cw.slots.filter((s) => s.dir !== sideOf(role)).flatMap(slotCells))].filter((k) => !mine.has(k));
}
function givenCells(cw, role, words3) {
  const out = {};
  for (const slot of cw.slots.filter((s) => s.dir === sideOf(role))) {
    const letters2 = [...crosswordLetters(words3[slot.item] ?? "")];
    slotCells(slot).forEach((k, i) => {
      if (letters2[i]) out[k] = letters2[i];
    });
  }
  return out;
}
function crosswordAnswer(c2, cw) {
  const words3 = wordsOf(c2);
  return { ...givenCells(cw, "a", words3), ...givenCells(cw, "b", words3) };
}
var sameLetter = (a = "", b = "") => !!a && !!b && (letterKey(a) || a) === (letterKey(b) || b);
var wordsOf = (c2) => Object.fromEntries(c2.items.map((i) => [i.id, wordOf(i)]));
function wordsRight(c2, cw, role, cells = {}) {
  const key = crosswordAnswer(c2, cw), given = new Set(Object.keys(givenCells(cw, role, wordsOf(c2))));
  return cw.slots.filter((s) => s.dir !== sideOf(role) && slotCells(s).every((k) => given.has(k) || sameLetter(cells[k], key[k])));
}
function roleForJoiner(cw) {
  const roles = Object.values(cw.roles);
  return roles.filter((r) => r === "b").length < roles.filter((r) => r === "a").length ? "b" : "a";
}
function hangmanAt(c2, at, results) {
  const item = c2.items[at];
  return { at, item: item?.id ?? "", guessed: [], wrong: [], pattern: hangmanPattern(wordOf(item), []), status: "playing", suggestions: {}, results, done: !item, total: c2.items.length };
}
function finishWord(c2, hg, result) {
  hg.status = result === "won" ? "won" : result === "lost" ? "lost" : "shown";
  hg.suggestions = {};
  hg.pattern = [...wordOf(c2.items[hg.at]).normalize("NFC")];
  hg.results = [...hg.results.filter((r) => r.item !== hg.item), { item: hg.item, result, wrong: hg.wrong.length }];
  if (hg.at >= c2.items.length - 1) hg.done = true;
}
function gameStart(c2, s) {
  if (c2.kind === "backToBoard") s.board = { at: 0, guesser: guesserOrder(s.people)[0] ?? "", turns: [], scores: {}, done: !c2.items.length, total: c2.items.length, shown: false };
  if (c2.kind === "pairedCrossword") s.crossword = { ...crosswordOf(c2.items), roles: Object.fromEntries(s.people.map((p, n) => [p.id, n % 2 ? "b" : "a"])) };
  if (c2.kind === "hangman") s.hangman = hangmanAt(c2, 0, []);
}
function gameJoin(c2, s, person) {
  if (c2.kind === "pairedCrossword" && s.crossword && !s.crossword.roles[person.id]) s.crossword.roles[person.id] = roleForJoiner(s.crossword);
  if (c2.kind === "backToBoard" && s.board && !s.board.guesser) s.board.guesser = person.id;
}
function gameTransition(c2, state, s, a, actor) {
  if (!GAME_ACTIONS.includes(a.type)) return false;
  const act = a, member = state.people.some((p) => p.id === actor.id);
  const running2 = () => {
    if (state.phase !== "running") throw new Error("Wait for your teacher to start.");
  };
  const only = (kind) => {
    if (c2.kind !== kind) throw new Error("Use the controls for this activity.");
  };
  const teacher = (message) => {
    if (!actor.teacher) throw new Error(message);
  };
  const learner = () => {
    if (actor.teacher || !member) throw new Error("Only learners in this activity can do this.");
  };
  switch (act.type) {
    case "boardShow": {
      only("backToBoard");
      teacher("Your teacher shows the word.");
      running2();
      const b = s.board;
      if (!b) throw new Error("Start the activity first.");
      if (b.done) throw new Error("That was the last word.");
      if (act.at !== b.at) throw new Error("The board has moved on to another word.");
      b.shown = true;
      return true;
    }
    case "boardGot":
    case "boardSkip": {
      only("backToBoard");
      teacher("Your teacher keeps the score.");
      running2();
      const b = s.board;
      if (!b) throw new Error("Start the activity first.");
      if (b.done) throw new Error("That was the last word.");
      if (act.at !== b.at) throw new Error("The board has moved on to another word.");
      const item = c2.items[b.at], team = teamOfPerson(state, b.guesser) || b.guesser, got = act.type === "boardGot";
      if (!item) throw new Error("That was the last word.");
      if (got && b.shown === false) throw new Error("Show the word first.");
      b.turns.push({ item: item.id, guesser: b.guesser, team, result: got ? "got" : "skipped" });
      if (got) b.scores[team] = (b.scores[team] ?? 0) + 1;
      b.at++;
      if (b.at >= c2.items.length) b.done = true;
      else if (got) {
        if (c2.settings.guesserChange !== "teacher") b.guesser = nextGuesser(state.people, b.guesser);
        b.shown = false;
      }
      return true;
    }
    case "boardGuesser": {
      only("backToBoard");
      teacher("Your teacher chooses who guesses.");
      running2();
      const b = s.board;
      if (!b) throw new Error("Start the activity first.");
      if (act.to !== void 0 && !state.people.some((p) => p.id === act.to)) throw new Error("Choose a learner in this activity.");
      const to = act.to ?? nextGuesser(state.people, b.guesser);
      if (to === b.guesser || b.done) {
        b.guesser = to;
        return true;
      }
      if (b.shown !== false) {
        const item = c2.items[b.at];
        if (item) b.turns.push({ item: item.id, guesser: b.guesser, team: teamOfPerson(state, b.guesser) || b.guesser, result: "skipped" });
        b.at++;
        if (b.at >= c2.items.length) b.done = true;
      }
      b.guesser = to;
      if (!b.done) b.shown = false;
      return true;
    }
    case "cwFill":
    case "cwDone": {
      only("pairedCrossword");
      running2();
      learner();
      const cw = s.crossword, role = cw?.roles[actor.id];
      if (!cw || !role) throw new Error("Wait for your teacher to give you your half.");
      if (act.type === "cwFill") {
        if (!act.cells || typeof act.cells !== "object" || Array.isArray(act.cells)) throw new Error("Type a letter in a square.");
        const open2 = new Set(cellsToFill(cw, role)), cells = {};
        for (const [k, v] of Object.entries(act.cells)) {
          if (!open2.has(k)) continue;
          const letter = typeof v === "string" ? plainI(v.normalize("NFC")).toUpperCase().slice(0, 1) : "";
          if (/^[A-ZÀ-ÖØ-Þ]$/.test(letter)) cells[k] = letter;
        }
        s.answers[actor.id] = cells;
      } else s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], actor.id])];
      return true;
    }
    case "hangGuess":
    case "hangSuggest": {
      only("hangman");
      running2();
      const hg = s.hangman, mode = c2.settings.mode;
      if (!hg) throw new Error("Wait for your teacher to start.");
      if (act.type === "hangGuess" && !actor.teacher) {
        learner();
        if (mode === "class") throw new Error("Suggest a letter. Your teacher chooses which one to play.");
      }
      if (act.type === "hangSuggest") {
        learner();
        if (mode !== "class") throw new Error("Choose a letter to play it.");
      }
      if (act.at !== hg.at) throw new Error("The word has changed. Look at the new word.");
      if (hg.status !== "playing") throw new Error("This word is finished. Wait for the next one.");
      const letter = letterKey(String(act.letter ?? ""));
      if (!ALPHABET.includes(letter)) throw new Error("Choose a letter from A to Z.");
      if (act.type === "hangSuggest") {
        if (hg.guessed.includes(letter)) throw new Error("That letter has been tried. Choose another one.");
        if (hg.suggestions[actor.id] === letter) delete hg.suggestions[actor.id];
        else hg.suggestions[actor.id] = letter;
        return true;
      }
      if (hg.guessed.includes(letter)) return true;
      const word = wordOf(c2.items[hg.at]);
      hg.guessed.push(letter);
      hg.by = actor.id;
      hg.suggestions = {};
      if (!lettersIn(word).includes(letter)) hg.wrong.push(letter);
      hg.pattern = hangmanPattern(word, hg.guessed);
      if (hangmanSolved(word, hg.guessed)) finishWord(c2, hg, "won");
      else if (hg.wrong.length >= livesOf(c2)) finishWord(c2, hg, "lost");
      return true;
    }
    case "hangShow":
    case "hangSkip": {
      only("hangman");
      teacher("Your teacher runs the game.");
      running2();
      const hg = s.hangman;
      if (!hg) throw new Error("Start the activity first.");
      if (act.at !== hg.at) throw new Error("The word has changed. Look at the new word.");
      if (hg.status !== "playing") throw new Error("This word is finished. Choose Next word.");
      finishWord(c2, hg, act.type === "hangShow" ? "shown" : "skipped");
      if (act.type === "hangSkip" && hg.at < c2.items.length - 1) s.hangman = hangmanAt(c2, hg.at + 1, hg.results);
      return true;
    }
    case "hangNext": {
      only("hangman");
      running2();
      if (!actor.teacher) {
        learner();
        if (c2.settings.mode === "class") throw new Error("Your teacher moves on to the next word.");
      }
      const hg = s.hangman;
      if (!hg) throw new Error("Start the activity first.");
      if (act.at !== hg.at) return true;
      if (hg.status === "playing") throw new Error("Finish this word first.");
      if (hg.at >= c2.items.length - 1) {
        hg.done = true;
        return true;
      }
      s.hangman = hangmanAt(c2, hg.at + 1, hg.results);
      return true;
    }
  }
  return false;
}
function gameStateForLearner(c2, s, learnerId, out) {
  if (c2.kind === "pairedCrossword" && s.crossword) {
    const role = s.crossword.roles[learnerId];
    out.crossword = {
      rows: s.crossword.rows,
      cols: s.crossword.cols,
      slots: s.crossword.slots.map((x) => ({ ...x })),
      roles: role ? { [learnerId]: role } : {},
      partners: role ? Object.entries(s.crossword.roles).filter(([id, r]) => id !== learnerId && r !== role).map(([id]) => id) : []
    };
  }
  if (c2.kind === "hangman" && s.hangman) out.hangman = { ...structuredClone(s.hangman), suggestions: s.hangman.suggestions[learnerId] ? { [learnerId]: s.hangman.suggestions[learnerId] } : {} };
}
function gameConfigForLearner(c2, s, learnerId, out) {
  if (s.phase === "revealed") return;
  if (c2.kind === "backToBoard") {
    const b = s.board;
    if (b?.done) return;
    const now = c2.items[b?.at ?? 0]?.id;
    out.items = !b || !boardShowing(b) || b.guesser === learnerId || c2.settings.playTeams ? [] : out.items.filter((item) => item.id === now);
  }
  if (c2.kind === "pairedCrossword") {
    const cw = s.crossword, role = cw?.roles[learnerId];
    const own = new Set(cw && role ? cw.slots.filter((x) => x.dir === sideOf(role)).map((x) => x.item) : []);
    out.items = out.items.filter((item) => own.has(item.id));
  }
  if (c2.kind === "hangman") {
    const hg = s.hangman, finished = new Set((hg?.results ?? []).map((r) => r.item));
    if (hg && hg.status !== "playing") finished.add(hg.item);
    out.items = out.items.filter((item) => finished.has(item.id) || item.id === hg?.item).map((item) => finished.has(item.id) ? item : { id: item.id, title: "", content: [], ...item.clue ? { clue: item.clue } : {}, ...item.picture ? { picture: item.picture } : {} });
  }
}
function gameShareBlocked(c2, s, learnerId) {
  if (s.phase === "revealed") return null;
  if (c2.kind === "backToBoard" && boardShowing(s.board) && s.board.guesser !== learnerId) return "This screen shows the word, so the guesser would see it. Share the guesser\u2019s screen instead.";
  if (c2.kind === "pairedCrossword" && s.crossword?.roles[learnerId]) return "This screen shows one learner\u2019s half of the crossword. Choose Show both halves first.";
  return null;
}
function gameResult(c2, s, person, title) {
  const details = [];
  let done = 0, total = c2.items.length || 1, finished = false, correct = null;
  if (c2.kind === "backToBoard") {
    const b = s.board, team = teamOfPerson(s, person);
    done = b?.turns.length ?? 0;
    finished = !!b?.done;
    if (c2.settings.teamNames?.[team]) details.push({ label: "Team", value: c2.settings.teamNames[team] });
    details.push({ label: "Points", value: String(b?.scores[team] ?? 0) });
    for (const t of b?.turns ?? []) if (t.guesser === person) details.push({ label: title(t.item), value: t.result === "got" ? "Guessed it" : "Skipped", correct: t.result === "got" });
  }
  if (c2.kind === "pairedCrossword") {
    const cw = s.crossword, role = cw?.roles[person];
    if (cw && role) {
      const theirs = cw.slots.filter((x) => x.dir !== sideOf(role)), right = wordsRight(c2, cw, role, s.answers[person]), given = givenCells(cw, role, wordsOf(c2)), cells = s.answers[person] ?? {};
      total = theirs.length || 1;
      done = right.length;
      finished = !!s.completed?.includes(person) || done === theirs.length;
      correct = finished ? done === theirs.length : null;
      details.push({ label: "Half", value: role === "a" ? "Learner A: the across words" : "Learner B: the down words" });
      for (const slot of theirs) {
        const typed = slotCells(slot).map((k) => given[k] ?? cells[k] ?? "\xB7").join("");
        details.push({ label: `${slot.n} ${slot.dir}`, value: typed, correct: right.includes(slot) });
      }
    }
  }
  if (c2.kind === "hangman") {
    const hg = s.hangman;
    done = hg?.results.length ?? 0;
    finished = !!hg?.done && hg.status !== "playing";
    const label = { won: "Guessed", lost: "Not guessed", shown: "Shown", skipped: "Skipped" };
    for (const r of hg?.results ?? []) details.push({ label: title(r.item), value: `${label[r.result]}${r.wrong ? ` \xB7 ${r.wrong} wrong` : ""}`, correct: r.result === "won" });
    const tried = hg?.results ?? [];
    if (tried.length) correct = finished ? tried.every((r) => r.result === "won") : null;
  }
  return { done, total, finished, correct, details };
}

// src/communicative/pairActivities.ts
var PAIR_ACTIONS = ["bidStep", "bid", "account", "handIn", "changeAccount", "withdrawProposal", "propose", "reopenMatch", "caseRecord", "caseAgree"];
var PAIR_PERSONAL_COMMANDS = ["bid", "account", "handIn", "changeAccount", "propose", "withdrawProposal", "reopenMatch", "caseRecord", "caseAgree", ...GAME_PERSONAL_COMMANDS];
var PAIR_REVEAL_LABEL = { compareAccounts: "Show all accounts", findPartner: "Show all matches", caseConference: "Show all roles", ...GAME_REVEAL_LABEL };
var teamOf = (s, personId) => {
  const p = s.people.find((x) => x.id === personId);
  return p ? p.teamId ?? p.id : "";
};
var teamName = (c2, s, team) => c2.settings.teamNames?.[team] ?? s.people.find((p) => p.id === team)?.name ?? "Team";
function auctionOutcome(c2, s, lot, selfTeam = "") {
  if (!lot.winner) return "Nobody bought this sentence.";
  const name = lot.winner === selfTeam ? s.people.some((p) => p.teamId) ? "Your team" : "You" : teamName(c2, s, lot.winner);
  return `${name} bought it for ${lot.paid}.${lot.tie.length > 1 ? ` A tie at ${lot.paid}. ${name} bid first.` : ""}`;
}
var teamsOf = (c2, people) => {
  const named = Object.keys(c2.settings.teamNames ?? {}), all = [...new Set(people.map((p) => p.teamId ?? p.id))];
  return [...named.filter((t) => all.includes(t)), ...all.filter((t) => !named.includes(t))];
};
var matchOf = (p, personId) => p?.matches.find((m) => m.people.includes(personId));
var allHandedIn = (s) => s.people.length > 0 && s.people.every((p) => s.completed?.includes(p.id));
function matchCorrect(c2, p, people) {
  const cards = people.map((id) => p.cards[id]);
  if (cards.length < 2 || !cards.every(Boolean)) return false;
  const faces = cards.map((card) => cardFace(c2.items.find((i) => i.id === card.item), card.side));
  return faces.some((face, n) => faces.every((other, k) => k === n || facesPair(c2.items, face, other)));
}
function dealPartners(c2, people, random = Math.random) {
  const order = shuffled(people.map((p) => p.id), random), items = shuffled(c2.items.map((i) => i.id), random), cards = {};
  if (!items.length) return cards;
  const pairs = Math.floor(order.length / 2);
  for (let n = 0; n < pairs; n++) {
    const item = items[n % items.length];
    cards[order[2 * n]] = { item, side: "a" };
    cards[order[2 * n + 1]] = { item, side: "b" };
  }
  if (order.length % 2) cards[order[order.length - 1]] = { item: items[0], side: pairs ? "b" : "a" };
  return cards;
}
function pairStart(c2, s, random) {
  if (c2.kind === "sealedBids") {
    const teams = teamsOf(c2, s.people);
    s.auction = { lot: 0, step: "ready", teams, balances: Object.fromEntries(teams.map((t) => [t, { left: budgetOf(c2), stars: 0 }])), submitted: [], bids: [], ledger: [], done: false };
  }
  if (c2.kind === "findPartner") s.partners = { cards: dealPartners(c2, s.people, random), proposals: {}, matches: [] };
  if (c2.kind === "caseConference") {
    const roles = shuffled(c2.items.filter((i) => !isEvidence(i)), random);
    s.assignments = roles.length ? Object.fromEntries(s.people.map((p, n) => [p.id, [roles[n % roles.length].id]])) : {};
    s.caseRecord = null;
    s.agreed = [];
    s.submitted = false;
  }
  gameStart(c2, s);
}
function pairJoin(c2, s, person) {
  if (c2.kind === "sealedBids" && s.auction) {
    const team = person.teamId ?? person.id;
    if (!s.auction.balances[team]) {
      s.auction.teams.push(team);
      s.auction.balances[team] = { left: budgetOf(c2), stars: 0 };
    }
  }
  if (c2.kind === "findPartner" && s.partners && c2.items.length) {
    const cards = Object.values(s.partners.cards), count = (item, side) => cards.filter((x) => x.item === item && x.side === side).length;
    const lonely = c2.items.find((i) => count(i.id, "a") !== count(i.id, "b"));
    s.partners.cards[person.id] = lonely ? { item: lonely.id, side: count(lonely.id, "a") > count(lonely.id, "b") ? "b" : "a" } : { item: (c2.items.find((i) => !count(i.id, "a")) ?? c2.items[0]).id, side: "a" };
  }
  if (c2.kind === "caseConference") {
    const roles = c2.items.filter((i) => !isEvidence(i));
    if (roles.length) s.assignments[person.id] = [roles[(s.people.length - 1) % roles.length].id];
    s.submitted = false;
  }
  gameJoin(c2, s, person);
}
function settle2(c2, au) {
  const item = c2.items[au.lot];
  if (!item || au.ledger.some((l) => l.n === au.lot)) throw new Error("These bids are already revealed.");
  const positive = au.bids.filter((b) => b.amount > 0), top = Math.max(0, ...positive.map((b) => b.amount));
  const tied = positive.filter((b) => b.amount === top).sort((x, y) => x.at - y.at), winner = tied[0] ?? null, correct = item.verdict === "correct";
  if (winner) {
    const balance = au.balances[winner.team];
    balance.left -= winner.amount;
    if (correct) balance.stars++;
  }
  au.ledger.push({ lot: item.id, n: au.lot, winner: winner?.team ?? null, paid: winner?.amount ?? 0, correct, tie: tied.length > 1 ? tied.map((b) => b.team) : [], bids: au.teams.map((team) => ({ team, amount: au.bids.find((b) => b.team === team)?.amount ?? null })) });
  au.step = "revealed";
  if (au.lot >= c2.items.length - 1) au.done = true;
}
function pairTransition(c2, state, s, a, actor) {
  if (!PAIR_ACTIONS.includes(a.type)) return gameTransition(c2, state, s, a, actor);
  const act = a, member = state.people.some((p) => p.id === actor.id);
  const running2 = () => {
    if (state.phase !== "running") throw new Error("Wait for your teacher to start.");
  };
  const only = (kind) => {
    if (c2.kind !== kind) throw new Error("Use the controls for this activity.");
  };
  const learner = () => {
    if (actor.teacher || !member) throw new Error("Only learners in this activity can do this.");
  };
  const saveAccount = (itemId, value) => {
    if (!c2.items.some((i) => i.id === itemId) || typeof value !== "string" || value.length > 1e3) throw new Error("Write an answer of up to 1,000 characters.");
    if (s.completed?.includes(actor.id)) throw new Error("You\u2019ve handed in your account. Choose Change my answers to edit it.");
    s.answers[actor.id] = { ...s.answers[actor.id], [itemId]: value };
  };
  const nameOf2 = (id) => state.people.find((p) => p.id === id)?.name ?? "That learner";
  switch (act.type) {
    case "bidStep": {
      only("sealedBids");
      if (!actor.teacher) throw new Error("Your teacher runs the auction.");
      running2();
      const au = s.auction;
      if (!au) throw new Error("Start the activity first.");
      if (act.step === "open") {
        if (au.step !== "ready") throw new Error(au.step === "open" ? "Bidding is already open." : "Move on to the next sentence first.");
        au.step = "open";
      } else if (act.step === "close") {
        if (au.step !== "open") throw new Error("Open bidding first.");
        au.step = "closed";
      } else if (act.step === "reveal") {
        if (au.step === "revealed") throw new Error("These bids are already revealed.");
        if (au.step !== "closed") throw new Error("Close bidding before you reveal the bids.");
        settle2(c2, au);
      } else if (act.step === "next") {
        if (au.step !== "revealed") throw new Error("Reveal the bids first.");
        if (au.lot >= c2.items.length - 1) throw new Error("That was the last sentence.");
        au.lot++;
        au.step = "ready";
        au.bids = [];
        au.submitted = [];
      } else throw new Error("Choose an available action.");
      return true;
    }
    case "bid": {
      only("sealedBids");
      running2();
      if (actor.teacher) throw new Error("Teachers run the auction. Only learners can bid.");
      learner();
      const au = s.auction;
      if (!au) throw new Error("Wait for your teacher to start.");
      if (act.lot !== au.lot) throw new Error("The auction has moved on. Look at the new sentence on your screen.");
      if (au.step === "ready") throw new Error("Wait for your teacher to open bidding.");
      if (au.step !== "open") throw new Error("Bidding has closed for this sentence.");
      const team = teamOf(state, actor.id);
      if (!au.balances[team]) {
        au.teams.push(team);
        au.balances[team] = { left: budgetOf(c2), stars: 0 };
      }
      const left = au.balances[team].left;
      if (!Number.isSafeInteger(act.amount) || act.amount < 0 || act.amount > left) throw new Error(`Bid a whole number from 0 to ${left}. A bid of 0 is a pass.`);
      const sent = au.bids.find((b) => b.team === team);
      if (sent) {
        if (sent.amount === act.amount) return true;
        throw new Error("Your team has already sent its bid for this sentence.");
      }
      au.bids.push({ team, amount: act.amount, by: actor.id, at: state.seq + 1 });
      au.submitted = au.teams.filter((t) => au.bids.some((b) => b.team === t));
      return true;
    }
    case "account": {
      only("compareAccounts");
      running2();
      learner();
      saveAccount(act.itemId, act.value);
      return true;
    }
    case "handIn": {
      only("compareAccounts");
      running2();
      learner();
      if (act.values && typeof act.values === "object") for (const [itemId, value] of Object.entries(act.values)) saveAccount(itemId, value);
      if (c2.items.some((i) => !s.answers[actor.id]?.[i.id]?.trim())) throw new Error("Answer every question before you hand in.");
      s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], actor.id])];
      return true;
    }
    case "changeAccount": {
      only("compareAccounts");
      running2();
      learner();
      if (allHandedIn(state)) throw new Error("Everyone has handed in. Now you can compare the two accounts.");
      s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
      return true;
    }
    case "propose": {
      only("findPartner");
      running2();
      learner();
      const p = s.partners;
      if (!p) throw new Error("Wait for your teacher to start.");
      if (act.to === actor.id || !state.people.some((x) => x.id === act.to)) throw new Error("Choose a classmate.");
      const mine = matchOf(p, actor.id), theirs = matchOf(p, act.to), odd = state.people.length % 2 === 1;
      if (mine) {
        if (p.proposals[act.to] !== actor.id || theirs || !odd || mine.people.length >= 3) throw new Error("You already have a partner. Choose Not a match to look again.");
        mine.people.push(act.to);
        delete p.proposals[act.to];
        mine.correct = matchCorrect(c2, p, mine.people);
        mine.at = state.seq + 1;
        return true;
      }
      if (theirs && !(odd && theirs.people.length < 3)) throw new Error(`${nameOf2(act.to)} already has a partner.`);
      p.proposals[actor.id] = act.to;
      if (!theirs && p.proposals[act.to] === actor.id) {
        delete p.proposals[act.to];
        delete p.proposals[actor.id];
        const people = [act.to, actor.id];
        p.matches.push({ id: `m${state.seq + 1}`, people, correct: matchCorrect(c2, p, people), at: state.seq + 1 });
      }
      return true;
    }
    case "withdrawProposal": {
      only("findPartner");
      running2();
      learner();
      if (s.partners) delete s.partners.proposals[actor.id];
      return true;
    }
    case "reopenMatch": {
      only("findPartner");
      running2();
      const p = s.partners, m = actor.teacher ? p?.matches.find((x) => x.id === act.matchId) : matchOf(p, actor.id);
      if (!actor.teacher) learner();
      if (!p || !m) throw new Error("There is no match to open again.");
      p.matches = p.matches.filter((x) => x !== m);
      for (const id of m.people) delete p.proposals[id];
      return true;
    }
    case "caseRecord": {
      only("caseConference");
      running2();
      learner();
      if (act.version !== (s.caseRecord?.version ?? 0)) throw new Error("Someone in your group has just changed the record. Read it again, then save.");
      const decision = String(act.decision ?? "").trim().slice(0, 300), reasons = String(act.reasons ?? "").trim().slice(0, 2e3), options = c2.settings.caseOptions ?? [];
      if (!decision) throw new Error("Write your group\u2019s decision.");
      if (options.length && !options.includes(decision)) throw new Error("Choose one of the decisions.");
      if (!reasons) throw new Error("Give at least one reason.");
      s.caseRecord = { decision, reasons, by: actor.id, version: (s.caseRecord?.version ?? 0) + 1 };
      s.agreed = [actor.id];
      s.submitted = s.people.every((x) => s.agreed.includes(x.id));
      return true;
    }
    case "caseAgree": {
      only("caseConference");
      running2();
      learner();
      if (!s.caseRecord) throw new Error("Wait for your group to write a decision.");
      if (act.version !== s.caseRecord.version) throw new Error("The record has changed. Read it again before you agree.");
      s.agreed = s.agreed.includes(actor.id) ? s.agreed.filter((id) => id !== actor.id) : [...s.agreed, actor.id];
      s.submitted = s.people.every((x) => s.agreed.includes(x.id));
      return true;
    }
  }
  return false;
}
function pairStateForLearner(c2, s, learnerId, out) {
  if (c2.kind === "sealedBids" && s.auction) {
    const team = teamOf(s, learnerId);
    out.auction = { ...structuredClone(s.auction), bids: s.auction.bids.filter((b) => b.team === team).map((b) => ({ ...b })) };
  }
  if (c2.kind === "compareAccounts") {
    out.completed = [...s.completed ?? []];
    if (s.phase === "revealed" || allHandedIn(s)) out.answers = structuredClone(s.answers);
  }
  if (c2.kind === "findPartner" && s.partners && s.phase !== "revealed") {
    const p = s.partners, mine = matchOf(p, learnerId), visible = /* @__PURE__ */ new Set([learnerId, ...mine?.people ?? []]);
    out.partners = {
      cards: Object.fromEntries(Object.entries(p.cards).filter(([id]) => visible.has(id)).map(([id, card]) => [id, { ...card }])),
      proposals: Object.fromEntries(Object.entries(p.proposals).filter(([from, to]) => from === learnerId || to === learnerId)),
      matches: p.matches.map((m) => m.people.includes(learnerId) ? structuredClone(m) : { id: m.id, people: [...m.people], at: m.at })
    };
  }
  if (c2.kind === "caseConference" && s.phase === "revealed") out.assignments = structuredClone(s.assignments);
  gameStateForLearner(c2, s, learnerId, out);
}
function pairConfigForLearner(c2, s, learnerId, out) {
  gameConfigForLearner(c2, s, learnerId, out);
  if (s.phase === "revealed") return;
  if (c2.kind === "sealedBids") {
    const settled = new Set((s.auction?.ledger ?? []).map((l) => l.lot));
    out.items = out.items.map((item) => settled.has(item.id) ? item : { ...item, verdict: null, correction: "", note: "" });
  }
  if (c2.kind === "findPartner") {
    const p = s.partners, mine = matchOf(p, learnerId);
    const visible = [learnerId, ...mine?.people ?? []].map((id) => p?.cards[id]).filter((card) => !!card);
    out.items = out.items.filter((item) => visible.some((card) => card.item === item.id)).map((item) => {
      const a = visible.some((card) => card.item === item.id && card.side === "a"), b = visible.some((card) => card.item === item.id && card.side === "b");
      return { ...item, ...!a ? { title: "", content: [], picture: void 0 } : {}, ...!b ? { match: "", matchPicture: void 0 } : {} };
    });
  }
  if (c2.kind === "caseConference") {
    const own = new Set(s.assignments[learnerId] ?? []);
    out.items = out.items.filter((item) => isEvidence(item) || own.has(item.id));
  }
}
function pairShareBlocked(c2, s, learnerId) {
  if (s.phase === "revealed") return null;
  if (c2.kind === "compareAccounts" && !allHandedIn(s)) return "This screen shows one learner\u2019s answers. Wait until everyone has handed in, or choose Show all accounts.";
  if (c2.kind === "findPartner" && s.partners?.cards[learnerId]) return "This screen shows a learner\u2019s own card. Choose Show all matches first.";
  if (c2.kind === "caseConference" && s.assignments[learnerId]?.length) return "This screen shows a learner\u2019s own role. Choose Show all roles first.";
  return gameShareBlocked(c2, s, learnerId);
}
function sealRoomState(c2, s) {
  if (c2.kind !== "sealedBids" || !s.auction) return { state: s, sealed: null };
  return { state: { ...s, auction: { ...s.auction, bids: [] } }, sealed: { lot: s.auction.lot, bids: structuredClone(s.auction.bids) } };
}
function unsealRoomState(c2, s, sealed) {
  if (c2.kind !== "sealedBids" || !s.auction) return s;
  const bids = sealed && sealed.lot === s.auction.lot && Array.isArray(sealed.bids) ? sealed.bids : [];
  return { ...s, auction: { ...s.auction, bids: structuredClone(bids) } };
}
var hasSealedPart = (c2) => c2.kind === "sealedBids";
var wordKey = (word) => plainI(word).toLocaleLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, "");
var bag = (text) => new Set(text.split(/\s+/).map(wordKey).filter(Boolean));
function accountWords(text, others) {
  const sets = others.map(bag);
  return text.split(/(\s+)/).filter(Boolean).map((part) => {
    const key = wordKey(part);
    return { text: part, different: !!key && sets.some((set2) => !set2.has(key)) };
  });
}
var accountVerdict = (values) => values.length < 2 || values.some((v) => !v.trim()) ? null : sameAccount(values) ? "same" : "different";
var sameAccount = (values) => values.length < 2 || values.every((v) => v.split(/\s+/).map(wordKey).filter(Boolean).join(" ") === values[0].split(/\s+/).map(wordKey).filter(Boolean).join(" "));
function pairResult(c2, s, person, title) {
  if (isGameKind(c2.kind)) return gameResult(c2, s, person, title);
  const details = [];
  let done = 0, total = 1, finished = false, correct = null;
  const names2 = (ids) => ids.map((id) => s.people.find((p) => p.id === id)?.name ?? "Learner").join(", ");
  if (c2.kind === "sealedBids") {
    const au = s.auction, team = teamOf(s, person);
    total = c2.items.length || 1;
    done = au?.ledger.length ?? 0;
    finished = !!au?.done;
    details.push({ label: "Team", value: teamName(c2, s, team) });
    if (au?.balances[team]) details.push({ label: "Points left", value: String(au.balances[team].left) }, { label: "Stars", value: String(au.balances[team].stars) });
    for (const lot of au?.ledger ?? []) if (lot.winner === team) details.push({ label: title(lot.lot), value: `Bought for ${lot.paid}`, correct: lot.correct });
  }
  if (c2.kind === "compareAccounts") {
    total = c2.items.length || 1;
    done = c2.items.filter((i) => s.answers[person]?.[i.id]?.trim()).length;
    finished = !!s.completed?.includes(person);
    for (const item of c2.items) if (s.answers[person]?.[item.id]) details.push({ label: title(item.id), value: s.answers[person][item.id] });
  }
  if (c2.kind === "findPartner") {
    const card = s.partners?.cards[person], m = matchOf(s.partners, person), item = c2.items.find((i) => i.id === card?.item);
    done = Number(!!m);
    finished = !!m;
    correct = m ? !!m.correct : null;
    if (item && card) details.push({ label: "Card", value: card.side === "a" ? item.title || plainText(item.content) : item.match || item.matchPicture?.alt || "Picture" });
    if (m) details.push({ label: "Partner", value: names2(m.people.filter((id) => id !== person)), correct: !!m.correct });
  }
  if (c2.kind === "caseConference") {
    done = Number(s.agreed.includes(person));
    finished = !!s.submitted;
    for (const id of s.assignments[person] ?? []) details.push({ label: "Role", value: title(id) });
    if (s.caseRecord) details.push({ label: "Decision", value: s.caseRecord.decision }, { label: "Reasons", value: s.caseRecord.reasons }, { label: "Agreed", value: names2(s.agreed) || "Nobody yet" });
  }
  return { done, total, finished, correct, details };
}
var pairKindLabel = (kind) => PAIR_LABELS[kind];
var lotText = (item) => item ? item.title || plainText(item.content) : "";

// src/communicative/tiles.ts
var tileGrid = (c2) => {
  const rows = c2.settings.tileRows ?? 3, cols = c2.settings.tileCols ?? 3;
  const ok = (n) => n === 2 || n === 3 || n === 4;
  return ok(rows) && ok(cols) ? { rows, cols } : { rows: 3, cols: 3 };
};
var tilePairsNeeded = (rows, cols) => rows * (cols - 1) + (rows - 1) * cols;
function validateTiles(c2) {
  const out = [], { rows, cols } = tileGrid(c2), need = tilePairsNeeded(rows, cols);
  if (c2.items.length !== need) out.push({ field: "items", message: `A ${rows} \xD7 ${cols} set of tiles needs ${need} pairs. You have ${c2.items.length}.` });
  c2.items.forEach((item, n) => {
    if (!item.title.trim() || !item.match?.trim()) out.push({ field: `items.${n}.match`, message: `Pair ${n + 1} needs a word on both sides.` });
  });
  return out;
}
function turned(edges, turns) {
  const k = (turns % 4 + 4) % 4;
  return [0, 1, 2, 3].map((i) => edges[(i - k + 4) % 4] ?? "");
}
function solvedTiles(c2) {
  const { rows, cols } = tileGrid(c2), tiles = Array.from({ length: rows * cols }, () => ["", "", "", ""]);
  let k = 0;
  const place = (a, aSide, b, bSide) => {
    const item = c2.items[k], flip = k % 2 === 1;
    k++;
    if (!item) return;
    tiles[a][aSide] = (flip ? item.match : item.title)?.trim() ?? "";
    tiles[b][bSide] = (flip ? item.title : item.match)?.trim() ?? "";
  };
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    const at = r * cols + col;
    if (col < cols - 1) place(at, 1, at + 1, 3);
    if (r < rows - 1) place(at, 2, at + cols, 0);
  }
  return tiles;
}
function dealTiles(c2, random) {
  const { rows, cols } = tileGrid(c2), count = rows * cols, tileMap = {};
  for (let at = 0; at < count; at++) {
    let id = "";
    for (let tries = 0; tries < 32 && (!id || tileMap[id]); tries++) id = "t" + Math.floor(random() * 4294967295).toString(36) + Math.floor(random() * 4294967295).toString(36);
    if (tileMap[id]) throw new Error("Shuffle the tiles again.");
    tileMap[id] = { at, offset: Math.floor(Math.max(0, Math.min(0.999999, random())) * 4) };
  }
  const ids = Object.keys(tileMap), places2 = [...ids];
  for (let i = places2.length - 1; i > 0; i--) {
    const j = Math.floor(Math.max(0, Math.min(0.999999, random())) * (i + 1));
    [places2[i], places2[j]] = [places2[j], places2[i]];
  }
  return { tileMap, tilePlaces: places2, tileTurns: Object.fromEntries(ids.map((id) => [id, 0])), tileChecks: {} };
}
function tileFaces(c2, s) {
  const fromItems = c2.items.filter((item) => item.tileEdges?.length === 4);
  if (fromItems.length) return Object.fromEntries(fromItems.map((item) => [item.id, item.tileEdges]));
  const solved = solvedTiles(c2);
  return Object.fromEntries(Object.entries(s.tileMap ?? {}).map(([id, t]) => [id, turned(solved[t.at] ?? ["", "", "", ""], t.offset)]));
}
var shownEdges = (faces, s, id) => turned(faces[id] ?? ["", "", "", ""], s.tileTurns?.[id] ?? 0);
function touchingEdges(rows, cols) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    const at = r * cols + col;
    if (col < cols - 1) out.push({ key: `h${r}-${col}`, a: at, aSide: 1, b: at + 1, bSide: 3 });
    if (r < rows - 1) out.push({ key: `v${r}-${col}`, a: at, aSide: 2, b: at + cols, bSide: 0 });
  }
  return out;
}
function checkTileEdges(c2, s) {
  const { rows, cols } = tileGrid(c2), faces = tileFaces(c2, s), places2 = s.tilePlaces ?? [];
  const pairs = new Set(c2.items.flatMap((item) => [`${wordsKey(item.title)}\0${wordsKey(item.match ?? "")}`, `${wordsKey(item.match ?? "")}\0${wordsKey(item.title)}`]));
  return Object.fromEntries(touchingEdges(rows, cols).map((e) => {
    const a = shownEdges(faces, s, places2[e.a])[e.aSide], b = shownEdges(faces, s, places2[e.b])[e.bSide];
    return [e.key, !!a.trim() && !!b.trim() && pairs.has(`${wordsKey(a)}\0${wordsKey(b)}`)];
  }));
}
function moveTile(s, tileId, to) {
  const places2 = s.tilePlaces ?? [], from = places2.indexOf(String(tileId));
  if (from < 0 || !Number.isInteger(to) || to < 0 || to >= places2.length) throw new Error("Choose a tile and a place on the grid.");
  const next2 = [...places2];
  [next2[from], next2[to]] = [next2[to], next2[from]];
  s.tilePlaces = next2;
  clearCheck(s);
}
function turnTile(s, tileId) {
  if (!s.tilePlaces?.includes(String(tileId))) throw new Error("Choose a tile to turn.");
  s.tileTurns = { ...s.tileTurns, [String(tileId)]: ((s.tileTurns?.[String(tileId)] ?? 0) + 1) % 4 };
  clearCheck(s);
}
var clearCheck = (s) => {
  s.checked = false;
  s.correct = null;
  s.tileChecks = {};
};
function checkTiles(c2, s) {
  s.tileChecks = checkTileEdges(c2, s);
  s.checked = true;
  s.correct = Object.values(s.tileChecks).every(Boolean);
  if (s.correct) s.completed = s.people.map((p) => p.id);
}
function solveTiles(c2, s) {
  const places2 = [], turns = {};
  for (const [id, t] of Object.entries(s.tileMap ?? {})) {
    places2[t.at] = id;
    turns[id] = (4 - t.offset) % 4;
  }
  if (places2.length) {
    s.tilePlaces = places2;
    s.tileTurns = turns;
    s.tileChecks = checkTileEdges(c2, s);
    s.checked = true;
    s.correct = true;
  }
}
function tilesForLearner(c2, s) {
  const faces = tileFaces(c2, s);
  return Object.keys(faces).sort().map((id) => ({ id, title: "", tileEdges: faces[id] }));
}

// src/communicative/snap.ts
var snapPenalty = (c2) => c2.settings.snapPenalty === "wait" || c2.settings.snapPenalty === "none" ? c2.settings.snapPenalty : "card";
var SNAP_CARDS = { min: 6, max: 80 };
var snapGroup = (item) => [item.title, ...item.options ?? []].map((v) => v.trim()).filter(Boolean);
var snapCardCount = (c2) => c2.items.reduce((n, item) => n + snapGroup(item).length, 0);
function validateSnap(c2) {
  const out = [], seen2 = /* @__PURE__ */ new Map();
  if (c2.items.length < 2) out.push({ field: "items", message: "Add at least two groups of cards." });
  if (!c2.items.some((item) => snapGroup(item).length >= 2)) out.push({ field: "items", message: "Give at least one group two or more matching cards." });
  const count = snapCardCount(c2);
  if (count < SNAP_CARDS.min || count > SNAP_CARDS.max) out.push({ field: "items", message: `Use ${SNAP_CARDS.min} to ${SNAP_CARDS.max} cards. You have ${count}.` });
  c2.items.forEach((item, n) => {
    if (!item.title.trim()) out.push({ field: `items.${n}.title`, message: `Write the first card in group ${n + 1}.` });
    for (const card of snapGroup(item)) {
      const was = seen2.get(wordsKey(card));
      if (was !== void 0 && !out.some((o) => o.field === "items.same")) out.push({ field: "items.same", message: `\u201C${card}\u201D is in more than one place. Give every card its own words.` });
      seen2.set(wordsKey(card), n);
    }
  });
  const p = c2.settings.snapPenalty;
  if (p !== void 0 && !["card", "wait", "none"].includes(p)) out.push({ field: "snapPenalty", message: "Choose what a wrong Snap means." });
  return out;
}
function dealSnap(c2, random) {
  const r = () => Math.max(0, Math.min(0.999999, random()));
  const snapCards = {};
  const left = {};
  c2.items.forEach((item) => {
    for (const text of snapGroup(item)) {
      let id = "";
      for (let tries = 0; tries < 32 && (!id || snapCards[id]); tries++) id = "c" + Math.floor(r() * 4294967295).toString(36) + Math.floor(r() * 4294967295).toString(36);
      if (snapCards[id]) throw new Error("Shuffle the cards again.");
      snapCards[id] = { text, group: item.id };
      (left[item.id] ??= []).push(id);
    }
  });
  for (const ids of Object.values(left)) for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const deck = [];
  const total = Object.keys(snapCards).length;
  let last = "";
  while (deck.length < total) {
    const groups = Object.keys(left).filter((g2) => left[g2].length);
    const same2 = last && left[last]?.length && r() < 0.36;
    const others = groups.filter((g2) => g2 !== last);
    const pool = same2 ? [last] : others.length ? others : groups;
    const weights = pool.map((g2) => left[g2].length), sum = weights.reduce((a, b) => a + b, 0);
    let pick2 = r() * sum, g = pool[0];
    for (let k = 0; k < pool.length; k++) {
      pick2 -= weights[k];
      if (pick2 < 0) {
        g = pool[k];
        break;
      }
    }
    deck.push(left[g].pop());
    last = g;
  }
  return { snapCards, snapDeck: deck, snapPile: [], snapTurned: 0, snapLeft: deck.length, snapLast: null, snapOut: [], snapWrong: {} };
}
var groupOf = (s, id) => id ? s.snapCards?.[id]?.group : void 0;
function snapMatches(s) {
  const pile = s.snapPile ?? [];
  if (pile.length < 2) return false;
  const top = pile[pile.length - 1], under = pile[pile.length - 2], a = groupOf(s, top.id), b = groupOf(s, under.id);
  return !!a && a === b || !!top.text.trim() && wordsKey(top.text) === wordsKey(under.text);
}
function turnSnapCard(s) {
  const deck = s.snapDeck ?? [];
  if (!deck.length) throw new Error("That was the last card.");
  const id = deck[0], card = s.snapCards?.[id];
  if (!card) throw new Error("Shuffle the cards again.");
  s.snapDeck = deck.slice(1);
  s.snapPile = [...s.snapPile ?? [], { id, text: card.text }];
  s.snapTurned = (s.snapTurned ?? 0) + 1;
  s.snapLeft = s.snapDeck.length;
  if (!s.snapDeck.length && !snapMatches(s)) s.phase = "ended";
}
function callSnap(c2, s, who, scoreId, at, nameOf2) {
  if (!Number.isInteger(at)) throw new Error("Wait for the next card.");
  if (s.snapLast?.ok && s.snapLast.at === at) throw new Error(`Too late. ${nameOf2(s.snapLast.by)} called Snap first.`);
  if (at !== s.snapTurned) throw new Error("Too late. Another card has turned over.");
  if (s.snapOut?.includes(who)) throw new Error("You sit out until someone wins the pile.");
  if (snapMatches(s)) {
    const pile = s.snapPile ?? [];
    s.scores = { ...s.scores, [scoreId]: (s.scores[scoreId] ?? 0) + pile.length };
    s.snapLast = { by: who, ok: true, at, cards: pile.slice(-2).map((card) => card.text) };
    s.snapPile = [];
    s.snapOut = [];
    if (!(s.snapDeck ?? []).length) s.phase = "ended";
    return;
  }
  const penalty = snapPenalty(c2);
  s.snapWrong = { ...s.snapWrong, [who]: (s.snapWrong?.[who] ?? 0) + 1 };
  if (penalty === "card" && (s.scores[scoreId] ?? 0) > 0) s.scores = { ...s.scores, [scoreId]: s.scores[scoreId] - 1 };
  if (penalty === "wait") s.snapOut = [.../* @__PURE__ */ new Set([...s.snapOut ?? [], who])];
  s.snapLast = { by: who, ok: false, at, penalty };
}
function snapForLearner(out) {
  delete out.snapDeck;
  delete out.snapCards;
}

// src/lib/shortNames.ts
var read = /* @__PURE__ */ new Map();
var low = (t) => t.toLocaleLowerCase("en");
function nameOf(name) {
  let n = read.get(name);
  if (!n) {
    const full = name.trim().replace(/\s+/g, " "), words3 = full.split(" ");
    n = { full, words: words3, all: low(full), first: low(words3[0] || full), letter: words3.length > 1 ? low([...words3[words3.length - 1]][0]) : "" };
    if (read.size > 5e3) read.clear();
    read.set(name, n);
  }
  return n;
}
var madeUpName = /^Learner\s[A-H]$/;
function shortName(name, everyone) {
  if (madeUpName.test(name)) return nameOf(name).full;
  const me = nameOf(name), alike3 = [];
  for (const other of everyone) {
    const n = nameOf(other);
    if (n.first === me.first && n.all !== me.all) alike3.push(n);
  }
  if (!alike3.length || me.words.length < 2) return me.words[0] || me.full;
  return alike3.some((n) => n.letter === me.letter) ? me.full : `${me.words[0]} ${[...me.words[me.words.length - 1]][0]}.`;
}

// src/lib/nounPhrase.ts
var MASS = new Set("advice bacon baggage beef beer bread broccoli butter cabbage cash cement cereal cheese chicken chocolate clothing coal coffee cola cotton cream electricity equipment flour food fruit fuel furniture garlic gas glue gold grass gum ham hair help homework honey ice information jam jewellery juice ketchup knowledge lamb leather lemonade lettuce litter luck luggage make-up marmalade mayonnaise meat medicine milk money mud music mustard news oil paint paper pasta peanut pepper petrol pizza plastic popcorn pork porridge rain rice rubbish salad salt sand sauce shampoo silver snow soap soup spaghetti spinach steel string sugar sunshine tape tea time toast toothpaste traffic water weather wheat wine wood wool work yoghurt".split(" "));
for (const w of ["pepper", "pizza", "cabbage", "lettuce", "salad", "gum", "peanut", "time", "tape", "glass"]) MASS.delete(w);
var nounOf = (text) => (text ?? "").trim().replace(/\s+/g, " ").replace(/^(a|an|some|any|the)\s+(?=\S)/i, "");

// src/communicative/computerPlayer.ts
var COMPUTER_NAMES = ["Robin", "Alex", "Sam", "Jo", "Max", "Kim"];
var COMPUTERS = { min: 1, max: 3, standard: 2 };
var CARRY_WAIT = 45e3;
var computerCount = (wanted) => Math.max(COMPUTERS.min, Math.min(COMPUTERS.max, Math.round(Number(wanted ?? COMPUTERS.standard)) || COMPUTERS.standard));
function computerPlayers(count, people = []) {
  const taken = new Set(people.map((p) => p.name.trim().split(/\s+/)[0]?.toLocaleLowerCase()));
  const free2 = COMPUTER_NAMES.filter((name) => !taken.has(name.toLocaleLowerCase()));
  return Array.from({ length: count }, (_, n) => ({ id: `computer-${n + 1}`, name: free2[n] ?? `Player ${n + 2}` }));
}
function chooseOne(moves, score, random = Math.random, wobble = 1) {
  let best, most = -Infinity;
  for (const move of moves) {
    const now = score(move) + random() * wobble;
    if (now > most) {
      most = now;
      best = move;
    }
  }
  return best;
}
var remembered = (log, turns) => log.slice(-Math.max(0, turns));

// src/communicative/goFish.ts
var FISH_SETS = { min: 4, max: 8, cards: 4 };
var FISH_SEATS = 6;
var FISH_COMPUTERS = 3;
var FISH_WAIT = CARRY_WAIT;
var norm3 = (v) => (v ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
function fishSets(items) {
  const sets = /* @__PURE__ */ new Map();
  for (const item of items) {
    const key = norm3(item.match), set2 = sets.get(key) ?? { name: (item.match ?? "").trim(), key, cards: [] };
    set2.cards.push(item);
    sets.set(key, set2);
  }
  return [...sets.values()];
}
var fullSets = (items) => fishSets(items).filter((s) => s.key && s.cards.length === FISH_SETS.cards && s.cards.every(filled));
var filled = (i) => !!i.title.trim();
function validateFish(c2) {
  const out = [], sets = fishSets(c2.items);
  const bad = (id, message, part = "") => out.push({ field: `items.${c2.items.findIndex((i) => i.id === id)}${part}`, message });
  if (sets.length < FISH_SETS.min) out.push({ field: "items", message: "You need at least four families of four cards for Go fish." });
  if (sets.length > FISH_SETS.max) out.push({ field: "items", message: "You can have up to eight families in Go fish." });
  for (const set2 of sets) {
    if (!set2.key) {
      bad(set2.cards[0].id, "Give every family a name. Learners don\u2019t see the name.");
      continue;
    }
    if (set2.cards.length !== FISH_SETS.cards) bad(set2.cards[0].id, `\u201C${set2.name}\u201D has ${set2.cards.length} ${set2.cards.length === 1 ? "card" : "cards"}. Every family needs four.`);
    const silent = set2.cards.find((i) => !filled(i));
    if (silent) bad(silent.id, `Write the word for every card in \u201C${set2.name}\u201D. Learners don\u2019t see it, but the game needs it.`, ".title");
  }
  const seen2 = /* @__PURE__ */ new Map();
  for (const i of c2.items) {
    const word = norm3(nounOf(i.title));
    if (!word) continue;
    if (seen2.has(word)) bad(i.id, `\u201C${nounOf(i.title)}\u201D is in the set twice. Use each word once.`);
    seen2.set(word, i.id);
  }
  return out;
}
var BEST = { 2: 3, 3: 5, 4: 5, 5: 5, 6: 6 };
var setsInPlay = (hands, sets) => hands < 2 || sets < 3 ? 0 : Math.min(sets, BEST[Math.min(hands, FISH_SEATS)]);
var mostSeats = (sets) => sets < 3 ? 0 : Math.min(FISH_SEATS, sets);
function fishSeats(c2, people) {
  const most = mostSeats(fullSets(c2.items).length);
  if (!people.length || most < 2) return [];
  const alone = people.filter((p) => !p.teacher).length === 1;
  if (alone) {
    const wanted = Math.min(computerCount(c2.settings.computers ?? FISH_COMPUTERS), most - 1) - (people.length - 1);
    return [...people.map((p) => ({ id: p.id, name: p.name, who: [p.id] })), ...computerPlayers(Math.max(0, wanted), people).map((x) => ({ ...x, who: [], computer: true }))];
  }
  if (people.length <= most) return people.map((p) => ({ id: p.id, name: p.name, who: [p.id] }));
  const teams = Array.from({ length: most }, () => []);
  people.forEach((p, n) => teams[Math.floor(n * most / people.length)].push(p));
  return teams.map((team, n) => ({ id: `team-${n + 1}`, name: team.length === 1 ? team[0].name : team.length === 2 ? team.map((p) => shortName(p.name, people.map((x) => x.name))).join(" and ") : `Team ${n + 1}`, who: team.map((p) => p.id) }));
}
var setKey = (c2, id) => norm3(c2.items.find((i) => i.id === id)?.match);
function wholeSet(c2, hand) {
  const count = /* @__PURE__ */ new Map();
  for (const id of hand) {
    const key = setKey(c2, id), n = (count.get(key) ?? 0) + 1;
    if (n === FISH_SETS.cards) return key;
    count.set(key, n);
  }
  return null;
}
var sorted = (c2, hand) => {
  const at = new Map(c2.items.map((i, n) => [i.id, n]));
  return [...hand].sort((a, b) => (at.get(a) ?? 0) - (at.get(b) ?? 0));
};
var filledIn = (seats, gone = []) => seats.map((x) => {
  if (x.computer && !x.gone) return x;
  const { computer: _c, gone: _g, ...seat } = x;
  return x.who.length && x.who.every((id) => gone.includes(id)) ? { ...seat, computer: true, gone: true } : seat;
});
function carryOn(f2, seat) {
  f2.gone = [.../* @__PURE__ */ new Set([...f2.gone ?? [], ...seat.who])];
  f2.seats = filledIn(f2.seats, f2.gone);
}
function comeBack(f2, person) {
  if (!f2.gone?.includes(person)) return false;
  f2.gone = f2.gone.filter((id) => id !== person);
  f2.seats = filledIn(f2.seats, f2.gone);
  return true;
}
var newFish = () => ({ round: 0, step: "wait", seats: [], turn: 0, n: 0, at: 0, hands: {}, sizes: {}, ask: null, last: null, log: [], wins: {}, winner: null, set: null, out: [] });
function startFish(c2, s, now, random = Math.random) {
  if (c2.settings.fishLook !== true) return dealFish(c2, s, now, random);
  const f2 = s.fish ??= newFish();
  Object.assign(f2, { step: "look", seats: [], hands: {}, sizes: {}, at: now, n: f2.n + 1 });
}
function dealFish(c2, s, now, random = Math.random) {
  const f2 = s.fish ??= newFish();
  const seats = filledIn(fishSeats(c2, s.people.filter((p) => !f2.out.includes(p.id))), f2.gone), all = fullSets(c2.items), count = seats.length ? setsInPlay(seats.length, all.length) : 0;
  Object.assign(f2, { ask: null, last: null, log: [], winner: null, set: null, seats, at: now, n: f2.n + 1 });
  if (!count) {
    Object.assign(f2, { step: "wait", hands: {}, sizes: {} });
    return;
  }
  const cardsInPlay = count * FISH_SETS.cards, each = Math.floor(cardsInPlay / seats.length), over = cardsInPlay % seats.length;
  const sizes = seats.map((_, n) => each + ((n + f2.round) % seats.length < over ? 1 : 0));
  let hands = [];
  for (let tries = 0; tries < 200; tries++) {
    const cards = shuffled(shuffled(all, random).slice(0, count).flatMap((x) => x.cards.map((i) => i.id)), random);
    let from = 0;
    hands = sizes.map((size) => cards.slice(from, from += size));
    if (!hands.some((h) => wholeSet(c2, h))) break;
    if (tries === 199) {
      const first = hands.map((h) => h[0]);
      hands = hands.map((h, n) => [first[(n + 1) % hands.length], ...h.slice(1)]);
    }
  }
  f2.round++;
  f2.step = "ask";
  f2.turn = (f2.round - 1) % seats.length;
  f2.hands = Object.fromEntries(seats.map((x, n) => [x.id, sorted(c2, hands[n])]));
  f2.sizes = Object.fromEntries(seats.map((x, n) => [x.id, sizes[n]]));
  follow(s);
}
var seatOf = (f2, person) => f2?.seats.find((x) => x.who.includes(person));
var seatById = (f2, id) => f2?.seats.find((x) => x.id === id);
var fishMover = (f2) => !f2 || f2.step === "wait" || f2.step === "look" || f2.step === "won" ? void 0 : f2.step === "answer" ? seatById(f2, f2.ask?.to) : f2.seats[f2.turn];
function fishNeeds(c2, hand) {
  const mine = new Set(hand.map((id) => setKey(c2, id)));
  return c2.items.filter((i) => mine.has(norm3(i.match)) && !hand.includes(i.id));
}
function follow(s) {
  const who = fishMover(s.fish)?.who[0], at = s.people.findIndex((p) => p.id === who);
  if (at >= 0) s.turn = at;
}
function next(s) {
  const f2 = s.fish;
  f2.turn = (f2.turn + 1) % Math.max(1, f2.seats.length);
  f2.step = "ask";
}
function won(s, seat, set2) {
  const f2 = s.fish, who = seatById(f2, seat);
  Object.assign(f2, { step: "won", winner: seat, set: set2 });
  for (const id of who.who.length ? who.who : [who.id]) f2.wins = { ...f2.wins, [id]: (f2.wins[id] ?? 0) + 1 };
}
function ask(c2, s, to, card) {
  const f2 = s.fish, from = f2.seats[f2.turn];
  if (to === from.id || !seatById(f2, to)) throw new Error("Choose somebody else at the table.");
  if (f2.hands[from.id].includes(card)) throw new Error("You already have that card. Ask for one you need.");
  if (!fishNeeds(c2, f2.hands[from.id]).some((i) => i.id === card)) throw new Error("Ask for a card that goes with one of yours.");
  f2.ask = { n: f2.n + 1, from: from.id, to, card };
  f2.step = "answer";
}
function answer(s) {
  const f2 = s.fish, { to, card } = f2.ask, yes = f2.hands[to].includes(card);
  f2.last = { ...f2.ask, yes };
  f2.log = [...f2.log, f2.last];
  f2.ask = null;
  if (yes) f2.step = "please";
  else next(s);
}
function please(c2, s) {
  const f2 = s.fish, { from, to, card } = f2.last;
  f2.hands = { ...f2.hands, [to]: f2.hands[to].filter((id) => id !== card), [from]: sorted(c2, [...f2.hands[from], card]) };
  const set2 = wholeSet(c2, f2.hands[from]);
  if (set2) won(s, from, set2);
  else f2.step = "give";
}
function give(c2, s, card) {
  const f2 = s.fish, last = f2.last, { from, to } = last;
  if (!f2.hands[from].includes(card)) throw new Error("Choose one of your own cards.");
  if (card === last.card) throw new Error("Keep the card you asked for. Give a different one.");
  f2.hands = { ...f2.hands, [from]: f2.hands[from].filter((id) => id !== card), [to]: sorted(c2, [...f2.hands[to], card]) };
  f2.last = { ...last, back: card };
  f2.log = [...f2.log.slice(0, -1), f2.last];
  const set2 = wholeSet(c2, f2.hands[to]);
  if (set2) won(s, to, set2);
  else next(s);
}
function fishBelief(f2, seat, card, turns = 8) {
  const out = Object.fromEntries(f2.seats.filter((x) => x.id !== seat).map((x) => [x.id, 1]));
  const others = (id, value) => {
    for (const key of Object.keys(out)) out[key] = key === id ? value : value === 2 ? 0 : out[key];
  };
  for (const e of remembered(f2.log, turns)) {
    if (e.card === card) {
      if (e.yes) others(e.from, 2);
      else for (const id of [e.from, e.to]) if (id in out) out[id] = 0;
    }
    if (!e.yes || !e.back) continue;
    if (e.from === seat || e.to === seat) {
      if (e.back === card) others(e.to, 2);
    } else {
      if (out[e.from] === 2) out[e.from] = 1.4;
      if (out[e.to] === 0) out[e.to] = 0.6;
    }
  }
  return out;
}
var held = (c2, hand, card) => hand.filter((id) => setKey(c2, id) === setKey(c2, card)).length;
function computerMove(c2, s, random) {
  const f2 = s.fish, me = fishMover(f2), hand = f2.hands[me.id];
  if (f2.step === "answer") return answer(s);
  if (f2.step === "please") return please(c2, s);
  if (f2.step === "give") {
    const last = f2.last, wanted = new Set(remembered(f2.log, 8).filter((e) => e.from === last.to).map((e) => setKey(c2, e.card)));
    const card = chooseOne(hand.filter((id) => id !== last.card), (id) => -held(c2, hand, id) * 1.5 - (wanted.has(setKey(c2, id)) ? 1 : 0), random);
    return give(c2, s, card);
  }
  const moves = fishNeeds(c2, hand).flatMap((i) => f2.seats.filter((x) => x.id !== me.id).map((x) => ({ card: i.id, to: x.id })));
  const move = chooseOne(moves, (m) => held(c2, hand, m.card) + fishBelief(f2, me.id, m.card)[m.to] * 1.2, random, 1.2);
  ask(c2, s, move.to, move.card);
}
function fishTransition(c2, s, a, actor, now, random = Math.random) {
  if (!a.type.startsWith("fish")) return false;
  const act = a;
  if (c2.kind !== "goFish" || !s.fish) throw new Error("Use the controls for this activity.");
  if (s.phase !== "running") throw new Error("Wait for your teacher to start.");
  const f2 = s.fish;
  const back = act.type !== "fishComputer" && comeBack(f2, actor.id);
  const mover = fishMover(f2), mine = !!mover && (actor.teacher || mover.who.includes(actor.id));
  const at = (step, wait) => {
    if (f2.step !== step || !mover) throw new Error(wait);
    if (mover.computer || !mine) throw new Error(step === "answer" ? `${mover.name} answers this one.` : "Wait for your turn.");
  };
  switch (act.type) {
    case "fishAsk":
      at("ask", "Wait for your turn.");
      ask(c2, s, String(act.to), String(act.card));
      break;
    case "fishAnswer":
      at("answer", "Wait until somebody asks you.");
      answer(s);
      break;
    case "fishPlease":
      at("please", "There is no card to ask for now.");
      please(c2, s);
      break;
    case "fishGive":
      at("give", "There is no card to give now.");
      give(c2, s, String(act.card));
      break;
    case "fishComputer":
      if (!mover?.computer || act.n !== f2.n) throw new Error("Wait for the next turn.");
      computerMove(c2, s, random);
      break;
    case "fishBack":
      if (!back) return true;
      break;
    case "fishHelp":
      if (!mover || mover.computer || act.n !== f2.n) throw new Error("The game has moved on.");
      if (!actor.teacher && mine) throw new Error("It\u2019s your turn.");
      if (!actor.teacher && now - f2.at < FISH_WAIT) throw new Error(`Give ${mover.name} a little longer.`);
      if (!actor.teacher) {
        carryOn(f2, mover);
        break;
      }
      if (f2.step === "answer") answer(s);
      else if (f2.step === "please") please(c2, s);
      else if (f2.step === "give") give(c2, s, shuffled(f2.hands[mover.id].filter((id) => id !== f2.last.card), random)[0]);
      else {
        f2.last = null;
        next(s);
      }
      break;
    case "fishDeal":
      if (!actor.teacher && f2.step !== "won" && f2.step !== "look") throw new Error("Finish this round first.");
      if (!actor.teacher && f2.step === "won" && !seatOf(f2, actor.id)) throw new Error("You\u2019ll get cards in the next deal.");
      dealFish(c2, s, now, random);
      return true;
    case "fishOut":
      if (!actor.teacher) throw new Error("Your teacher controls this step.");
      if (!s.people.some((p) => p.id === act.id)) throw new Error("Choose a learner in this game.");
      if (act.out && s.people.filter((p) => !f2.out.includes(p.id) && p.id !== act.id).length < 1) throw new Error("Someone has to play, so keep at least one player.");
      f2.out = act.out ? [.../* @__PURE__ */ new Set([...f2.out, act.id])] : f2.out.filter((id) => id !== act.id);
      if (f2.gone) f2.gone = f2.gone.filter((id) => id !== act.id);
      if (f2.step === "look") break;
      dealFish(c2, s, now, random);
      return true;
    default:
      return false;
  }
  f2.n++;
  f2.at = now;
  follow(s);
  return true;
}
function joinFish(c2, s, now, random = Math.random) {
  const f2 = s.fish;
  if (c2.kind === "goFish" && f2 && s.phase === "running" && f2.step !== "look" && (f2.step === "wait" || f2.seats.some((x) => x.computer && !x.gone))) dealFish(c2, s, now, random);
}
function fishForLearner(s, out, learnerId) {
  if (!s.fish || !out.fish) return;
  const mine = seatOf(s.fish, learnerId)?.id;
  out.fish.log = [];
  out.fish.hands = mine ? { [mine]: s.fish.hands[mine] ?? [] } : {};
  if (out.fish.last && out.fish.last.back !== void 0 && mine !== out.fish.last.from && mine !== out.fish.last.to) delete out.fish.last.back;
}
function fishItemsForLearner(c2, s, learnerId, items) {
  const f2 = s.fish;
  if (!f2) return [];
  if (f2.step === "look") return items;
  const hand = f2.hands[seatOf(f2, learnerId)?.id ?? ""] ?? [], keys = new Set(hand.map((id) => setKey(c2, id)));
  if (f2.set) keys.add(f2.set);
  const spoken = /* @__PURE__ */ new Set([f2.ask?.card, f2.last?.card]);
  return items.filter((i) => keys.has(norm3(i.match)) || spoken.has(i.id));
}

// src/communicative/gridgame/verbs.ts
var IRREGULAR = Object.fromEntries(`be was been|beat beat beaten|become became become|begin began begun|bend bent bent|bet bet bet|bite bit bitten|blow blew blown|break broke broken|bring brought brought|build built built|burn burnt burnt|buy bought bought|catch caught caught|choose chose chosen|come came come|cost cost cost|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|dream dreamt dreamt|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|fly flew flown|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got got|give gave given|go went gone|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|know knew known|lay laid laid|lead led led|learn learnt learnt|leave left left|lend lent lent|let let let|lie lay lain|light lit lit|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|put put put|read read read|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shine shone shone|shoot shot shot|show showed shown|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|smell smelt smelt|speak spoke spoken|spell spelt spelt|spend spent spent|spill spilt spilt|stand stood stood|steal stole stolen|stick stuck stuck|sweep swept swept|swim swam swum|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|understand understood understood|wake woke woken|wear wore worn|win won won|withdraw withdrew withdrawn|write wrote written|overtake overtook overtaken|oversleep overslept overslept|rewrite rewrote rewritten|upset upset upset|babysit babysat babysat`.split("|").map((l) => {
  const [b, p, d] = l.split(" ");
  return [b, [p, d]];
}));
var OTHER_FORMS = { burnt: "burned", dreamt: "dreamed", learnt: "learned", smelt: "smelled", spelt: "spelled", spilt: "spilled" };
var DOUBLED = new Set("admit ban beg chat chop clap commit control cut dig drag drop drum fit forget get grab grin hit hop hug jog knit let log mop nap nod occur pat permit pin plan plug pop prefer put refer regret rob rub run set shop shut sit skip slip snap stop swim swap tap tip travel trip upset wag wet win wrap zip cancel label model quarrel begin babysit format hum jam jet kidnap map mug pet pot rap ram refit rip rot sip spin spit split star step stir strip tag tan top transfer trim tug vet".split(" "));
function ingOf(v) {
  if (v === "be") return "being";
  if (/ie$/.test(v)) return v.slice(0, -2) + "ying";
  if (/(?:ee|oe|ye)$/.test(v)) return v + "ing";
  if (/e$/.test(v)) return v.slice(0, -1) + "ing";
  if (DOUBLED.has(v)) return v + v[v.length - 1] + "ing";
  if (/c$/.test(v)) return v + "king";
  return v + "ing";
}
function pastOf(v) {
  const odd = IRREGULAR[v];
  if (odd) return odd;
  const p = /e$/.test(v) ? v + "d" : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + "ied" : DOUBLED.has(v) ? v + v[v.length - 1] + "ed" : /c$/.test(v) ? v + "ked" : v + "ed";
  return [p, p];
}
function sOf(v) {
  if (v === "have") return "has";
  if (v === "be") return "is";
  if (/(?:s|x|z|ch|sh|o)$/.test(v)) return v + (/[^aeiou]z$/.test(v) || !/z$/.test(v) ? "es" : "zes");
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ies";
  return v + "s";
}
var PRONOUNS = { i: "I", you: "you", he: "he", she: "she", it: "it", we: "we", they: "they" };
var MANY = new Set("people children men women police twins parents friends grandparents kids teachers learners everybody\u2019s".split(" "));
var HER = /\b(?:mother|mum|sister|aunt|grandmother|grandma|gran|daughter|wife|girl|woman|queen|lady|niece|girlfriend)$/i;
var HIS = /\b(?:father|dad|brother|uncle|grandfather|grandpa|grandad|son|husband|boy|man|king|nephew|boyfriend)$/i;
var ANIMAL = /\b(?:dog|cat|bird|horse|fish|rabbit|cow|monkey|elephant|mouse|parrot|robot)$/i;
var POSSESSIVE = { I: "my", you: "your", he: "his", she: "her", it: "its", we: "our", they: "their" };
var SELF = { I: "myself", you: "yourself", he: "himself", she: "herself", it: "itself", we: "ourselves", they: "themselves" };
function whoIs(heading, things = false) {
  const told = /\s*\((he|she|it|they)\)\s*$/i.exec(heading), name = heading.replace(/\s*\([^)]*\)\s*$/, "").trim(), low2 = name.toLowerCase();
  if (PRONOUNS[low2]) return { name: low2 === "i" ? "I" : low2, person: PRONOUNS[low2], named: false, one: ["he", "she", "it"].includes(low2) };
  const last = low2.split(/\s+/).pop() ?? "", withThe = /^(?:my|your|his|her|our|their|the|these|those|some|two|three|four|five|all)\s/.test(low2);
  const many = /\s(?:and|&)\s/.test(low2) || MANY.has(last) || withThe && /[^s]s$/.test(last) || /^(?:these|those|two|three|four|five|all|both)\s/.test(low2);
  if (/\band (?:i|me)$|^i and /.test(low2)) return { name, person: "we", named: false, one: false };
  if (/^you and |\band you$/.test(low2)) return { name, person: "you", named: false, one: false };
  if (many) return { name, person: "they", named: false, one: false };
  const said = told?.[1].toLowerCase(), thing = things || ANIMAL.test(low2);
  return { name, person: said ?? (HER.test(low2) ? "she" : HIS.test(low2) ? "he" : thing ? "it" : "they"), named: !said && !HER.test(low2) && !HIS.test(low2) && !thing, one: true };
}
var forWho = (rest, w) => rest.replace(/\byourself\b/g, SELF[w.person]).replace(/\byour\b/g, POSSESSIVE[w.person]);
var beNow = (w) => w.person === "I" && !w.named ? "am" : w.one ? "is" : "are";
var beThen = (w) => w.one || w.person === "I" ? "was" : "were";
var haveNow = (w) => w.one ? "has" : "have";
var doNow = (w) => w.one ? "does" : "do";
function verbOf(heading) {
  const words3 = heading.trim().replace(/^to\s+/i, "").split(/\s+/);
  let v = (words3.shift() ?? "").toLowerCase();
  if (v === "am" || v === "is" || v === "are") v = "be";
  return { v, rest: words3.join(" ") };
}

// src/communicative/gridgame/sentences.ts
var GRID_TENSES = { present: "Present simple", continuous: "Present continuous", past: "Past simple", pastContinuous: "Past continuous", perfect: "Present perfect", goingTo: "Going to", will: "Will", can: "Can", should: "Should", haveTo: "Have to", used: "Used to" };
var GRID_PATTERNS = {
  verbs: { label: "People and verbs", side: "People", top: "Verbs", eg: ["she", "play tennis"] },
  compare: { label: "Comparatives", side: "Two things", top: "Adjectives", eg: ["a plane / a train", "fast"] },
  collocation: { label: "Words that go together", side: "First words", top: "Second words", eg: ["make", "a mistake"] },
  place: { label: "Prepositions of place", side: "Things", top: "Places", eg: ["the cat", "under the table"] },
  own: { label: "Just the two headings", side: "Side", top: "Top", eg: ["A", "1"] }
};
var cellId = (r, c2) => `${r}:${c2}`;
var cellAt = (id) => {
  const [r, c2] = id.split(":").map(Number);
  return [r, c2];
};
var cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
var tidy = (s) => s.replace(/\s+/g, " ").replace(/\s+([.,?!])/g, "$1").trim();
var NOT = { do: "don\u2019t", does: "doesn\u2019t", did: "didn\u2019t", is: "isn\u2019t", are: "aren\u2019t", was: "wasn\u2019t", were: "weren\u2019t", has: "hasn\u2019t", have: "haven\u2019t", will: "won\u2019t", can: "can\u2019t", should: "shouldn\u2019t" };
var notOf = (aux) => aux === "am" ? "am not" : NOT[aux];
function parts(w, heading, tense) {
  const { v, rest } = verbOf(heading), more = forWho(rest, w), be = v === "be", join = (x) => tidy(`${x} ${more}`);
  switch (tense) {
    case "present":
      return be ? { aux: beNow(w), after: more } : { aux: doNow(w), after: join(v), bare: join(w.one ? sOf(v) : v) };
    case "past":
      return be ? { aux: beThen(w), after: more } : { aux: "did", after: join(v), bare: join(pastOf(v)[0]) };
    case "continuous":
      return { aux: beNow(w), after: join(ingOf(v)) };
    case "pastContinuous":
      return { aux: beThen(w), after: join(ingOf(v)) };
    case "perfect":
      return { aux: haveNow(w), after: join(pastOf(v)[1]) };
    case "goingTo":
      return { aux: beNow(w), after: join(`going to ${v}`) };
    case "haveTo":
      return { aux: doNow(w), after: join(`have to ${v}`), bare: join(`${w.one ? "has" : "have"} to ${v}`) };
    case "used":
      return { aux: "did", after: join(`use to ${v}`), bare: join(`used to ${v}`) };
    default:
      return { aux: tense, after: join(v) };
  }
}
function comparative(adjective) {
  const a = adjective.trim().toLowerCase(), odd = { good: "better", bad: "worse", far: "further", little: "less", much: "more", many: "more", fun: "more fun", ill: "worse" };
  if (odd[a]) return odd[a];
  if (/\s/.test(a)) return `more ${a}`;
  const beats = (a.replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length;
  if (beats <= 1 && !["bored", "tired", "real", "right", "wrong", "like"].includes(a)) return /e$/.test(a) ? a + "r" : /[^aeiou][aeiou][bdgmnpt]$/.test(a) ? a + a[a.length - 1] + "er" : a + "er";
  if (beats === 2 && /[^aeiou]y$/.test(a)) return a.slice(0, -1) + "ier";
  if (beats === 2 && ["quiet", "narrow", "clever", "simple", "gentle", "shallow", "little"].includes(a)) return /e$/.test(a) ? a + "r" : a + "er";
  return `more ${a}`;
}
var twoThings = (heading) => {
  const [a, b] = heading.split(/\s*(?:\/|\||;|\bthan\b)\s*/);
  return [(a ?? "").trim(), (b ?? "").trim()];
};
var GAP = /…|\.\.\.|_+/;
var inFrame = (frame, a, b) => !GAP.test(frame) ? `${a} ${b}` : GAP.test(frame.replace(GAP, "")) ? frame.replace(GAP, a).replace(GAP, b) : frame.replace(GAP, `${a} ${b}`);
var subjectOf = (g, side) => g.pattern === "verbs" ? whoIs(side) : whoIs(g.pattern === "compare" ? twoThings(side)[0] : side, true);
function madeSentence(g, r, c2) {
  const side = (g.side[r] ?? "").trim(), top = (g.top[c2] ?? "").trim();
  if (!side || !top) return "";
  if (g.pattern === "own") return tidy(g.topFirst ? inFrame(g.frame, top, side) : inFrame(g.frame, side, top));
  if (g.pattern === "collocation") return tidy(inFrame(g.frame, side, top));
  const end = g.form === "ask" ? "?" : ".", w = subjectOf(g, side), subject = w.name;
  if (g.pattern === "verbs") {
    const p = parts(w, top, g.tense);
    if (g.form === "ask") return cap(tidy(`${p.aux} ${subject} ${p.after}`)) + end;
    if (g.form === "not") return cap(tidy(`${subject} ${notOf(p.aux)} ${p.after}`)) + end;
    return cap(tidy(`${subject} ${p.bare ?? `${p.aux} ${p.after}`}`)) + end;
  }
  const be = beNow(w), after = g.pattern === "compare" ? `${comparative(top)} than ${twoThings(side)[1]}` : top;
  return cap(tidy(g.form === "ask" ? `${be} ${subject} ${after}` : `${subject} ${g.form === "not" ? notOf(be) : be} ${after}`)) + end;
}
var sentenceAt = (g, r, c2) => g.own[cellId(r, c2)]?.trim() || madeSentence(g, r, c2);
var goesTogether = (g, r, c2) => !g.not.includes(cellId(r, c2));
function shortAnswer(g, r, c2, yes) {
  if (g.form !== "ask" || !["verbs", "compare", "place"].includes(g.pattern) || g.own[cellId(r, c2)]?.trim()) return null;
  const side = g.side[r] ?? "", w = subjectOf(g, side);
  const back = w.person === "you" && !w.named ? { name: "I", person: "I", named: false, one: false } : w.person === "I" ? { name: "you", person: "you", named: false, one: false } : w;
  const aux = g.pattern === "verbs" ? parts(back, g.top[c2] ?? "", g.tense).aux : beNow(back), who = w.named ? w.name : back.person === "I" ? "I" : back.person;
  if (yes) return `Yes, ${who} ${aux}.`;
  return aux === "am" ? `No, ${who}\u2019m not.` : `No, ${who} ${NOT[aux]}.`;
}
function otherWays(g, r, c2) {
  const main = sentenceAt(g, r, c2), out = [];
  if (g.own[cellId(r, c2)]?.trim()) return out;
  if (g.pattern === "compare" && g.form !== "ask") {
    const [a, b] = twoThings(g.side[r] ?? "");
    if (a && b && g.form === "yes") out.push(main.replace(/^A (?=\w)/, "The "));
  }
  if (g.pattern === "verbs") {
    if (g.tense === "perfect" && verbOf(g.top[c2] ?? "").v === "go") out.push(main.replace(/\bgone\b/, "been"));
    if (verbOf(g.top[c2] ?? "").v === "get" && g.tense === "perfect") out.push(main.replace(/\bgot\b/, "gotten"));
    if (g.tense === "used" && g.form !== "yes") out.push(main.replace(/\buse to\b/, "used to"));
  }
  return out.filter((x) => x !== main);
}
var L = (s) => s.split("|");
var PEOPLE = L("I|you|he|she|we|they|Mia (she)|my friends");
var letters = (a, b) => Array.from({ length: b.charCodeAt(0) - a.charCodeAt(0) + 1 }, (_, i) => String.fromCharCode(a.charCodeAt(0) + i));
var S = (id, group, name, side, top, more = {}) => ({ id, group, name, words: { side, top, pattern: "verbs", ...more } });
var FREE = L("play tennis|cook dinner|go swimming|read books|watch films|study English|ride a bike|listen to music");
var numbers = (a, n) => Array.from({ length: n }, (_, i) => String(a + i));
var GRID_SETS = [
  S("present", "Verbs", "Present simple: free time", PEOPLE, FREE, { tense: "present" }),
  S("present-not", "Verbs", "Present simple: what people don\u2019t do", PEOPLE, L("eat meat|drink coffee|get up early|like football|drive a car|speak French|do yoga|watch the news"), { tense: "present", form: "not" }),
  S("present-ask", "Verbs", "Present simple questions", L("you|he|she|they|Leo (he)|your parents|your sister|we"), FREE, { tense: "present", form: "ask" }),
  S("now", "Verbs", "Present continuous: happening now", PEOPLE, L("cook lunch|have a shower|make coffee|write an email|clean your room|sleep|wait for a bus|talk to a friend"), { tense: "continuous" }),
  S("past", "Verbs", "Past simple: last weekend", PEOPLE, L("go to the beach|see a film|buy shoes|eat pizza|meet a friend|write a letter|stay at home|have a party"), { tense: "past" }),
  S("past-ask", "Verbs", "Past simple questions", L("you|he|she|they|Leo (he)|your parents|your sister|we"), L("go out|sleep well|have breakfast|take a taxi|win the match|find your keys|call the doctor|do your homework"), { tense: "past", form: "ask" }),
  S("perfect", "Verbs", "Present perfect: experiences", PEOPLE, L("be to Italy|eat sushi|ride a horse|lose your phone|meet a famous person|see a tiger|fly a kite|swim in the sea"), { tense: "perfect" }),
  S("going", "Verbs", "Going to: plans", PEOPLE, L("visit Rome|learn to drive|move house|buy a dog|start a new job|paint the kitchen|have a rest|get married"), { tense: "goingTo" }),
  S("was-ing", "Verbs", "Past continuous: at eight o\u2019clock", PEOPLE, L("have dinner|watch TV|drive home|do your homework|wash the dishes|run in the park|chat online|read"), { tense: "pastContinuous" }),
  S("can", "Verbs", "Can: abilities", PEOPLE, L("swim|sing|play the piano|speak Spanish|cook|draw|ride a horse|dance"), { tense: "can" }),
  S("have-to", "Verbs", "Have to: rules at work", PEOPLE, L("wear a uniform|start early|work at weekends|answer the phone|use a computer|travel|speak English|drive"), { tense: "haveTo" }),
  S("compare", "Adjectives", "Comparatives: travel", L("a plane / a train|a bus / a taxi|a car / a bike|a boat / a ferry|the metro / the bus|a taxi / a tram|a train / a coach|walking / driving"), L("fast|cheap|comfortable|safe|noisy|exciting|slow|expensive"), { pattern: "compare" }),
  S("compare-places", "Adjectives", "Comparatives: places", L("the city / the country|the beach / the pool|London / Rome|the park / the gym|the mountains / the sea|a caf\xE9 / a restaurant|the market / the shop|my street / your street"), L("quiet|busy|good|beautiful|dirty|big|interesting|healthy"), { pattern: "compare" }),
  S("make-do", "Words that go together", "Make, do, have, take", PEOPLE, L("make a mistake|do the shopping|have a rest|take a photo|make a phone call|do your homework|have a shower|take a taxi"), { tense: "past" }),
  S("meals", "Words that go together", "Food: what goes with what?", L("have|buy|order|make|eat|cook"), L("breakfast|a pizza|lunch|some soup|dinner|a sandwich|a coffee|a cup of tea"), { pattern: "collocation", frame: "Let\u2019s \u2026 .", not: ["4:6", "4:7", "5:5", "5:6", "5:7"] }),
  S("verbs-nouns", "Words that go together", "Verbs and jobs at home", L("wash|clean|tidy|paint|move|look at"), L("the kitchen|the car|the bedroom|the windows|the desk|the bath|the garage|the toys"), { pattern: "collocation", frame: "Can you \u2026 , please?" }),
  S("strong", "Words that go together", "Quite, very, really, too", L("quite|very|really|so|too|a bit"), L("tired|hungry|late|cold|busy|thirsty|bored|happy"), { pattern: "collocation", frame: "I\u2019m \u2026 ." }),
  S("place", "Prepositions", "Where things are", L("the cat|the keys|my phone|the books|the ball|your bag|the shoes|the umbrella"), L("on the table|under the bed|next to the door|in the box|behind the sofa|between the chairs|in front of the window|on the shelf"), { pattern: "place" }),
  S("place-ask", "Prepositions", "Is it there? Questions", L("the cat|the keys|my phone|the books|the ball|your bag|the shoes|the umbrella"), L("on the table|under the bed|next to the door|in the box|behind the sofa|between the chairs|in front of the window|on the shelf"), { pattern: "place", form: "ask" }),
  S("a-m", "Letters and numbers", "Numbers 1 to 10, letters A to M", letters("A", "M"), numbers(1, 10), { pattern: "own", topFirst: true }),
  S("n-z", "Letters and numbers", "Numbers 1 to 10, letters N to Z", letters("N", "Z"), numbers(1, 10), { pattern: "own", topFirst: true }),
  S("mixed", "Letters and numbers", "Letters that are easy to mix up", L("A|E|I|Y|G|J|B|P|V|W|M|N|H"), numbers(1, 10), { pattern: "own", topFirst: true }),
  S("teen", "Letters and numbers", "13 or 30, 14 or 40", L("A|E|I|G|J|B|V|M|N|R"), L("13|30|14|40|15|50|16|60|18|80"), { pattern: "own", topFirst: true }),
  S("big", "Letters and numbers", "Big numbers", L("A|E|I|G|J|B|V|M|N|R"), L("110|250|365|480|999|1,000|2,500|10,000|75,000|1,000,000"), { pattern: "own", topFirst: true }),
  S("years", "Letters and numbers", "Years", L("A|E|I|G|J|B|V|M|N|R"), L("1066|1492|1805|1918|1966|1984|1999|2000|2008|2012"), { pattern: "own", topFirst: true }),
  S("ordinals", "Letters and numbers", "Dates: months and ordinals", L("January|February|March|April|May|June|July|August|September|October"), L("1st|2nd|3rd|5th|8th|12th|13th|20th|22nd|25th"), { pattern: "own", topFirst: true, frame: "the \u2026 of \u2026" }),
  S("times", "Letters and numbers", "Days and times", L("quarter past one|half past two|quarter to three|five past four|ten to five|twenty past six|half past seven|quarter to nine"), L("Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday"), { pattern: "own", topFirst: true, frame: "on \u2026 at \u2026" })
];

// src/communicative/gridgame/game.ts
var GRID_KINDS = ["ships", "secretPicture"];
var isGrid = (kind) => GRID_KINDS.includes(kind);
var GRID = { min: 5, most: 8, side: 13, top: 10 };
var GRID_WAIT = CARRY_WAIT;
var list = (all) => {
  const out = all.map((x) => (x ?? "").trim());
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
};
var gridHeadings = (c2) => ({ side: list(c2.items.map((i) => i.title)), top: list(c2.items.map((i) => i.match)) });
function gridWords(c2) {
  const s = c2.settings, most = c2.kind === "ships" ? s.gridSquares ?? 6 : 0, all = gridHeadings(c2);
  return { side: all.side.slice(0, most || GRID.side), top: all.top.slice(0, most || GRID.top), pattern: s.gridPattern && s.gridPattern in GRID_PATTERNS ? s.gridPattern : "verbs", tense: s.gridTense && s.gridTense in GRID_TENSES ? s.gridTense : "present", form: s.gridForm === "not" || s.gridForm === "ask" ? s.gridForm : "yes", frame: s.gridFrame ?? "", own: s.gridOwn ?? {}, not: Array.isArray(s.gridNot) ? s.gridNot : [], topFirst: s.gridTopFirst === true };
}
var lastFor = null;
function sameWords2(c2) {
  const g = gridWords(c2), key = JSON.stringify(g);
  if (lastFor?.key !== key) lastFor = { key, g };
  return lastFor.g;
}
function validateGrid(c2) {
  const out = [], s = c2.settings, need = c2.kind === "ships" ? s.gridSquares ?? 6 : GRID.min, name = GRID_PATTERNS[gridWords(c2).pattern], heads = gridHeadings(c2);
  for (const [field, all, label] of [["side", heads.side, "down the side"], ["top", heads.top, "along the top"]]) {
    const used = c2.kind === "ships" ? all.slice(0, need) : all, full = used.filter(Boolean);
    if (full.length < need) out.push({ field, message: `Write ${need} headings ${label}. There ${full.length === 1 ? "is" : "are"} ${full.length || "none"} now.` });
    else if (used.some((x) => !x)) out.push({ field, message: `One of the headings ${label} is empty.` });
    else if (new Set(full.map((x) => x.toLowerCase())).size !== full.length) out.push({ field, message: `Two headings ${label} are the same. Every heading has to be different.` });
  }
  if (gridWords(c2).pattern === "compare" && !out.length) {
    const odd = gridWords(c2).side.find((x) => !twoThings(x)[1]);
    if (odd) out.push({ field: "side", message: `\u201C${odd}\u201D is one thing. Write two to compare, like \u201C${name.eg[0]}\u201D.` });
  }
  return out;
}
var SIDES = ["a", "b"];
var across = (s) => s === "a" ? "b" : "a";
var both = (make) => ({ a: make("a"), b: make("b") });
var teamName2 = (people, n) => people.length === 1 ? people[0].name : people.length === 2 ? people.map((p) => shortName(p.name, people.map((x) => x.name))).join(" and ") : `Team ${n + 1}`;
function gridSides(people) {
  if (people.length < 2) {
    const [robot] = computerPlayers(1, people);
    return { a: { id: "a", name: people[0]?.name ?? "You", who: people.map((p) => p.id) }, b: { id: "b", name: robot.name, who: [robot.id], computer: true } };
  }
  const half = Math.ceil(people.length / 2), teams = [people.slice(0, half), people.slice(half)];
  return both((id) => ({ id, name: teamName2(teams[id === "a" ? 0 : 1], id === "a" ? 0 : 1), who: teams[id === "a" ? 0 : 1].map((p) => p.id) }));
}
var newGrid = () => ({ step: "place", round: 0, n: 0, at: 0, turn: "a", sides: both((id) => ({ id, name: "", who: [] })), spoke: both(() => 0), slip: null, tries: 0, shown: null, log: [], wins: both(() => 0), winner: null, ends: null });
var sideOf2 = (g, person) => g ? SIDES.find((id) => g.sides[id].who.includes(person)) ?? null : null;
var speakerOf = (g, side) => {
  const { who, gone = [] } = g.sides[side], here = who.filter((id) => !gone.includes(id)), w = here.length ? here : who;
  return w[g.spoke[side] % Math.max(1, w.length)];
};
function waitsFor(g, person) {
  const mine = sideOf2(g, person);
  if (!g || !mine || g.step === "won" || g.step === "place") return null;
  const side = g.step === "tell" ? speakerOf(g, mine) === person ? across(mine) : mine : moverOf(g);
  return g.sides[side].computer || speakerOf(g, side) === person ? null : side;
}
function carryOn2(g, side, person) {
  const s = g.sides[side], gone = [.../* @__PURE__ */ new Set([...s.gone ?? [], person])], computer = s.who.every((id) => gone.includes(id));
  g.sides = { ...g.sides, [side]: { ...s, gone, ...computer ? { computer } : {} } };
}
function comeBack2(g, person) {
  const side = sideOf2(g, person), s = side && g.sides[side];
  if (!s || !s.gone?.includes(person)) return false;
  const gone = s.gone.filter((id) => id !== person), next2 = { ...s };
  delete next2.computer;
  delete next2.gone;
  g.sides = { ...g.sides, [side]: { ...next2, ...gone.length ? { gone } : {} } };
  if (g.secret?.told && g.turn === side) g.secret.told = null;
  return true;
}
var moverOf = (g) => {
  if (!g || g.step === "place" || g.step === "won") return null;
  if (g.step === "answer") return across(g.turn);
  if (g.step === "tell") return g.sides[g.turn].computer && !g.secret?.told ? g.turn : g.sides[across(g.turn)].computer ? g.turn : across(g.turn);
  return g.turn;
};
function follow2(s) {
  const g = s.grid;
  if (!g) return;
  const at = s.people.findIndex((p) => p.id === speakerOf(g, g.turn));
  if (at >= 0) s.turn = at;
}
var note = (g, x) => {
  g.log = [...g.log, { n: g.n, ...x }].slice(-240);
};
function win(g, side) {
  g.step = "won";
  g.winner = side;
  g.slip = null;
  if (side !== "none") g.wins = { ...g.wins, [side]: g.wins[side] + 1 };
}
var longEnough = (g, now) => now - g.at >= GRID_WAIT;

// src/lib/spokenMatch.ts
var NUMBERS = { "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten" };
var SMALL2 = /* @__PURE__ */ new Set(["a", "an", "the", "some", "any", "of", "to"]);
var spokenWords = (text) => plainI(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[’'`]s\b/g, "").replace(/[’'`]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => NUMBERS[w] ?? w);
var stem = (w) => w.length > 3 ? w.replace(/(ies)$/, "y").replace(/(?<=(?:s|x|z|ch|sh))es$/, "").replace(/(?<!s)s$/, "") : w;
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, n) => n);
  for (let i = 1; i <= a.length; i++) {
    const next2 = [i];
    for (let j = 1; j <= b.length; j++) next2[j] = Math.min(row[j] + 1, next2[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next2;
  }
  return row[b.length];
}
function alike2(a, b) {
  const x = stem(a), y = stem(b);
  if (x === y) return 1;
  const long = Math.max(x.length, y.length);
  if (long < 4) return 0;
  const close = 1 - apart(x, y) / long;
  return close >= 0.6 ? close : 0;
}
function heardPart(said, part) {
  const all = spokenWords(part), wanted = all.filter((w) => !SMALL2.has(w)), list2 = wanted.length ? wanted : all;
  if (!list2.length) return 0;
  const pairs = said.slice(1).map((w, n) => said[n] + w);
  const word = (w) => Math.max(0, ...said.map((h) => alike2(h, w)), ...pairs.map((h) => alike2(h, w)));
  const each = list2.reduce((sum, w) => sum + word(w), 0) / list2.length;
  const joined = list2.length > 1 ? Math.max(0, ...said.map((h) => alike2(h, list2.join("")))) : 0;
  return Math.max(each, joined);
}
var names = (part) => Array.isArray(part) ? part : [part];
function inside(said, short, long) {
  const full = (c2) => c2.parts.flatMap(names).filter((n) => said.some((v) => heardPart(v, n) >= 0.95)).map((n) => spokenWords(n).filter((w) => !SMALL2.has(w)).map(stem));
  const small = full(short);
  return small.length > 0 && full(long).some((b) => small.every((a) => a.length < b.length && a.every((w) => b.includes(w))));
}
var SURE = 0.78;
var CLEAR = 0.14;
var POSSIBLE = 0.45;
function matchSpoken(heard, choices, most = 3) {
  const versions = (Array.isArray(heard) ? heard : [heard]).map(spokenWords).filter((v) => v.length);
  if (!versions.length) return { maybe: [] };
  const scored = choices.map((c2) => ({ id: c2.id, score: Math.max(...versions.map((v, n) => c2.parts.reduce((sum, p) => sum + Math.max(...names(p).map((n2) => heardPart(v, n2))), 0) / Math.max(1, c2.parts.length) - Math.min(0.12, n * 0.04))) })).sort((a, b) => b.score - a.score);
  const [first, second] = scored;
  if (second && first.score >= SURE && first.score - second.score < CLEAR && first.score - (scored[2]?.score ?? 0) >= CLEAR) {
    const [a, b] = [first, second].map((x) => choices.find((c2) => c2.id === x.id));
    if (inside(versions, b, a)) return { sure: a.id, maybe: [a.id] };
    if (inside(versions, a, b)) return { sure: b.id, maybe: [b.id] };
  }
  if (first && first.score >= SURE && first.score - (second?.score ?? 0) >= CLEAR) return { sure: first.id, maybe: [first.id] };
  return { maybe: scored.filter((c2) => c2.score >= POSSIBLE && c2.score >= first.score - 0.35).slice(0, most).map((c2) => c2.id) };
}
var heardOf2 = (heard, wanted) => Math.max(0, ...(Array.isArray(heard) ? heard : [heard]).flatMap((v) => names(wanted).map((n) => heardPart(spokenWords(v), n))));

// src/communicative/gridgame/hear.ts
var SHORT2 = [[/\bcan'?t\b|\bcannot\b/g, "can not"], [/\bwon'?t\b/g, "will not"], [/\bshan'?t\b/g, "shall not"], [/n't\b/g, " not"], [/\b(do|does|did|is|are|was|were|has|have|should|would|could)nt\b/g, "$1 not"], [/'re\b/g, " are"], [/'ll\b/g, " will"], [/'ve\b/g, " have"], [/\bi'm\b|\bim\b/g, "i am"], [/\bgonna\b/g, "going to"], [/\bgotta\b/g, "have to"], [/\blet'?s\b/g, "let us"]];
var open = (t) => SHORT2.reduce((s, [a, b]) => s.replace(a, b), plainI(t).toLocaleLowerCase().replace(/[’`]/g, "'"));
var NUMBERS2 = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
var TENS = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function inWords(n) {
  if (n < 20) return NUMBERS2[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + NUMBERS2[n % 10] : "");
  if (n < 1e3) return `${NUMBERS2[Math.floor(n / 100)]} hundred${n % 100 ? " and " + inWords(n % 100) : ""}`;
  if (n < 1e6) return `${inWords(Math.floor(n / 1e3))} thousand${n % 1e3 ? (n % 1e3 < 100 ? " and " : " ") + inWords(n % 1e3) : ""}`;
  return `${inWords(Math.floor(n / 1e6))} million${n % 1e6 ? " " + inWords(n % 1e6) : ""}`;
}
var ORDINAL = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
var ordinal = (n) => {
  const w = inWords(n).split(" "), last = w.pop();
  return [...w, ORDINAL[last] ?? (/y$/.test(last) ? last.slice(0, -1) + "ieth" : last + "th")].join(" ");
};
var words2 = (t) => spokenWords(open(t));
var readings = (t) => {
  const o = open(t);
  return (/'s\b/.test(o) ? [o.replace(/'s\b/g, " is"), o.replace(/'s\b/g, " has"), o] : [o]).map((x) => spokenWords(x));
};
var SAME = "their there|to too two|for four|write right|see sea|meet meat|by buy bye|wear where|hour our|son sun|no know|won one|flour flower|week weak|new knew|be bee|i eye|mail male|pair pear|plane plain|road rode|whether weather|wait weight|hole whole|piece peace|break brake|tail tale|here hear|steak stake|theatre theater|favourite favorite|colour color|centre center|grey gray|practise practice|programme program|tv television|taxi cab|mum mom|ok okay".split("|").map((x) => x.split(" "));
var GRAMMAR = new Set("i you he she it we they my your his her its our their am is are was were be been being do does did have has had will would can could should not a an the to than more less in on at under over behind between next front this that these those going go goes gone went used use".split(" "));
var ASKS = new Set("am is are was were do does did has have will can should".split(" "));
var forms = (heading) => {
  const { v } = verbOf(heading);
  return /* @__PURE__ */ new Set([v, sOf(v), ingOf(v), ...pastOf(v), ...pastOf(v).map((x) => OTHER_FORMS[x] ?? x)]);
};
var lines = /* @__PURE__ */ new WeakMap();
function sentences(g) {
  let all = lines.get(g);
  if (!all) lines.set(g, all = g.side.flatMap((side, r) => g.top.flatMap((top, c2) => {
    const main = sentenceAt(g, r, c2);
    if (!main || !goesTogether(g, r, c2)) return [];
    const name = side.replace(/\s*\([^)]*\)/, "").trim();
    return [{ r, c: c2, ways: [main, ...otherWays(g, r, c2)].map(words2), verb: g.pattern === "verbs" ? forms(top) : /* @__PURE__ */ new Set(), names: new Set(/^[A-Z]/.test(name) && name !== "I" ? words2(name) : []) }];
  })));
  return all;
}
function pair(h, w, s) {
  if (h === w || OTHER_FORMS[w] === h || SAME.some((x) => x.includes(h) && x.includes(w))) return "same";
  if (s.verb.has(h) && s.verb.has(w)) return "ending";
  if (GRAMMAR.has(h) || GRAMMAR.has(w)) return "other";
  if (s.names.has(w)) return h.length > 1 && (h[0] === w[0] || alike2(h, w) > 0) ? "same" : "other";
  const near = alike2(h, w);
  if (near === 1) return s.verb.has(w) || w.replace(/e?s$/, "") === h || h.replace(/e?s$/, "") === w ? "ending" : "same";
  return near >= 0.7 ? "same" : "other";
}
function fits(said, want, s) {
  const whole = want.join("");
  for (let a = 0; a < said.length; a++) for (let b = a + 1, t = said[a]; t.length <= whole.length; t += said[b++]) {
    if (t === whole) return { ok: true, near: 1 };
    if (b >= said.length) break;
  }
  for (let at = 0; at + want.length <= said.length; at++) if (want.every((w, i) => pair(said[at + i], w, s) === "same")) return { ok: true, near: 1 };
  const n = said.length, m = want.length, cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) cost[i][j] = !i ? j : !j ? i * 0.6 : Math.min(cost[i - 1][j] + 0.6, cost[i][j - 1] + 1, cost[i - 1][j - 1] + { same: 0, ending: 0.4, other: 1.2 }[pair(said[i - 1], want[j - 1], s)]);
  const told = (i) => said[i + 1] === "not" ? `${said[i]}n\u2019t` : said[i];
  const missing = [], ending = [], other = [];
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const how = i && j ? pair(said[i - 1], want[j - 1], s) : "other", by = i && j ? cost[i - 1][j - 1] + { same: 0, ending: 0.4, other: 1.2 }[how] : Infinity;
    if (by <= cost[i][j] + 1e-9) {
      if (how === "ending") ending.push(told(i - 1));
      if (how === "other") other.push(told(i - 1));
      i--;
      j--;
    } else if (j && cost[i][j - 1] + 1 <= cost[i][j] + 1e-9) {
      missing.push(want[j - 1]);
      j--;
    } else {
      if (i > 1) other.push(told(i - 1));
      i--;
    }
  }
  const near = Math.max(0, 1 - cost[n][m] / Math.max(1, m));
  return { ok: false, near, slip: near < 0.5 ? { why: "again" } : ending.length ? { why: "ending", word: ending[0] } : other.length ? { why: "word", word: other[0] } : missing.length ? { why: "missing" } : { why: "again" } };
}
var bestFit = (versions, s) => {
  let best = { ok: false, near: -1, slip: { why: "again" } };
  for (const v of versions) for (const w of s.ways) {
    const f2 = fits(v, w, s);
    if (f2.ok) return f2;
    if (f2.near > best.near) best = f2;
  }
  return best;
};
var versionsOf = (heard) => heard.slice(0, 6).flatMap((h) => readings(String(h).slice(0, 240))).filter((v) => v.length);
function judge(heard, g, r, c2) {
  const s = sentences(g).find((x) => x.r === r && x.c === c2), versions = versionsOf(heard);
  if (!s || !versions.length) return { ok: false, why: "again" };
  if (isPlain(g)) {
    const p = hearSquare(heard, g);
    return p.sure === cellId(r, c2) || !p.sure && p.maybe.includes(cellId(r, c2)) && p.maybe.length < 3 ? { ok: true } : { ok: false, why: p.sure ? "other" : "again" };
  }
  const f2 = bestFit(versions, s);
  if (f2.ok) return { ok: true };
  if (g.form === "ask" && g.pattern !== "collocation" && !versions.some((v) => v.slice(0, 2).some((w) => ASKS.has(w)))) return { ok: false, why: "question" };
  if (sentences(g).some((x) => x !== s && bestFit(versions, x).ok)) return { ok: false, why: "other" };
  return { ok: false, ...f2.slip };
}
var LETTERS = { a: "a ay eh hey", b: "b be bee", c: "c see sea", d: "d dee", e: "e ee", f: "f eff ef if", g: "g gee jee", h: "h aitch haitch age", i: "i eye aye", j: "j jay", k: "k kay ok", l: "l el elle ell hell", m: "m em am", n: "n en an and", o: "o oh owe", p: "p pee pea", q: "q queue cue", r: "r are our ar", s: "s ess as yes", t: "t tea tee", u: "u you", v: "v vee we", w: "w double-u double-you", x: "x ex eggs", y: "y why", z: "z zed zee said" };
var isPlain = (g) => g.pattern === "own";
var variants = /* @__PURE__ */ new Map();
function waysToHear(heading) {
  const had = variants.get(heading);
  if (had) return had;
  const h = heading.trim(), out = /* @__PURE__ */ new Set([words2(h).join(" ")]), num = /^[£$€]?(\d[\d,]*)(?:\.(\d\d?))?(st|nd|rd|th)?$/.exec(h);
  if (/^[a-z]$/i.test(h)) for (const x of LETTERS[h.toLowerCase()].split(" ")) out.add(x.replace(/-/g, " "));
  if (num) {
    const n = Number(num[1].replace(/,/g, "")), full = inWords(n), plain = num[1].replace(/,/g, "");
    if (num[3]) {
      out.add(ordinal(n));
      out.add(plain + num[3]);
      out.add(plain);
    } else {
      for (const x of [plain, full, full.replace(/ and /g, " "), full.replace(/^one /, "a ")]) out.add(x);
      if (n >= 1e3 && n < 2100) {
        const a = Math.floor(n / 100), b = n % 100;
        out.add(`${inWords(a)} ${b ? (b < 10 ? "oh " : "") + inWords(b) : "hundred"}`);
        out.add(`${a} ${String(b).padStart(2, "0")}`);
      }
      if (num[2]) {
        for (const x of [`${full} pounds ${inWords(Number(num[2]))}`, `${full} ${inWords(Number(num[2]))}`, `${plain} ${num[2]}`]) out.add(x);
      } else if (/^[£$€]/.test(h)) for (const x of ["pounds", "dollars", "euros"]) {
        out.add(`${plain} ${x}`);
        out.add(`${full} ${x}`);
      }
    }
    if (n < 10 && !num[3]) for (const x of { 1: ["won"], 2: ["to", "too"], 4: ["for"], 6: ["sick"], 8: ["ate"] }[n] ?? []) out.add(x);
  }
  const all = [...out].map((x) => x.trim()).filter(Boolean);
  variants.set(heading, all);
  return all;
}
function hearSquare(heard, g) {
  const cells = g.side.flatMap((_, r) => g.top.map((_2, c2) => cellId(r, c2))).filter((id) => {
    const [r, c2] = id.split(":").map(Number);
    return goesTogether(g, r, c2);
  });
  if (!isPlain(g)) {
    const versions = versionsOf(heard);
    if (!versions.length) return { maybe: [] };
    const right = sentences(g).filter((s) => bestFit(versions, s).ok).map((s) => cellId(s.r, s.c));
    if (right.length === 1) return { sure: right[0], maybe: right };
    const m = matchSpoken([...heard], cells.map((id) => {
      const [r, c2] = id.split(":").map(Number);
      return { id, parts: [g.pattern === "compare" ? twoThings(g.side[r])[0] : g.side[r].replace(/\s*\([^)]*\)/, ""), g.top[c2]] };
    }));
    return right.length ? { maybe: right } : m;
  }
  const fill = /\b(?:the|letter|number|of|on|at|point|square|and|um|er|please|it is|its|that is)\b/g, found = [];
  for (const h of heard.slice(0, 6)) {
    const said = " " + open(String(h).slice(0, 120)).replace(/(\d),(?=\d{3})/g, "$1").replace(/(\d)(?!st|nd|rd|th|\d|\s)/g, "$1 ").replace(/(st|nd|rd|th)(?=[a-z])/g, "$1").replace(/[^\p{L}\p{N}']+/gu, " ").trim() + " ";
    const exact = said.trim(), loose = (t) => t.replace(fill, " ").replace(/\s+/g, " ").trim(), a = loose(said), here = [];
    for (const id of cells) {
      const [r, c2] = id.split(":").map(Number), tops = waysToHear(g.top[c2]), sides = waysToHear(g.side[r]);
      const same2 = (x, y) => {
        const j = `${x} ${y}`, k = loose(j);
        return exact === j || a === k && !!k || a.replace(/ /g, "") === k.replace(/ /g, "");
      };
      if (tops.some((t) => sides.some((s) => same2(t, s) || same2(s, t)))) here.push(id);
    }
    if (here.length) found.push(here);
  }
  if (!found.length) {
    const m = matchSpoken([...heard], cells.map((id) => {
      const [r, c2] = id.split(":").map(Number);
      return { id, parts: [g.side[r], g.top[c2]] };
    }));
    return g.side.some((x) => x.length < 3) || g.top.some((x) => x.length < 3) ? { maybe: [] } : m;
  }
  return found[0].length === 1 ? { sure: found[0][0], maybe: [found[0][0]] } : { maybe: found[0].slice(0, 3) };
}

// src/communicative/gridgame/ships.ts
var KINDS = { ferry: "ferry", cargo: "cargo ship", yacht: "sailing boat", trawler: "fishing boat", tug: "tug", launch: "rowing boat" };
var S2 = (id, long) => ({ id, long, name: KINDS[id] });
var FLEETS = {
  5: [S2("yacht", 3), S2("tug", 2), S2("launch", 2), S2("trawler", 3)],
  6: [S2("cargo", 4), S2("yacht", 3), S2("tug", 2), S2("launch", 2), S2("trawler", 3)],
  7: [S2("cargo", 4), S2("yacht", 3), S2("trawler", 3), S2("tug", 2), S2("launch", 2)],
  8: [S2("ferry", 5), S2("cargo", 4), S2("yacht", 3), S2("trawler", 3), S2("tug", 2)]
};
var mostShips = (squares) => FLEETS[squares]?.length ?? 4;
var usualShips = (squares) => squares <= 5 ? 3 : squares === 6 ? 4 : 5;
function fleetOf(c2) {
  const size = c2.settings.gridSquares ?? 6, n = Math.max(2, Math.min(mostShips(size), Math.round(Number(c2.settings.gridShips ?? usualShips(size))) || 3));
  return FLEETS[size].slice(0, n).sort((a, b) => b.long - a.long);
}
var shipCells = (ship, long) => {
  const [r, c2] = cellAt(ship.cell);
  return Array.from({ length: long }, (_, i) => cellId(r + (ship.down ? i : 0), c2 + (ship.down ? 0 : i)));
};
var free = (w, cell) => {
  const [r, c2] = cellAt(cell);
  return r >= 0 && c2 >= 0 && r < w.side.length && c2 < w.top.length && !w.not.includes(cell);
};
function badFleet(c2, ships) {
  const w = gridWords(c2), kinds = fleetOf(c2), used = /* @__PURE__ */ new Set();
  if (ships.length !== kinds.length || kinds.some((k) => ships.filter((s) => s.id === k.id).length !== 1)) return "Put all your ships on the sea first.";
  for (const s of ships) for (const cell of shipCells(s, kinds.find((k) => k.id === s.id).long)) {
    if (!free(w, cell)) return "A ship can\u2019t lie there. Move it to free squares.";
    if (used.has(cell)) return "Two ships are on the same square. Move one of them.";
    used.add(cell);
  }
  return null;
}
function placesFor(c2, long, taken) {
  const w = gridWords(c2), out = [];
  for (const down of [false, true]) w.side.forEach((_, r) => w.top.forEach((_2, k) => {
    const p = { cell: cellId(r, k), down };
    if (shipCells({ id: "", ...p }, long).every((x) => free(w, x) && !taken.has(x))) out.push(p);
  }));
  return out;
}
function randomFleet(c2, random = Math.random) {
  const kinds = fleetOf(c2);
  for (let tries = 0; tries < 160; tries++) {
    const taken = /* @__PURE__ */ new Set(), near = /* @__PURE__ */ new Set(), out = [];
    for (const k of kinds) {
      const all = placesFor(c2, k.long, taken), clear = tries < 120 ? all.filter((p2) => shipCells({ id: "", ...p2 }, k.long).every((x) => !near.has(x))) : all;
      if (!clear.length) break;
      const p = clear[Math.floor(random() * clear.length)];
      out.push({ id: k.id, ...p });
      for (const x of shipCells({ id: "", ...p }, k.long)) {
        taken.add(x);
        const [r, q] = cellAt(x);
        for (const [dr, dq] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) near.add(cellId(r + dr, q + dq));
      }
    }
    if (out.length === kinds.length) return out;
  }
  return null;
}
var newShips = () => ({ fleet: both(() => []), ready: both(() => false), shots: both(() => ({})), sunk: both(() => []), pending: null, last: null, turns: both(() => 0) });
function shotAt(c2, s, side, cell) {
  const kinds = fleetOf(c2), ship = s.fleet[side].find((x) => shipCells(x, kinds.find((k) => k.id === x.id)?.long ?? 0).includes(cell));
  if (!ship) return { is: "miss" };
  const rest = shipCells(ship, kinds.find((k) => k.id === ship.id).long).filter((x) => x !== cell && s.shots[side][x] !== "hit");
  return { is: rest.length ? "hit" : "sunk", ship };
}
function placeFleet(c2, g, side, ships, now) {
  const s = g.ships, bad = badFleet(c2, ships);
  if (bad) throw new Error(bad);
  s.fleet = { ...s.fleet, [side]: ships.map((x) => ({ id: x.id, cell: x.cell, down: x.down === true })) };
  s.ready = { ...s.ready, [side]: true };
  if (s.ready.a && s.ready.b) {
    g.step = "fire";
    if (c2.settings.gridMinutes) g.ends = now + c2.settings.gridMinutes * 6e4;
  }
}
function nextTurn(c2, g) {
  const s = g.ships, by = g.turn;
  s.turns = { ...s.turns, [by]: s.turns[by] + 1 };
  g.spoke = { ...g.spoke, [by]: g.spoke[by] + 1 };
  g.slip = null;
  g.tries = 0;
  g.step = "fire";
  g.turn = across(by);
  const most = c2.settings.gridTurns ?? 0;
  if (most && s.turns.a >= most && s.turns.b >= most) endShips(g);
}
function endShips(g) {
  const s = g.ships, score = (id) => s.sunk[across(id)].length * 100 + Object.values(s.shots[across(id)]).filter((x) => x === "hit").length;
  win(g, score("a") === score("b") ? "none" : score("a") > score("b") ? "a" : "b");
}
function fireAt(g, cell) {
  g.ships.pending = { by: g.turn, cell };
  g.step = "answer";
  g.slip = null;
}
function landed(c2, g) {
  const s = g.ships, { by, cell } = s.pending, at = across(by), { is, ship } = shotAt(c2, s, at, cell);
  s.shots = { ...s.shots, [at]: { ...s.shots[at], [cell]: is === "miss" ? "miss" : "hit" } };
  if (is === "sunk") s.sunk = { ...s.sunk, [at]: [...s.sunk[at], ship.id] };
  s.last = { by, cell, is, n: g.n + 1, ...is === "sunk" ? { ship: ship.id } : {} };
  s.pending = null;
  if (is !== "miss") g.log = g.log.map((x, i) => i === g.log.length - 1 && x.cell === cell ? { ...x, hit: true } : x);
  if (s.sunk[at].length === s.fleet[at].length) {
    win(g, by);
    return;
  }
  if (is !== "miss" && c2.settings.gridAgain) {
    g.step = "fire";
    g.slip = null;
    g.tries = 0;
    g.spoke = { ...g.spoke, [by]: g.spoke[by] + 1 };
  } else nextTurn(c2, g);
}
function computerShot(c2, g, random) {
  const w = gridWords(c2), s = g.ships, at = across(g.turn), shots = s.shots[at], kinds = fleetOf(c2);
  const down = new Set(s.fleet[at].filter((x) => s.sunk[at].includes(x.id)).flatMap((x) => shipCells(x, kinds.find((k) => k.id === x.id).long)));
  const open2 = w.side.flatMap((_, r) => w.top.map((_2, k) => cellId(r, k))).filter((x) => free(w, x) && !shots[x]);
  const hit = (r, k) => shots[cellId(r, k)] === "hit" && !down.has(cellId(r, k)), careless = random() < 0.6;
  return chooseOne(open2, (x) => {
    if (careless) return 0;
    const [r, k] = cellAt(x);
    let score = (r + k) % 2 ? 0 : 0.4;
    for (const [dr, dk] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (hit(r + dr, k + dk)) score += hit(r + 2 * dr, k + 2 * dk) ? 4 : 2;
    return score;
  }, random);
}
function shipsForLearner(g, out, mine) {
  if (!g.ships || !out.ships || g.step === "won") return;
  for (const id of ["a", "b"]) if (id !== mine) out.ships.fleet = { ...out.ships.fleet, [id]: g.ships.fleet[id].filter((x) => g.ships.sunk[id].includes(x.id)) };
}
function startShips(g) {
  g.ships = newShips();
  g.step = "place";
  g.turn = g.round % 2 ? "b" : "a";
}

// src/communicative/gridgame/pictures.ts
var pointsOf = (line) => line.trim().split(/\s+/).filter(Boolean).map((p) => p.split(",").map(Number));
var sizeOfLine = (line) => {
  const p = pointsOf(line);
  return [Math.max(0, ...p.map((x) => x[0])) + 1, Math.max(0, ...p.map((x) => x[1])) + 1];
};
var P = (level, names2, line, more) => ({ id: names2.split("|")[0].replace(/\W+/g, "-").toLowerCase(), level, names: names2.split("|"), line, ...more ? { more: more.split(" / ") } : {} });
var LINE_PICTURES = [
  // Numbers, letters and shapes: five to eight points.
  P(1, "the number seven|seven|7|a seven", "0,4 3,4 2,2 2,1 1,0"),
  P(1, "the number four|four|4|a four", "3,0 3,4 1,2 0,1 4,1"),
  P(1, "the number two|two|2|a two", "0,3 1,4 2,4 3,3 0,0 3,0"),
  P(1, "the number three|three|3|a three", "0,4 3,4 1,2 3,2 3,1 2,0 0,0"),
  P(1, "the number five|five|5|a five", "3,4 0,4 0,2 2,2 3,1 2,0 0,0"),
  P(1, "the letter N|N|an N", "0,0 0,4 1,3 3,1 4,0 4,4"),
  P(1, "the letter W|W|a W", "0,4 1,0 2,2 3,0 4,4"),
  P(1, "the letter E|E|an E", "3,4 0,4 0,2 2,2 0,2 0,0 3,0"),
  P(1, "the letter A|A|an A", "0,0 1,2 2,4 3,2 1,2 3,2 4,0"),
  P(1, "the letter K|K|a K", "0,4 0,0 0,2 3,4 0,2 3,0"),
  P(1, "the letter S|S|an S", "3,4 1,4 0,3 3,1 2,0 0,0"),
  P(1, "a diamond|diamond", "2,0 0,3 1,4 3,4 4,3 2,0", "0,3 4,3 / 1,4 2,3 3,4"),
  P(1, "a flag|flag", "0,0 0,4 4,4 3,3 4,2 0,2"),
  P(1, "an envelope|envelope|a letter|letter|mail", "0,3 2,1 4,3 4,0 0,0 0,3 4,3"),
  // Things: nine to twelve points.
  P(2, "a house|house|home", "1,0 1,3 0,3 3,6 6,3 5,3 5,0 4,0 4,2 3,2 3,0 1,0", "1.6,2 1.6,2.7 2.4,2.7 2.4,2 1.6,2"),
  P(2, "a boat|boat|a sailing boat|sailing boat|a ship|ship|a yacht|yacht", "3,2 3,6 0,3 3,3 3,2 0,2 1,0 5,0 6,2 3,2", "3.4,2.6 3.4,5 5.4,2.6 3.4,2.6"),
  P(2, "a fish|fish", "6,1 4,3 2,4 0,2 2,0 4,1 6,3 6,1", "1.4,2.5 1.6,2.5 1.6,2.3 1.4,2.3 1.4,2.5 / 2.8,3 2.4,2 2.8,1"),
  P(2, "a star|star", "1,0 3,6 5,0 0,4 6,4 1,0"),
  P(2, "a cup|cup|a cup of tea|a mug|mug|a cup of coffee", "1,0 0,5 5,5 4,0 1,0 4,0 5,1 6,3 5,4", "1.5,5.6 1.8,6.1 1.4,6.6 1.8,7 / 3,5.6 3.3,6.1 2.9,6.6 3.3,7"),
  P(2, "a key|key", "3,2 2,1 1,1 0,2 1,3 2,3 3,2 7,2 7,1 6,1 6,2", "1.3,2 1.6,2"),
  P(2, "a heart|heart", "3,0 0,3 0,5 1,6 2,6 3,5 4,6 5,6 6,5 6,3 3,0"),
  P(2, "a kite|kite", "3,2 1,5 3,7 5,5 3,2 4,1 3,0", "1,5 5,5 / 3,7 3,2"),
  P(2, "a tree|tree|a Christmas tree", "3,0 3,1 0,1 2,3 1,3 3,6 5,3 4,3 6,1 3,1"),
  P(2, "a crown|crown|a king|a queen", "1,0 0,4 2,2 3,5 4,2 6,4 5,0 1,0", "1.4,0.9 4.6,0.9"),
  P(2, "a T-shirt|T-shirt|a shirt|shirt|a t shirt|t shirt|tee shirt", "1,0 1,3 0,3 0,5 2,6 3,5 4,6 6,5 6,3 5,3 5,0 1,0"),
  P(2, "an arrow|arrow", "0,2 4,2 4,0 7,3 4,6 4,4 0,4 0,2"),
  P(2, "a tent|tent", "0,0 3,5 4,5 7,0 4,0 3,2 2,0 0,0", "3,5 2.7,5.6 / 4,5 4.3,5.6"),
  P(2, "a hat|hat", "0,1 1,1 2,5 5,5 6,1 7,1 6,0 1,0 0,1", "1.25,2 5.75,2"),
  P(2, "a bell|bell", "1,1 2,2 2,4 3,6 4,6 5,4 5,2 6,1 4,1 3,0 3,1 1,1"),
  // Animals and bigger things: thirteen points and more.
  P(3, "a cat|cat|a kitten", "1,0 0,4 0,8 2,6 5,6 7,8 7,4 6,0 1,0", "2,4 2.4,4 / 4.6,4 5,4 / 3.2,2.9 3.8,2.9 3.5,2.4 3.2,2.9 / 3.5,2.4 2.8,1.8 / 3.5,2.4 4.2,1.8 / 0.6,2.6 2,2.6 / 5,2.6 6.4,2.6"),
  P(3, "an umbrella|umbrella", "2,1 2,0 4,0 4,4 0,4 1,6 3,8 5,8 7,6 8,4 4,4", "4,8 4,8.7"),
  P(3, "a rocket|rocket|a spaceship", "2,1 0,0 0,2 2,4 2,7 3,9 4,7 4,4 6,2 6,0 4,1 2,1", "2.6,6 3.4,6 3.4,5.2 2.6,5.2 2.6,6 / 2.6,0.6 3,-0.4 3.4,0.6"),
  P(3, "a dog|dog|a puppy", "1,0 1,3 0,5 1,4 5,4 6,6 6,7 7,6 8,6 8,5 7,4 6,0 5,0 5,2 2,2 2,0 1,0", "6.8,5.5 7,5.5"),
  P(3, "a duck|duck|a bird|bird", "3,0 1,1 0,4 2,3 5,3 5,5 6,6 7,6 8,5 9,5 8,4 7,3 7,1 5,0 3,0", "6.7,5.3 6.9,5.3 / 2.4,2.2 4.4,2.4 5.2,1.4 3.4,1.1"),
  P(3, "a teapot|teapot|a pot of tea", "3,0 2,2 2,4 0,4 0,1 2,1 2,4 3,6 5,6 6,4 8,6 9,6 6,2 5,0 3,0", "4,6 4,6.8"),
  P(3, "a whale|whale", "1,1 0,3 1,5 4,5 7,2 7,4 6,5 8,4 9,5 8,2 6,0 2,0 1,1", "1.6,3.2 1.9,3.2 / 2.5,5.6 2.5,6.4 1.9,7 / 2.5,6.4 3.1,7"),
  P(3, "a rabbit|rabbit|a bunny", "2,0 1,2 2,4 1,8 2,8 3,5 4,5 5,8 6,8 5,4 6,2 5,0 2,0", "2.6,3 2.9,3 / 4.1,3 4.4,3 / 3.3,2.2 3.7,2.2 3.5,1.9 3.3,2.2"),
  P(3, "a car|car", "0,1 0,3 2,3 3,5 6,5 7,3 9,3 9,1 8,1 7,0 6,1 3,1 2,0 1,1 0,1", "3.6,4.4 4.4,4.4 4.4,3.4 3,3.4 3.6,4.4 / 4.9,4.4 5.7,4.4 6.2,3.4 4.9,3.4 4.9,4.4"),
  P(3, "a castle|castle", "0,0 0,7 1,7 1,6 2,6 2,7 3,7 3,4 5,4 5,7 6,7 6,6 7,6 7,7 8,7 8,0 5,0 5,2 3,2 3,0 0,0", "1.2,4.8 1.8,4.8 1.8,3.8 1.2,3.8 1.2,4.8 / 6.2,4.8 6.8,4.8 6.8,3.8 6.2,3.8 6.2,4.8"),
  P(3, "an apple|apple", "4,6 3,7 1,7 0,5 1,1 3,0 5,0 7,1 8,5 7,7 5,7 4,6 5,8", "1.4,5.6 1.4,4 2,2.6")
];
function fitted(line, w, h) {
  const [a, b] = sizeOfLine(line);
  if (a > w || b > h || !pointsOf(line).length) return null;
  const by = Math.max(1, Math.min(Math.floor((w - 1) / Math.max(1, a - 1)), Math.floor((h - 1) / Math.max(1, b - 1))));
  const dx = Math.floor((w - 1 - (a - 1) * by) / 2), dy = Math.floor((h - 1 - (b - 1) * by) / 2);
  return pointsOf(line).map(([x, y]) => [x * by + dx, y * by + dy]);
}
function fittedMore(p, w, h) {
  const line = pointsOf(p.line), now = fitted(p.line, w, h);
  if (!now || !p.more) return [];
  const far = line.reduce((m, x, i) => x[0] !== line[0][0] && !m ? i : m, 0), by = (now[far][0] - now[0][0]) / (line[far][0] - line[0][0] || 1) || 1;
  return p.more.map((m) => pointsOf(m).map(([x, y]) => [now[0][0] + (x - line[0][0]) * by, now[0][1] + (y - line[0][1]) * by]));
}

// src/communicative/gridgame/secret.ts
var SECRET = { points: 4, most: 24, name: 40 };
var cellOf = ([x, y]) => cellId(y, x);
var bare = (name) => name.trim().replace(/^(?:a|an|the|my)\s+/i, "");
function secretFrom(name, names2, points, more = []) {
  return { name, names: [.../* @__PURE__ */ new Set([name, bare(name), ...names2])].filter(Boolean), cells: points.map(cellOf), more: more.map((l) => l.map((p) => p.map((v) => Math.round(v * 100) / 100).join(",")).join(" ")) };
}
function badDrawing(c2, cells, name) {
  const w = gridWords(c2);
  if (!Array.isArray(cells) || cells.length < SECRET.points) return `Draw at least ${SECRET.points} points.`;
  if (cells.length > SECRET.most) return `That\u2019s a lot to say. Use ${SECRET.most} points at most.`;
  if (cells.some((x, i) => {
    const m = /^(\d+):(\d+)$/.exec(String(x));
    return !m || +m[1] >= w.side.length || +m[2] >= w.top.length || w.not.includes(x) || cells[i - 1] === x;
  })) return "Every point has to be on the grid, and in a new place.";
  if (!name.trim()) return "Say what your picture is.";
  return null;
}
function picturesFor(c2) {
  const w = gridWords(c2), rows = w.side.length, cols = w.top.length, ok = (p) => p.cells.every((x) => !w.not.includes(x));
  const make = (p) => {
    const at2 = fitted(p.line, cols, rows), ours2 = "names" in p;
    return at2 ? [{ id: p.id, level: ours2 ? p.level : 0, ...secretFrom(ours2 ? p.names[0] : p.name, ours2 ? p.names : [], at2, ours2 ? fittedMore(p, cols, rows) : []) }] : [];
  };
  const mine = (c2.settings.gridMine ?? []).filter((p) => p.name?.trim() && p.line?.trim()).flatMap(make).filter((p) => ok(p) && p.cells.length >= SECRET.points);
  if (mine.length >= 2) return mine;
  const ours = LINE_PICTURES.flatMap(make).filter(ok), level = c2.settings.gridLevel ?? 2, at = ours.filter((p) => p.level === level);
  return [...mine, ...at.length >= 6 ? at : ours];
}
function twoPictures(c2, used, random) {
  const all = picturesFor(c2), fresh = all.filter((p) => !used.includes(p.name)), from = fresh.length >= 2 ? fresh : all;
  if (from.length < 2) return null;
  const one = from[Math.floor(random() * from.length)], rest = from.filter((p) => p.name !== one.name).map((p) => ({ p, d: Math.abs(p.cells.length - one.cells.length) + random() * 2.5 })).sort((x, y) => x.d - y.d);
  const clean3 = ({ name, names: names2, cells, more }) => ({ name, names: names2, cells, more });
  return rest.length ? [clean3(one), clean3(rest[0].p)] : null;
}
function startSecret(c2, g, random, now) {
  const used = g.secret?.used ?? [], two = twoPictures(c2, used, random);
  g.secret = { pictures: both(() => null), marks: both(() => []), sizes: both(() => 0), wrong: null, told: null, waits: both(() => false), guess: null, misses: both(() => 0), stars: both(() => 0), done: both(() => false), used };
  g.turn = g.round % 2 ? "b" : "a";
  if (c2.settings.gridDraw && !(g.sides.a.computer && g.sides.b.computer)) {
    g.step = "place";
    for (const id of ["a", "b"]) if (g.sides[id].computer && two) setPicture(c2, g, id, two[1], now);
    return;
  }
  if (!two) throw new Error("No picture fits this grid. Use more headings, or draw your own pictures.");
  const [long, short] = [...two].sort((x, y) => y.cells.length - x.cells.length);
  setPicture(c2, g, g.turn, long, now);
  setPicture(c2, g, across(g.turn), short, now);
}
function setPicture(c2, g, side, p, now) {
  const s = g.secret;
  s.pictures = { ...s.pictures, [side]: p };
  s.sizes = { ...s.sizes, [side]: p.cells.length };
  s.used = [...s.used, p.name].slice(-40);
  if (s.pictures.a && s.pictures.b) {
    g.step = "tell";
    if (c2.settings.gridMinutes) g.ends = now + c2.settings.gridMinutes * 6e4;
  }
}
var nextPoint = (s, side) => s.pictures[side]?.cells[s.marks[side].length];
function pass(c2, g) {
  const s = g.secret, by = g.turn, to = across(by);
  g.spoke = { ...g.spoke, [by]: g.spoke[by] + 1 };
  g.slip = null;
  g.tries = 0;
  s.wrong = null;
  s.told = null;
  if (c2.settings.gridWhole) return;
  if (s.waits[by]) {
    s.waits = { ...s.waits, [by]: false };
    return;
  }
  g.turn = to;
}
function known(c2, g, by, stars) {
  const s = g.secret, of = across(by);
  s.stars = { ...s.stars, [by]: Math.max(0, stars) };
  s.done = { ...s.done, [of]: true };
  s.wrong = null;
  s.told = null;
  g.slip = null;
  g.tries = 0;
  if (!c2.settings.gridWhole) {
    win(g, by);
    return;
  }
  if (s.done.a && s.done.b) win(g, s.stars.a === s.stars.b ? "none" : s.stars.a > s.stars.b ? "a" : "b");
  else g.turn = across(of);
}
function markAt(c2, g, cell) {
  const s = g.secret, by = g.turn;
  if (nextPoint(s, by) !== cell) {
    s.wrong = cell;
    g.tries++;
    return false;
  }
  s.marks = { ...s.marks, [by]: [...s.marks[by], cell] };
  if (s.marks[by].length >= s.sizes[by]) known(c2, g, across(by), 1 - Math.min(1, s.misses[across(by)]) * (c2.settings.gridWhole ? 1 : 0));
  else pass(c2, g);
  return true;
}
var starsNow = (s, by) => {
  const of = across(by), part = s.marks[of].length / Math.max(1, s.sizes[of]);
  return part < 0.5 ? 3 : part < 0.8 ? 2 : 1;
};
function isGuess(said, p) {
  return said.some((v) => {
    const t = spokenWords(v).join(" ").replace(/^(?:i think |maybe |um )?(?:it is|its|is it|is this|this is|it|is)? ?(?:the letter |the number |a |an |the )?/, "");
    return p.names.some((n) => {
      const want = spokenWords(n).join(" ").replace(/^(?:the letter |the number |a |an |the )/, "");
      return t === want || (want.length < 3 || /^\d+$/.test(want) ? waysToHear(want).includes(t) : heardOf2(t, want) >= 0.8 && spokenWords(t).length <= spokenWords(want).length + 2);
    });
  });
}
function guess(c2, g, by, said) {
  const s = g.secret, p = s.pictures[across(by)], right = isGuess(said, p);
  s.guess = { by, name: right ? p.name : String(said[0] ?? "").slice(0, 60), right, n: g.n + 1 };
  if (right) {
    known(c2, g, by, starsNow(s, by) - (c2.settings.gridWhole ? Math.min(1, s.misses[by]) : 0));
    return;
  }
  s.misses = { ...s.misses, [by]: s.misses[by] + 1 };
  if (!c2.settings.gridWhole) s.waits = { ...s.waits, [by]: true };
}
function computerGuess(c2, g, by, random) {
  const s = g.secret, of = across(by), part = s.marks[of].length / Math.max(1, s.sizes[of]), dice = random();
  if (s.waits[by] || s.done[of] || part < 0.55) return null;
  if (part >= 0.8 && dice < 0.2) return s.pictures[of].name;
  if (part < 0.8 && dice < 0.12 && !s.misses[by]) {
    const other = picturesFor(c2).filter((p) => p.name !== s.pictures[of].name);
    return other[Math.floor(random() * other.length)]?.name ?? null;
  }
  return null;
}
function endSecret(g) {
  const s = g.secret, part = (id) => s.stars[id] * 10 + s.marks[across(id)].length / Math.max(1, s.sizes[across(id)]);
  win(g, Math.abs(part("a") - part("b")) < 1e-3 ? "none" : part("a") > part("b") ? "a" : "b");
}
function secretForLearner(g, out, mine) {
  if (!g.secret || !out.secret) return;
  out.secret.used = [];
  for (const id of ["a", "b"]) if (id !== mine && g.step !== "won") out.secret.pictures = { ...out.secret.pictures, [id]: null };
}

// src/communicative/gridgame/play.ts
function startGrid(c2, s, now, random = Math.random) {
  if (!isGrid(c2.kind)) return;
  const was = s.grid ??= newGrid(), g = { ...newGrid(), round: was.round, n: was.n + 1, wins: was.wins, log: was.log, sides: gridSides(s.people), at: now, ...was.secret ? { secret: was.secret } : {} };
  s.grid = g;
  for (const id of SIDES) for (const x of was.sides[id].gone ?? []) {
    const side = sideOf2(g, x);
    if (side) carryOn2(g, side, x);
  }
  if (c2.kind === "ships") {
    startShips(g);
    for (const id of SIDES) if (g.sides[id].computer) {
      const ships = randomFleet(c2, random);
      if (!ships) throw new Error("The ships don\u2019t fit on this sea. Choose fewer ships or a larger sea.");
      placeFleet(c2, g, id, ships, now);
    }
  } else startSecret(c2, g, random, now);
  g.round++;
  follow2(s);
}
function joinGrid(c2, s, person, now, random = Math.random) {
  const g = s.grid;
  if (!isGrid(c2.kind) || !g || s.phase !== "running" || sideOf2(g, person.id)) return;
  const empty = SIDES.find((id2) => g.sides[id2].computer && g.sides[id2].gone);
  if (empty) {
    const { computer: _, ...side2 } = g.sides[empty];
    g.sides = { ...g.sides, [empty]: { ...side2, who: [...side2.who, person.id] } };
    if (g.secret && g.turn === empty) g.secret.told = null;
    g.n++;
    g.at = now;
    follow2(s);
    return;
  }
  if (SIDES.some((id2) => g.sides[id2].computer || !g.sides[id2].who.length)) {
    s.grid = { ...g, log: [], wins: both(() => 0) };
    startGrid(c2, s, now, random);
    return;
  }
  const id = g.sides.a.who.length <= g.sides.b.who.length ? "a" : "b", side = g.sides[id];
  g.sides = { ...g.sides, [id]: { ...side, who: [...side.who, person.id], name: side.who.length === 1 ? `Team ${id === "a" ? 1 : 2}` : side.name } };
  follow2(s);
}
var strings2 = (v) => (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string" && !!x.trim()).slice(0, 8).map((x) => x.slice(0, 240));
function tellPoint(c2, g, cell) {
  const first = g.tries === 0, from = g.turn, who = speakerOf(g, from), to = speakerOf(g, across(from)), want = nextPoint(g.secret, from);
  const ok = markAt(c2, g, cell);
  if (!g.sides[from].computer) note(g, { side: from, who, cell: want, ok, first });
  if (!g.sides[across(from)].computer) note(g, { side: across(from), who: to, cell: want, ok, first, heard: true });
}
function computerMove2(c2, g, random) {
  const me = moverOf(g);
  if (g.step === "answer") return landed(c2, g);
  if (g.step === "fire") {
    const cell = computerShot(c2, g, random);
    g.shown = null;
    if (!g.sides[me].gone) note(g, { side: me, who: speakerOf(g, me), cell, ok: true, first: true });
    return fireAt(g, cell);
  }
  const s = g.secret, idea = c2.settings.gridWhole ? null : computerGuess(c2, g, me, random);
  if (idea) {
    guess(c2, g, me, [idea]);
    if (g.winner) return;
  }
  s.told = { cell: nextPoint(s, me), n: g.n + 1 };
}
function gridTransition(c2, s, a, actor, now, random = Math.random) {
  if (!a.type.startsWith("grid")) return false;
  if (!isGrid(c2.kind) || !s.grid) throw new Error("Use the controls for this activity.");
  if (s.phase !== "running") throw new Error("Wait for your teacher to start.");
  const act = a, g = s.grid, w = sameWords2(c2), mover = moverOf(g), mine = sideOf2(g, actor.id), secret = c2.kind === "secretPicture";
  if (g.ends && now >= g.ends && g.step !== "won") {
    if (secret) endSecret(g);
    else endShips(g);
    g.n++;
    g.at = now;
    follow2(s);
    return true;
  }
  if (act.type === "gridBack" || mine && !["gridComputer", "gridTime"].includes(act.type)) {
    const back = comeBack2(g, actor.id);
    if (act.type === "gridBack") {
      if (back) {
        g.n++;
        g.at = now;
        follow2(s);
      }
      return true;
    }
  }
  const turn = (side) => {
    if (g.sides[side].computer) throw new Error(`Wait for ${g.sides[side].name}.`);
    if (!actor.teacher && actor.id !== speakerOf(g, side)) throw new Error(mine === side ? "It\u2019s somebody else\u2019s turn in your team." : "Wait for your turn.");
  };
  const at = (...steps) => {
    if (!steps.includes(g.step)) throw new Error("Wait for the next step.");
  };
  switch (act.type) {
    case "gridPlace":
    case "gridDraw": {
      at("place");
      const side = mine ?? (actor.teacher ? SIDES.find((id) => !(secret ? g.secret.pictures[id] : g.ships.ready[id])) : null);
      if (!side) throw new Error("Wait for your turn.");
      if (act.type === "gridPlace") {
        if (secret) throw new Error("Use the controls for this activity.");
        if (g.ships.ready[side]) throw new Error("Your ships are already on the sea.");
        placeFleet(c2, g, side, Array.isArray(act.ships) ? act.ships : [], now);
        break;
      }
      if (!secret) throw new Error("Use the controls for this activity.");
      if (g.secret.pictures[side]) throw new Error("Your picture is ready.");
      const cells = strings22(act.cells), name = String(act.name ?? "").trim().slice(0, 40), bad = badDrawing(c2, cells, name);
      if (bad) throw new Error(bad);
      setPicture(c2, g, side, { name, names: [name, name.replace(/^(?:a|an|the|my)\s+/i, "")], cells, more: [] }, now);
      break;
    }
    case "gridSay": {
      const said = strings2(act.said);
      if (!said.length) throw new Error("Say it or type it first.");
      if (secret) {
        at("tell");
        turn(g.turn);
        if (!g.sides[across(g.turn)].computer) throw new Error("Say it to them. They mark what they hear.");
        const h = hearSquare(said, w), want = nextPoint(g.secret, g.turn);
        const cell2 = h.sure ?? (h.maybe.includes(want) ? want : void 0);
        if (!cell2) {
          g.slip = { why: "again", cell: "", ...h.maybe.length ? { word: h.maybe.slice(0, 2).join(" ") } : {} };
          break;
        }
        tellPoint(c2, g, cell2);
        break;
      }
      at("fire");
      turn(g.turn);
      const cell = String(act.cell ?? ""), [r, k] = cellAt(cell);
      if (!/^\d+:\d+$/.test(cell) || r >= w.side.length || k >= w.top.length) throw new Error("Choose a square first.");
      if (w.not.includes(cell)) throw new Error("We don\u2019t say that. Choose another square.");
      if (g.ships.shots[across(g.turn)][cell]) throw new Error("You\u2019ve already fired there. Choose another square.");
      const by = g.turn, who = speakerOf(g, by), j = judge(said, w, r, k), first = !g.slip;
      g.shown = null;
      if (j.ok) {
        note(g, { side: by, who, cell, ok: true, first });
        fireAt(g, cell);
        break;
      }
      const free2 = j.why === "again" && !g.slip;
      if (!free2) {
        g.tries++;
        note(g, { side: by, who, cell, ok: false, first, said: said[0].slice(0, 120) });
      }
      g.slip = { why: j.why, cell, ...j.word ? { word: j.word } : {} };
      if (g.tries >= 2) {
        nextTurn(c2, g);
        g.shown = { by, cell, n: g.n + 1 };
      }
      break;
    }
    case "gridAnswer": {
      at("answer");
      turn(mover);
      const { cell } = g.ships.pending, { is } = shotAt(c2, g.ships, mover, cell), short = shortAnswer(w, ...cellAt(cell), true);
      if (act.is !== is && !(short && is === "sunk" && act.is === "hit")) throw new Error(is === "miss" ? "Look at your sea again. There\u2019s no ship there." : is === "sunk" && act.is === "hit" ? "Look again. That was the last part of this ship." : is === "hit" && act.is === "sunk" ? "Look again. Part of this ship is still there." : "Look at your sea again. There\u2019s a ship there.");
      landed(c2, g);
      break;
    }
    case "gridMark": {
      if (!secret) throw new Error("Use the controls for this activity.");
      at("tell");
      turn(across(g.turn));
      if (g.sides[g.turn].computer && !g.secret.told) throw new Error(`Wait for ${g.sides[g.turn].name}.`);
      const cell = String(act.cell ?? "");
      if (!/^\d+:\d+$/.test(cell)) throw new Error("Choose a point.");
      g.secret.guess = null;
      tellPoint(c2, g, cell);
      if (g.secret.told) g.secret.told = { ...g.secret.told, n: g.n + 1 };
      break;
    }
    case "gridGuess": {
      if (!secret) throw new Error("Use the controls for this activity.");
      at("tell");
      const side = mine ?? (actor.teacher ? across(g.turn) : null);
      if (!side) throw new Error("Wait for your turn.");
      if (c2.settings.gridWhole && side === g.turn) throw new Error("Tell them your picture first.");
      if (g.secret.waits[side]) throw new Error("Wait for the next point, then guess again.");
      const said = strings2(act.said);
      if (!said.length) throw new Error("Say it or type it first.");
      if (!g.secret.marks[across(side)].length) throw new Error("Wait until there\u2019s a line on the grid, then guess.");
      guess(c2, g, side, said);
      break;
    }
    case "gridComputer":
      if (!mover || !g.sides[mover].computer || act.n !== g.n) throw new Error("Wait for the next turn.");
      computerMove2(c2, g, random);
      break;
    case "gridTime":
      return true;
    case "gridHelp":
      if (g.step === "won" || act.n !== g.n || mover && g.sides[mover].computer) throw new Error("The game has moved on.");
      if (!actor.teacher && !longEnough(g, now)) throw new Error("Give them a little longer.");
      if (!actor.teacher && g.step !== "place") {
        const side = waitsFor(g, actor.id);
        if (!side) throw new Error("It\u2019s your turn.");
        carryOn2(g, side, speakerOf(g, side));
        g.slip = null;
        g.tries = 0;
        break;
      }
      if (g.step === "place") {
        for (const id of SIDES) if (!actor.teacher && id === mine) continue;
        else if (secret ? !g.secret.pictures[id] : !g.ships.ready[id]) {
          if (!actor.teacher) for (const x of g.sides[id].who) carryOn2(g, id, x);
          if (!secret) placeFleet(c2, g, id, randomFleet(c2, random), now);
          else {
            const all = picturesFor(c2).filter((p2) => p2.name !== g.secret.pictures[across(id)]?.name), p = all[Math.floor(random() * all.length)];
            if (!p) throw new Error("No picture fits this grid.");
            setPicture(c2, g, id, { name: p.name, names: p.names, cells: p.cells, more: p.more }, now);
          }
        }
      } else if (g.step === "answer") landed(c2, g);
      else if (g.step === "fire") {
        g.shown = null;
        nextTurn(c2, g);
      } else {
        const cell = nextPoint(g.secret, g.turn);
        markAt(c2, g, cell);
      }
      break;
    case "gridNext":
      if (!actor.teacher && (g.step !== "won" || !mine)) throw new Error("Finish this game first.");
      startGrid(c2, s, now, random);
      return true;
    default:
      return false;
  }
  g.n++;
  g.at = now;
  follow2(s);
  return true;
}
var strings22 = (v) => Array.isArray(v) ? v.map(String).slice(0, 60) : [];
function gridForLearner(s, out, learnerId) {
  const g = s.grid, o = out.grid;
  if (!g || !o) return;
  const mine = sideOf2(g, learnerId);
  o.log = g.log.filter((x) => x.who === learnerId && (g.step === "won" || !x.heard || x.ok));
  if (g.slip && mine !== g.turn) o.slip = null;
  if (s.phase === "revealed") return;
  shipsForLearner(g, o, mine);
  secretForLearner(g, o, mine);
}

// src/communicative/counters.ts
var COUNTER_SPACES = { min: 4, max: 36 };
var COUNTER_LINKS = [
  { v: "touching", label: "Spaces side by side", rule: "Move along a line to a space next to yours, across or up and down." },
  { v: "diagonal", label: "Side by side and corner to corner", rule: "Move along a line to any space next to yours, corners too." },
  { v: "own", label: "Only the lines you draw", rule: "Move along one of the lines to a linked space." }
];
var COUNTER_OCCUPIED = [
  { v: "block", label: "Nobody can move there", rule: "You can\u2019t move to a space with a counter on it." },
  { v: "share", label: "Counters share the space", rule: "Counters can share a space." },
  { v: "bump", label: "The counter there goes back to Start", rule: "Move onto another player\u2019s counter and it goes back to Start." }
];
var COUNTER_WIN = [
  { v: "finish", label: "First counter to reach Finish" },
  { v: "all", label: "First to get all their counters to Finish" },
  { v: "points", label: "First to a number of accepted moves" }
];
var COUNTER_ACCEPT = [
  { v: "most", label: "Most of the group", rule: "The move counts when most of the group accept it." },
  { v: "all", label: "Everyone in the group", rule: "The move counts when everyone in the group accepts it." },
  { v: "teacher", label: "The teacher", rule: "The move counts when your teacher accepts it." }
];
var pick = (v, list2, fallback) => list2.some((x) => x.v === v) ? v : fallback;
var counterLinks = (c2) => pick(c2.settings.counterLinks, COUNTER_LINKS, "touching");
var counterOccupied = (c2) => pick(c2.settings.counterOccupied, COUNTER_OCCUPIED, "block");
var counterWin = (c2) => pick(c2.settings.counterWin, COUNTER_WIN, "finish");
var counterAccept = (c2) => pick(c2.settings.counterAccept, COUNTER_ACCEPT, "most");
var acceptedBy = (c2, s) => s.people.some((p) => p.teacher) ? "all" : counterAccept(c2);
var counterCount = (c2) => {
  const n = Number(c2.settings.counterCount ?? 1);
  return n === 2 || n === 3 ? n : 1;
};
var counterTarget = (c2) => {
  const n = Number(c2.settings.counterPoints ?? 5);
  return Number.isInteger(n) && n >= 2 && n <= 50 ? n : 5;
};
var counterCols = (c2) => {
  const n = Number(c2.settings.counterCols);
  return Number.isInteger(n) && n >= 2 && n <= 6 ? n : Math.min(6, Math.max(2, Math.ceil(Math.sqrt(c2.items.length))));
};
var counterSpot = (c2, n) => ({ row: Math.floor(n / counterCols(c2)), col: n % counterCols(c2) });
var lineKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;
function counterLines(c2) {
  const ids = c2.items.map((i) => i.id), mode = counterLinks(c2);
  if (mode === "own") {
    const known2 = new Set(ids), out2 = /* @__PURE__ */ new Map();
    for (const line of c2.settings.counterLines ?? []) {
      const [a, b] = String(line).split("|");
      if (a && b && a !== b && known2.has(a) && known2.has(b)) out2.set(lineKey(a, b), [a, b]);
    }
    return [...out2.values()];
  }
  const out = [];
  ids.forEach((a, n) => ids.forEach((b, k) => {
    if (k <= n) return;
    const p = counterSpot(c2, n), q = counterSpot(c2, k), dr = Math.abs(p.row - q.row), dc = Math.abs(p.col - q.col);
    if (mode === "diagonal" ? Math.max(dr, dc) === 1 : dr + dc === 1) out.push([a, b]);
  }));
  return out;
}
function linkedTo(c2, id) {
  return counterLines(c2).flatMap(([a, b]) => a === id ? [b] : b === id ? [a] : []);
}
var startSpaces = (c2) => {
  const s = c2.items.filter((i) => i.special === "start").map((i) => i.id);
  return s.length ? s : c2.items.slice(0, 1).map((i) => i.id);
};
var finishSpaces = (c2) => c2.items.filter((i) => i.special === "finish").map((i) => i.id);
function validateCounters(c2) {
  const out = [];
  if (c2.items.length < COUNTER_SPACES.min || c2.items.length > COUNTER_SPACES.max) out.push({ field: "items", message: `Use ${COUNTER_SPACES.min} to ${COUNTER_SPACES.max} spaces. You have ${c2.items.length}.` });
  if (!c2.items.some((i) => i.special === "start")) out.push({ field: "items", message: "Make one space Start." });
  if (counterWin(c2) !== "points" && !finishSpaces(c2).length) out.push({ field: "items", message: "Make one space Finish, or win by accepted moves." });
  c2.items.forEach((item, n) => {
    if (!item.special && !item.title.trim() && !item.picture?.src) out.push({ field: `items.${n}.title`, message: `Write the language for space ${n + 1}, or add a picture.` });
  });
  if (c2.settings.counterPoints !== void 0 && counterTarget(c2) !== c2.settings.counterPoints) out.push({ field: "counterPoints", message: "Choose 2 to 50 accepted moves to win." });
  if (counterWin(c2) !== "points" && finishSpaces(c2).length && c2.items.some((i) => i.special === "start")) {
    const seen2 = new Set(startSpaces(c2)), todo = [...seen2];
    while (todo.length) for (const next2 of linkedTo(c2, todo.pop())) if (!seen2.has(next2)) {
      seen2.add(next2);
      todo.push(next2);
    }
    if (!finishSpaces(c2).some((id) => seen2.has(id))) out.push({ field: "counterLines", message: "Join the spaces with lines so a counter can get from Start to Finish." });
  } else if (counterLines(c2).length === 0 && c2.items.length) out.push({ field: "counterLines", message: "Draw at least one line between two spaces." });
  return out;
}
var countersOf = (c2, playerId) => Array.from({ length: counterCount(c2) }, (_, n) => `${playerId}:${n + 1}`);
var ownerOf = (counter) => counter.slice(0, counter.lastIndexOf(":"));
var startFor = (c2, s, playerId) => {
  const starts = startSpaces(c2), n = Math.max(0, s.people.findIndex((p) => p.id === playerId));
  return starts[n % starts.length] ?? "";
};
function counterPlaces(c2, s) {
  const out = {};
  for (const p of s.people) for (const id of countersOf(c2, p.id)) out[id] = s.counters?.[id] ?? startFor(c2, s, p.id);
  return out;
}
function startCounters(c2, people) {
  return { counters: counterPlaces(c2, { people, counters: {} }), counterMove: null, counterLast: null, counterWinner: null };
}
function counterTargets(c2, s, counter) {
  const places2 = counterPlaces(c2, s), at = places2[counter], owner = ownerOf(counter);
  if (!at || counterWin(c2) === "all" && finishSpaces(c2).includes(at)) return [];
  const rule = counterOccupied(c2);
  return linkedTo(c2, at).filter((to) => {
    const there = Object.entries(places2).filter(([id, where]) => where === to && id !== counter).map(([id]) => id);
    if (!there.length || rule === "share") return true;
    if (rule === "block") return false;
    return there.every((id) => ownerOf(id) !== owner);
  });
}
function proposeCounter(c2, s, mover, counter, to, seq) {
  if (typeof counter !== "string" || typeof to !== "string" || ownerOf(counter) !== mover || !countersOf(c2, mover).includes(counter)) throw new Error("Choose one of your counters.");
  if (s.counterMove && Object.keys(s.counterMove.votes).length) throw new Error("Wait for the group to answer.");
  if (!counterTargets(c2, s, counter).includes(to)) throw new Error("This counter can\u2019t move there. Choose another space.");
  s.counterMove = { id: seq, by: mover, counter, from: counterPlaces(c2, s)[counter], to, votes: {} };
}
var counterVoters = (s, mover) => s.people.filter((p) => p.id !== mover && !s.gone?.includes(p.id)).map((p) => p.id);
function voteCounter(c2, s, voter, teacher, moveId, accept) {
  const move = s.counterMove;
  if (!move || move.id !== moveId) throw new Error("That move has changed. Look at the board again.");
  if (typeof accept !== "boolean") throw new Error("Accept the move, or choose Not yet.");
  let decided = null;
  if (teacher) decided = accept;
  else {
    if (voter === move.by) throw new Error("Your group decides about your move.");
    move.votes = { ...move.votes, [voter]: accept };
    decided = decideCounter(c2, s, move);
  }
  if (decided === null) return null;
  settleCounter(c2, s, decided);
  return decided;
}
function decideCounter(c2, s, move) {
  const voters = counterVoters(s, move.by), rule = acceptedBy(c2, s);
  if (rule === "teacher") return null;
  if (!voters.length) return s.gone?.length ? true : null;
  const yes = voters.filter((id) => move.votes[id] === true).length, no = voters.filter((id) => move.votes[id] === false).length;
  if (rule === "all") return no > 0 ? false : yes === voters.length ? true : null;
  return yes * 2 > voters.length ? true : (voters.length - no) * 2 <= voters.length ? false : null;
}
function settleCounter(c2, s, ok) {
  const move = s.counterMove;
  s.counterMove = null;
  if (!ok) {
    s.counterLast = { by: move.by, counter: move.counter, to: move.to, ok: false };
    return;
  }
  const places2 = counterPlaces(c2, s), bumped = [];
  if (counterOccupied(c2) === "bump") {
    for (const [id, where] of Object.entries(places2)) if (where === move.to && ownerOf(id) !== move.by) {
      places2[id] = startFor(c2, s, ownerOf(id));
      bumped.push(id);
    }
  }
  places2[move.counter] = move.to;
  s.counters = places2;
  const owner = s.people.find((p) => p.id === move.by), scoreId = owner?.teamId ?? move.by;
  s.scores = { ...s.scores, [scoreId]: (s.scores[scoreId] ?? 0) + 1 };
  s.counterLast = { by: move.by, counter: move.counter, to: move.to, ok: true, ...bumped.length ? { bumped } : {} };
  const finish = finishSpaces(c2), win2 = counterWin(c2);
  const won2 = win2 === "points" ? s.scores[scoreId] >= counterTarget(c2) : win2 === "all" ? countersOf(c2, move.by).every((id) => finish.includes(places2[id])) : finish.includes(move.to);
  if (won2) {
    s.counterWinner = move.by;
    s.phase = "ended";
  }
}
function cancelCounter(s, who, teacher) {
  if (!s.counterMove) throw new Error("There\u2019s no move to cancel.");
  if (!teacher && s.counterMove.by !== who) throw new Error("Only the player who chose the move can cancel it.");
  s.counterMove = null;
}

// src/communicative/state.ts
function initialActivity(c2, people, random = Math.random) {
  const deckMap = {};
  if (c2.kind === "memory") for (const item of c2.items) for (const side of ["a", "b"]) {
    let id = "";
    for (let tries = 0; tries < 32; tries++) {
      id = Math.floor(random() * 4294967295).toString(36) + Math.floor(random() * 4294967295).toString(36);
      if (!deckMap[id]) break;
    }
    if (deckMap[id]) throw new Error("Shuffle the cards again.");
    deckMap[id] = { itemId: item.id, side };
  }
  return {
    paths: {},
    logicMarks: {},
    usedClues: {},
    completed: [],
    responseChecks: {},
    deckSides: Object.fromEntries(Object.entries(deckMap).map(([id, face]) => [id, face.side])),
    actorRevisions: {},
    seq: 0,
    phase: "ready",
    people: c2.settings.turnOrder === "random" ? shuffled(people, random) : [...people],
    turn: 0,
    positions: Object.fromEntries(people.map((p) => [p.id, 0])),
    skip: {},
    scores: {},
    die: null,
    coin: null,
    order: ["strips", "dominoes", "ranking", "speaking"].includes(c2.kind) ? shuffled(c2.items.map((i) => i.id), random) : c2.items.map((i) => i.id),
    agreed: [],
    submitted: false,
    checked: false,
    correct: null,
    cards: c2.kind === "bingo" ? bingoCards(c2, people, random) : {},
    marked: {},
    called: [],
    currentCall: null,
    claims: {},
    faceUp: [],
    won: {},
    ...c2.kind === "memory" ? { taken: {} } : {},
    deckMap,
    deck: c2.kind === "memory" ? shuffled(Object.keys(deckMap), random) : [],
    assignments: {},
    cardIndex: 0,
    round: 0,
    answers: {},
    details: {},
    opinions: {},
    found: {},
    startedAt: null,
    endsAt: null,
    ...c2.kind === "tiles" ? dealTiles(c2, random) : {},
    ...c2.kind === "snap" ? dealSnap(c2, random) : {},
    ...c2.kind === "counters" ? startCounters(c2, people) : {},
    ...c2.kind === "goFish" ? { fish: newFish() } : {},
    ...isGrid(c2.kind) ? { grid: newGrid() } : {}
  };
}
function joinDominoes(c2, s, id, random = Math.random) {
  if (c2.kind !== "dominoes" || !s.hands || !s.line || s.hands[id]) return;
  if (c2.settings.dominoPlay === "solo") {
    const ids = c2.items.map((i) => i.id), first = Object.values(s.lines ?? {})[0]?.[0] ?? ids[0];
    s.lines = { ...s.lines, [id]: [first] };
    s.hands = { ...s.hands, [id]: shuffled(ids.filter((x) => x !== first), random) };
    return;
  }
  const hands = { ...s.hands, [id]: [] };
  for (; ; ) {
    const most = Object.keys(hands).reduce((a, b) => hands[b].length > hands[a].length ? b : a);
    if (hands[most].length - hands[id].length < 2) break;
    hands[id] = [...hands[id], hands[most][hands[most].length - 1]];
    hands[most] = hands[most].slice(0, -1);
  }
  s.hands = hands;
}
var currentPerson = (s) => s.people[s.turn % Math.max(1, s.people.length)];
var learnerCallVisibility = (c2) => c2.settings.learnerCalls ?? (c2.settings.showCalls ? "current" : "none");
var sameIds = (a, b) => a.length === b.length && new Set(a).size === a.length && a.every((id) => b.includes(id));
var deckFace = (c2, s, id) => {
  const at = s.deckMap?.[id] ?? { itemId: id.slice(0, -2), side: id.endsWith(":b") ? "b" : "a" };
  return cardFace(c2.items.find((i) => i.id === at.itemId), at.side);
};
function putTile(c2, s, who, tileId, end) {
  const play = c2.settings.dominoPlay;
  if (!s.hands || !s.line) return;
  const hand = s.hands[who] ?? [];
  if (!hand.includes(tileId)) throw new Error("You don\u2019t have that tile.");
  const line = play === "solo" ? s.lines?.[who] ?? [] : s.line;
  const fits2 = !line.length || (end === "end" ? tilesJoin(c2.items, line[line.length - 1], tileId) : tilesJoin(c2.items, tileId, line[0]));
  if (!fits2) throw new Error("That tile doesn\u2019t fit there. Try the other end, or another tile.");
  s.hands = { ...s.hands, [who]: hand.filter((id) => id !== tileId) };
  const placed = end === "end" ? [...line, tileId] : [tileId, ...line], rest = play === "solo" ? s.hands[who] : Object.values(s.hands).flat();
  const opened = openLine(c2.items, placed, rest), next2 = opened ?? placed, over = !rest.length || !opened;
  if (play === "solo") s.lines = { ...s.lines, [who]: next2 };
  else s.line = next2;
  if ((!s.hands[who].length || play === "solo" && over) && !s.finished?.includes(who)) {
    s.finished = [...s.finished ?? [], who];
    s.scores = { ...s.scores, [who]: (s.scores[who] ?? 0) + Math.max(1, s.people.length - (s.finished.length - 1)) };
  }
  if (play === "solo") {
    if (s.people.every((p) => !s.hands[p.id] || s.finished?.includes(p.id))) {
      s.checked = true;
      s.correct = true;
      s.phase = "revealed";
    }
  } else if (over) {
    s.checked = true;
    s.correct = true;
    s.phase = "revealed";
  } else if (play !== "team" && s.people.length) {
    for (let k = 0; k < s.people.length; k++) {
      s.turn = (s.turn + 1) % s.people.length;
      if ((s.hands[currentPerson(s).id] ?? []).length) break;
    }
  }
}
function playForGone(c2, s) {
  if (c2.kind !== "dominoes" || !s.hands || !s.gone?.length) return;
  const team = c2.settings.dominoPlay === "team", here = s.people.filter((p) => !s.gone.includes(p.id));
  for (let n = 0, passed = 0; n < c2.items.length * 2 + s.people.length && s.phase === "running" && passed < s.people.length; n++) {
    if (team && here.some((p) => fittingTile(c2, s, p.id))) return;
    const id = team ? s.gone.find((x) => fittingTile(c2, s, x)) : currentPerson(s)?.id;
    if (!id || !s.gone.includes(id)) return;
    const tile = fittingTile(c2, s, id);
    if (tile) {
      putTile(c2, s, id, tile.tileId, tile.end);
      passed = 0;
    } else {
      s.turn = (s.turn + 1) % s.people.length;
      passed++;
    }
  }
}
function transition(c2, state, a, actor, now, random = Math.random) {
  const member = state.people.some((p) => p.id === actor.id);
  if (!actor.teacher && !member) throw new Error("Join this activity before playing.");
  const teacherOnly = () => {
    if (!actor.teacher) throw new Error("Your teacher controls this step.");
  };
  const ownTurn = () => {
    if (!actor.teacher && currentPerson(state)?.id !== actor.id) throw new Error("Wait for your turn.");
  };
  const running2 = () => {
    if (state.phase !== "running") throw new Error("Wait for your teacher to start.");
  };
  const itemExists = (id) => c2.items.some((i) => i.id === id);
  let s = structuredClone(state);
  const advance = () => {
    if (!s.people.length) return;
    for (let n = 0; n < s.people.length * 2; n++) {
      s.turn = (s.turn + 1) % s.people.length;
      const id = currentPerson(s).id;
      if (s.gone?.includes(id)) continue;
      if (!s.skip[id]) break;
      delete s.skip[id];
    }
  };
  const back = !!s.gone?.includes(actor.id);
  if (back) s.gone = s.gone.filter((id) => id !== actor.id);
  switch (a.type) {
    case "back":
      break;
    case "carryOn": {
      running2();
      const who = waitsOn(c2, s);
      if (!who.length || !actor.teacher && who.includes(actor.id)) throw new Error("The game has moved on.");
      if (!actor.teacher && now - (s.waitFrom ?? 0) < CARRY_WAIT) throw new Error("Give them a little longer.");
      s.gone = [.../* @__PURE__ */ new Set([...s.gone ?? [], ...who])];
      if (c2.kind === "passWrite") passIfAll(c2, s);
      else if (s.counterMove) {
        const ok = decideCounter(c2, s, s.counterMove);
        if (ok !== null) {
          settleCounter(c2, s, ok);
          if (s.phase === "running") advance();
        }
      } else if (c2.kind === "dominoes") playForGone(c2, s);
      else if (who.includes(currentPerson(s)?.id ?? "")) {
        if (c2.kind === "memory") s.faceUp = [];
        s.die = null;
        advance();
      }
      break;
    }
    case "start":
      teacherOnly();
      if (validateActivity(c2).length) throw new Error(validateActivity(c2)[0].message);
      if (state.phase !== "ready") throw new Error("Reset the activity before starting again.");
      if (!s.people.length) throw new Error("Add learners before starting.");
      s.phase = "running";
      s.startedAt = now;
      if (["speaking", "taboo"].includes(c2.kind)) s.endsAt = now + (c2.settings.seconds ?? 60) * 1e3;
      const play = c2.settings.dominoPlay;
      if (c2.kind === "dominoes" && (play === "hands" || play === "team" || play === "solo")) {
        const ids = c2.items.map((i) => i.id), first = ids[Math.floor(random() * ids.length)];
        const rest = shuffled(ids.filter((id) => id !== first), random);
        s.line = [first];
        s.finished = [];
        if (play === "solo") {
          s.lines = Object.fromEntries(s.people.map((p) => [p.id, [first]]));
          s.hands = Object.fromEntries(s.people.map((p) => [p.id, shuffled(rest, random)]));
        } else {
          s.hands = Object.fromEntries(s.people.map((p) => [p.id, []]));
          rest.forEach((id, n) => s.hands[s.people[n % s.people.length].id].push(id));
        }
      }
      if (c2.kind === "guessChart") {
        s.cards = Object.fromEntries(s.people.map((p) => [p.id, shuffled(c2.items.map((i) => i.id), random)]));
        s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, s.people.length > 1 ? [s.people[(n + 1) % s.people.length].id] : []]));
        s.round = 0;
      }
      if (c2.kind === "cue" && !Object.keys(s.assignments).length) {
        const items = shuffled(c2.items, random);
        s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, [items[n % items.length].id]]));
      }
      if (c2.kind === "spot") s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, [String(n % 2)]]));
      pairStart(c2, s, random);
      if (c2.kind === "passWrite") startPassWrite(c2, s);
      if (c2.kind === "goFish") startFish(c2, s, now, random);
      if (isGrid(c2.kind)) startGrid(c2, s, now, random);
      break;
    case "reset":
      teacherOnly();
      s = initialActivity(c2, s.people, random);
      break;
    case "reveal":
      teacherOnly();
      s.phase = "revealed";
      if (["strips", "dominoes"].includes(c2.kind)) {
        s.order = c2.items.map((i) => i.id);
        s.correct = true;
        s.checked = true;
      }
      if (c2.kind === "memory") s.faceUp = [...s.deck];
      if (c2.kind === "tiles") solveTiles(c2, s);
      break;
    case "end":
      teacherOnly();
      s.phase = "ended";
      s.endsAt = null;
      break;
    case "assign": {
      teacherOnly();
      if (c2.kind !== "cue") throw new Error("This activity doesn\u2019t use cue cards.");
      for (const [id, cards] of Object.entries(a.assignments)) {
        if (!s.people.some((p) => p.id === id) || !cards.every(itemExists)) throw new Error("Choose a learner and an available card.");
      }
      s.assignments = structuredClone(a.assignments);
      break;
    }
    case "roll": {
      running2();
      if (c2.kind !== "board") throw new Error("Use the controls for this activity.");
      if (s.die !== null) {
        const again = c2.items[s.positions[currentPerson(s).id]]?.special === "again";
        s.die = null;
        if (!again) advance();
      }
      if (!actor.teacher && currentPerson(s)?.id !== actor.id) throw new Error("Wait for your turn.");
      let steps;
      if (boardMoverOf(c2.settings.mover) === "coin") {
        if (a.coin !== "heads" && a.coin !== "tails") throw new Error("Flip the coin.");
        steps = a.coin === "heads" ? 1 : 2;
        if (a.die !== steps) throw new Error("Flip the coin again.");
        s.coin = a.coin;
      } else {
        if (!Number.isInteger(a.die) || a.die < 1 || a.die > 6) throw new Error("Roll a six-sided die.");
        steps = a.die;
        s.coin = null;
      }
      const who = currentPerson(s).id;
      const pos = Math.min(c2.items.length - 1, (s.positions[who] ?? 0) + steps);
      const item = c2.items[pos];
      s.positions[who] = pos;
      s.die = steps;
      s.lastRollSeq = state.seq + 1;
      if (boardStyleOf(c2.settings.boardStyle) === "ladders") {
        const jump = boardJumps(c2.items.length)[pos];
        if (jump !== void 0) s.positions[who] = jump;
      }
      if (item.special === "back") s.positions[who] = Math.max(0, pos - Math.max(1, item.move ?? 2));
      if (item.special === "miss") s.skip[who] = true;
      if (pos === c2.items.length - 1 || item.special === "finish") {
        s.phase = "ended";
        s.scores[currentPerson(s)?.teamId ?? who] = 1;
      }
      break;
    }
    case "nextTurn":
      running2();
      ownTurn();
      if (c2.kind === "board") {
        if (s.die === null) throw new Error(boardMoverOf(c2.settings.mover) === "coin" ? "Flip the coin first." : "Roll the die first.");
        const again = c2.items[s.positions[currentPerson(s).id]]?.special === "again";
        s.die = null;
        if (!again) advance();
      } else throw new Error("Use the controls for this activity.");
      break;
    case "call":
      teacherOnly();
      running2();
      if (c2.kind !== "bingo" || !itemExists(a.itemId) || s.called.includes(a.itemId)) throw new Error("Choose an item that has not been called.");
      s.called.push(a.itemId);
      s.currentCall = a.itemId;
      break;
    case "mark": {
      running2();
      if (c2.kind !== "bingo" || !s.cards[actor.id]?.includes(a.itemId) || a.itemId === "__free__") throw new Error("Choose a square on your card.");
      const marks = s.marked[actor.id] ?? [];
      s.marked[actor.id] = marks.includes(a.itemId) ? marks.filter((id) => id !== a.itemId) : [...marks, a.itemId];
      delete s.claims[actor.id];
      break;
    }
    case "claim":
      running2();
      if (c2.kind !== "bingo" || !s.cards[actor.id]) throw new Error("Choose your Bingo card first.");
      s.claims[actor.id] = bingoClaim(s.cards[actor.id], s.marked[actor.id] ?? [], calledCards(c2, s.called), c2.settings.gridSize ?? 4, c2.settings.winRule);
      break;
    case "flip": {
      running2();
      ownTurn();
      if (c2.kind !== "memory" || !s.deck.includes(a.cardId) || cardWonBy(s, a.cardId) || s.faceUp.includes(a.cardId) || s.faceUp.length === 2) throw new Error("Choose a face-down card.");
      if (c2.settings.memoryLayout === "two" && s.faceUp.length && s.deckMap?.[s.faceUp[0]]?.side === s.deckMap?.[a.cardId]?.side) throw new Error("Choose a card from the other group.");
      s.faceUp.push(a.cardId);
      const [x, y] = s.faceUp.map((id) => deckFace(c2, s, id));
      if (s.faceUp.length === 2 && facesPair(c2.items, x, y)) {
        const who = currentPerson(s), taken = s.taken ?? Object.fromEntries(s.deck.flatMap((id) => {
          const by = cardWonBy(s, id);
          return by ? [[id, by]] : [];
        }));
        s.taken = { ...taken, [s.faceUp[0]]: who.id, [s.faceUp[1]]: who.id };
        const pair2 = c2.items.find((i) => !s.won[i.id] && facesPair([i], x, y));
        if (pair2) s.won[pair2.id] = who.id;
        const scoreId = who.teamId ?? who.id;
        s.scores[scoreId] = (s.scores[scoreId] ?? 0) + 1;
        s.faceUp = [];
        const left = s.deck.filter((id) => !s.taken[id]);
        if (!left.some((id, n) => left.slice(n + 1).some((other) => facesPair(c2.items, deckFace(c2, s, id), deckFace(c2, s, other)) && (c2.settings.memoryLayout !== "two" || s.deckMap?.[id]?.side !== s.deckMap?.[other]?.side)))) s.phase = "ended";
      }
      break;
    }
    case "settle":
      running2();
      ownTurn();
      if (c2.kind !== "memory" || s.faceUp.length !== 2) throw new Error("Turn over two cards first.");
      s.faceUp = [];
      advance();
      break;
    case "place": {
      running2();
      const play2 = c2.settings.dominoPlay;
      if (play2 !== "team" && play2 !== "solo") ownTurn();
      if (c2.kind !== "dominoes" || !s.hands || !s.line) throw new Error("There are no tiles in this activity.");
      const who = actor.teacher && play2 !== "solo" && play2 !== "team" ? currentPerson(s)?.id ?? "" : actor.teacher ? a.who ?? "" : actor.id;
      putTile(c2, s, who, a.tileId, a.end);
      playForGone(c2, s);
      break;
    }
    case "pass":
      running2();
      ownTurn();
      if (c2.kind !== "dominoes" || !s.hands) throw new Error("There\u2019s nothing to pass.");
      s.turn = (s.turn + 1) % Math.max(1, s.people.length);
      playForGone(c2, s);
      break;
    case "order":
      running2();
      if (!["ranking", "strips", "dominoes"].includes(c2.kind) || !sameIds(a.ids, c2.items.map((i) => i.id))) throw new Error("Keep every item in the list once.");
      s.order = [...a.ids];
      s.agreed = [];
      s.submitted = false;
      s.checked = false;
      s.correct = null;
      break;
    case "agree":
      running2();
      if (!["ranking", "strips"].includes(c2.kind) || !member) throw new Error("Only this group can agree on the order.");
      if (!s.agreed.includes(actor.id)) s.agreed.push(actor.id);
      s.submitted = s.people.every((p) => s.agreed.includes(p.id));
      break;
    case "check":
      running2();
      if (c2.kind === "tiles") {
        checkTiles(c2, s);
        break;
      }
      if (!["strips", "dominoes"].includes(c2.kind)) throw new Error("There\u2019s no order to check in this activity.");
      s.checked = true;
      s.correct = c2.kind === "dominoes" ? checkDominoes(c2.items, s.order) : sameOrder(c2.items, s.order);
      break;
    case "answer": {
      running2();
      const item = c2.items.find((i) => i.id === a.itemId);
      if (!item || !["findSomeone", "survey", "guessChart", "formFill"].includes(c2.kind)) throw new Error("Choose an available question.");
      if (c2.kind === "formFill") {
        if (!member || typeof a.value !== "string" || a.value.length > 5e3) throw new Error("Write an answer of up to 5,000 characters.");
        if (item.fieldKind === "choice" && a.value && !item.options?.includes(a.value)) throw new Error("Choose an available option.");
        if (item.fieldKind === "rating" && a.value && !["1", "2", "3", "4", "5"].includes(a.value)) throw new Error("Choose a rating from 1 to 5.");
        if (item.fieldKind === "date" && a.value && (!/^\d{4}-\d{2}-\d{2}$/.test(a.value) || !Number.isFinite(Date.parse(a.value)) || new Date(a.value).toISOString().slice(0, 10) !== a.value)) throw new Error("Choose a valid date.");
        if (item.fieldKind === "tick") {
          let values;
          try {
            values = JSON.parse(a.value || "[]");
          } catch {
            throw new Error("Choose available tick boxes.");
          }
          if (!Array.isArray(values) || values.some((v) => typeof v !== "string" || !item.options?.includes(v)) || new Set(values).size !== values.length) throw new Error("Choose available tick boxes.");
        }
        s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: a.value };
        s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
        if (s.responseChecks) delete s.responseChecks[actor.id];
        break;
      }
      if (c2.kind === "guessChart") {
        if (s.round !== 0) throw new Error("The charts have been swapped. Guess your partner\u2019s answers now.");
        s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: String(a.value ?? "").slice(0, 80) };
        break;
      }
      if (c2.kind === "survey" && !item.options?.includes(a.value)) throw new Error("Choose one of the available answers.");
      if (c2.kind === "findSomeone") {
        if (!s.people.some((p) => p.id === a.value) || a.value === actor.id) throw new Error("Choose a classmate.");
        if (c2.settings.nameOnce && s.people.length > 2 && Object.entries(s.answers[actor.id] ?? {}).some(([id, value]) => id !== a.itemId && value === a.value)) throw new Error("Choose a name you have not used yet.");
      }
      s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: a.value };
      if (a.detail !== void 0) s.details[actor.id] = { ...s.details[actor.id], [a.itemId]: a.detail.slice(0, 1e3) };
      break;
    }
    case "summary":
      running2();
      if (c2.kind !== "survey" || !member || typeof a.text !== "string") throw new Error("Write a summary of your survey.");
      s.summaries = { ...s.summaries, [actor.id]: a.text.slice(0, 2500) };
      break;
    case "opinion":
      running2();
      if (c2.kind !== "opinion" || !Number.isFinite(a.value) || a.value < 0 || a.value > 100) throw new Error("Choose a place on the line.");
      if (!actor.teacher && c2.settings.pinMove === false && s.opinions[actor.id]) throw new Error("Your pin is already saved.");
      s.opinions[actor.id] = { value: a.value, reason: (a.reason ?? "").slice(0, 1e3) };
      break;
    case "found": {
      running2();
      if (c2.kind !== "spot" || !member || !Number.isFinite(a.x) || !Number.isFinite(a.y) || a.x < 0 || a.x > 100 || a.y < 0 || a.y > 100) throw new Error("Choose a point inside your picture.");
      const points = { ...s.foundPoints?.[actor.id] }, own = s.found[actor.id] ?? [];
      const existing = Object.entries(points).find(([, point]) => Math.hypot(point.x - a.x, point.y - a.y) <= 3);
      if (existing) {
        delete points[existing[0]];
        s.found[actor.id] = own.filter((id) => id !== existing[0]);
      } else {
        const hit = c2.settings.differences?.find((d) => Math.hypot(d.x - a.x, d.y - a.y) <= d.radius);
        const id = hit?.id ?? `mark-${state.seq + 1}`;
        if (points[id]) {
          delete points[id];
          s.found[actor.id] = own.filter((v) => v !== id);
        } else {
          points[id] = { x: a.x, y: a.y };
          if (hit && !own.includes(id)) s.found[actor.id] = [...own, id];
        }
      }
      s.foundPoints = { ...s.foundPoints, [actor.id]: points };
      break;
    }
    case "mazeRestart":
      running2();
      if (c2.kind !== "languageMaze" || !member) throw new Error("Open your language maze first.");
      s.paths = { ...s.paths, [actor.id]: [] };
      if (s.responseChecks) delete s.responseChecks[actor.id];
      s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
      break;
    case "mazeStep": {
      running2();
      if (c2.kind !== "languageMaze" || !member || !itemExists(a.itemId)) throw new Error("Choose a cell in your maze.");
      const path = s.paths?.[actor.id] ?? [], key = c2.settings.mazePath ?? [];
      if (path.includes(a.itemId)) {
        s.paths = { ...s.paths, [actor.id]: path.slice(0, path.indexOf(a.itemId) + 1) };
        s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
        if (s.responseChecks) delete s.responseChecks[actor.id];
        break;
      }
      const from = path.length ? path : a.itemId !== mazeStart(c2) && mazeAdjacent(c2, mazeStart(c2), a.itemId) ? [mazeStart(c2)] : [];
      const correct = a.itemId === key[from.length] && (!from.length ? a.itemId === mazeStart(c2) : mazeAdjacent(c2, from.at(-1), a.itemId));
      const tried = correct ? {} : Object.fromEntries(Object.entries(s.responseChecks?.[actor.id]?.fields ?? {}).filter(([, v]) => v === false));
      s.responseChecks = { ...s.responseChecks, [actor.id]: { correct: null, fields: correct ? { [a.itemId]: true } : { ...tried, [a.itemId]: false }, message: correct ? "" : c2.settings.maze?.kind === "sounds" ? "Not that way. Say it again and listen for the sound." : "Not that way. Try another way." } };
      if (correct) {
        s.paths = { ...s.paths, [actor.id]: [...from, a.itemId] };
        if (a.itemId === mazeFinish(c2)) {
          s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], actor.id])];
          s.responseChecks[actor.id] = { correct: true, fields: {}, message: "You reached Finish." };
        }
      }
      break;
    }
    case "logicMark": {
      running2();
      const rows = c2.settings.logicRows ?? [], cols = c2.settings.logicColumns ?? [];
      if (c2.kind !== "logicGrid" || !member || !Number.isInteger(a.row) || !Number.isInteger(a.col) || a.row < 0 || a.row >= rows.length || a.col < 0 || a.col >= cols.length) throw new Error("Choose a cell in your logic grid.");
      const key = `${a.row}:${a.col}`, marks = { ...s.logicMarks?.[actor.id] };
      if (!marks[key]) marks[key] = "x";
      else if (marks[key] === "x") marks[key] = "yes";
      else delete marks[key];
      s.logicMarks = { ...s.logicMarks, [actor.id]: marks };
      if (s.responseChecks) delete s.responseChecks[actor.id];
      s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
      break;
    }
    case "clue": {
      running2();
      if (c2.kind !== "logicGrid" || !member || !itemExists(a.itemId)) throw new Error("Choose a clue.");
      const used = s.usedClues?.[actor.id] ?? [];
      s.usedClues = { ...s.usedClues, [actor.id]: used.includes(a.itemId) ? used.filter((id) => id !== a.itemId) : [...used, a.itemId] };
      break;
    }
    case "submitForm": {
      running2();
      if (c2.kind !== "formFill" || !member || !a.values || typeof a.values !== "object" || Object.keys(a.values).length > c2.items.length) throw new Error("Complete your form first.");
      for (const item of c2.items) s = transition(c2, s, { type: "answer", itemId: item.id, value: a.values[item.id] ?? (item.fieldKind === "tick" ? "[]" : "") }, actor, now, random);
      s = transition(c2, s, { type: "checkResponse" }, actor, now, random);
      break;
    }
    case "checkResponse":
    case "finishResponse": {
      running2();
      if (!member || !["logicGrid", "formFill", "cue", "speaking"].includes(c2.kind)) throw new Error("Use the controls for this activity.");
      const fields = {};
      if (c2.kind === "logicGrid" && !c2.settings.logicSolution?.length && (c2.settings.logicRows ?? []).some((_, row) => (c2.settings.logicColumns ?? []).filter((_2, col) => s.logicMarks?.[actor.id]?.[`${row}:${col}`] === "yes").length !== 1)) throw new Error("Mark one yes in every row before finishing.");
      if (c2.kind === "logicGrid" && c2.settings.logicSolution?.length) {
        const marks = s.logicMarks?.[actor.id] ?? {};
        (c2.settings.logicRows ?? []).forEach((_, row) => (c2.settings.logicColumns ?? []).forEach((_2, col) => {
          const cell = `${row}:${col}`;
          const yes = c2.settings.logicSolution[row] === col;
          if (yes || marks[cell]) fields[cell] = marks[cell] === "yes" === yes;
        }));
      }
      if (c2.kind === "formFill") {
        const own = s.answers[actor.id] ?? {}, filled2 = (item) => item.fieldKind === "tick" ? (own[item.id] ?? "[]") !== "[]" : !!own[item.id]?.trim();
        if (c2.items.some((item) => item.required !== false && !filled2(item))) throw new Error("Complete the required fields first.");
        for (const item of c2.items) if (item.accepted?.some((v) => v.trim())) {
          const normalTick = (v) => {
            let selected;
            try {
              selected = JSON.parse(v);
            } catch {
              selected = v.split(";").map((x) => x.trim());
            }
            return Array.isArray(selected) ? selected.map((x) => normalise(String(x))).sort().join("\0") : "";
          };
          fields[item.id] = item.accepted.some((value) => item.fieldKind === "tick" ? normalTick(own[item.id] ?? "[]") === normalTick(value) : normalise(own[item.id] ?? "") === normalise(value));
        }
      }
      const keyed = Object.keys(fields).length > 0, correct = keyed ? Object.values(fields).every(Boolean) : null;
      s.responseChecks = { ...s.responseChecks, [actor.id]: { correct, fields, message: correct === true ? "All the answers we can check are correct." : correct === false && c2.kind === "logicGrid" && Object.entries(fields).every(([cell, ok]) => ok || !s.logicMarks?.[actor.id]?.[cell]) ? "Right so far. Mark a yes in every row." : correct === false ? "Check the marked answers and try again." : "Your answers are saved for your teacher." } };
      if (correct !== false) s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], actor.id])];
      break;
    }
    case "turnOrder": {
      teacherOnly();
      if (!["board", "memory", "taboo"].includes(c2.kind) && !c2.settings.playTeams) throw new Error("Nobody takes turns in this activity.");
      if (!Array.isArray(a.ids) || !sameIds(a.ids, s.people.map((p) => p.id))) throw new Error("The learners in this game have changed. Try again.");
      const now_ = currentPerson(s)?.id;
      s.people = a.ids.map((id) => s.people.find((p) => p.id === id));
      s.turn = Math.max(0, s.people.findIndex((p) => p.id === now_));
      break;
    }
    case "gotIt":
    case "skip": {
      running2();
      ownTurn();
      if (c2.kind !== "taboo" || s.endsAt !== null && now >= s.endsAt) throw new Error("This turn has finished.");
      if (a.type === "gotIt" && c2.settings.scoring !== false) {
        const who = currentPerson(s);
        const key = who.teamId ?? who.id;
        s.scores[key] = (s.scores[key] ?? 0) + 1;
      }
      s.cardIndex++;
      if (s.cardIndex >= c2.items.length) s.phase = "ended";
      break;
    }
    case "timerElapsed":
      running2();
      if (c2.kind !== "speaking" || c2.settings.mode !== "groups" || s.people.length !== 2 || s.endsAt === null || now < s.endsAt) throw new Error("Wait for this speaking turn to finish.");
      advance();
      s.round++;
      s.startedAt = now;
      s.endsAt = now + (c2.settings.seconds ?? 60) * 1e3;
      break;
    case "guess": {
      running2();
      if (c2.kind !== "guessChart" || s.round !== 1) throw new Error("Wait for your teacher to swap the charts.");
      if (!itemExists(a.itemId) || a.value && !itemExists(a.value)) throw new Error("Choose one of the prompts.");
      s.details[actor.id] = { ...s.details[actor.id], [a.itemId]: a.value };
      break;
    }
    case "swap":
      if (c2.kind === "guessChart") {
        teacherOnly();
        running2();
        s.round = 1;
        break;
      }
      if (!actor.teacher && !(c2.kind === "taboo" && state.phase === "running" && state.endsAt !== null && now >= state.endsAt)) teacherOnly();
      if (!["speaking", "taboo"].includes(c2.kind) || !["running", "ended"].includes(s.phase)) throw new Error("Start the speaking turns first.");
      advance();
      s.round++;
      s.phase = "running";
      s.startedAt = now;
      s.endsAt = now + (c2.settings.seconds ?? 60) * 1e3;
      break;
    case "passLine":
      running2();
      if (c2.kind !== "passWrite" || actor.teacher || !member) throw new Error("Open your story first.");
      writeLine(c2, s, actor.id, a.text, a.round);
      break;
    case "passOn":
      teacherOnly();
      running2();
      if (c2.kind !== "passWrite") throw new Error("Use the controls for this activity.");
      passStoriesOn(c2, s);
      break;
    case "moveTile":
    case "turnTile":
      running2();
      if (c2.kind !== "tiles") throw new Error("Use the controls for this activity.");
      if (a.type === "moveTile") moveTile(s, a.tileId, a.to);
      else turnTile(s, a.tileId);
      break;
    case "snapTurn":
      running2();
      if (c2.kind !== "snap") throw new Error("Use the controls for this activity.");
      ownTurn();
      turnSnapCard(s);
      advance();
      break;
    case "snap": {
      running2();
      const who = actor.teacher ? state.people.find((p) => p.letter && p.id === a.who) : state.people.find((p) => p.id === actor.id);
      if (c2.kind !== "snap" || !who) throw new Error("Only players can call Snap.");
      callSnap(c2, s, who.id, who.teamId ?? who.id, a.at, (id) => s.people.find((p) => p.id === id)?.name ?? "Someone");
      break;
    }
    case "counterPropose": {
      running2();
      if (c2.kind !== "counters") throw new Error("Use the controls for this activity.");
      ownTurn();
      proposeCounter(c2, s, currentPerson(s).id, a.counter, a.to, state.seq + 1);
      if (s.gone?.length && decideCounter(c2, s, s.counterMove)) {
        settleCounter(c2, s, true);
        if (s.phase === "running") advance();
      }
      break;
    }
    case "counterVote": {
      running2();
      if (c2.kind !== "counters" || !actor.teacher && !member) throw new Error("Use the controls for this activity.");
      if (voteCounter(c2, s, actor.id, actor.teacher, a.moveId, a.accept) !== null && s.phase === "running") advance();
      break;
    }
    case "counterCancel":
      running2();
      if (c2.kind !== "counters") throw new Error("Use the controls for this activity.");
      cancelCounter(s, actor.id, actor.teacher);
      break;
    case "counterPass":
      running2();
      if (c2.kind !== "counters") throw new Error("Use the controls for this activity.");
      ownTurn();
      if (s.counterMove) throw new Error("Wait for the group to answer.");
      advance();
      break;
    default:
      if (!fishTransition(c2, s, a, actor, now, random) && !gridTransition(c2, s, a, actor, now, random) && !pairTransition(c2, state, s, a, actor)) throw new Error("Choose an available action.");
  }
  if (!actor.teacher) s.actorRevisions = { ...s.actorRevisions, [actor.id]: (state.actorRevisions?.[actor.id] ?? 0) + 1 };
  if (waitsInTurn(c2)) {
    const before = waitsOn(c2, state);
    if (s.waitFrom === void 0 || actor.teacher || back || before.includes(actor.id) || before.join() !== waitsOn(c2, s).join()) s.waitFrom = now;
  }
  s.seq = state.seq + 1;
  return s;
}
function stateForLearner(c2, s, learnerId) {
  const out = structuredClone(s);
  delete out.away;
  out.paths = s.paths?.[learnerId] ? { [learnerId]: s.paths[learnerId] } : {};
  out.logicMarks = s.logicMarks?.[learnerId] ? { [learnerId]: s.logicMarks[learnerId] } : {};
  out.usedClues = s.usedClues?.[learnerId] ? { [learnerId]: s.usedClues[learnerId] } : {};
  out.responseChecks = s.responseChecks?.[learnerId] ? { [learnerId]: s.responseChecks[learnerId] } : {};
  out.completed = (s.completed ?? []).filter((id) => id === learnerId);
  out.actorRevisions = s.actorRevisions?.[learnerId] !== void 0 ? { [learnerId]: s.actorRevisions[learnerId] } : {};
  if (c2.settings.memoryLayout !== "two") delete out.deckSides;
  out.deckMap = Object.fromEntries(Object.entries(s.deckMap ?? {}).filter(([id]) => s.faceUp.includes(id) || cardWonBy(s, id)));
  out.cards = s.cards[learnerId] ? { [learnerId]: s.cards[learnerId] } : {};
  out.marked = s.marked[learnerId] ? { [learnerId]: s.marked[learnerId] } : {};
  out.assignments = s.assignments[learnerId] ? { [learnerId]: s.assignments[learnerId] } : {};
  out.answers = s.answers[learnerId] ? { [learnerId]: s.answers[learnerId] } : {};
  out.details = s.details[learnerId] ? { [learnerId]: s.details[learnerId] } : {};
  out.claims = s.claims[learnerId] ? { [learnerId]: s.claims[learnerId] } : {};
  out.summaries = s.summaries?.[learnerId] ? { [learnerId]: s.summaries[learnerId] } : {};
  out.foundPoints = s.foundPoints?.[learnerId] ? { [learnerId]: s.foundPoints[learnerId] } : {};
  out.found = s.found[learnerId] ? { [learnerId]: s.found[learnerId] } : {};
  if (c2.kind === "guessChart" && s.round >= 1) {
    const partner = s.assignments[learnerId]?.[0];
    const guesser = Object.entries(s.assignments).find(([, ids]) => ids?.[0] === learnerId)?.[0];
    if (partner) {
      if (s.cards[partner]) out.cards[partner] = s.cards[partner];
      if (s.answers[partner]) out.answers[partner] = s.answers[partner];
    }
    if (guesser) {
      out.assignments[guesser] = s.assignments[guesser];
      if (s.details[guesser]) out.details[guesser] = s.details[guesser];
    }
  }
  if (c2.kind === "survey") out.surveyResults = Object.fromEntries(c2.items.filter((item) => s.answers[learnerId]?.[item.id]).map((item) => [item.id, surveyCounts(s, item.id)]));
  if (c2.kind === "opinion" && !opinionsShown(c2, s, learnerId)) out.opinions = s.opinions[learnerId] ? { [learnerId]: s.opinions[learnerId] } : {};
  else if (c2.kind === "opinion" && c2.settings.showNames === false) out.opinions = Object.fromEntries(Object.values(s.opinions).map((v, n) => [`anonymous-${n}`, v]));
  if (c2.kind === "passWrite") passWriteForLearner(c2, s, out, learnerId);
  delete out.tileMap;
  if (c2.kind === "snap") snapForLearner(out);
  if (c2.kind === "dominoes" && c2.settings.dominoPlay === "team" && waitsInTurn(c2)) out.waits = waitsOn(c2, s);
  if (c2.kind === "goFish") fishForLearner(s, out, learnerId);
  if (isGrid(c2.kind)) gridForLearner(s, out, learnerId);
  if (c2.kind === "bingo") {
    const visibility = learnerCallVisibility(c2);
    out.currentCall = visibility === "current" ? s.currentCall : null;
    out.called = visibility === "list" ? [...s.called] : visibility === "current" && s.currentCall ? [s.currentCall] : [];
  }
  pairStateForLearner(c2, s, learnerId, out);
  return out;
}
function configForLearner(c2, s, learnerId) {
  const out = structuredClone(c2);
  out.settings.hasAnswerKey = hasActivityKey(c2);
  if (s.phase !== "revealed") {
    delete out.settings.mazePath;
    delete out.settings.maze?.sounds;
    delete out.settings.logicSolution;
    out.items = out.items.map(({ accepted: _key, ...item }) => {
      return item;
    });
  }
  out.items = out.items.map((item) => ({ ...item, ...item.content ? { content: splitKey({ type: "doc", content: item.content }).content.content } : {} }));
  if (c2.kind === "bingo") {
    const visibility = learnerCallVisibility(c2);
    const visibleCalls = visibility === "list" ? s.called : visibility === "current" && s.currentCall ? [s.currentCall] : [];
    const visibleIds = /* @__PURE__ */ new Set([...s.cards[learnerId] ?? [], ...visibleCalls]);
    const callIds = new Set(visibleCalls);
    out.items = out.items.filter((item) => visibleIds.has(item.id)).map((item) => ({ ...item, call: callIds.has(item.id) ? item.call : void 0 }));
  }
  if (c2.kind === "memory") {
    const visible = Object.entries(s.deckMap ?? {}).filter(([id]) => s.faceUp.includes(id) || cardWonBy(s, id));
    if (s.deckMap) out.items = out.items.filter((item) => visible.some(([, entry]) => entry.itemId === item.id)).map((item) => {
      const a = visible.some(([, entry]) => entry.itemId === item.id && entry.side === "a"), b = visible.some(([, entry]) => entry.itemId === item.id && entry.side === "b");
      return { ...item, ...!a ? { title: "", content: [], picture: void 0 } : {}, ...!b ? { match: "", matchPicture: void 0 } : {} };
    });
  }
  if (c2.kind === "dominoes") {
    const tiles = dominoTiles(c2.items);
    out.items = s.order.map((id) => out.items.find((item) => item.id === id)).filter(Boolean).map((item) => {
      const tile = tiles.find((t) => t.id === item.id);
      return { ...item, title: tile.left, picture: tile.leftPicture, content: [], match: void 0, matchPicture: void 0, dominoRight: { text: tile.right, ...tile.rightPicture ? { picture: tile.rightPicture } : {} } };
    });
  }
  if (c2.kind === "tiles") out.items = tilesForLearner(c2, s);
  if (c2.kind === "passWrite" && s.phase !== "revealed") out.items = [];
  if (c2.kind === "snap" && s.phase !== "revealed") out.items = [];
  if (c2.kind === "goFish" && s.phase !== "revealed") out.items = fishItemsForLearner(c2, s, learnerId, out.items);
  if (c2.kind === "goFish" && !s.fish?.seats.some((x) => x.computer)) delete out.settings.sounds;
  if (isGrid(c2.kind)) {
    delete out.settings.gridMine;
    if (!s.grid?.sides.a.computer && !s.grid?.sides.b.computer) delete out.settings.sounds;
  }
  if (c2.kind === "strips" && s.phase !== "revealed") out.items = s.order.map((id) => out.items.find((item) => item.id === id)).filter(Boolean);
  pairConfigForLearner(c2, s, learnerId, out);
  if (s.phase === "revealed") return out;
  if (c2.kind === "cue") {
    if (c2.items.length === 1) out.settings = { ...out.settings, sameCard: true };
    out.items = out.items.filter((i) => c2.items.length === 1 || s.assignments[learnerId]?.includes(i.id));
  }
  if (c2.kind === "taboo") out.items = currentPerson(s)?.id === learnerId ? out.items.slice(s.cardIndex, s.cardIndex + 1) : [];
  if (c2.kind === "spot") {
    const version = Number(s.assignments[learnerId]?.[0]);
    out.items = Number.isInteger(version) ? out.items.slice(version, version + 1) : [];
    out.settings.versions = Number.isInteger(version) && out.settings.versions?.[version] ? [out.settings.versions[version]] : [];
    out.settings.differences = [];
  }
  return out;
}
function surveyCounts(s, itemId) {
  if (s.surveyResults?.[itemId]) return s.surveyResults[itemId];
  return Object.values(s.answers).reduce((out, answers) => {
    const a = answers[itemId];
    if (a) out[a] = (out[a] ?? 0) + 1;
    return out;
  }, {});
}
function withRoll(c2, a, randomInt) {
  if (a.type !== "roll") return a;
  if (boardMoverOf(c2.settings.mover) === "coin") {
    const coin = randomInt(2) === 0 ? "heads" : "tails";
    return { ...a, coin, die: coin === "heads" ? 1 : 2 };
  }
  const { coin: _coin, ...rest } = a;
  return { ...rest, die: randomInt(6) + 1 };
}
function nextRoller(c2, state) {
  if (state.die === null) return currentPerson(state)?.id;
  const t = structuredClone(state);
  if (c2.items[t.positions[currentPerson(t)?.id ?? ""] ?? 0]?.special !== "again" && t.people.length) {
    for (let n = 0; n < t.people.length * 2; n++) {
      t.turn = (t.turn + 1) % t.people.length;
      const id = currentPerson(t).id;
      if (t.gone?.includes(id)) continue;
      if (!t.skip[id]) break;
      delete t.skip[id];
    }
  }
  return currentPerson(t)?.id;
}
function opinionsShown(c2, s, learnerId) {
  return s.phase === "revealed" || c2.settings.pinsVisible === "always" || c2.settings.pinsVisible === "after" && !!s.opinions[learnerId];
}

// src/communicative/carryOn.ts
var waitsInTurn = (c2) => !c2.settings.playTeams && (["board", "memory", "snap", "counters", "passWrite"].includes(c2.kind) || c2.kind === "dominoes" && ["hands", "team"].includes(c2.settings.dominoPlay ?? ""));
var votersLeft = (c2, s, move) => acceptedBy(c2, s) === "teacher" ? [] : counterVoters(s, move.by).filter((id) => move.votes[id] === void 0);
var writersLeft = (s) => s.waits ?? (s.passOrder ?? []).filter((id) => !s.passed?.includes(id) && !s.gone?.includes(id));
function fittingTile(c2, s, id) {
  const line = s.line ?? [];
  for (const tileId of s.hands?.[id] ?? []) {
    if (!line.length || tilesJoin(c2.items, line[line.length - 1], tileId)) return { tileId, end: "end" };
    if (tilesJoin(c2.items, tileId, line[0])) return { tileId, end: "start" };
  }
}
function waitsOn(c2, s) {
  if (s.phase !== "running" || !waitsInTurn(c2)) return [];
  if (c2.kind === "passWrite") return passWriteFinished(c2, s) ? [] : writersLeft(s);
  if (c2.kind === "counters" && s.counterMove) return votersLeft(c2, s, s.counterMove);
  if (c2.kind === "dominoes" && c2.settings.dominoPlay === "team") return s.waits ?? s.people.map((p) => p.id).filter((id2) => fittingTile(c2, s, id2));
  const id = c2.kind === "board" ? nextRoller(c2, s) : currentPerson(s)?.id;
  return id ? [id] : [];
}

// src/communicative/passWrite.ts
var PASS_LINES = { min: 2, max: 12, standard: 6 };
var PASS_LINE_LENGTH = 240;
var passLines = (c2) => {
  const n = Number(c2.settings.passLines ?? PASS_LINES.standard);
  return Number.isInteger(n) ? Math.min(PASS_LINES.max, Math.max(PASS_LINES.min, n)) : PASS_LINES.standard;
};
var starterOf = (c2, n) => {
  const starters = c2.items.map((item) => item.title.trim()).filter(Boolean);
  return starters.length ? starters[n % starters.length] : "";
};
function validatePassWrite(c2) {
  const n = c2.settings.passLines, out = [];
  if (n !== void 0 && (!Number.isInteger(n) || n < PASS_LINES.min || n > PASS_LINES.max)) out.push({ field: "passLines", message: `Choose ${PASS_LINES.min} to ${PASS_LINES.max} lines for each story.` });
  c2.items.forEach((item, k) => {
    if (item.picture?.src && !item.title.trim()) out.push({ field: `items.${k}.title`, message: `Write opening line ${k + 1} in words. Pass and write doesn\u2019t show pictures.` });
  });
  return out;
}
function startPassWrite(c2, s) {
  s.passOrder = s.people.map((p) => p.id);
  s.stories = s.passOrder.map((_, n) => ({ id: `story-${n + 1}`, starter: starterOf(c2, n), lines: [] }));
  s.passed = [];
  s.round = 0;
  s.completed = [];
}
function heldStory(s, learnerId) {
  const order = s.passOrder ?? [], at = order.indexOf(learnerId);
  if (at < 0 || !s.stories?.length) return void 0;
  return s.stories[((at - s.round) % order.length + order.length) % order.length];
}
var passWriteFinished = (c2, s) => !!s.passOrder && s.round >= passLines(c2);
function nextRound(c2, s) {
  s.round++;
  s.passed = [];
  if (passWriteFinished(c2, s)) s.completed = [...s.passOrder ?? []];
}
function writeLine(c2, s, actorId, text, round2) {
  if (!s.passOrder?.includes(actorId)) throw new Error("These stories started before you joined. You\u2019ll see them all at the end.");
  if (passWriteFinished(c2, s)) throw new Error("All the stories are finished.");
  if (round2 !== s.round) throw new Error("The stories have moved on. Read your new line.");
  if (s.passed?.includes(actorId)) throw new Error("You\u2019ve passed this story on. Wait for the next one.");
  const line = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  if (!line) throw new Error("Write your line first.");
  if (line.length > PASS_LINE_LENGTH) throw new Error(`Keep your line to ${PASS_LINE_LENGTH} characters.`);
  const story = heldStory(s, actorId);
  story.lines.push({ by: actorId, text: line });
  s.passed = [...s.passed ?? [], actorId];
  passIfAll(c2, s);
}
function passIfAll(c2, s) {
  if (s.passOrder?.every((id) => s.passed?.includes(id) || s.gone?.includes(id))) nextRound(c2, s);
}
function passStoriesOn(c2, s) {
  if (!s.passOrder) throw new Error("Start the activity first.");
  if (passWriteFinished(c2, s)) throw new Error("All the stories are finished.");
  nextRound(c2, s);
}
function passWriteForLearner(c2, s, out, learnerId) {
  out.waits = passWriteFinished(c2, s) ? [] : writersLeft(s);
  out.passed = (s.passed ?? []).filter((id) => id === learnerId);
  if (s.phase === "revealed") return;
  const held2 = !passWriteFinished(c2, s) ? heldStory(s, learnerId) : void 0;
  const last = held2?.lines.at(-1);
  out.stories = held2 ? [{ id: held2.id, starter: last ? "" : held2.starter, lines: last ? [{ by: last.by === learnerId ? learnerId : "", text: last.text }] : [], hidden: Math.max(0, held2.lines.length - 1) + (last && held2.starter ? 1 : 0) }] : [];
}

// src/communicative/interactionRules.ts
var OTHERS = "needs other players.";
var KIND_INTERACTION = {
  board: { allowed: ["groups", "class"], start: "groups", why: { own: "A board game " + OTHERS } },
  bingo: { allowed: ["own"], start: "own", fixed: "In bingo, learners always have their own cards. You can\u2019t change this setting.", rooms: { own: "class" } },
  dominoes: { allowed: ["own", "groups"], start: "groups", why: { class: "Dominoes work best in small groups." } },
  memory: { allowed: ["groups", "class"], start: "groups", why: { own: "Pelmanism " + OTHERS } },
  strips: { allowed: ["own", "groups", "class"], start: "groups" },
  ranking: { allowed: ["groups", "class"], start: "groups", why: { own: "Learners need a partner to agree on an order." } },
  cue: { allowed: ["groups", "class"], start: "groups", why: { own: "Role cards need a partner." } },
  survey: { allowed: ["groups", "class"], start: "class", why: { own: "A survey needs people to ask." } },
  findSomeone: { allowed: ["class"], start: "class", fixed: "Learners walk round and ask the whole class, so it\u2019s always done as a class." },
  opinion: { allowed: ["groups", "class"], start: "class", why: { own: "An opinion line only works with other people\u2019s opinions." } },
  spot: { allowed: ["groups"], start: "groups", fixed: "Each partner sees a different picture, so it\u2019s always done in pairs." },
  taboo: { allowed: ["groups", "class"], start: "groups", why: { own: "Taboo needs someone to guess." } },
  // The timer: a classroom tool, not a communicative activity. Alone in a task it is the class's timer.
  speaking: { allowed: ["own", "groups", "class"], start: "class" },
  guessChart: { allowed: ["groups"], start: "groups", fixed: "Learners guess each other\u2019s chart, so it\u2019s always done in pairs or groups." },
  languageMaze: { allowed: ["own", "groups"], start: "own", why: { class: "Each learner has their own maze, so there is no one copy for the class." }, rooms: { own: "class" } },
  logicGrid: { allowed: ["own", "groups"], start: "own", why: { class: "Each learner has their own grid, so there is no one copy for the class." }, rooms: { own: "class" } },
  formFill: { allowed: ["own", "groups"], start: "own", why: { class: "Each learner has their own form, so there is no one copy for the class." }, rooms: { own: "class" } },
  passWrite: { allowed: ["groups", "class"], start: "groups", why: { own: "Learners need classmates to pass the story round." } },
  tiles: { allowed: ["own", "groups"], start: "groups", why: { class: "Tiles work best in small groups." } },
  snap: { allowed: ["groups"], start: "groups", fixed: "Snap is a race between partners, so it\u2019s always played in pairs or groups." },
  counters: { allowed: ["groups"], start: "groups", fixed: "Players take turns and judge each other\u2019s language, so the game is always played in groups." },
  // On your own, computer players sit at the table (computerPlayer.ts).
  goFish: { allowed: ["own", "groups", "class"], start: "groups", size: 4, what: { own: "Each learner plays the computer.", groups: "Each group plays its own game. Nobody sees anyone else\u2019s cards.", class: "Everyone plays one game. In a big class, teams share a hand of cards." } },
  ships: { allowed: ["own", "groups", "class"], start: "groups", size: 2, what: { own: "Each learner plays the computer.", groups: "Two learners play each other. In a bigger group, two teams take turns to speak.", class: "Two teams play one game and take turns to speak." } },
  secretPicture: { allowed: ["own", "groups", "class"], start: "groups", size: 2, what: { own: "Each learner plays the computer.", groups: "Two learners play each other. In a bigger group, two teams take turns to speak.", class: "Two teams play one game and take turns to speak." } },
  sealedBids: { allowed: ["class"], start: "class", fixed: "Everyone bids in one auction, so it\u2019s always done as a class." },
  compareAccounts: { allowed: ["groups"], start: "groups", fixed: "Partners write apart, then compare, so it\u2019s always done in pairs or groups." },
  findPartner: { allowed: ["groups", "class"], start: "class", why: { own: "Learners need a partner to find." } },
  caseConference: { allowed: ["groups", "class"], start: "groups", why: { own: "A case conference needs people for the other roles." } },
  backToBoard: { allowed: ["class"], start: "class", fixed: "One learner guesses while everyone else helps, so it\u2019s always done as a class." },
  pairedCrossword: { allowed: ["groups", "class"], start: "groups", why: { own: "Learners need a partner with the other half of the crossword." } },
  hangman: { allowed: ["own", "groups", "class"], start: "class" }
};
var ANY_INTERACTION = { allowed: ["own", "groups", "class"], start: "own" };
var roomLayout = (rule, way) => rule.rooms?.[way] ?? (way === "own" ? "solo" : way);
var interactionOfMode = (mode) => mode === "individual" ? "own" : mode;

// src/communicative/way.ts
var WAYS = ["own", "groups", "class"];
var WAY_NAME = { own: "On their own", groups: "Pairs or groups", class: "Whole class" };
var WAY_NAME_LEARNER = { own: "On your own", groups: "With your group", class: "With the whole class" };
var ruleOf = (kind) => KIND_INTERACTION[kind] ?? ANY_INTERACTION;
var isWay = (x) => x === "own" || x === "groups" || x === "class";
function wayOf(kind, interaction, mode) {
  const rule = ruleOf(kind);
  if (isWay(interaction) && rule.allowed.includes(interaction)) return interaction;
  const old = interactionOfMode(mode === "class" || mode === "groups" || mode === "individual" ? mode : void 0);
  if (old && rule.allowed.includes(old)) return old;
  return rule.start;
}
var layoutOf2 = (kind, way) => roomLayout(ruleOf(kind), way);
var playsAlone = (kind) => ruleOf(kind).allowed.includes("own") && layoutOf2(kind, "own") === "solo";
var aloneInPractice = (kind) => ruleOf(kind).allowed.includes("own") && kind !== "bingo" && kind !== "speaking";
var MODE_OF = { class: "class", groups: "groups", solo: "individual" };
var DOMINO_PLAYS = { own: ["solo", "chain"], groups: ["team", "hands", "chain", "solo"], class: ["team", "hands", "chain", "solo"] };
var dominoPlayFor = (way, saved) => {
  const play = saved ?? "chain";
  return DOMINO_PLAYS[way].includes(play) ? play : "solo";
};
function settingsForWay(kind, settings, way, known2 = true) {
  const layout = layoutOf2(kind, way);
  const out = { ...settings, mode: MODE_OF[layout], way };
  if (kind === "dominoes") out.dominoPlay = dominoPlayFor(way, settings.dominoPlay);
  if (settings.teamScoring && layout !== "class") out.teamScoring = false;
  if (kind === "speaking") {
    const fromWay = way === "own" ? "individual" : way === "groups" ? "group" : "class";
    out.timerFor = known2 ? fromWay : settings.timerFor ?? fromWay;
  }
  return out;
}
var wayOfSettings = (kind, settings) => wayOf(kind, settings.way, settings.mode);
function randomPairs(people, random = Math.random) {
  const list2 = [...people];
  for (let i = list2.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list2[i], list2[j]] = [list2[j], list2[i]];
  }
  const pairs = [];
  for (let i = 0; i < list2.length; i += 2) pairs.push(list2.slice(i, i + 2));
  if (pairs.length > 1 && pairs.at(-1).length === 1) pairs.at(-2).push(pairs.pop()[0]);
  return pairs;
}
function randomGroups(people, size, random = Math.random) {
  const list2 = randomPairs(people, random).flat(), count = Math.max(1, Math.round(list2.length / size)), groups = Array.from({ length: count }, () => []);
  list2.forEach((p, n) => groups[n % count].push(p));
  return groups;
}
var groupSizeOf = (kind) => ruleOf(kind).size ?? 2;
function lateRoom(sizes, size) {
  const least = sizes.indexOf(Math.min(...sizes));
  return sizes[least] < size || sizes[least] === size && sizes.every((n) => n <= size) ? least : null;
}
var WORKED_OUT = ["mode", "way", "dominoPlay", "teamScoring", "timerFor"];
function savedSettings(settings, saved) {
  const out = { ...settings };
  for (const key of WORKED_OUT) {
    if (saved && saved[key] !== void 0) out[key] = saved[key];
    else delete out[key];
  }
  return out;
}

// src/communicative/model.ts
var ACTIVITY_KINDS = ["board", "bingo", "dominoes", "memory", "strips", "cue", "survey", "findSomeone", "ranking", "opinion", "spot", "taboo", "speaking", "guessChart", "languageMaze", "logicGrid", "formFill", "passWrite", "tiles", "snap", "counters", "goFish", "ships", "secretPicture", ...PAIR_KINDS];
var RETIRED_KINDS = ["caseConference", "hangman"];
var RETIRED_NOTE = "This activity is no longer offered. It still works in this lesson.";
var TOOL_KINDS = ["speaking"];
var OFFERED_KINDS = ACTIVITY_KINDS.filter((k) => !RETIRED_KINDS.includes(k));
var COMMUNICATIVE_KINDS = OFFERED_KINDS.filter((k) => !TOOL_KINDS.includes(k));
var VERSIONED_KINDS = ["spot", "compareAccounts", "pairedCrossword"];
var MIN_VERSIONS = 2;
var MIN_VERSIONS_NOTE = "This activity needs at least two versions.";
var versionLetter = (n) => String.fromCharCode(65 + n % 26);
var ACTIVITY_LABELS = {
  board: "Board game",
  bingo: "Bingo",
  dominoes: "Dominoes",
  memory: "Pelmanism",
  strips: "Strip story",
  cue: "Cue cards",
  survey: "Class survey",
  findSomeone: "Find someone who",
  ranking: "Ranking",
  opinion: "Opinion line",
  spot: "Spot the difference",
  taboo: "Taboo cards",
  speaking: "Timer",
  guessChart: "Guess my answers",
  languageMaze: "Language maze",
  logicGrid: "Logic grid",
  formFill: "Real-world form completion",
  ...PAIR_LABELS,
  passWrite: "Pass and write",
  tiles: "Four-sided tiles",
  snap: "Snap",
  counters: "Counters on a board",
  goFish: "Go fish",
  ships: "Battleships",
  secretPicture: "Secret picture"
};
var ACTIVITY_COLOURS = [
  { v: "class", label: "Class colour" },
  { v: "coral", label: "Coral" },
  { v: "ocean", label: "Ocean" },
  { v: "forest", label: "Forest" },
  { v: "plum", label: "Plum" },
  { v: "sunshine", label: "Sunshine" },
  { v: "slate", label: "Slate" }
];
function validateActivity(c2) {
  const out = [];
  const issue = (field, message) => out.push({ field, message });
  if (!c2.id) issue("id", "Save the activity before starting.");
  if (new Set(c2.items.map((i) => i.id)).size !== c2.items.length || c2.items.some((i) => !i.id)) issue("items", "Give each item its own identifier.");
  c2.items.forEach((i, n) => {
    const hasRichPicture = (nodes = []) => nodes.some((n2) => ["picture", "image"].includes(n2.type ?? "") && !!n2.attrs?.src || ["phonCard", "ipa"].includes(n2.type ?? "") && !!(n2.attrs?.sound || n2.attrs?.text) || hasRichPicture(n2.content));
    if (c2.kind !== "speaking" && c2.kind !== "passWrite" && c2.kind !== "snap" && c2.kind !== "counters" && c2.kind !== "goFish" && !isGrid(c2.kind) && !i.title.trim() && !plainText(i.content) && !hasRichPicture(i.content) && !i.picture?.src) issue(`items.${n}`, c2.kind === "cue" ? c2.items.length > 1 ? `Card ${versionLetter(n)} is empty. Add text or a picture to it, so each learner in a group has their own card.` : "The card is empty. Add text or a picture to it." : `Add text or a picture to item ${n + 1}.`);
    if (i.matchPicture?.src && !i.matchPicture.alt.trim()) issue(`items.${n}.matchPicture`, `Describe the matching picture in pair ${n + 1}.`);
    if (i.picture?.src && !i.picture.alt.trim() && c2.kind !== "goFish") issue(`items.${n}.picture`, c2.kind === "spot" ? `Write a description of picture ${versionLetter(n)}.` : `Describe the picture in item ${n + 1}.`);
  });
  if (c2.settings.printCards !== void 0 && (!Number.isInteger(c2.settings.printCards) || c2.settings.printCards < 1 || c2.settings.printCards > 100)) issue("printCards", "Choose between 1 and 100 printed cards.");
  if (c2.kind === "board") c2.items.forEach((item, n) => {
    if (item.special === "back" && (!Number.isInteger(item.move ?? 2) || (item.move ?? 2) < 1 || (item.move ?? 2) > 99)) issue(`items.${n}.move`, "Choose between 1 and 99 squares to move back.");
  });
  if (c2.kind === "board") {
    const { min, max, open: open2 } = boardSquares(c2.settings.boardStyle);
    if (c2.items.length < min || c2.items.length > (open2 ?? max)) issue("items", `This board style takes ${min} to ${max} squares. You have ${c2.items.length}.`);
  }
  if (c2.kind === "bingo") {
    const size = c2.settings.gridSize ?? 4;
    if (![3, 4, 5].includes(size)) issue("gridSize", "Choose a 3 \xD7 3, 4 \xD7 4 or 5 \xD7 5 card.");
    if (c2.items.length <= size * size) issue("items", `A ${size} \xD7 ${size} card needs at least ${size * size + 1} items, so every learner gets a different card. You have ${c2.items.length}.`);
    if (c2.settings.freeCentre && size === 4) issue("freeCentre", "Use a 3 \xD7 3 or 5 \xD7 5 card for a free centre.");
  }
  if (["dominoes", "memory"].includes(c2.kind)) {
    if (c2.items.length < 2) issue("items", "Add at least two matching pairs.");
    c2.items.forEach((i, n) => {
      if (!i.match?.trim() && !i.matchPicture?.src) issue(`items.${n}.match`, `Pair ${n + 1} needs a second half. Add the matching word or picture under \u201CPairs\u201D.`);
    });
  }
  if (c2.kind === "strips" && c2.items.length < 2) issue("items", "Add at least two strips in their correct order.");
  if (c2.kind === "ranking") {
    if (c2.items.length < 4 || c2.items.length > 12) issue("items", "Use between 4 and 12 items.");
    if (c2.settings.layout === "diamond" && c2.items.length !== 9) issue("layout", "Diamond 9 needs exactly nine items.");
  }
  if (c2.kind === "findSomeone" && (c2.items.length < 6 || c2.items.length > 16)) issue("items", "Use between 6 and 16 prompts.");
  if (c2.kind === "guessChart") {
    if (c2.items.length < 4) issue("items", "Add at least 4 things to write.");
    c2.items.forEach((item, n) => {
      if (!item.title.trim()) issue(`items.${n}.title`, `Write a prompt for thing ${n + 1}.`);
    });
  }
  if (["cue", "taboo", "survey", "opinion"].includes(c2.kind) && !c2.items.length) issue("items", "Add at least one item.");
  if (c2.kind === "taboo") c2.items.forEach((i, n) => {
    if ((i.taboo?.length ?? 0) > 5) issue(`items.${n}.taboo`, "Use up to five taboo words.");
  });
  if (c2.kind === "survey") c2.items.forEach((i, n) => {
    if ((i.options?.length ?? 0) < 2 || i.options?.some((x) => !x.trim()) || new Set(i.options?.map((x) => x.trim())).size !== i.options?.length) issue(`items.${n}.options`, `Add at least two different answers to question ${n + 1}, without blank lines.`);
  });
  if (c2.kind === "taboo" && (!Number.isInteger(c2.settings.seconds ?? 60) || (c2.settings.seconds ?? 60) < 15 || (c2.settings.seconds ?? 60) > 180)) issue("seconds", "Choose a turn from 15 seconds to 3 minutes.");
  if (c2.kind === "speaking" && c2.settings.timerDirection !== "up" && (!Number.isFinite(c2.settings.seconds ?? 60) || (c2.settings.seconds ?? 60) < 5 || (c2.settings.seconds ?? 60) > 3600)) issue("seconds", "Choose a time from 5 seconds to 60 minutes.");
  if (c2.kind === "spot") {
    if (c2.settings.versions?.length !== 2 || c2.settings.versions.some((v) => !v.name.trim() || !v.picture.src)) {
      const none = [0, 1].filter((n) => !c2.settings.versions?.[n]?.picture.src).map(versionLetter);
      issue("versions", none.length === 1 ? `Add picture ${none[0]}.` : "Add both pictures.");
    }
    if (!c2.settings.differences?.length) issue("differences", "Mark at least one difference on picture B.");
    if (c2.settings.differences?.some((d) => !Number.isFinite(d.x) || !Number.isFinite(d.y) || d.x < 0 || d.x > 100 || d.y < 0 || d.y > 100 || !(d.radius > 0))) issue("differences", "Keep every difference inside the picture.");
  }
  if (c2.kind === "languageMaze" && c2.settings.maze) {
    const m = c2.settings.maze, ids = new Set(c2.items.map((i) => i.id)), placed = m.cells.filter((id) => !!id);
    if (m.v !== 1 || !Array.isArray(m.cells) || !Array.isArray(m.open)) issue("maze", "Make the maze again in three steps.");
    else if (placed.length !== c2.items.length || placed.some((id) => !ids.has(id)) || new Set(placed).size !== placed.length) issue("maze", "A square in the maze has no word, or a word has no square. Make the maze again in three steps.");
    else {
      const route = mazeLayoutOf(c2).route, path = c2.settings.mazePath ?? [];
      if (route.some((n) => n < 0) || path[0] !== mazeStart(c2) || path.at(-1) !== mazeFinish(c2)) issue("mazePath", "Make the maze again in three steps: the way out is missing.");
      else {
        const problem = mazeProblems(mazeLayoutOf(c2), { label: (id) => c2.items.find((i) => i.id === id)?.title ?? "" })[0];
        if (problem) issue("maze", problem.message);
      }
    }
  } else if (c2.kind === "languageMaze" && isBlankMaze(c2)) {
    issue("maze", "Make the maze: choose the kind and size, then type the way out and the wrong turns.");
  } else if (c2.kind === "languageMaze") {
    const cols = c2.settings.mazeCols ?? 5, path = c2.settings.mazePath ?? [];
    if (!Number.isInteger(cols) || cols < 2 || cols > 8 || c2.items.length < 4 || c2.items.length > 64 || c2.items.length % cols) issue("mazeCols", "Use a complete grid with 2 to 8 columns and 4 to 64 cells.");
    if (path.length < 2 || new Set(path).size !== path.length || path.some((id) => !c2.items.some((i) => i.id === id)) || path[0] !== mazeStart(c2) || path.at(-1) !== mazeFinish(c2) || path.some((id, n) => n > 0 && !mazeAdjacent(c2, path[n - 1], id))) issue("mazePath", "Choose one continuous correct path from Start to Finish, using touching cells.");
  }
  if (c2.kind === "logicGrid") {
    const rows = c2.settings.logicRows ?? [], cols = c2.settings.logicColumns ?? [], key = c2.settings.logicSolution ?? [];
    if (rows.length < 2 || cols.length < 2 || rows.length > 8 || cols.length > 8 || [...rows, ...cols].some((x) => !x.trim()) || new Set(rows).size !== rows.length || new Set(cols).size !== cols.length) issue("logicRows", "Add 2 to 8 different row labels and 2 to 8 different column labels.");
    if (!c2.items.length) issue("items", "Add at least one clue.");
    if (key.length && (key.length !== rows.length || key.some((n) => !Number.isInteger(n) || n < 0 || n >= cols.length))) issue("logicSolution", "Choose a correct column for every row, or leave the answer key empty.");
  }
  if (c2.kind === "formFill") {
    if (!c2.items.length || c2.items.length > 30) issue("items", "Use between 1 and 30 fields.");
    c2.items.forEach((item, n) => {
      if (["tick", "choice"].includes(item.fieldKind ?? "") && ((item.options?.length ?? 0) < 2 || item.options?.some((x) => !x.trim()) || new Set(item.options).size !== item.options?.length)) issue(`items.${n}.options`, "Add at least two different options for each choice or tick-box field.");
    });
  }
  validatePairActivity(c2, issue);
  if (c2.kind === "passWrite") out.push(...validatePassWrite(c2));
  if (c2.kind === "tiles") out.push(...validateTiles(c2));
  if (c2.kind === "snap") out.push(...validateSnap(c2));
  if (c2.kind === "counters") out.push(...validateCounters(c2));
  if (c2.kind === "goFish") out.push(...validateFish(c2));
  if (isGrid(c2.kind)) out.push(...validateGrid(c2));
  return out;
}
var isBlankMaze = (c2) => c2.kind === "languageMaze" && !c2.settings.maze && !c2.settings.mazePath?.length && c2.items.length <= 1 && c2.items.every((i) => !i.title.trim());
var mazeStart = (c2) => c2.settings.mazeStart || c2.items[0]?.id || "";
var mazeFinish = (c2) => c2.settings.mazeFinish || c2.items.at(-1)?.id || "";
function mazeAdjacent(c2, from, to) {
  if (c2.settings.maze) {
    const cells = c2.settings.maze.cells ?? [], a2 = cells.indexOf(from), b2 = cells.indexOf(to);
    return a2 >= 0 && b2 >= 0 && a2 !== b2 && (c2.settings.maze.open ?? []).includes(openKey(a2, b2));
  }
  const a = c2.items.findIndex((i) => i.id === from), b = c2.items.findIndex((i) => i.id === to), cols = c2.settings.mazeCols ?? 5;
  if (a < 0 || b < 0 || a === b) return false;
  const dx = Math.abs(a % cols - b % cols), dy = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  return c2.settings.mazeDiagonal ? Math.max(dx, dy) === 1 : dx + dy === 1;
}
function mazeLayoutOf(c2) {
  return layoutOf(c2.settings.maze, c2.settings.mazePath ?? []);
}
function mazeGrid(c2) {
  const m = c2.settings.maze;
  if (m) {
    const open2 = new Set(m.open ?? []);
    return { rows: m.rows, cols: m.cols, cells: m.cells, walled: true, ways: (at) => neighbours(at, m.rows, m.cols).flatMap((to, h) => to >= 0 && m.cells[to] !== null && open2.has(openKey(at, to)) ? [{ to, dx: [0, 1, 0, -1][h], dy: [-1, 0, 1, 0][h] }] : []) };
  }
  const cols = Math.max(1, c2.settings.mazeCols ?? 5), rows = Math.ceil(c2.items.length / cols), cells = c2.items.map((i) => i.id);
  return { rows, cols, cells, walled: false, ways: (at) => {
    const out = [];
    for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]) {
      if (dx && dy && !c2.settings.mazeDiagonal) continue;
      const x = at % cols + dx, y = Math.floor(at / cols) + dy, to = y * cols + x;
      if (x >= 0 && x < cols && y >= 0 && to < cells.length) out.push({ to, dx, dy });
    }
    return out;
  } };
}
var hasActivityKey = (c2) => c2.settings.hasAnswerKey ?? (c2.kind === "languageMaze" || ["strips", "dominoes", "memory", "bingo", "spot", "guessChart", "tiles"].includes(c2.kind) || PAIR_KEYED.includes(c2.kind) || c2.kind === "logicGrid" && !!c2.settings.logicSolution?.length || c2.kind === "formFill" && c2.items.some((i) => i.accepted?.some((a) => a.trim())));
function plainText(nodes = []) {
  return nodes.map((n) => n.text ?? plainText(n.content)).join(" ").replace(/\s+/g, " ").trim();
}
function sameActivityPictureFrame(a, b) {
  return (a?.src ?? "") === (b?.src ?? "") && (a?.fit ?? "cover") === (b?.fit ?? "cover") && (a?.position ?? "50% 50%") === (b?.position ?? "50% 50%");
}
function configFromNode(node, interaction) {
  const attrs = node.attrs ?? {};
  const kind = ACTIVITY_KINDS.includes(attrs.kind) ? attrs.kind : "cue";
  const config = {
    id: String(attrs.id ?? ""),
    kind,
    instruction: String(attrs.instruction ?? ""),
    settings: settingsForWay(kind, { ...["ranking", "opinion", "cue", "findSomeone", "survey", "speaking", "passWrite"].includes(kind) ? { noCorrectAnswer: true } : {}, ...attrs.settings }, wayOf(kind, interaction, attrs.settings?.mode), !!interaction),
    items: (node.content ?? []).map((card, n) => ({
      ...card.attrs,
      id: String(card.attrs?.activityItemId ?? `${attrs.id}:${n}`),
      title: String(card.attrs?.title || (kind === "cue" ? "" : plainText(card.content))),
      content: card.content
      // an empty title falls back to the card's text; a cue card's title is its own, so its words never show twice
    }))
  };
  if (kind === "spot" && (config.items.length || !config.settings.versions?.length)) {
    const previous = config.settings.versions;
    const versions = config.items.slice(0, 2).map((i, n) => ({ name: i.title || `Learner ${String.fromCharCode(65 + n)}`, picture: i.picture ?? { src: "", alt: "" } }));
    if (previous?.length && (previous.length !== versions.length || versions.some((version, n) => !sameActivityPictureFrame(version.picture, previous[n]?.picture)))) config.settings.differences = [];
    config.settings.versions = versions;
  }
  return config;
}
function parseItemList(text) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const at = line.includes("	") ? line.indexOf("	") : line.indexOf(" = ");
    const sep = line.includes("	") ? 1 : 3;
    return at < 0 ? { title: line } : { title: line.slice(0, at).trim(), match: line.slice(at + sep).trim() };
  });
}
function shuffled(items, random = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(Math.max(0, random()) * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function bingoCards(c2, people, random = Math.random) {
  const size = c2.settings.gridSize ?? 4, count = size * size;
  if (c2.items.length <= count) throw new Error(`Bingo needs more than ${count} items.`);
  if (people.length > 500) throw new Error("Use no more than 500 Bingo cards in one set.");
  const used = /* @__PURE__ */ new Set(), cards = {};
  for (const person of people) {
    let card = [], signature = "";
    for (let attempt = 0; attempt < 1e3; attempt++) {
      card = shuffled(c2.items.map((i) => i.id), random).slice(0, count);
      if (c2.settings.freeCentre && size % 2) card[Math.floor(count / 2)] = "__free__";
      signature = card.join("\0");
      if (!used.has(signature)) break;
      if (attempt === 999) throw new Error("We couldn\u2019t make different cards. Shuffle the cards again.");
    }
    used.add(signature);
    cards[person.id] = card;
  }
  return cards;
}
function bingoClaim(card, marked, called, size, rule) {
  const calls = new Set(called), marks = new Set(marked);
  const uncalled = [...marks].filter((id) => id !== "__free__" && (!calls.has(id) || !card.includes(id)));
  const on = (n) => card[n] === "__free__" || marks.has(card[n]) && calls.has(card[n]);
  let lines2 = 0;
  for (let row = 0; row < size; row++) if (Array.from({ length: size }, (_, col) => on(row * size + col)).every(Boolean)) lines2++;
  for (let col = 0; col < size; col++) if (Array.from({ length: size }, (_, row) => on(row * size + col)).every(Boolean)) lines2++;
  if (Array.from({ length: size }, (_, n) => on(n * size + n)).every(Boolean)) lines2++;
  if (Array.from({ length: size }, (_, n) => on(n * size + size - n - 1)).every(Boolean)) lines2++;
  return { valid: !uncalled.length && (rule === "full" ? card.every((_, n) => on(n)) : lines2 >= (rule === "twoLines" ? 2 : 1)), lines: lines2, uncalled };
}
function dominoTiles(items) {
  return items.map((item, n) => ({ id: item.id, left: item.match ?? "", leftPicture: item.matchPicture, rightPicture: items[(n + 1) % items.length]?.picture, right: items[(n + 1) % items.length]?.title ?? "", leftPair: item.id, rightPair: items[(n + 1) % items.length]?.id ?? "" }));
}
function checkDominoes(items, order) {
  if (order.length !== items.length || new Set(order).size !== items.length) return false;
  return order.every((id, n) => items.some((i) => i.id === id) && (n === 0 || tilesJoin(items, order[n - 1], id)));
}
function oppositePairs(values) {
  const a = [...values].sort((x, y) => x.value - y.value || x.id.localeCompare(y.id)), pairs = [];
  while (a.length > 1) pairs.push([a.shift().id, a.pop().id]);
  if (a.length) {
    if (pairs.length) pairs[pairs.length - 1].push(a[0].id);
    else pairs.push([a[0].id]);
  }
  return pairs;
}
function boardLayout(count, style = "snake", wide = false) {
  const spread2 = wide && boardStyleOf(style) !== "ladders" && count > 16 ? 1.7 : 1;
  const cols = boardStyleOf(style) === "ladders" ? laddersCols(count) : Math.ceil(Math.sqrt(count * spread2)), rows = Math.ceil(count / cols);
  const cells = [];
  for (let n = 0; n < count; n++) {
    const row = Math.floor(n / cols), col = n % cols;
    cells.push({ row: rows - row, col: row % 2 === 0 ? col + 1 : cols - col });
  }
  return { cols, rows, cells };
}
var boardMoverOf = (mover) => mover === "coin" ? "coin" : "die";
var BOARD_RULE = {
  die: "Roll the die. Move forward the number you roll.",
  coin: "Flip the coin. Heads moves 1 square. Tails moves 2 squares."
};
var BOARD_SQUARES = {
  // A new ring takes up to 24 squares. Rings saved with up to 36 (`open`) are kept as they are.
  snake: { min: 4, max: 100 },
  ring: { min: 8, max: 24, open: 36 },
  ladders: { min: 10, max: 100 }
};
var boardSquares = (style) => BOARD_SQUARES[boardStyleOf(style)];
var OLD_BOARD_STYLES = { spiral: "snake", path: "snake", track: "ring", circles: "ring", border: "ring" };
var boardStyleOf = (style) => style === "snake" || style === "ring" || style === "ladders" ? style : OLD_BOARD_STYLES[style ?? ""] ?? "snake";
var FREE_BOARDS = ["ring"];
var BOARD_W = 1e3;
var BOARD_H = 680;
function boardSpots(count, _style) {
  const n = Math.max(2, count);
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i + 0.5) / n * Math.PI * 2;
    return { x: 500 + 360 * Math.cos(angle), y: 340 + 230 * Math.sin(angle), w: Math.hypot(233 * Math.cos(angle), 176 * Math.sin(angle)) * 0.68, h: Math.min(88, Math.hypot(360 * Math.sin(angle), 230 * Math.cos(angle)) * Math.PI * 2 / n * 0.68), angle: Math.atan2(176 * Math.sin(angle), 233 * Math.cos(angle)) * 180 / Math.PI, round: false };
  });
}
var boardJumps = (count) => Object.fromEntries(laddersPieces(count).map((p) => [p.from, p.to]));
function boardArt(count, style) {
  if (boardStyleOf(style) !== "ladders") return "";
  const { cols, rows } = laddersLayout(count), W = 178 / cols, H = W, u = (1.9 + 0.117 * H) * Math.min(1, W / 33);
  return `<svg class="board-art board-art-ladders" viewBox="0 0 178 ${(rows * H).toFixed(2)}" aria-hidden="true">${laddersArt(count, W, H, u)}</svg>`;
}
function ringSector(index, count) {
  const a = -Math.PI / 2 + index / count * Math.PI * 2, b = a + Math.PI * 2 / count;
  const point = (rx, ry, t) => `${(500 + rx * Math.cos(t)).toFixed(2)},${(340 + ry * Math.sin(t)).toFixed(2)}`;
  return `M${point(478, 318, a)}A478,318 0 0,1 ${point(478, 318, b)}L${point(245, 142, b)}A245,142 0 0,0 ${point(245, 142, a)}Z`;
}
var boardSpecialLabel = (item) => item.special === "back" ? `Go back ${item.move ?? 2}` : item.special === "miss" ? "Miss a turn" : item.special === "again" ? "Roll again" : item.special === "start" ? "Start" : item.special === "finish" ? "Finish" : "";
var boardSpecialIcon = (item) => item.special === "back" ? "\u21B6" : item.special === "miss" ? "II" : item.special === "again" ? "\u21BB" : item.special === "start" ? "\u25B6\uFE0E" : item.special === "finish" ? "\u2691" : "";

// src/communicative/playTeams.ts
var TEAM_KINDS = ["board", "counters", "memory", "snap", "taboo", "dominoes", "backToBoard"];
var TEAM_LETTERS = ["A", "B", "C", "D", "E", "F"];
var TEAM_COUNT = { min: 2, max: TEAM_LETTERS.length, name: 30 };
var TEAM_COLOURS = { A: 3, B: 0, C: 5, D: 2, E: 4, F: 7 };
var idOf = (letter) => `team-${letter.toLowerCase()}`;
var letterOf = (team) => team.id.slice(-1).toUpperCase();
var newTeam = (letter) => ({ id: idOf(letter), name: `Team ${letter}` });
var firstTeams = () => TEAM_LETTERS.slice(0, TEAM_COUNT.min).map(newTeam);
function addTeam(teams) {
  const letter = TEAM_LETTERS.find((l) => !teams.some((t) => t.id === idOf(l)));
  return letter ? [...teams, newTeam(letter)] : [...teams];
}
function cleanTeams(raw) {
  if (!Array.isArray(raw) || raw.length < TEAM_COUNT.min || raw.length > TEAM_COUNT.max) return null;
  const out = [];
  for (const t of raw) {
    const letter = TEAM_LETTERS.find((l) => idOf(l) === t?.id);
    if (!letter || out.some((x) => x.id === t.id)) return null;
    out.push({ id: idOf(letter), name: (typeof t.name === "string" ? t.name.replace(/\s+/g, " ").trim().slice(0, TEAM_COUNT.name).trim() : "") || `Team ${letter}` });
  }
  return out;
}
var teamPlayer = (team) => ({ id: team.id, name: team.name, letter: letterOf(team) });
function configForTeams(c2) {
  const { teamNames: _names, turnOrderIds: _order, ...settings } = c2.settings;
  return { ...c2, settings: {
    ...settings,
    playTeams: true,
    way: "class",
    mode: "class",
    teamScoring: false,
    turnOrder: "fixed",
    ...c2.kind === "dominoes" ? { dominoPlay: "hands" } : {},
    ...c2.kind === "counters" ? { counterAccept: "teacher" } : {},
    ...c2.kind === "backToBoard" ? { guesserChange: "each" } : {}
  } };
}
var takeTurns = (teams) => {
  const names2 = teams.map((t) => t.name);
  return `${names2.slice(0, -1).join(", ")} and ${names2[names2.length - 1]} take turns.`;
};

// src/lib/calendarPair.ts
var PAIR_STALE = "The suggested time has changed. Check the new time.";
var ROLES = ["A", "B"];
var strings3 = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
var isPair = (a) => !!a && a.mode === "slots" && !!a.pair && typeof a.pair === "object" && a.pair.off !== true;
function pairFree(a) {
  const p = a?.pair ?? {};
  return { A: strings3(p.free?.A), B: strings3(p.free?.B) };
}
var slotId = (day, time) => `${day}@${time}`;
function parseSlot(id) {
  const m = /^(\d{1,2})@(\d{2}:\d{2})$/.exec(id);
  return m ? { day: Number(m[1]), time: m[2] } : null;
}
var pairSlots = (a) => a.view === "month" ? [] : calDays(a).flatMap((_, d) => calTimes(a).map((t) => slotId(d, t)));
var pairShared = (free2) => free2.A.filter((x) => free2.B.includes(x));
var pairGrid = (a) => ({ view: a.view, start: a.start, days: a.days, weekday: a.weekday, from: a.from, to: a.to, step: a.step === 30 ? 30 : 60 });
var NUMBERS3 = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
function pairIssues(a, free2 = pairFree(a)) {
  if (a.view === "month") return ["Use a day or week view for Find a time together."];
  const slots = new Set(pairSlots(a));
  const out = [];
  for (const role of ROLES) {
    const list2 = free2[role];
    if (list2.some((x) => !slots.has(x))) out.push(`Learner ${role}\u2019s week has a free time outside the calendar. Choose the free times again.`);
    else if (new Set(list2).size !== list2.length) out.push(`Learner ${role}\u2019s week lists a free time twice. Choose the free times again.`);
  }
  if (out.length) return out;
  const shared = pairShared(free2).length;
  if (shared === 0) return ["There is no time when both learners are free. Change one of the weeks."];
  if (shared > 1) return [`There are ${NUMBERS3[shared] ?? shared} possible times. Leave one time free for both learners.`];
  return [];
}
function pairSlotLabel(a, id) {
  const s = parseSlot(id);
  if (!s) return "";
  const [h, m] = s.time.split(":").map(Number);
  const end = h * 60 + m + (a.step === 30 ? 30 : 60);
  const day = calDays(a)[s.day]?.label ?? `Day ${s.day + 1}`;
  return `${day}, ${timeLabel(s.time)} to ${end >= 1440 ? "midnight" : timeLabel(`${pad(Math.floor(end / 60))}:${pad(end % 60)}`)}`;
}
var pairLength = (step) => step === 30 ? "half an hour" : "an hour";
var newPairState = () => ({ revision: 0, offer: null, confirmed: [], done: false, agreed: "" });
function pairState(v) {
  const s = v && typeof v === "object" ? v : {};
  const offer = s.offer && (s.offer.by === "A" || s.offer.by === "B") && typeof s.offer.slot === "string" ? { by: s.offer.by, slot: s.offer.slot } : null;
  return { revision: Number.isInteger(s.revision) ? Number(s.revision) : 0, offer, confirmed: strings3(s.confirmed).filter((r) => r === "A" || r === "B"), done: s.done === true, agreed: typeof s.agreed === "string" ? s.agreed : "" };
}
function pairStep(state, free2, role, step) {
  if (role !== "A" && role !== "B") throw new Error("This task isn\u2019t available to you.");
  const s = pairState(state);
  if (step.action === "confirm" && s.offer?.slot === step.slot && s.confirmed.includes(role) && step.revision === s.revision) return s;
  if (s.done) throw new Error("You\u2019ve already agreed a time.");
  if (step.revision !== s.revision) throw new Error(PAIR_STALE);
  if (step.action === "offer") {
    if (!free2[role].includes(step.slot)) throw new Error("Choose a time when you\u2019re free.");
    return { ...s, offer: { by: role, slot: step.slot }, confirmed: [], revision: s.revision + 1 };
  }
  if (step.action === "confirm") {
    if (!s.offer || s.offer.slot !== step.slot) throw new Error(PAIR_STALE);
    if (!free2[role].includes(step.slot)) throw new Error("You\u2019re busy then. Suggest another time.");
    const confirmed = [...s.confirmed, role];
    const done = ROLES.every((r) => confirmed.includes(r));
    return { ...s, confirmed, done, agreed: done ? step.slot : "" };
  }
  throw new Error("Choose a time, then try again.");
}
function pairView(a, free2, state, role, partner) {
  const s = pairState(state);
  return { role, partner, free: [...free2[role]], offer: s.offer, revision: s.revision, confirmed: [...s.confirmed], done: s.done, agreed: s.agreed, grid: pairGrid(a) };
}
function pairSignature(a, free2) {
  const text = JSON.stringify([pairGrid(a), free2.A, free2.B]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}

// src/communicative/partnerKinds.ts
var PARTNER_KINDS = [
  "board",
  "dominoes",
  "memory",
  "strips",
  "ranking",
  "cue",
  "survey",
  "findSomeone",
  "opinion",
  "spot",
  "taboo",
  "guessChart",
  "passWrite",
  "snap",
  "counters",
  "goFish",
  "ships",
  "secretPicture",
  "compareAccounts",
  "findPartner",
  "backToBoard",
  "pairedCrossword"
];
var holds = (n) => n.type === "miniGame" || n.type === "communicativeActivity" && PARTNER_KINDS.includes(n.attrs?.kind) || n.type === "calendar" && isPair(n.attrs ?? {}) || !!n.content?.some(holds);
var playsForTwo = (content) => holds(content);

// src/communicative/playPartner.ts
var mateIn = (s) => s.people.find((p) => p.teacher);
var learnersIn = (s) => s.people.filter((p) => !p.teacher);
var OWN2 = ["positions", "skip", "scores", "cards", "marked", "claims", "answers", "details", "opinions", "summaries", "found", "foundPoints", "responseChecks", "snapWrong"];
var rename = (list2, from, to) => (list2 ?? []).flatMap((id) => id === from ? to ? [to] : [] : [id]);
var running = (s) => s.phase === "running";
function seatMate(c2, s, who, now, random = Math.random) {
  const [learner] = s.people;
  if (s.people.length !== 1 || learner.teacher || !PARTNER_KINDS.includes(c2.kind) || c2.settings.playTeams) throw new Error("You can play when one learner is here.");
  const p = { id: who.id, name: who.name, teacher: true };
  s.people.push(p);
  s.positions[p.id] = 0;
  const kept = s.away?.[p.id];
  if (kept) {
    for (const key of OWN2) if (kept[key] !== void 0) s[key] = { ...s[key], [p.id]: kept[key] };
  }
  if (kept?.completed) s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], p.id])];
  if (s.away) delete s.away[p.id];
  if (!running(s)) return;
  s.submitted = false;
  if (c2.kind === "cue" && c2.items.length) s.assignments[p.id] = [(c2.items.find((i) => !s.assignments[learner.id]?.includes(i.id)) ?? c2.items[0]).id];
  if (c2.kind === "spot") s.assignments[p.id] = [s.assignments[learner.id]?.[0] === "1" ? "0" : "1"];
  if (c2.kind === "guessChart") {
    s.cards[p.id] ??= shuffled(c2.items.map((i) => i.id), random);
    s.assignments = { ...s.assignments, [learner.id]: [p.id], [p.id]: [learner.id] };
    if (!Object.keys(s.answers[p.id] ?? {}).length) s.round = 0;
  }
  if (c2.kind === "passWrite" && s.passOrder && !s.passOrder.includes(p.id)) {
    if (!s.stories?.some((x) => x.lines.length)) startPassWrite(c2, s);
    else {
      s.passOrder.push(p.id);
      if (s.stories.length < s.passOrder.length) s.stories.push({ id: `story-${s.stories.length + 1}`, starter: "", lines: [] });
      s.completed = (s.completed ?? []).filter((id) => id !== learner.id);
    }
  }
  joinDominoes(c2, s, p.id, random);
  pairJoin(c2, s, p);
  takeSeat(c2, s, p, now, random);
}
function takeSeat(c2, s, p, now, random) {
  if (c2.kind === "goFish" && s.fish) {
    const robot = s.fish.seats.find((x) => x.computer && !x.gone);
    if (robot) fishSeat(s, robot.id, p);
    else joinFish(c2, s, now, random);
  }
  const g = s.grid;
  if (!isGrid(c2.kind) || !g) return;
  const side = SIDES.find((id) => g.sides[id].computer);
  const begun = !!g.log.length || (g.ships ? Object.values(g.ships.shots).some((x) => Object.keys(x).length) : Object.values(g.secret?.marks ?? {}).some((x) => x.length));
  if (!side || !begun && !g.wins.a && !g.wins.b) return joinGrid(c2, s, p, now, random);
  g.sides = { ...g.sides, [side]: { id: side, name: p.name, who: [p.id] } };
  if (g.secret) g.secret.told = null;
  if (g.step === "place") {
    if (g.ships) {
      g.ships.ready = { ...g.ships.ready, [side]: false };
    } else if (g.secret && c2.settings.gridDraw) g.secret.pictures = { ...g.secret.pictures, [side]: null };
  }
  g.n++;
  g.at = now;
}
function fishSeat(s, from, to) {
  const f2 = s.fish, id = (x) => x === from ? to.id : x, keys = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [id(k), v]));
  const said = (x) => ({ ...x, from: id(x.from), to: id(x.to) });
  f2.seats = f2.seats.map((x) => x.id === from ? { id: to.id, name: to.name, who: to.computer ? [] : [to.id], ...to.computer ? { computer: true } : {} } : x);
  Object.assign(f2, { hands: keys(f2.hands), sizes: keys(f2.sizes), wins: keys(f2.wins), ask: f2.ask && said(f2.ask), last: f2.last && said(f2.last), log: f2.log.map((x) => said(x)), winner: f2.winner && id(f2.winner), out: f2.out.filter((x) => x !== from), ...f2.gone ? { gone: f2.gone.filter((x) => x !== from) } : {}, n: f2.n + 1 });
}
function unseatMate(c2, s, now, next2, random = Math.random) {
  const mate = mateIn(s);
  if (!mate) return;
  const id = mate.id, learner = s.people.find((p) => p !== mate)?.id ?? "", live = running(s), at = s.people.indexOf(mate), was = s.turn % s.people.length, mine = currentPerson(s)?.id === id;
  if (live && c2.kind === "backToBoard" && s.board?.guesser === id && !s.board.done && learner) gameTransition(c2, structuredClone(s), s, { type: "boardGuesser", to: learner }, { id, teacher: true });
  const kept = {};
  for (const key of OWN2) {
    const all = s[key];
    if (all && all[id] !== void 0) {
      kept[key] = all[id];
      const rest = { ...all };
      delete rest[id];
      s[key] = rest;
    }
  }
  if (s.completed?.includes(id)) kept.completed = {};
  s.away = { ...s.away, [id]: kept };
  s.people = s.people.filter((p) => p !== mate);
  if (s.gone) s.gone = rename(s.gone, id);
  s.agreed = rename(s.agreed, id);
  s.completed = rename(s.completed, id);
  s.snapOut = s.snapOut && rename(s.snapOut, id);
  if (s.finished) s.finished = rename(s.finished, id, next2?.id);
  const given = s.assignments[id];
  delete s.assignments[id];
  if (next2 && given && c2.kind !== "cue") s.assignments[next2.id] = given;
  if (c2.kind === "guessChart") {
    s.assignments = Object.fromEntries(Object.entries(s.assignments).map(([who, ids]) => [who, rename(ids, id, next2?.id)]));
    if (next2) s.cards[next2.id] = shuffled(c2.items.map((i) => i.id), random);
  }
  s.turn = mine ? next2 ? s.people.length : at % Math.max(1, s.people.length) : was > at ? was - 1 : was;
  if (mine && !next2) s.die = null;
  if (s.counterMove?.by === id) s.counterMove = null;
  if (s.hands?.[id]) {
    const { [id]: tiles, ...hands } = s.hands, { [id]: line, ...lines2 } = s.lines ?? {};
    if (next2) {
      s.hands = { ...hands, [next2.id]: tiles };
      if (line) s.lines = { ...lines2, [next2.id]: line };
    } else if (c2.settings.dominoPlay === "solo") {
      s.hands = hands;
      s.lines = lines2;
      if (live && s.finished?.includes(learner)) {
        s.checked = true;
        s.correct = true;
        s.phase = "revealed";
      }
    } else s.hands = learner ? { ...hands, [learner]: [...hands[learner] ?? [], ...tiles] } : hands;
  }
  if (s.passOrder?.includes(id)) {
    s.passOrder = rename(s.passOrder, id, next2?.id);
    s.passed = rename(s.passed, id, next2?.id);
    if (live && s.passOrder.length && s.passOrder.every((x) => s.passed.includes(x))) {
      s.round++;
      s.passed = [];
    }
  }
  if (s.partners) {
    const p = s.partners, card = p.cards[id];
    delete p.cards[id];
    if (next2 && card) p.cards[next2.id] = card;
    p.proposals = Object.fromEntries(Object.entries(p.proposals).filter(([from, to]) => from !== id && to !== id));
    if (next2) p.matches = p.matches.filter((m) => !m.people.includes(id));
  }
  if (s.crossword) {
    const role = s.crossword.roles[id];
    delete s.crossword.roles[id];
    if (next2 && role) s.crossword.roles[next2.id] = role;
  }
  const f2 = s.fish, seat = f2?.seats.find((x) => x.who.includes(id));
  if (f2 && seat) {
    const taken = f2.seats.filter((x) => x.computer).map((x) => x.id), robot2 = computerPlayers(taken.length + 1 + taken.length, [...s.people, ...f2.seats]).find((x) => !taken.includes(x.id));
    fishSeat(s, seat.id, next2 ?? { ...robot2, computer: true });
    f2.at = now;
  }
  const g = s.grid, side = sideOf2(g, id);
  if (!g || !side) return;
  const [robot] = computerPlayers(1, s.people);
  g.sides = { ...g.sides, [side]: next2 ? { id: side, name: next2.name, who: [next2.id] } : { id: side, name: robot.name, who: [robot.id], computer: true } };
  if (!next2 && live) {
    if (g.ships && !g.ships.ready[side]) {
      const ships = randomFleet(c2, random);
      if (ships) placeFleet(c2, g, side, ships, now);
    }
    if (g.secret && !g.secret.pictures[side]) {
      const all = picturesFor(c2).filter((x2) => x2.name !== g.secret.pictures[side === "a" ? "b" : "a"]?.name), x = all[Math.floor(random() * all.length)];
      if (x) setPicture(c2, g, side, { name: x.name, names: x.names, cells: x.cells, more: x.more }, now);
    }
    if (g.secret) g.secret.told = null;
  }
  g.n++;
  g.at = now;
  if (moverOf(g) === side && next2) s.turn = s.people.length;
}
export {
  ACTIVITY_COLOURS,
  ACTIVITY_KINDS,
  ACTIVITY_LABELS,
  BOARD_H,
  BOARD_RULE,
  BOARD_SQUARES,
  BOARD_W,
  COMMUNICATIVE_KINDS,
  DOMINO_PLAYS,
  FREE_BOARDS,
  KIND_INTERACTION,
  MIN_VERSIONS,
  MIN_VERSIONS_NOTE,
  OFFERED_KINDS,
  PAIR_PERSONAL_COMMANDS,
  PAIR_REVEAL_LABEL,
  PAIR_STALE,
  PARTNER_KINDS,
  RETIRED_KINDS,
  RETIRED_NOTE,
  ROLES,
  TEAM_COLOURS,
  TEAM_COUNT,
  TEAM_KINDS,
  TEAM_LETTERS,
  TOOL_KINDS,
  VERSIONED_KINDS,
  WAYS,
  WAY_NAME,
  WAY_NAME_LEARNER,
  accountVerdict,
  accountWords,
  addTeam,
  allHandedIn,
  aloneInPractice,
  auctionOutcome,
  bingoCards,
  bingoClaim,
  boardArt,
  boardJumps,
  boardLayout,
  boardMoverOf,
  boardSpecialIcon,
  boardSpecialLabel,
  boardSpots,
  boardSquares,
  boardStyleOf,
  calAttrs,
  calledCards,
  checkDominoes,
  cleanTeams,
  configForLearner,
  configForTeams,
  configFromNode,
  currentPerson,
  dealPartners,
  dominoPlayFor,
  dominoTiles,
  firstTeams,
  groupSizeOf,
  hasActivityKey,
  hasSealedPart,
  initialActivity,
  isBlankMaze,
  isPair,
  joinDominoes,
  joinFish,
  joinGrid,
  lateRoom,
  layoutOf2 as layoutOf,
  learnerCallVisibility,
  learnersIn,
  letterOf,
  lotText,
  matchOf,
  mateIn,
  mazeAdjacent,
  mazeFinish,
  mazeGrid,
  mazeLayoutOf,
  mazeStart,
  newPairState,
  nextRoller,
  opinionsShown,
  oppositePairs,
  pairConfigForLearner,
  pairFree,
  pairGrid,
  pairIssues,
  pairJoin,
  pairKindLabel,
  pairLength,
  pairResult,
  pairShareBlocked,
  pairShared,
  pairSignature,
  pairSlotLabel,
  pairSlots,
  pairStart,
  pairState,
  pairStateForLearner,
  pairStep,
  pairTransition,
  pairView,
  parseItemList,
  parseSlot,
  plainText,
  playsAlone,
  playsForTwo,
  randomGroups,
  randomPairs,
  ringSector,
  roomLayout,
  ruleOf,
  sameAccount,
  sameActivityPictureFrame,
  savedSettings,
  sealRoomState,
  seatMate,
  settingsForWay,
  shuffled,
  slotId,
  stateForLearner,
  surveyCounts,
  takeTurns,
  teamName,
  teamOf,
  teamPlayer,
  transition,
  unsealRoomState,
  unseatMate,
  validateActivity,
  versionLetter,
  wayOf,
  wayOfSettings,
  withRoll
};
