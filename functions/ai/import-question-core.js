// Generated from src/lib/questions.ts and src/lib/pack.ts. Run node scripts/sync-import-question-core.mjs.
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

// src/lib/plainI.ts
var plainI = (s) => s.replace(/ı/g, "i").replace(/İ/g, "I").replace(/([iI])\u0307/g, "$1");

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
  const words2 = items.map((x) => ({ word: clean(x.word), clue: String(x.clue ?? "") })).filter((x) => x.word.length > 1);
  const uniq = words2.filter((w, i) => words2.findIndex((x) => x.word === w.word) === i);
  const own = String(decoys ?? "").split(/[\s,;/|]+/).map(clean).filter((w) => w.length > 1);
  const safe = (d) => !uniq.some((w) => d.includes(w.word) || w.word.includes(d));
  const pool = (own.length ? own : DECOYS).filter(safe);
  for (let attempt = 0; attempt < 60; attempt++) {
    const rand = seeded(seed + ":" + attempt);
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const order = uniq.map((w) => ({ w, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.w);
    const deck = pool.map((w) => ({ w, r: rand() })).sort((x, y) => x.r - y.r).map((x) => x.w);
    let used = -1;
    let letters2 = "";
    const placed2 = [];
    const filler = () => {
      if (attempt > 40 || !pool.length) return Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(ODD.split(""))).join("");
      const tease = rand() < 0.22 ? pick(uniq).word : "";
      if (tease.length > 3) return tease.slice(0, Math.max(2, tease.length - 1 - Math.floor(rand() * 2)));
      used = (used + 1) % deck.length;
      return deck[used];
    };
    letters2 += filler();
    for (const w of order) {
      placed2.push({ start: letters2.length, word: w.word, clue: w.clue });
      letters2 += w.word;
      letters2 += filler();
      if (rand() < 0.35) letters2 += filler();
    }
    if (placed2.every((p) => letters2.indexOf(p.word) === p.start && letters2.lastIndexOf(p.word) === p.start)) {
      const back = items.map((x) => clean(x.word));
      placed2.sort((a, b) => back.indexOf(a.word) - back.indexOf(b.word));
      return { letters: letters2, placed: placed2 };
    }
  }
  let letters = "Q";
  const placed = uniq.map((w) => {
    const p = { start: letters.length, word: w.word, clue: w.clue };
    letters += w.word + "Z";
    return p;
  });
  return { letters, placed };
}

// src/lib/pack.ts
function shuffle(list, seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h += 1831565813;
    let t = h;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a.every((x, i) => x === list[i])) a.push(a.shift());
  return a;
}
var norm = (s) => {
  const t = plainI(String(s ?? "").normalize("NFKC")).replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').replace(/[‐-―]/g, "-").toLowerCase().replace(/\s+/g, " ").trim();
  return t.replace(/[.!?,;:]+$/, "").trim() || t;
};
var words = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean);
var bareWord = (w) => w.replace(/^[“"‘'(]+|[.,!?;:…”"’')]+$/g, "") || w;
var plainWord = (w) => norm(bareWord(w));
function wordsAt(toks, wrong, near) {
  const want = wrong.map(plainWord), at = !want.length ? [] : toks.map((_, i) => i).filter((i) => want.every((w, k) => plainWord(toks[i + k] ?? "") === w));
  return typeof near === "number" ? at.reduce((best, i) => best < 0 || Math.abs(i - near) < Math.abs(best - near) ? i : best, -1) : at[0] ?? -1;
}
var clean2 = (l) => Array.isArray(l) ? l.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
function tokenise(text) {
  const toks = [];
  const groups = [];
  const tight = [], lines = [];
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
      for (let i = 0; toks.length && i < breaks; i++) lines.push(toks.length);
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
  return { toks, groups, tight, lines };
}
function spaceBefore(p, i, start = 0) {
  const breaks = Array.isArray(p.lines) ? p.lines.filter((x) => x === i).length : 0;
  if (i <= start) return "";
  if (breaks) return "\n".repeat(breaks);
  if (Array.isArray(p.tight)) return p.tight.includes(i) ? "" : " ";
  return /^[.,!?;:…)”’\]]+$/.test(String(p.toks?.[i] ?? "")) || /^[“‘(\[]+$/.test(String(p.toks?.[i - 1] ?? "")) ? "" : " ";
}
var highlightText = (p, start = 0, end = (p.toks ?? []).length, word = (w) => w) => (p.toks ?? []).slice(start, end).map((w, k) => spaceBefore(p, start + k, start) + word(w, start + k)).join("");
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
  const fits = (word, row, col, dir) => {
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
          const sc = fits(w.word, row, col, dir);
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
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < cells.length; i++) if (!cells[i]) cells[i] = letters[Math.floor(rand() * 26)];
  return { grid: cells, size, placed };
}
function highlightGroups(value) {
  return Array.isArray(value) ? value.map((g) => Array.isArray(g) ? g : Array.isArray(g?.tokens) ? g.tokens : []).filter((g) => g.length) : [];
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
var sameWords = (list) => {
  const words2 = list.map((x) => String(x ?? "").trim().replace(/\s+/g, " "));
  return new Set(words2).size === words2.length ? {} : { same: words2.map((x) => words2.indexOf(x)) };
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
      const read = script ?? tokenise(d.text ?? ""), { toks, groups, tight } = read, lines = "lines" in read ? read.lines : [];
      return { pub: { instruction: d.instruction ?? "", toks, tight, ...lines.length ? { lines } : {}, penalty: !!d.penalty, ...script ? { format: "dialogue", turns: script.turns } : {} }, key: { groups: groups.map((tokens) => ({ tokens })), penalty: !!d.penalty } };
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
      return { pub: { items: items.map((it, i) => ({ say: it.say, options: shuffle(it.options, id + i) })), accent: d.accent ?? "RP" }, key: { map: items.map((it, i) => shuffle(it.options, id + i).findIndex((o) => norm(o) === norm(it.say))) } };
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
      const { letters, placed } = layoutSnake(d.words ?? [], d.decoys ?? "", id);
      return { pub: { letters, count: placed.length, clues: placed.some((p) => p.clue.trim()) ? placed.map((p) => ({ clue: p.clue, len: p.word.length })) : [] }, key: { placed: placed.map((p) => ({ start: p.start, word: p.word, clue: p.clue })), decoys: d.decoys ?? "", ...typedWords(d) } };
    }
  }
}
function mergePack(t, p, k) {
  if (!k) return p;
  switch (t) {
    case "fix": {
      const wrong = (k.range ?? []).map((i) => p.toks[i]);
      const later = wrong.length > 0 && wordsAt(p.toks ?? [], wrong) !== k.range[0];
      return { sentence: (p.toks ?? []).join(" "), wrong: wrong.join(" "), ...later ? { at: k.range[0] } : {}, fixes: k.fixes ?? [] };
    }
    case "categorise":
      return { cats: (p.cats ?? []).map((name, ci) => ({ name, items: (p.items ?? []).filter((_, i) => k.map[i] === ci) })) };
    case "transform":
      return { ...p, answers: k.answers ?? [] };
    case "highlight": {
      const inG = /* @__PURE__ */ new Map();
      highlightGroups(k.groups).forEach((g, gi) => g.forEach((i) => inG.set(i, gi)));
      const marked = (w, i) => {
        const g = inG.get(i);
        const startG = g !== void 0 && (i === 0 || inG.get(i - 1) !== g);
        const endG = g !== void 0 && inG.get(i + 1) !== g;
        return (startG ? "{{" : "") + w + (endG ? "}}" : "");
      };
      const dialogue = p.format === "dialogue" && Array.isArray(p.turns);
      return { instruction: p.instruction, text: dialogue ? p.turns.map((t2) => (t2.speaker ? t2.speaker + ": " : "") + highlightText(p, t2.start, t2.end, marked)).join("\n") : highlightText(p, 0, void 0, marked), penalty: p.penalty, ...dialogue ? { format: "dialogue" } : {} };
    }
    case "sentences":
      return { items: (k.order ?? []).map((i) => p.items[i]) };
    case "label": {
      const used = new Set(k.map);
      const points = (p.points ?? []).map((pt, i) => ({ ...pt, label: p.labels[k.map[i]] ?? "" }));
      for (const u of k.unnamed ?? []) points.splice(u.at, 0, { x: u.x, y: u.y, label: "" });
      return { image: p.image, ...p.imageSize ? { imageSize: p.imageSize } : {}, points, extras: (p.labels ?? []).filter((_, i) => !used.has(i)) };
    }
    case "odd":
      return Array.isArray(k.typed) ? { words: k.typed, odd: k.at ?? -1, reason: p.reason } : { words: p.words, odd: k.odd, reason: p.reason };
    case "gapped": {
      const used = new Set(k.map);
      return { text: p.text, removed: (k.map ?? []).map((i) => p.options[i] ?? ""), extras: (p.options ?? []).filter((_, i) => !used.has(i)) };
    }
    case "matching":
      return { options: p.options, names: p.names, statements: (p.statements ?? []).map((text, i) => ({ text, answer: k.map[i] ?? 0 })) };
    case "speaking":
      return p;
    case "dictation":
      return { sentence: k.sentence ?? p.say ?? "", replays: p.replays ?? 2, accent: p.accent ?? "RP" };
    case "pairs":
      return { items: (p.items ?? []).map((it) => ({ say: it.say, options: it.options })), accent: p.accent ?? "RP" };
    case "crossword":
      if (Array.isArray(k.typed)) return { words: k.typed, from: "" };
      return { words: (p.clues ?? []).map((c2, i) => ({ word: k.words?.[i] ?? "", clue: c2.clue })), from: "" };
    case "wordsearch":
      if (Array.isArray(k.typed)) return { words: k.typed, from: "" };
      return { words: (k.placed ?? []).map((pl, i) => ({ word: pl.word, clue: p.clues?.[i]?.clue ?? "" })), from: "" };
    case "snake":
      if (Array.isArray(k.typed)) return { words: k.typed, decoys: k.decoys ?? "", from: "" };
      return { words: (k.placed ?? []).map((pl) => ({ word: String(pl.word ?? "").toLowerCase(), clue: pl.clue ?? "" })), decoys: k.decoys ?? "", from: "" };
  }
}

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
var givesMark = (f) => f?.kind === "mark";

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
var places = (p, list) => p?.at ?? list.map((_, i) => i);
var inOrder = (p, list) => p ? p.at.map((s) => list[s]) : list;
var spread = (p, list, empty) => {
  if (!p) return list;
  const out = Array.from({ length: p.n }, () => empty);
  p.at.forEach((s, i) => {
    out[s] = list[i] ?? empty;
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
  let both = 0;
  for (const p of left) {
    const at = right.indexOf(p);
    if (at >= 0) {
      both++;
      right.splice(at, 1);
    }
  }
  return both * 4 >= all;
}
function settle(before, was, now, sort) {
  const old = places(before, was), words2 = sort === "text" ? was : inOrder(before, was), gone = { ...before?.gone };
  let n = Math.max(before?.n ?? 0, was.length);
  const at = now.map(() => -1), from = now.map(() => -1);
  const free = new Set(old.map((_, i) => i));
  const take = (i, k) => {
    at[i] = old[k];
    from[i] = k;
    free.delete(k);
  };
  if (sort === "text") for (const [k, i] of common(words2, now)) take(i, k);
  else now.forEach((w, i) => {
    if (!w.trim()) return;
    for (const k of free) if (words2[k] === w) {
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
    if (left.length === 1 && free.size === 1 && alike(words2[[...free][0]], now[left[0]])) take(left[0], [...free][0]);
  } else if (free.size) for (let i = 0; i < now.length; i++) {
    if (at[i] >= 0) continue;
    let end = i;
    while (end + 1 < now.length && at[end + 1] < 0) end++;
    const a = i ? from[i - 1] : -1, b = end + 1 < now.length ? from[end + 1] : words2.length, size = end - i + 1;
    const whole = i === 0 && end === now.length - 1;
    if ((i === 0 || a >= 0) && (end + 1 === now.length || b >= 0) && b - a - 1 === size && (!whole || size === 1) && Array.from({ length: size }, (_, k) => free.has(a + 1 + k) && !!now[i + k].trim() && !!words2[a + 1 + k].trim() && alike(words2[a + 1 + k], now[i + k])).every(Boolean)) for (let k = 0; k < size; k++) take(i + k, a + 1 + k);
    i = end;
  }
  now.forEach((_, i) => {
    if (at[i] < 0) {
      for (const k of free) if (!words2[k].trim()) {
        take(i, k);
        break;
      }
    }
  });
  now.forEach((_, i) => {
    if (at[i] < 0) at[i] = n++;
  });
  if (sort !== "text") {
    for (const k of free) if (words2[k].trim()) gone[old[k]] = mark(words2[k]);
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
  const out = Array.from({ length: count }, () => ""), parts = text.split(/\{\{(\d+)\}\}/);
  for (let i = 1; i < parts.length; i += 2) {
    const g = Number(parts[i]) - 1;
    if (g >= 0 && g < count) out[g] = [parts[i - 1].trimEnd().slice(-24), parts[i + 1].trimStart().slice(0, 24)].join("_");
  }
  return out;
};
var gapsAt = (text, to) => text.replace(/\{\{(\d+)\}\}/g, (all, d) => {
  const g = to(Number(d) - 1);
  return g >= 0 ? `{{${g + 1}}}` : all;
});
var richAt = (rich, list, to) => !rich ? rich : Object.fromEntries(Object.entries(rich).flatMap(([k, v]) => {
  const m = new RegExp(`^${list}\\.(\\d+)$`).exec(k);
  if (!m) return [[k, v]];
  const i = to(Number(m[1]));
  return i >= 0 ? [[`${list}.${i}`, v]] : [];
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
  const a = { ...n.attrs }, move = (p, list, empty) => to === "shown" ? inOrder(p, list ?? []) : spread(p, list ?? [], empty);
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
  const rows = (list) => to === "shown" ? inOrder(k.rows, list) : spread(k.rows, list, -1);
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
var seen = (type, list) => strings(list).filter((o) => type === "reflect" ? !!o : !!o.trim());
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
    const inside = n.content ? { ...n, content: n.content.map(walk) } : n;
    const id = n.attrs?.id ? String(n.attrs.id) : "", old = id ? was.get(id) : void 0, how = howOfNode(n);
    if (!old || n.attrs?.example || old.attrs?.example || !same(n, old)) return inside;
    if (n.type === "survey" || n.type === "reflect") {
      const list = n.type === "survey" ? "questions" : "items", items = n.attrs[list] ?? [], olds = old.attrs[list] ?? [];
      const next = items.map((q) => settleItem(n.type, q, olds.find((x) => x.id === q.id)));
      return next.some((q, i) => q !== items[i]) ? { ...inside, attrs: { ...n.attrs, [list]: next } } : inside;
    }
    if (!how || how !== "cards" && !key[id]) return inside;
    const kept0 = old.attrs?.kept, a = partsOf(old), b = partsOf(how === "cards" ? n : inside), kept = {};
    const rows = b.rows && settle(kept0?.rows, a.rows ?? [], b.rows, b.sort.rows), cols = b.cols && (reworded && how === "one" && places(kept0?.cols, a.cols ?? []).length === b.cols.length ? kept0?.cols : settle(kept0?.cols, a.cols ?? [], b.cols, b.sort.cols));
    if (rows) kept.rows = rows;
    if (cols) kept.cols = cols;
    if (b.each) {
      const place = places(rows, b.rows), wasAt = places(kept0?.rows, a.rows ?? []);
      const each = b.each.map((list, i) => {
        const s = place[i], k = wasAt.indexOf(s);
        return k < 0 ? null : settle(kept0?.each?.[k], a.each?.[s] ?? [], list, "mixed") ?? null;
      });
      if (each.some(Boolean)) kept.each = each;
    }
    if (!kept.rows && !kept.cols && !kept.each) return inside;
    if (key[id]) nextKey[id] = keyLists(key[id], kept, "stored");
    return lists(inside, kept, "stored");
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
var shownEntry = (e) => e.kept ? keyLists(e, e.kept, "shown") : e;
var shownKey = (key) => Object.values(key).some((e) => e?.kept) ? Object.fromEntries(Object.entries(key).map(([id, e]) => [id, e && typeof e === "object" ? shownEntry(e) : e])) : key;
var storedEntry = (e, now) => now?.kept ? keyLists(e, now.kept, "stored") : e;

// src/lib/questions.ts
function shuffle2(list, seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h += 1831565813;
    let t = h;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function mixed(list, seed) {
  const a = shuffle2(list, seed);
  if (a.length > 1 && a.every((x, i) => x === list[i])) a.push(a.shift());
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
function mergeKey(saved, savedKey) {
  const content = shownContent(saved, { key: savedKey }), key = shownKey(savedKey);
  const dropped = [];
  const findDrops = (n) => {
    const k = n.type === "dropgap" ? key[n.attrs?.id] : void 0;
    if (k?.kind === "drop" && k.answer.trim()) dropped.push(k.answer.trim());
    n.content?.forEach(findDrops);
  };
  findDrops(content);
  const extrasOf = (a) => {
    if (Array.isArray(a.extras)) return a.extras;
    const left = [...dropped];
    return (a.words ?? []).filter((w) => {
      const at = left.indexOf(w);
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
  };
  const walk = (n) => {
    const out = { ...n };
    const a = n.attrs ?? {};
    const k = a.id ? key[a.id] : void 0;
    if (n.type === "communicativeActivity" && k?.kind === "activity") return structuredClone(k.node);
    if (n.type === "pdfBox" && a.sealed) {
      const box = key[a.sealed];
      return box?.kind === "activity" ? structuredClone(box.node) : out;
    }
    if (n.type === "mediaBrief") return k?.kind === "brief" ? { type: n.type, attrs: { id: a.id, brief: structuredClone(k.brief) } } : out;
    if (n.type === "picture" && k?.kind === "brief") out.attrs = { ...a, generatedBrief: structuredClone(k.brief) };
    if (k) {
      if (n.type === "gap" && k.kind === "gap") out.attrs = { ...a, answers: k.answers, ...k.also?.length ? { also: k.also } : {}, caseSensitive: !!k.cs, ...k.exact ? { exactForms: true } : {} };
      if ((n.type === "mcq" || n.type === "choice") && (k.kind === "mcq" || k.kind === "multi")) out.attrs = { ...a, correct: k.correct, optFeedback: k.optFb ?? [] };
      if (n.type === "match" && k.kind === "match") {
        const right = a.right ?? [];
        const usedIdx = new Set(k.map);
        out.attrs = {
          id: a.id,
          pairs: (a.left ?? []).map((l, i) => ({ left: l, right: right[k.map[i]] ?? "" })),
          extras: right.filter((_, i) => !usedIdx.has(i))
        };
      }
      if (n.type === "dropgap" && k.kind === "drop") out.attrs = { ...a, answer: k.answer };
      if (n.type === "order" && k.kind === "order") out.attrs = { id: a.id, sentence: k.answer };
      if (n.type === "writing" && k.kind === "writing") out.attrs = { ...a, model: k.model };
      if (n.type === "calendar" && k.kind === "calendar") out.attrs = { ...a, slots: (a.slots ?? []).map((x) => k.examples?.[x.id] ? { ...x, ...k.examples[x.id] } : k.slots[x.id] ? { ...x, answers: k.slots[x.id] } : x), expect: k.expect, review: k.review };
      if (n.type === "clock" && k.kind === "clock") out.attrs = { ...a, answer: k.answer };
      if (n.type === "pq" && k.kind === "pack") out.attrs = { id: a.id, kind: a.kind, data: mergePack(a.kind, a.data ?? {}, k.k) };
      out.attrs = { ...out.attrs, feedback: k.feedback ?? "", hint: k.hint ?? "", ...k.heard ? { heard: k.heard } : {} };
      const richWords = { ...a.richWords ?? {}, ...k.richWords ?? {} };
      if (Object.keys(richWords).length) out.attrs.richWords = richWords;
      if (k.ungraded === true && !k.practise) out.attrs.noCorrectAnswer = true;
      if (a.spellingOverride === true) out.attrs.spellingOverride = true;
    }
    if (n.type === "wordbank") out.attrs = { extras: extrasOf(a), ...a.richWords ? { richWords: a.richWords } : {} };
    if (n.type === "calendar" && a.id) {
      const p = key["cal-" + a.id];
      if (p?.kind === "activity" && p.node.attrs?.free) out.attrs = { ...out.attrs ?? a, pair: { free: structuredClone(p.node.attrs.free), ...p.node.attrs.off ? { off: true } : {} } };
    }
    if (n.content) out.content = n.content.map(walk);
    return out;
  };
  return walk(content);
}
export {
  mergeKey,
  shownContent,
  shownKey,
  splitKey,
  storedEntry
};
