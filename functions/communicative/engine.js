// Generated from src/communicative. Run node scripts/sync-communicative-engine.mjs.
// src/communicative/passWrite.ts
var PASS_LINES = { min: 2, max: 12, standard: 6 };
var PASS_LINE_LENGTH = 240;
var passLines = (c) => {
  const n = Number(c.settings.passLines ?? PASS_LINES.standard);
  return Number.isInteger(n) ? Math.min(PASS_LINES.max, Math.max(PASS_LINES.min, n)) : PASS_LINES.standard;
};
var starterOf = (c, n) => {
  const starters = c.items.map((item) => item.title.trim()).filter(Boolean);
  return starters.length ? starters[n % starters.length] : "";
};
function validatePassWrite(c) {
  const n = c.settings.passLines, out = [];
  if (n !== void 0 && (!Number.isInteger(n) || n < PASS_LINES.min || n > PASS_LINES.max)) out.push({ field: "passLines", message: `Choose ${PASS_LINES.min} to ${PASS_LINES.max} lines for each story.` });
  c.items.forEach((item, k) => {
    if (item.picture?.src && !item.title.trim()) out.push({ field: `items.${k}.title`, message: `Write opening line ${k + 1} in words. Pass and write shows words, not pictures.` });
  });
  return out;
}
function startPassWrite(c, s) {
  s.passOrder = s.people.map((p) => p.id);
  s.stories = s.passOrder.map((_, n) => ({ id: `story-${n + 1}`, starter: starterOf(c, n), lines: [] }));
  s.passed = [];
  s.round = 0;
  s.completed = [];
}
function heldStory(s, learnerId) {
  const order = s.passOrder ?? [], at = order.indexOf(learnerId);
  if (at < 0 || !s.stories?.length) return void 0;
  return s.stories[((at - s.round) % order.length + order.length) % order.length];
}
var passWriteFinished = (c, s) => !!s.passOrder && s.round >= passLines(c);
function nextRound(c, s) {
  s.round++;
  s.passed = [];
  if (passWriteFinished(c, s)) s.completed = [...s.passOrder ?? []];
}
function writeLine(c, s, actorId, text, round) {
  if (!s.passOrder?.includes(actorId)) throw new Error("These stories started before you joined. You\u2019ll see them all at the end.");
  if (passWriteFinished(c, s)) throw new Error("All the stories are finished.");
  if (round !== s.round) throw new Error("The stories have moved on. Read your new line.");
  if (s.passed?.includes(actorId)) throw new Error("You\u2019ve passed this story on. Wait for the next one.");
  const line = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  if (!line) throw new Error("Write your line first.");
  if (line.length > PASS_LINE_LENGTH) throw new Error(`Keep your line to ${PASS_LINE_LENGTH} characters.`);
  const story = heldStory(s, actorId);
  story.lines.push({ by: actorId, text: line });
  s.passed = [...s.passed ?? [], actorId];
  if (s.passOrder.every((id) => s.passed.includes(id))) nextRound(c, s);
}
function passStoriesOn(c, s) {
  if (!s.passOrder) throw new Error("Start the activity first.");
  if (passWriteFinished(c, s)) throw new Error("All the stories are finished.");
  nextRound(c, s);
}
function passWriteForLearner(c, s, out, learnerId) {
  out.passed = (s.passed ?? []).filter((id) => id === learnerId);
  if (s.phase === "revealed") return;
  const held = !passWriteFinished(c, s) ? heldStory(s, learnerId) : void 0;
  const last = held?.lines.at(-1);
  out.stories = held ? [{ id: held.id, starter: last ? "" : held.starter, lines: last ? [{ by: last.by === learnerId ? learnerId : "", text: last.text }] : [], hidden: Math.max(0, held.lines.length - 1) + (last && held.starter ? 1 : 0) }] : [];
}

// src/communicative/tiles.ts
var tileGrid = (c) => {
  const rows = c.settings.tileRows ?? 3, cols = c.settings.tileCols ?? 3;
  const ok = (n) => n === 2 || n === 3 || n === 4;
  return ok(rows) && ok(cols) ? { rows, cols } : { rows: 3, cols: 3 };
};
var tilePairsNeeded = (rows, cols) => rows * (cols - 1) + (rows - 1) * cols;
var norm = (v) => v.trim().toLocaleLowerCase().replace(/\s+/g, " ");
function validateTiles(c) {
  const out = [], { rows, cols } = tileGrid(c), need = tilePairsNeeded(rows, cols);
  if (c.items.length !== need) out.push({ field: "items", message: `A ${rows} \xD7 ${cols} set of tiles needs ${need} pairs. You have ${c.items.length}.` });
  c.items.forEach((item, n) => {
    if (!item.title.trim() || !item.match?.trim()) out.push({ field: `items.${n}.match`, message: `Pair ${n + 1} needs a word on both sides.` });
  });
  return out;
}
function turned(edges, turns) {
  const k = (turns % 4 + 4) % 4;
  return [0, 1, 2, 3].map((i) => edges[(i - k + 4) % 4] ?? "");
}
function solvedTiles(c) {
  const { rows, cols } = tileGrid(c), tiles = Array.from({ length: rows * cols }, () => ["", "", "", ""]);
  let k = 0;
  const place = (a, aSide, b, bSide) => {
    const item = c.items[k], flip = k % 2 === 1;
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
function dealTiles(c, random) {
  const { rows, cols } = tileGrid(c), count = rows * cols, tileMap = {};
  for (let at = 0; at < count; at++) {
    let id = "";
    for (let tries = 0; tries < 32 && (!id || tileMap[id]); tries++) id = "t" + Math.floor(random() * 4294967295).toString(36) + Math.floor(random() * 4294967295).toString(36);
    if (tileMap[id]) throw new Error("Shuffle the tiles again.");
    tileMap[id] = { at, offset: Math.floor(Math.max(0, Math.min(0.999999, random())) * 4) };
  }
  const ids = Object.keys(tileMap), places = [...ids];
  for (let i = places.length - 1; i > 0; i--) {
    const j = Math.floor(Math.max(0, Math.min(0.999999, random())) * (i + 1));
    [places[i], places[j]] = [places[j], places[i]];
  }
  return { tileMap, tilePlaces: places, tileTurns: Object.fromEntries(ids.map((id) => [id, 0])), tileChecks: {} };
}
function tileFaces(c, s) {
  const fromItems = c.items.filter((item) => item.tileEdges?.length === 4);
  if (fromItems.length) return Object.fromEntries(fromItems.map((item) => [item.id, item.tileEdges]));
  const solved = solvedTiles(c);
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
function checkTileEdges(c, s) {
  const { rows, cols } = tileGrid(c), faces = tileFaces(c, s), places = s.tilePlaces ?? [];
  const pairs = new Set(c.items.flatMap((item) => [`${norm(item.title)}\0${norm(item.match ?? "")}`, `${norm(item.match ?? "")}\0${norm(item.title)}`]));
  return Object.fromEntries(touchingEdges(rows, cols).map((e) => {
    const a = shownEdges(faces, s, places[e.a])[e.aSide], b = shownEdges(faces, s, places[e.b])[e.bSide];
    return [e.key, !!a.trim() && !!b.trim() && pairs.has(`${norm(a)}\0${norm(b)}`)];
  }));
}
function moveTile(s, tileId, to) {
  const places = s.tilePlaces ?? [], from = places.indexOf(String(tileId));
  if (from < 0 || !Number.isInteger(to) || to < 0 || to >= places.length) throw new Error("Choose a tile and a place on the grid.");
  const next = [...places];
  [next[from], next[to]] = [next[to], next[from]];
  s.tilePlaces = next;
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
function checkTiles(c, s) {
  s.tileChecks = checkTileEdges(c, s);
  s.checked = true;
  s.correct = Object.values(s.tileChecks).every(Boolean);
  if (s.correct) s.completed = s.people.map((p) => p.id);
}
function solveTiles(c, s) {
  const places = [], turns = {};
  for (const [id, t] of Object.entries(s.tileMap ?? {})) {
    places[t.at] = id;
    turns[id] = (4 - t.offset) % 4;
  }
  if (places.length) {
    s.tilePlaces = places;
    s.tileTurns = turns;
    s.tileChecks = checkTileEdges(c, s);
    s.checked = true;
    s.correct = true;
  }
}
function tilesForLearner(c, s) {
  const faces = tileFaces(c, s);
  return Object.keys(faces).sort().map((id) => ({ id, title: "", tileEdges: faces[id] }));
}

// src/communicative/snap.ts
var snapPenalty = (c) => c.settings.snapPenalty === "wait" || c.settings.snapPenalty === "none" ? c.settings.snapPenalty : "card";
var SNAP_CARDS = { min: 6, max: 80 };
var norm2 = (v) => v.trim().toLocaleLowerCase().replace(/\s+/g, " ");
var snapGroup = (item) => [item.title, ...item.options ?? []].map((v) => v.trim()).filter(Boolean);
var snapCardCount = (c) => c.items.reduce((n, item) => n + snapGroup(item).length, 0);
function validateSnap(c) {
  const out = [], seen = /* @__PURE__ */ new Map();
  if (c.items.length < 2) out.push({ field: "items", message: "Add at least two groups of cards." });
  if (!c.items.some((item) => snapGroup(item).length >= 2)) out.push({ field: "items", message: "Give at least one group two or more matching cards." });
  const count = snapCardCount(c);
  if (count < SNAP_CARDS.min || count > SNAP_CARDS.max) out.push({ field: "items", message: `Use ${SNAP_CARDS.min} to ${SNAP_CARDS.max} cards. You have ${count}.` });
  c.items.forEach((item, n) => {
    if (!item.title.trim()) out.push({ field: `items.${n}.title`, message: `Write the first card in group ${n + 1}.` });
    for (const card of snapGroup(item)) {
      const was = seen.get(norm2(card));
      if (was !== void 0 && !out.some((o) => o.field === "items.same")) out.push({ field: "items.same", message: `\u201C${card}\u201D is in more than one place. Give every card its own words.` });
      seen.set(norm2(card), n);
    }
  });
  const p = c.settings.snapPenalty;
  if (p !== void 0 && !["card", "wait", "none"].includes(p)) out.push({ field: "snapPenalty", message: "Choose what a wrong Snap costs." });
  return out;
}
function dealSnap(c, random) {
  const r = () => Math.max(0, Math.min(0.999999, random()));
  const snapCards = {};
  const left = {};
  c.items.forEach((item) => {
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
    const same = last && left[last]?.length && r() < 0.36;
    const others = groups.filter((g2) => g2 !== last);
    const pool = same ? [last] : others.length ? others : groups;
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
  const a = groupOf(s, pile[pile.length - 1].id), b = groupOf(s, pile[pile.length - 2].id);
  return !!a && a === b;
}
function turnSnapCard(s) {
  const deck = s.snapDeck ?? [];
  if (!deck.length) throw new Error("Every card has turned over.");
  const id = deck[0], card = s.snapCards?.[id];
  if (!card) throw new Error("Shuffle the cards again.");
  s.snapDeck = deck.slice(1);
  s.snapPile = [...s.snapPile ?? [], { id, text: card.text }];
  s.snapTurned = (s.snapTurned ?? 0) + 1;
  s.snapLeft = s.snapDeck.length;
  if (!s.snapDeck.length && !snapMatches(s)) s.phase = "ended";
}
function callSnap(c, s, who, scoreId, at, nameOf) {
  if (!Number.isInteger(at)) throw new Error("Wait for the next card.");
  if (s.snapLast?.ok && s.snapLast.at === at) throw new Error(`Too late. ${nameOf(s.snapLast.by)} called Snap first.`);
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
  const penalty = snapPenalty(c);
  s.snapWrong = { ...s.snapWrong, [who]: (s.snapWrong?.[who] ?? 0) + 1 };
  if (penalty === "card" && (s.scores[scoreId] ?? 0) > 0) s.scores = { ...s.scores, [scoreId]: s.scores[scoreId] - 1 };
  if (penalty === "wait") s.snapOut = [.../* @__PURE__ */ new Set([...s.snapOut ?? [], who])];
  s.snapLast = { by: who, ok: false, at, penalty };
}
function snapForLearner(out) {
  delete out.snapDeck;
  delete out.snapCards;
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
var pick = (v, list, fallback) => list.some((x) => x.v === v) ? v : fallback;
var counterLinks = (c) => pick(c.settings.counterLinks, COUNTER_LINKS, "touching");
var counterOccupied = (c) => pick(c.settings.counterOccupied, COUNTER_OCCUPIED, "block");
var counterWin = (c) => pick(c.settings.counterWin, COUNTER_WIN, "finish");
var counterAccept = (c) => pick(c.settings.counterAccept, COUNTER_ACCEPT, "most");
var counterCount = (c) => {
  const n = Number(c.settings.counterCount ?? 1);
  return n === 2 || n === 3 ? n : 1;
};
var counterTarget = (c) => {
  const n = Number(c.settings.counterPoints ?? 5);
  return Number.isInteger(n) && n >= 2 && n <= 50 ? n : 5;
};
var counterCols = (c) => {
  const n = Number(c.settings.counterCols);
  return Number.isInteger(n) && n >= 2 && n <= 6 ? n : Math.min(6, Math.max(2, Math.ceil(Math.sqrt(c.items.length))));
};
var counterSpot = (c, n) => ({ row: Math.floor(n / counterCols(c)), col: n % counterCols(c) });
var lineKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;
function counterLines(c) {
  const ids = c.items.map((i) => i.id), mode = counterLinks(c);
  if (mode === "own") {
    const known = new Set(ids), out2 = /* @__PURE__ */ new Map();
    for (const line of c.settings.counterLines ?? []) {
      const [a, b] = String(line).split("|");
      if (a && b && a !== b && known.has(a) && known.has(b)) out2.set(lineKey(a, b), [a, b]);
    }
    return [...out2.values()];
  }
  const out = [];
  ids.forEach((a, n) => ids.forEach((b, k) => {
    if (k <= n) return;
    const p = counterSpot(c, n), q = counterSpot(c, k), dr = Math.abs(p.row - q.row), dc = Math.abs(p.col - q.col);
    if (mode === "diagonal" ? Math.max(dr, dc) === 1 : dr + dc === 1) out.push([a, b]);
  }));
  return out;
}
function linkedTo(c, id) {
  return counterLines(c).flatMap(([a, b]) => a === id ? [b] : b === id ? [a] : []);
}
var startSpaces = (c) => {
  const s = c.items.filter((i) => i.special === "start").map((i) => i.id);
  return s.length ? s : c.items.slice(0, 1).map((i) => i.id);
};
var finishSpaces = (c) => c.items.filter((i) => i.special === "finish").map((i) => i.id);
function validateCounters(c) {
  const out = [];
  if (c.items.length < COUNTER_SPACES.min || c.items.length > COUNTER_SPACES.max) out.push({ field: "items", message: `Use ${COUNTER_SPACES.min} to ${COUNTER_SPACES.max} spaces. You have ${c.items.length}.` });
  if (!c.items.some((i) => i.special === "start")) out.push({ field: "items", message: "Make one space Start." });
  if (counterWin(c) !== "points" && !finishSpaces(c).length) out.push({ field: "items", message: "Make one space Finish, or win by accepted moves." });
  c.items.forEach((item, n) => {
    if (!item.special && !item.title.trim() && !item.picture?.src) out.push({ field: `items.${n}.title`, message: `Write the language for space ${n + 1}, or add a picture.` });
  });
  if (c.settings.counterPoints !== void 0 && counterTarget(c) !== c.settings.counterPoints) out.push({ field: "counterPoints", message: "Choose 2 to 50 accepted moves to win." });
  if (counterWin(c) !== "points" && finishSpaces(c).length && c.items.some((i) => i.special === "start")) {
    const seen = new Set(startSpaces(c)), todo = [...seen];
    while (todo.length) for (const next of linkedTo(c, todo.pop())) if (!seen.has(next)) {
      seen.add(next);
      todo.push(next);
    }
    if (!finishSpaces(c).some((id) => seen.has(id))) out.push({ field: "counterLines", message: "Join the spaces with lines so a counter can get from Start to Finish." });
  } else if (counterLines(c).length === 0 && c.items.length) out.push({ field: "counterLines", message: "Draw at least one line between two spaces." });
  return out;
}
var countersOf = (c, playerId) => Array.from({ length: counterCount(c) }, (_, n) => `${playerId}:${n + 1}`);
var ownerOf = (counter) => counter.slice(0, counter.lastIndexOf(":"));
var startFor = (c, s, playerId) => {
  const starts = startSpaces(c), n = Math.max(0, s.people.findIndex((p) => p.id === playerId));
  return starts[n % starts.length] ?? "";
};
function counterPlaces(c, s) {
  const out = {};
  for (const p of s.people) for (const id of countersOf(c, p.id)) out[id] = s.counters?.[id] ?? startFor(c, s, p.id);
  return out;
}
function startCounters(c, people) {
  return { counters: counterPlaces(c, { people, counters: {} }), counterMove: null, counterLast: null, counterWinner: null };
}
function counterTargets(c, s, counter) {
  const places = counterPlaces(c, s), at = places[counter], owner = ownerOf(counter);
  if (!at || counterWin(c) === "all" && finishSpaces(c).includes(at)) return [];
  const rule = counterOccupied(c);
  return linkedTo(c, at).filter((to) => {
    const there = Object.entries(places).filter(([id, where]) => where === to && id !== counter).map(([id]) => id);
    if (!there.length || rule === "share") return true;
    if (rule === "block") return false;
    return there.every((id) => ownerOf(id) !== owner);
  });
}
function proposeCounter(c, s, mover, counter, to, seq) {
  if (typeof counter !== "string" || typeof to !== "string" || ownerOf(counter) !== mover || !countersOf(c, mover).includes(counter)) throw new Error("Choose one of your counters.");
  if (s.counterMove && Object.keys(s.counterMove.votes).length) throw new Error("Wait for the group to answer.");
  if (!counterTargets(c, s, counter).includes(to)) throw new Error("Choose a space this counter can move to.");
  s.counterMove = { id: seq, by: mover, counter, from: counterPlaces(c, s)[counter], to, votes: {} };
}
var counterVoters = (s, mover) => s.people.filter((p) => p.id !== mover).map((p) => p.id);
function voteCounter(c, s, voter, teacher, moveId, accept) {
  const move = s.counterMove;
  if (!move || move.id !== moveId) throw new Error("That move has changed. Look at the board again.");
  if (typeof accept !== "boolean") throw new Error("Accept the move, or choose Not yet.");
  let decided = null;
  if (teacher) decided = accept;
  else {
    if (voter === move.by) throw new Error("Your group decides about your move.");
    move.votes = { ...move.votes, [voter]: accept };
    const voters = counterVoters(s, move.by), rule = counterAccept(c);
    const yes = voters.filter((id) => move.votes[id] === true).length, no = voters.filter((id) => move.votes[id] === false).length;
    if (rule === "all") decided = no > 0 ? false : yes === voters.length ? true : null;
    else if (rule === "most") decided = yes * 2 > voters.length ? true : (voters.length - no) * 2 <= voters.length ? false : null;
  }
  if (decided === null) return null;
  settleCounter(c, s, decided);
  return decided;
}
function settleCounter(c, s, ok) {
  const move = s.counterMove;
  s.counterMove = null;
  if (!ok) {
    s.counterLast = { by: move.by, counter: move.counter, to: move.to, ok: false };
    return;
  }
  const places = counterPlaces(c, s), bumped = [];
  if (counterOccupied(c) === "bump") {
    for (const [id, where] of Object.entries(places)) if (where === move.to && ownerOf(id) !== move.by) {
      places[id] = startFor(c, s, ownerOf(id));
      bumped.push(id);
    }
  }
  places[move.counter] = move.to;
  s.counters = places;
  const owner = s.people.find((p) => p.id === move.by), scoreId = owner?.teamId ?? move.by;
  s.scores = { ...s.scores, [scoreId]: (s.scores[scoreId] ?? 0) + 1 };
  s.counterLast = { by: move.by, counter: move.counter, to: move.to, ok: true, ...bumped.length ? { bumped } : {} };
  const finish = finishSpaces(c), win = counterWin(c);
  const won = win === "points" ? s.scores[scoreId] >= counterTarget(c) : win === "all" ? countersOf(c, move.by).every((id) => finish.includes(places[id])) : finish.includes(move.to);
  if (won) {
    s.counterWinner = move.by;
    s.phase = "ended";
  }
}
function cancelCounter(s, who, teacher) {
  if (!s.counterMove) throw new Error("There is no move to take back.");
  if (!teacher && s.counterMove.by !== who) throw new Error("Only the player who chose the move can take it back.");
  s.counterMove = null;
}

// src/communicative/model.ts
var ACTIVITY_KINDS = ["board", "bingo", "dominoes", "memory", "strips", "cue", "survey", "findSomeone", "ranking", "opinion", "spot", "taboo", "speaking", "guessChart", "languageMaze", "logicGrid", "formFill", "passWrite", "tiles", "snap", "counters"];
var ACTIVITY_LABELS = {
  board: "Board game",
  bingo: "Bingo",
  dominoes: "Dominoes",
  memory: "Pelmanism",
  strips: "Strip story",
  cue: "Cue cards",
  survey: "Survey",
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
  passWrite: "Pass and write",
  tiles: "Four-sided tiles",
  snap: "Snap",
  counters: "Counters on a board"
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
function validateActivity(c) {
  const out = [];
  const issue = (field, message) => out.push({ field, message });
  if (!c.id) issue("id", "Save the activity before starting.");
  if (new Set(c.items.map((i) => i.id)).size !== c.items.length || c.items.some((i) => !i.id)) issue("items", "Give each item its own identifier.");
  c.items.forEach((i, n) => {
    const hasRichPicture = (nodes = []) => nodes.some((n2) => ["picture", "image"].includes(n2.type ?? "") && !!n2.attrs?.src || ["phonCard", "ipa"].includes(n2.type ?? "") && !!(n2.attrs?.sound || n2.attrs?.text) || hasRichPicture(n2.content));
    if (c.kind !== "speaking" && c.kind !== "passWrite" && c.kind !== "snap" && c.kind !== "counters" && !i.title.trim() && !plainText(i.content) && !hasRichPicture(i.content) && !i.picture?.src) issue(`items.${n}`, `Add text or a picture to item ${n + 1}.`);
    if (i.matchPicture?.src && !i.matchPicture.alt.trim()) issue(`items.${n}.matchPicture`, `Describe the matching picture in pair ${n + 1}.`);
    if (i.picture?.src && !i.picture.alt.trim()) issue(`items.${n}.picture`, `Describe the picture in item ${n + 1}.`);
  });
  if (c.settings.printCards !== void 0 && (!Number.isInteger(c.settings.printCards) || c.settings.printCards < 1 || c.settings.printCards > 100)) issue("printCards", "Choose between 1 and 100 printed cards.");
  if (c.kind === "board") c.items.forEach((item, n) => {
    if (item.special === "back" && (!Number.isInteger(item.move ?? 2) || (item.move ?? 2) < 1 || (item.move ?? 2) > 99)) issue(`items.${n}.move`, "Choose between 1 and 99 squares to move back.");
  });
  if (c.kind === "board") {
    const { min, max } = boardSquares(c.settings.boardStyle);
    if (c.items.length < min || c.items.length > max) issue("items", `This board style takes ${min} to ${max} squares. You have ${c.items.length}.`);
  }
  if (c.kind === "bingo") {
    const size = c.settings.gridSize ?? 4;
    if (![3, 4, 5].includes(size)) issue("gridSize", "Choose a 3 \xD7 3, 4 \xD7 4 or 5 \xD7 5 card.");
    if (c.items.length <= size * size) issue("items", `A ${size} \xD7 ${size} card needs at least ${size * size + 1} items, so every learner gets a different card. You have ${c.items.length}.`);
    if (c.settings.freeCentre && size === 4) issue("freeCentre", "Use a 3 \xD7 3 or 5 \xD7 5 card for a free centre.");
  }
  if (["dominoes", "memory"].includes(c.kind)) {
    if (c.items.length < 2) issue("items", "Add at least two matching pairs.");
    c.items.forEach((i, n) => {
      if (!i.match?.trim() && !i.matchPicture?.src) issue(`items.${n}.match`, `Pair ${n + 1} needs its other half. Add the word or picture it matches under \u201CPairs\u201D.`);
    });
  }
  if (c.kind === "strips" && c.items.length < 2) issue("items", "Add at least two strips in their correct order.");
  if (c.kind === "ranking") {
    if (c.items.length < 4 || c.items.length > 12) issue("items", "Use between 4 and 12 items.");
    if (c.settings.layout === "diamond" && c.items.length !== 9) issue("layout", "Diamond 9 needs exactly nine items.");
  }
  if (c.kind === "findSomeone" && (c.items.length < 6 || c.items.length > 16)) issue("items", "Use between 6 and 16 prompts.");
  if (c.kind === "guessChart") {
    if (c.items.length < 4 || c.items.length > 12) issue("items", "Use between 4 and 12 things to write.");
    c.items.forEach((item, n) => {
      if (!item.title.trim()) issue(`items.${n}.title`, `Write a prompt for thing ${n + 1}.`);
    });
  }
  if (["cue", "taboo", "survey", "opinion"].includes(c.kind) && !c.items.length) issue("items", "Add at least one item.");
  if (c.kind === "taboo") c.items.forEach((i, n) => {
    if ((i.taboo?.length ?? 0) > 5) issue(`items.${n}.taboo`, "Use up to five taboo words.");
  });
  if (c.kind === "survey") c.items.forEach((i, n) => {
    if ((i.options?.length ?? 0) < 2 || i.options?.some((x) => !x.trim()) || new Set(i.options?.map((x) => x.trim())).size !== i.options?.length) issue(`items.${n}.options`, `Add at least two different answers to question ${n + 1}, without blank lines.`);
  });
  if (c.kind === "taboo" && (!Number.isInteger(c.settings.seconds ?? 60) || (c.settings.seconds ?? 60) < 15 || (c.settings.seconds ?? 60) > 180)) issue("seconds", "Choose a turn from 15 seconds to 3 minutes.");
  if (c.kind === "speaking" && c.settings.timerDirection !== "up" && (!Number.isFinite(c.settings.seconds ?? 60) || (c.settings.seconds ?? 60) < 5 || (c.settings.seconds ?? 60) > 3600)) issue("seconds", "Choose a time from 5 seconds to 60 minutes.");
  if (c.kind === "spot") {
    if (c.settings.versions?.length !== 2 || c.settings.versions.some((v) => !v.name.trim() || !v.picture.src)) issue("versions", "Add and name both pictures.");
    if (!c.settings.differences?.length) issue("differences", "Mark at least one difference on picture B.");
    if (c.settings.differences?.some((d) => !Number.isFinite(d.x) || !Number.isFinite(d.y) || d.x < 0 || d.x > 100 || d.y < 0 || d.y > 100 || !(d.radius > 0))) issue("differences", "Keep every difference inside the picture.");
  }
  if (c.kind === "languageMaze") {
    const cols = c.settings.mazeCols ?? 5, path = c.settings.mazePath ?? [];
    if (!Number.isInteger(cols) || cols < 2 || cols > 8 || c.items.length < 4 || c.items.length > 64 || c.items.length % cols) issue("mazeCols", "Use a complete grid with 2 to 8 columns and 4 to 64 cells.");
    if (path.length < 2 || new Set(path).size !== path.length || path.some((id) => !c.items.some((i) => i.id === id)) || path[0] !== mazeStart(c) || path.at(-1) !== mazeFinish(c) || path.some((id, n) => n > 0 && !mazeAdjacent(c, path[n - 1], id))) issue("mazePath", "Choose one continuous correct path from Start to Finish, using touching cells.");
  }
  if (c.kind === "logicGrid") {
    const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [], key = c.settings.logicSolution ?? [];
    if (rows.length < 2 || cols.length < 2 || rows.length > 8 || cols.length > 8 || [...rows, ...cols].some((x) => !x.trim()) || new Set(rows).size !== rows.length || new Set(cols).size !== cols.length) issue("logicRows", "Add 2 to 8 different row labels and 2 to 8 different column labels.");
    if (!c.items.length) issue("items", "Add at least one clue.");
    if (key.length && (key.length !== rows.length || key.some((n) => !Number.isInteger(n) || n < 0 || n >= cols.length))) issue("logicSolution", "Choose a correct column for every row, or leave the answer key empty.");
  }
  if (c.kind === "formFill") {
    if (!c.items.length || c.items.length > 30) issue("items", "Use between 1 and 30 fields.");
    c.items.forEach((item, n) => {
      if (["tick", "choice"].includes(item.fieldKind ?? "") && ((item.options?.length ?? 0) < 2 || item.options?.some((x) => !x.trim()) || new Set(item.options).size !== item.options?.length)) issue(`items.${n}.options`, "Add at least two different options for each choice or tick-box field.");
    });
  }
  if (c.kind === "passWrite") out.push(...validatePassWrite(c));
  if (c.kind === "tiles") out.push(...validateTiles(c));
  if (c.kind === "snap") out.push(...validateSnap(c));
  if (c.kind === "counters") out.push(...validateCounters(c));
  return out;
}
var mazeStart = (c) => c.settings.mazeStart || c.items[0]?.id || "";
var mazeFinish = (c) => c.settings.mazeFinish || c.items.at(-1)?.id || "";
function mazeAdjacent(c, from, to) {
  const a = c.items.findIndex((i) => i.id === from), b = c.items.findIndex((i) => i.id === to), cols = c.settings.mazeCols ?? 5;
  if (a < 0 || b < 0 || a === b) return false;
  const dx = Math.abs(a % cols - b % cols), dy = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  return c.settings.mazeDiagonal ? Math.max(dx, dy) === 1 : dx + dy === 1;
}
var hasActivityKey = (c) => c.settings.hasAnswerKey ?? (c.kind === "languageMaze" || ["strips", "dominoes", "memory", "bingo", "spot", "guessChart", "tiles"].includes(c.kind) || c.kind === "logicGrid" && !!c.settings.logicSolution?.length || c.kind === "formFill" && c.items.some((i) => i.accepted?.some((a) => a.trim())));
function plainText(nodes = []) {
  return nodes.map((n) => n.text ?? plainText(n.content)).join(" ").replace(/\s+/g, " ").trim();
}
function sameActivityPictureFrame(a, b) {
  return (a?.src ?? "") === (b?.src ?? "") && (a?.fit ?? "cover") === (b?.fit ?? "cover") && (a?.position ?? "50% 50%") === (b?.position ?? "50% 50%");
}
function configFromNode(node) {
  const attrs = node.attrs ?? {};
  const kind = ACTIVITY_KINDS.includes(attrs.kind) ? attrs.kind : "cue";
  const config = {
    id: String(attrs.id ?? ""),
    kind,
    instruction: String(attrs.instruction ?? ""),
    settings: { mode: "class", ...["ranking", "opinion", "cue", "findSomeone", "survey", "speaking", "passWrite"].includes(kind) ? { noCorrectAnswer: true } : {}, ...attrs.settings },
    items: (node.content ?? []).map((card, n) => ({
      ...card.attrs,
      id: String(card.attrs?.activityItemId ?? `${attrs.id}:${n}`),
      title: String(card.attrs?.title || plainText(card.content)),
      content: card.content
      // an empty title falls back to the card's text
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
function bingoCards(c, people, random = Math.random) {
  const size = c.settings.gridSize ?? 4, count = size * size;
  if (c.items.length <= count) throw new Error(`Bingo needs more than ${count} items.`);
  if (people.length > 500) throw new Error("Use no more than 500 Bingo cards in one set.");
  const used = /* @__PURE__ */ new Set(), cards = {};
  for (const person of people) {
    let card = [], signature = "";
    for (let attempt = 0; attempt < 1e3; attempt++) {
      card = shuffled(c.items.map((i) => i.id), random).slice(0, count);
      if (c.settings.freeCentre && size % 2) card[Math.floor(count / 2)] = "__free__";
      signature = card.join("\0");
      if (!used.has(signature)) break;
      if (attempt === 999) throw new Error("Could not make different cards. Shuffle the cards again.");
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
  let lines = 0;
  for (let row = 0; row < size; row++) if (Array.from({ length: size }, (_, col) => on(row * size + col)).every(Boolean)) lines++;
  for (let col = 0; col < size; col++) if (Array.from({ length: size }, (_, row) => on(row * size + col)).every(Boolean)) lines++;
  if (Array.from({ length: size }, (_, n) => on(n * size + n)).every(Boolean)) lines++;
  if (Array.from({ length: size }, (_, n) => on(n * size + size - n - 1)).every(Boolean)) lines++;
  return { valid: !uncalled.length && (rule === "full" ? card.every((_, n) => on(n)) : lines >= (rule === "twoLines" ? 2 : 1)), lines, uncalled };
}
function dominoTiles(items) {
  return items.map((item, n) => ({ id: item.id, left: item.match ?? "", leftPicture: item.matchPicture, rightPicture: items[(n + 1) % items.length]?.picture, right: items[(n + 1) % items.length]?.title ?? "", leftPair: item.id, rightPair: items[(n + 1) % items.length]?.id ?? "" }));
}
function checkDominoes(items, order) {
  if (order.length !== items.length || new Set(order).size !== items.length) return false;
  const tiles = new Map(dominoTiles(items).map((t) => [t.id, t]));
  return order.every((id, n) => !!tiles.get(id) && (n === 0 || tiles.get(order[n - 1]).rightPair === tiles.get(id).leftPair));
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
  const spread = style === "spiral" ? 1.5 : wide && style !== "ladders" && count > 16 ? 1.7 : 1;
  const cols = Math.ceil(Math.sqrt(count * spread)), rows = Math.ceil(count / cols);
  const cells = [];
  if (style === "spiral") {
    let left = 1, right = cols, top = 1, bottom = rows;
    while (left <= right && top <= bottom) {
      for (let col = left; col <= right; col++) cells.push({ row: top, col });
      top++;
      for (let row = top; row <= bottom; row++) cells.push({ row, col: right });
      right--;
      if (top <= bottom) {
        for (let col = right; col >= left; col--) cells.push({ row: bottom, col });
        bottom--;
      }
      if (left <= right) {
        for (let row = bottom; row >= top; row--) cells.push({ row, col: left });
        left++;
      }
    }
  } else for (let n = 0; n < count; n++) {
    const row = Math.floor(n / cols), col = n % cols;
    cells.push({ row: rows - row, col: row % 2 === 0 ? col + 1 : cols - col });
  }
  return { cols, rows, cells: cells.slice(0, count) };
}
var boardMoverOf = (mover) => mover === "coin" ? "coin" : "die";
var BOARD_RULE = {
  die: "Roll the die. Move forward the number you roll.",
  coin: "Flip the coin. Heads moves 1 square. Tails moves 2 squares."
};
var BOARD_SQUARES = {
  snake: { min: 4, max: 100 },
  ladders: { min: 10, max: 100 },
  spiral: { min: 12, max: 40 },
  track: { min: 12, max: 36 },
  ring: { min: 12, max: 36 },
  circles: { min: 8, max: 24 },
  border: { min: 12, max: 36 }
};
var boardSquares = (style) => BOARD_SQUARES[boardStyleOf(style)];
var boardStyleOf = (style) => style === "spiral" || style === "ladders" || style === "track" || style === "circles" || style === "ring" || style === "border" ? style : "snake";
var FREE_BOARDS = ["track", "circles", "ring", "border"];
var BOARD_W = 1e3;
var BOARD_H = 680;
function boardSpots(count, style) {
  const n = Math.max(2, count);
  if (style === "border") {
    let cols = 4, rows = 3;
    for (cols = 4; cols < 30; cols++) {
      rows = Math.max(3, Math.round(cols * BOARD_H / BOARD_W));
      if (2 * cols + 2 * (rows - 2) >= n) break;
    }
    const cw = BOARD_W / cols, ch = BOARD_H / rows, out = [];
    const push = (c, r) => out.push({ x: c * cw + cw / 2, y: r * ch + ch / 2, w: cw - 6, h: ch - 6, angle: 0, round: false });
    for (let c = 0; c < cols; c++) push(c, 0);
    for (let r = 1; r < rows; r++) push(cols - 1, r);
    for (let c = cols - 2; c >= 0; c--) push(c, rows - 1);
    for (let r = rows - 2; r >= 1; r--) push(0, r);
    return out.slice(0, count);
  }
  if (style === "ring") return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i + 0.5) / n * Math.PI * 2;
    return { x: 500 + 360 * Math.cos(angle), y: 340 + 230 * Math.sin(angle), w: Math.hypot(233 * Math.cos(angle), 176 * Math.sin(angle)) * 0.68, h: Math.min(88, Math.hypot(360 * Math.sin(angle), 230 * Math.cos(angle)) * Math.PI * 2 / n * 0.68), angle: Math.atan2(176 * Math.sin(angle), 233 * Math.cos(angle)) * 180 / Math.PI, round: false };
  });
  const cx = BOARD_W / 2, cy = BOARD_H / 2;
  const R = style === "track" ? 230 : 0, straight = style === "track" ? 400 : 0;
  const pts = [];
  if (style === "track") {
    const per = 2 * straight + 2 * Math.PI * R;
    for (let i = 0; i < n; i++) {
      let d2 = i / n * per - straight / 2;
      if (d2 < 0) d2 += per;
      let x, y, a;
      if (d2 < straight) {
        x = cx - straight / 2 + d2;
        y = cy - R;
        a = 0;
      } else if (d2 < straight + Math.PI * R) {
        const t = (d2 - straight) / R - Math.PI / 2;
        x = cx + straight / 2 + R * Math.cos(t);
        y = cy + R * Math.sin(t);
        a = t + Math.PI / 2;
      } else if (d2 < 2 * straight + Math.PI * R) {
        x = cx + straight / 2 - (d2 - straight - Math.PI * R);
        y = cy + R;
        a = Math.PI;
      } else {
        const t = (d2 - 2 * straight - Math.PI * R) / R + Math.PI / 2;
        x = cx - straight / 2 + R * Math.cos(t);
        y = cy + R * Math.sin(t);
        a = t + Math.PI / 2;
      }
      pts.push({ x, y, a });
    }
    const len = per / n;
    return pts.map((p) => ({ x: p.x, y: p.y, w: Math.max(40, len - 6), h: 118, angle: p.a * 180 / Math.PI, round: false }));
  }
  const rx = 400, ry = 250;
  const perim = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  const samples = 720, acc = [];
  let d = 0, prev = { x: cx, y: cy - ry };
  for (let k = 0; k <= samples; k++) {
    const t = -Math.PI / 2 + k / samples * Math.PI * 2;
    const p = { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
    d += Math.hypot(p.x - prev.x, p.y - prev.y);
    acc.push({ ...p, d });
    prev = p;
  }
  const size = Math.min(132, perim / n * 0.92);
  return Array.from({ length: n }, (_, i) => {
    const target = i / n * perim;
    const p = acc.find((q) => q.d >= target) ?? acc[0];
    return { x: p.x, y: p.y, w: size, h: size, angle: 0, round: true };
  }).slice(0, count);
}
function boardJumps(count) {
  const { cols, cells } = boardLayout(count, "snake"), jumps = {}, used = /* @__PURE__ */ new Set([0, count - 1]);
  const pairs = count < 20 ? 1 : count < 36 ? 2 : 3;
  const at = (row, col) => cells.findIndex((c) => c.row === row && c.col === Math.max(1, Math.min(cols, col)));
  const free = (n, dir) => {
    while (used.has(n) && n > 0 && n < count - 1) n += dir;
    return n;
  };
  const add = (from, to) => {
    if (from > 0 && from < count - 1 && to > 0 && to < count - 1 && Math.abs(to - from) >= cols - 1 && !used.has(from) && !used.has(to)) {
      jumps[from] = to;
      used.add(from);
      used.add(to);
    }
  };
  [0.12, 0.45, 0.7].slice(0, pairs).forEach((f, k) => {
    const from = free(Math.max(1, Math.round(f * (count - 1))), 1), c = cells[from];
    if (c) add(from, at(c.row - 1 - k % 2, c.col + (k % 2 ? 1 : -1)));
  });
  [0.58, 0.88, 0.32].slice(0, pairs).forEach((f, k) => {
    const from = free(Math.min(count - 2, Math.round(f * (count - 1))), -1), c = cells[from];
    if (c) add(from, at(c.row + 1 + (k + 1) % 2, c.col + (k % 2 ? -1 : 1)));
  });
  return jumps;
}
function boardArt(count, style) {
  const kind = boardStyleOf(style);
  if (kind === "spiral") {
    const { cols: cols2, rows: rows2, cells: cells2 } = boardLayout(count, "spiral"), n = cells2.length;
    const c = cells2.map((p) => ({ x: p.col - 0.5, y: p.row - 0.5 }));
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const back = (a, b) => ({ x: a.x + (a.x - b.x) * 0.02, y: a.y + (a.y - b.y) * 0.02 });
    const pt = (p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`;
    const first = n > 1 ? back(c[0], c[1]) : c[0], last = n > 1 ? back(c[n - 1], c[n - 2]) : c[0];
    const edge = `<polyline class="sp-edge" points="${[first, ...c, last].map(pt).join(" ")}" stroke-width=".845"/>`;
    const kind2 = (i) => i === 0 ? "start" : i === n - 1 ? "finish" : i % 2 ? "even" : "odd";
    const spaces = c.map((p, i) => `<polyline class="sp-cell ${kind2(i)}" points="${[i ? mid(c[i - 1], p) : p, p, i < n - 1 ? mid(p, c[i + 1]) : p].map(pt).join(" ")}" stroke-width=".8"/>`).join("");
    const caps = n > 1 ? `<polyline class="sp-cell sp-cap start" points="${pt(c[0])} ${pt(first)}" stroke-width=".8"/><polyline class="sp-cell sp-cap finish" points="${pt(c[n - 1])} ${pt(last)}" stroke-width=".8"/>` : "";
    const lines = c.slice(1).map((p, i) => {
      const m = mid(c[i], p), dx = Math.sign(p.x - c[i].x), dy = Math.sign(p.y - c[i].y);
      return `<line class="sp-div" x1="${(m.x - dy * 0.4).toFixed(3)}" y1="${(m.y + dx * 0.4).toFixed(3)}" x2="${(m.x + dy * 0.4).toFixed(3)}" y2="${(m.y - dx * 0.4).toFixed(3)}"/>`;
    }).join("");
    return `<svg class="board-art board-art-spiral" viewBox="0 0 ${cols2} ${rows2}" preserveAspectRatio="none" aria-hidden="true">${edge}${spaces}${caps}${lines}</svg>`;
  }
  if (kind !== "ladders") return "";
  const { cols, rows, cells } = boardLayout(count, "snake");
  const at = (n) => ({ x: cells[n].col - 0.5, y: cells[n].row - 0.5 });
  let ladders = "", snakes = "";
  for (const [a, b] of Object.entries(boardJumps(count))) {
    const from = at(Number(a)), to = at(b), dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    if (b > Number(a)) {
      const w = 0.15, x0 = from.x - ux * 0.25, y0 = from.y - uy * 0.25, x1 = to.x + ux * 0.25, y1 = to.y + uy * 0.25, l = len + 0.5, steps = Math.max(3, Math.round(l / 0.24));
      const bar = (ax, ay, bx, by) => `<line class="lad-out" x1="${ax.toFixed(3)}" y1="${ay.toFixed(3)}" x2="${bx.toFixed(3)}" y2="${by.toFixed(3)}"/><line class="lad-in" x1="${ax.toFixed(3)}" y1="${ay.toFixed(3)}" x2="${bx.toFixed(3)}" y2="${by.toFixed(3)}"/>`;
      let rungs = "";
      for (let i = 1; i < steps; i++) {
        const k = i / steps, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k;
        rungs += bar(x - nx * w, y - ny * w, x + nx * w, y + ny * w);
      }
      ladders += `<g class="ladder">${rungs}${[-1, 1].map((sd) => bar(x0 + nx * w * sd, y0 + ny * w * sd, x1 + nx * w * sd, y1 + ny * w * sd)).join("")}</g>`;
    } else {
      const N = 48, waves = Math.max(1.2, len * 0.9), spine = [];
      for (let i = 0; i <= N; i++) {
        const k = i / N, o = 0.22 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * Math.sin(k * waves * 2 * Math.PI);
        spine.push({ x: from.x + dx * k + nx * o, y: from.y + dy * k + ny * o });
      }
      const left = [], right = [];
      spine.forEach((p, i) => {
        const q = spine[Math.min(N, i + 1)], o = spine[Math.max(0, i - 1)], tx = q.x - o.x, ty = q.y - o.y, tl = Math.hypot(tx, ty) || 1, half = 0.095 * (1 - i / N) + 6e-3;
        left.push(`${(p.x - ty / tl * half).toFixed(3)} ${(p.y + tx / tl * half).toFixed(3)}`);
        right.unshift(`${(p.x + ty / tl * half).toFixed(3)} ${(p.y - tx / tl * half).toFixed(3)}`);
      });
      const hx = spine[0].x, hy = spine[0].y, fx = spine[0].x - spine[2].x, fy = spine[0].y - spine[2].y, fl = Math.hypot(fx, fy) || 1, ang = Math.atan2(fy, fx) * 180 / Math.PI;
      snakes += `<g class="snake"><polygon class="sn-body" points="${left.concat(right).join(" ")}"/><polyline class="sn-back" points="${spine.slice(2, N - 4).map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(" ")}"/><path class="sn-tongue" d="M${(hx + fx / fl * 0.14).toFixed(3)} ${(hy + fy / fl * 0.14).toFixed(3)} l${(fx / fl * 0.1).toFixed(3)} ${(fy / fl * 0.1).toFixed(3)} m0 0 l${(fx / fl * 0.04 - fy / fl * 0.03).toFixed(3)} ${(fy / fl * 0.04 + fx / fl * 0.03).toFixed(3)} m${(-fx / fl * 0.04 + fy / fl * 0.03).toFixed(3)} ${(-fy / fl * 0.04 - fx / fl * 0.03).toFixed(3)} l${(fx / fl * 0.04 + fy / fl * 0.03).toFixed(3)} ${(fy / fl * 0.04 - fx / fl * 0.03).toFixed(3)}"/><ellipse class="sn-head" cx="${hx.toFixed(3)}" cy="${hy.toFixed(3)}" rx=".15" ry=".11" transform="rotate(${ang.toFixed(1)} ${hx.toFixed(3)} ${hy.toFixed(3)})"/><circle class="sn-eye" cx="${(hx + fx / fl * 0.05 - fy / fl * 0.055).toFixed(3)}" cy="${(hy + fy / fl * 0.05 + fx / fl * 0.055).toFixed(3)}" r=".022"/><circle class="sn-eye" cx="${(hx + fx / fl * 0.05 + fy / fl * 0.055).toFixed(3)}" cy="${(hy + fy / fl * 0.05 - fx / fl * 0.055).toFixed(3)}" r=".022"/></g>`;
    }
  }
  return `<svg class="board-art board-art-ladders" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none" aria-hidden="true">${snakes}${ladders}</svg>`;
}
var CHART_SHAPES = ["circle", "triangle", "square"];
var chartShape = (n) => CHART_SHAPES[n % CHART_SHAPES.length];
var chartInstruction = (n, prompt) => `In ${chartShape(n)} ${n + 1}, write ${prompt.replace(/^\s*(write\s+)?/i, "").replace(/[.]\s*$/, "")}.`;
function chartSpots(count) {
  return Array.from({ length: count }, (_, n) => {
    const t = -Math.PI / 2 + n / count * Math.PI * 2;
    return { x: 500 + Math.cos(t) * 360, y: 320 + Math.sin(t) * 230, shape: chartShape(n) };
  });
}
function chartBurst(points = 11) {
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const t = -Math.PI / 2 + i / (points * 2) * Math.PI * 2, r = i % 2 ? 78 : 118;
    out.push(`${(500 + Math.cos(t) * r * 1.25).toFixed(1)},${(320 + Math.sin(t) * r).toFixed(1)}`);
  }
  return `M${out.join("L")}Z`;
}
function ringSector(index, count) {
  const a = -Math.PI / 2 + index / count * Math.PI * 2, b = a + Math.PI * 2 / count;
  const point = (rx, ry, t) => `${(500 + rx * Math.cos(t)).toFixed(2)},${(340 + ry * Math.sin(t)).toFixed(2)}`;
  return `M${point(478, 318, a)}A478,318 0 0,1 ${point(478, 318, b)}L${point(245, 142, b)}A245,142 0 0,0 ${point(245, 142, a)}Z`;
}
var boardSpecialLabel = (item) => item.special === "back" ? `Go back ${item.move ?? 2}` : item.special === "miss" ? "Miss a turn" : item.special === "again" ? "Roll again" : item.special === "start" ? "Start" : item.special === "finish" ? "Finish" : "";
var boardSpecialIcon = (item) => item.special === "back" ? "\u21B6" : item.special === "miss" ? "II" : item.special === "again" ? "\u21BB" : item.special === "start" ? "\u25B6\uFE0E" : item.special === "finish" ? "\u2691" : "";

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
    const pick2 = (list) => list[Math.floor(rand() * list.length)];
    const order = uniq.map((w) => ({ w, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.w);
    const deck = pool.map((w) => ({ w, r: rand() })).sort((x, y) => x.r - y.r).map((x) => x.w);
    let used = -1;
    let letters2 = "";
    const placed2 = [];
    const filler = () => {
      if (attempt > 40 || !pool.length) return Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick2(ODD.split(""))).join("");
      const tease = rand() < 0.22 ? pick2(uniq).word : "";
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
var norm3 = (s) => String(s ?? "").normalize("NFKC").replace(/[‘’‚‛′`´ʼʹ＇]/g, "'").replace(/[“”„‟″«»＂]/g, '"').toLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?,;:]+$/, "").trim();
var words = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean);
var clean2 = (l) => Array.isArray(l) ? l.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
function tokenise(text) {
  const toks = [];
  const groups = [];
  const re = /\{\{([^}]*)\}\}/g;
  let last = 0;
  const push = (s) => words(s).forEach((w) => toks.push(w));
  for (const m of text.matchAll(re)) {
    push(text.slice(last, m.index));
    const g = [];
    words(m[1]).forEach((w) => (g.push(toks.length), toks.push(w)));
    if (g.length) groups.push(g);
    last = m.index + m[0].length;
  }
  push(text.slice(last));
  return { toks, groups };
}
var cleanWord = (w) => String(w ?? "").toUpperCase().replace(/[^A-ZÀ-ÿ]/g, "");
function layoutCrossword(items) {
  const ws = items.map((x) => ({ word: cleanWord(x.word), clue: String(x.clue ?? "") })).filter((x) => x.word.length > 1).sort((a, b) => b.word.length - a.word.length);
  if (!ws.length) return { placed: [], rows: 0, cols: 0 };
  const grid = /* @__PURE__ */ new Map();
  const placed = [];
  const at = (r, c) => grid.get(r + "," + c);
  const put = (p) => {
    for (let i = 0; i < p.word.length; i++) grid.set((p.dir === "across" ? p.row : p.row + i) + "," + (p.dir === "across" ? p.col + i : p.col), p.word[i]);
    placed.push(p);
  };
  const fits = (word, row, col, dir) => {
    let crosses = 0;
    for (let i = 0; i < word.length; i++) {
      const r = dir === "across" ? row : row + i;
      const c = dir === "across" ? col + i : col;
      const cur = at(r, c);
      if (cur && cur !== word[i]) return -1;
      if (cur) crosses++;
      else {
        if (dir === "across" && (at(r - 1, c) || at(r + 1, c))) return -1;
        if (dir === "down" && (at(r, c - 1) || at(r, c + 1))) return -1;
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
function highlightScript(text) {
  const toks = [], groups = [], turns = [];
  for (const line of text.split(/\r?\n/).filter((x) => x.trim())) {
    const match = /^\s*([^:{}\n]{1,60}):\s*(.*)$/.exec(line);
    const part = tokenise(match ? match[2] : line), start = toks.length;
    toks.push(...part.toks);
    groups.push(...part.groups.map((g) => g.map((i) => i + start)));
    turns.push({ speaker: match?.[1].trim() || "", start, end: toks.length });
  }
  return { toks, groups, turns };
}
function splitPack(t, d, id) {
  switch (t) {
    case "fix": {
      const toks = words(d.sentence);
      const wrong = words(d.wrong);
      let at = -1;
      for (let i = 0; i + wrong.length <= toks.length && wrong.length; i++) if (wrong.every((w, k) => norm3(w) === norm3(toks[i + k]))) at = i, i = toks.length;
      const range = at < 0 ? [] : wrong.map((_, k) => at + k);
      return { pub: { toks }, key: { range, fixes: clean2(d.fixes) } };
    }
    case "categorise": {
      const cats = (d.cats ?? []).map((c) => ({ name: String(c.name ?? ""), items: clean2(c.items).sort() }));
      const all = cats.flatMap((c, ci) => c.items.map((w) => ({ w, ci })));
      const mixed = shuffle(all, id);
      return { pub: { cats: cats.map((c) => c.name), items: mixed.map((x) => x.w) }, key: { map: mixed.map((x) => x.ci) } };
    }
    case "transform":
      return { pub: { first: d.first ?? "", keyWord: String(d.keyWord ?? "").toUpperCase(), before: d.before ?? "", after: d.after ?? "", min: d.min ?? null, max: d.max ?? null }, key: { answers: clean2(d.answers) } };
    case "highlight": {
      const script = d.format === "dialogue" || d.format !== "text" && String(d.text ?? "").split(/\r?\n/).filter((line) => /^\s*[^:{}\n]{1,60}:\s*\S/.test(line)).length >= 2 ? highlightScript(d.text ?? "") : null;
      const { toks, groups } = script ?? tokenise(d.text ?? "");
      return { pub: { instruction: d.instruction ?? "", toks, penalty: !!d.penalty, ...script ? { format: "dialogue", turns: script.turns } : {} }, key: { groups: groups.map((tokens) => ({ tokens })), penalty: !!d.penalty } };
    }
    case "sentences": {
      const items = clean2(d.items);
      const order = shuffle(items.map((_, i) => i), id);
      return { pub: { items: order.map((i) => items[i]) }, key: { order: items.map((_, i) => order.indexOf(i)) } };
    }
    case "label": {
      const pts = (d.points ?? []).filter((p) => String(p.label ?? "").trim());
      const labels = shuffle([...pts.map((p) => p.label.trim()), ...clean2(d.extras).sort()], id);
      const used = /* @__PURE__ */ new Set();
      const map = pts.map((p) => {
        const i = labels.findIndex((l, k) => l === p.label.trim() && !used.has(k));
        used.add(i);
        return i;
      });
      return { pub: { image: d.image ?? "", ...d.imageSize ? { imageSize: d.imageSize } : {}, points: pts.map((p) => ({ x: p.x, y: p.y })), labels }, key: { map } };
    }
    case "odd": {
      const ws = (d.words ?? []).map((w) => String(w ?? "").trim());
      const keep = ws.map((w, i) => ({ w, i })).filter((x) => x.w).sort((a, b) => a.w < b.w ? -1 : a.w > b.w ? 1 : a.i - b.i);
      const mixed = shuffle(keep, id);
      return { pub: { words: mixed.map((x) => x.w), reason: !!d.reason }, key: { odd: mixed.findIndex((x) => x.i === d.odd) } };
    }
    case "gapped": {
      const removed = (d.removed ?? []).map((x) => String(x ?? "").trim());
      const extras = clean2(d.extras).sort();
      const opts = shuffle([...removed.map((r, i) => ({ r, i })), ...extras.map((r) => ({ r, i: -1 }))].filter((x) => x.r), id);
      return { pub: { text: d.text ?? "", options: opts.map((x) => x.r), gaps: removed.length }, key: { map: removed.map((_, i) => opts.findIndex((x) => x.i === i)) } };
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
      return { pub: { items: items.map((it, i) => ({ say: it.say, options: shuffle(it.options, id + i) })), accent: d.accent ?? "RP" }, key: { map: items.map((it, i) => shuffle(it.options, id + i).findIndex((o) => norm3(o) === norm3(it.say))) } };
    }
    case "crossword": {
      const { placed, rows, cols } = layoutCrossword(d.words ?? []);
      return { pub: { rows, cols, clues: placed.map((p) => ({ n: p.n, dir: p.dir, row: p.row, col: p.col, len: p.word.length, clue: p.clue })) }, key: { words: placed.map((p) => p.word), layout: placed } };
    }
    case "wordsearch": {
      const { grid, size, placed } = layoutWordSearch(d.words ?? [], id);
      return { pub: { grid, size, clues: placed.map((p) => ({ clue: p.clue, len: p.word.length })) }, key: { placed: placed.map((p) => ({ row: p.row, col: p.col, dir: p.dir, word: p.word })) } };
    }
    case "snake": {
      const { letters, placed } = layoutSnake(d.words ?? [], d.decoys ?? "", id);
      return { pub: { letters, count: placed.length, clues: placed.some((p) => p.clue.trim()) ? placed.map((p) => ({ clue: p.clue, len: p.word.length })) : [] }, key: { placed: placed.map((p) => ({ start: p.start, word: p.word, clue: p.clue })), decoys: d.decoys ?? "" } };
    }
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
var timeLabel = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const hh = h % 12 || 12;
  return `${hh}${m ? "." + pad(m) : ""} ${h < 12 ? "am" : "pm"}`;
};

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
var splitWords = (s) => s.trim().split(/\s+/).filter(Boolean);
var pairOn = (a) => a.mode === "slots" && !!a.pair && typeof a.pair === "object" && a.pair.off !== true;
function splitKey(content, keepActivities = false) {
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
        key[id] = { kind: "gap", answers: (a.answers ?? []).filter((x) => x.trim()), ...a.caseSensitive ? { cs: true } : {} };
        out.attrs = { ...a, answers: [] };
        delete out.attrs.caseSensitive;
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
        const rights = shuffle2([...pairs.map((p) => p.right).filter((r) => r.trim()), ...extras], id);
        const used = /* @__PURE__ */ new Set();
        const map = pairs.map((p) => {
          if (!p.right.trim()) return -1;
          const i = rights.findIndex((r, k) => r === p.right && !used.has(k));
          used.add(i);
          return i;
        });
        key[id] = { kind: "match", map };
        out.attrs = { id, left: pairs.map((p) => p.left), right: rights };
      } else if (n.type === "dropgap") {
        key[id] = { kind: "drop", answer: (a.answer ?? "").trim() };
        if ((a.answer ?? "").trim()) dropAnswers.push(a.answer.trim());
        out.attrs = { id };
      } else if (n.type === "order") {
        const sentence = (a.sentence ?? "").trim();
        key[id] = { kind: "order", answer: sentence };
        out.attrs = { id, words: shuffle2(splitWords(sentence), id) };
      } else if (n.type === "pq") {
        const { pub: pub2, key: k } = splitPack(a.kind, a.data ?? {}, id);
        if (k) key[id] = { kind: "pack", t: a.kind, k };
        out.attrs = { id, kind: a.kind, data: pub2, ...a.kind === "odd" && a.data?.reason ? { reason: true } : {} };
      } else if (n.type === "calendar" && (a.mode ?? "read") !== "read") {
        const slots = a.slots ?? [];
        key[id] = { kind: "calendar", slots: Object.fromEntries(slots.filter((x) => x.blank && !x.example).map((x) => [x.id, (x.answers ?? []).filter((v) => v.trim())])), expect: a.expect ?? [], review: !!a.review };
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
        out.attrs = { ...a, answer: "" };
      } else if (n.type === "writing") {
        key[id] = { kind: "writing", model: a.model ?? "" };
        out.attrs = { id, minWords: a.minWords ?? null, maxWords: a.maxWords ?? null, rich: !!a.rich, spellcheck: !!a.spellcheck, points: a.points ?? 5, genre: a.genre ?? "", rubric: a.rubric ?? "none", criteria: a.criteria ?? [] };
      }
      if (key[id]) {
        if (a.noCorrectAnswer === true) {
          key[id].ungraded = true;
          out.attrs = { ...out.attrs, noCorrectAnswer: true };
        }
        if (a.spellingOverride === true) out.attrs = { ...out.attrs, spellingOverride: true };
        if (a.feedback?.trim()) key[id].feedback = a.feedback.trim();
        if (a.hint?.trim()) key[id].hint = a.hint.trim();
        if (out.attrs) {
          const { feedback: _f, hint: _h, ...rest } = out.attrs;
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
      out.attrs = { ...n.attrs, words: shuffle2([...dropAnswers, ...extras], "bank" + dropAnswers.join("|")) };
    }
    if (n.content) out.content = n.content.map(fillBanks);
    return out;
  };
  return { content: fillBanks(pub), key, activities };
}

// src/communicative/state.ts
function initialActivity(c, people, random = Math.random) {
  const deckMap = {};
  if (c.kind === "memory") for (const item of c.items) for (const side of ["a", "b"]) {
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
    people: c.settings.turnOrder === "random" ? shuffled(people, random) : [...people],
    turn: 0,
    positions: Object.fromEntries(people.map((p) => [p.id, 0])),
    skip: {},
    scores: {},
    die: null,
    coin: null,
    order: ["strips", "dominoes", "ranking", "speaking"].includes(c.kind) ? shuffled(c.items.map((i) => i.id), random) : c.items.map((i) => i.id),
    agreed: [],
    submitted: false,
    checked: false,
    correct: null,
    cards: c.kind === "bingo" ? bingoCards(c, people, random) : {},
    marked: {},
    called: [],
    currentCall: null,
    claims: {},
    faceUp: [],
    won: {},
    deckMap,
    deck: c.kind === "memory" ? shuffled(Object.keys(deckMap), random) : [],
    assignments: {},
    cardIndex: 0,
    round: 0,
    answers: {},
    details: {},
    opinions: {},
    found: {},
    startedAt: null,
    endsAt: null,
    ...c.kind === "tiles" ? dealTiles(c, random) : {},
    ...c.kind === "snap" ? dealSnap(c, random) : {},
    ...c.kind === "counters" ? startCounters(c, people) : {}
  };
}
var currentPerson = (s) => s.people[s.turn % Math.max(1, s.people.length)];
var learnerCallVisibility = (c) => c.settings.learnerCalls ?? (c.settings.showCalls ? "current" : "none");
var sameIds = (a, b) => a.length === b.length && new Set(a).size === a.length && a.every((id) => b.includes(id));
var cardPair = (s, id) => s.deckMap?.[id]?.itemId ?? id.slice(0, -2);
function transition(c, state, a, actor, now, random = Math.random) {
  const member = state.people.some((p) => p.id === actor.id);
  if (!actor.teacher && !member) throw new Error("Join this activity before playing.");
  const teacherOnly = () => {
    if (!actor.teacher) throw new Error("Your teacher controls this step.");
  };
  const ownTurn = () => {
    if (!actor.teacher && currentPerson(state)?.id !== actor.id) throw new Error("Wait for your turn.");
  };
  const running = () => {
    if (state.phase !== "running") throw new Error("Wait for your teacher to start.");
  };
  const itemExists = (id) => c.items.some((i) => i.id === id);
  let s = structuredClone(state);
  const advance = () => {
    if (!s.people.length) return;
    for (let n = 0; n < s.people.length * 2; n++) {
      s.turn = (s.turn + 1) % s.people.length;
      const id = currentPerson(s).id;
      if (!s.skip[id]) break;
      delete s.skip[id];
    }
  };
  switch (a.type) {
    case "start":
      teacherOnly();
      if (validateActivity(c).length) throw new Error(validateActivity(c)[0].message);
      if (state.phase !== "ready") throw new Error("Reset the activity before starting again.");
      if (!s.people.length) throw new Error("Add learners before starting.");
      s.phase = "running";
      s.startedAt = now;
      if (["speaking", "taboo"].includes(c.kind)) s.endsAt = now + (c.settings.seconds ?? 60) * 1e3;
      const play = c.settings.dominoPlay;
      if (c.kind === "dominoes" && (play === "hands" || play === "team" || play === "solo")) {
        const ids = c.items.map((i) => i.id), first = ids[Math.floor(random() * ids.length)];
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
      if (c.kind === "guessChart") {
        s.cards = Object.fromEntries(s.people.map((p) => [p.id, shuffled(c.items.map((i) => i.id), random)]));
        s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, s.people.length > 1 ? [s.people[(n + 1) % s.people.length].id] : []]));
        s.round = 0;
      }
      if (c.kind === "cue" && !Object.keys(s.assignments).length) {
        const items = shuffled(c.items, random);
        s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, [items[n % items.length].id]]));
      }
      if (c.kind === "spot") s.assignments = Object.fromEntries(s.people.map((p, n) => [p.id, [String(n % 2)]]));
      if (c.kind === "passWrite") startPassWrite(c, s);
      break;
    case "reset":
      teacherOnly();
      s = initialActivity(c, s.people, random);
      break;
    case "reveal":
      teacherOnly();
      s.phase = "revealed";
      if (["strips", "dominoes"].includes(c.kind)) {
        s.order = c.items.map((i) => i.id);
        s.correct = true;
        s.checked = true;
      }
      if (c.kind === "memory") s.faceUp = [...s.deck];
      if (c.kind === "tiles") solveTiles(c, s);
      break;
    case "end":
      teacherOnly();
      s.phase = "ended";
      s.endsAt = null;
      break;
    case "assign": {
      teacherOnly();
      if (c.kind !== "cue") throw new Error("This activity does not use cue-card assignments.");
      for (const [id, cards] of Object.entries(a.assignments)) {
        if (!s.people.some((p) => p.id === id) || !cards.every(itemExists)) throw new Error("Choose a learner and an available card.");
      }
      s.assignments = structuredClone(a.assignments);
      break;
    }
    case "roll": {
      running();
      if (c.kind !== "board") throw new Error("Use the controls for this activity.");
      if (s.die !== null) {
        const again = c.items[s.positions[currentPerson(s).id]]?.special === "again";
        s.die = null;
        if (!again) advance();
      }
      if (!actor.teacher && currentPerson(s)?.id !== actor.id) throw new Error("Wait for your turn.");
      let steps;
      if (boardMoverOf(c.settings.mover) === "coin") {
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
      const pos = Math.min(c.items.length - 1, (s.positions[who] ?? 0) + steps);
      const item = c.items[pos];
      s.positions[who] = pos;
      s.die = steps;
      s.lastRollSeq = state.seq + 1;
      if (boardStyleOf(c.settings.boardStyle) === "ladders") {
        const jump = boardJumps(c.items.length)[pos];
        if (jump !== void 0) s.positions[who] = jump;
      }
      if (item.special === "back") s.positions[who] = Math.max(0, pos - Math.max(1, item.move ?? 2));
      if (item.special === "miss") s.skip[who] = true;
      if (pos === c.items.length - 1 || item.special === "finish") {
        s.phase = "ended";
        s.scores[currentPerson(s)?.teamId ?? who] = 1;
      }
      break;
    }
    case "nextTurn":
      running();
      ownTurn();
      if (c.kind === "board") {
        if (s.die === null) throw new Error(boardMoverOf(c.settings.mover) === "coin" ? "Flip the coin first." : "Roll the die first.");
        const again = c.items[s.positions[currentPerson(s).id]]?.special === "again";
        s.die = null;
        if (!again) advance();
      } else throw new Error("Use the controls for this activity.");
      break;
    case "call":
      teacherOnly();
      running();
      if (c.kind !== "bingo" || !itemExists(a.itemId) || s.called.includes(a.itemId)) throw new Error("Choose an item that has not been called.");
      s.called.push(a.itemId);
      s.currentCall = a.itemId;
      break;
    case "mark": {
      running();
      if (c.kind !== "bingo" || !s.cards[actor.id]?.includes(a.itemId) || a.itemId === "__free__") throw new Error("Choose a square on your card.");
      const marks = s.marked[actor.id] ?? [];
      s.marked[actor.id] = marks.includes(a.itemId) ? marks.filter((id) => id !== a.itemId) : [...marks, a.itemId];
      delete s.claims[actor.id];
      break;
    }
    case "claim":
      running();
      if (c.kind !== "bingo" || !s.cards[actor.id]) throw new Error("Choose your Bingo card first.");
      s.claims[actor.id] = bingoClaim(s.cards[actor.id], s.marked[actor.id] ?? [], s.called, c.settings.gridSize ?? 4, c.settings.winRule);
      break;
    case "flip": {
      running();
      ownTurn();
      if (c.kind !== "memory" || !s.deck.includes(a.cardId) || s.won[cardPair(s, a.cardId)] || s.faceUp.includes(a.cardId) || s.faceUp.length === 2) throw new Error("Choose a face-down card.");
      if (c.settings.memoryLayout === "two" && s.faceUp.length && s.deckMap?.[s.faceUp[0]]?.side === s.deckMap?.[a.cardId]?.side) throw new Error("Choose a card from the other group.");
      s.faceUp.push(a.cardId);
      if (s.faceUp.length === 2 && cardPair(s, s.faceUp[0]) === cardPair(s, s.faceUp[1])) {
        const who = currentPerson(s);
        s.won[cardPair(s, a.cardId)] = who.id;
        const scoreId = who.teamId ?? who.id;
        s.scores[scoreId] = (s.scores[scoreId] ?? 0) + 1;
        s.faceUp = [];
        if (Object.keys(s.won).length === c.items.length) s.phase = "ended";
      }
      break;
    }
    case "settle":
      running();
      ownTurn();
      if (c.kind !== "memory" || s.faceUp.length !== 2) throw new Error("Turn over two cards first.");
      s.faceUp = [];
      advance();
      break;
    case "place": {
      running();
      const play2 = c.settings.dominoPlay;
      if (play2 !== "team" && play2 !== "solo") ownTurn();
      if (c.kind !== "dominoes" || !s.hands || !s.line) throw new Error("This activity has no tiles to place.");
      const who = actor.teacher && play2 !== "solo" && play2 !== "team" ? currentPerson(s)?.id ?? "" : actor.teacher ? a.who ?? "" : actor.id;
      const hand = s.hands[who] ?? [];
      if (!hand.includes(a.tileId)) throw new Error("That tile is not in your hand.");
      const line = play2 === "solo" ? s.lines?.[who] ?? [] : s.line;
      const n = c.items.findIndex((i) => i.id === a.tileId);
      const firstN = c.items.findIndex((i) => i.id === line[0]), lastN = c.items.findIndex((i) => i.id === line[line.length - 1]);
      const fits = a.end === "end" ? n === (lastN + 1) % c.items.length : (n + 1) % c.items.length === firstN;
      if (!fits) throw new Error("That tile doesn\u2019t fit there. Try the other end, or another tile.");
      const next = a.end === "end" ? [...line, a.tileId] : [a.tileId, ...line];
      if (play2 === "solo") s.lines = { ...s.lines, [who]: next };
      else s.line = next;
      s.hands = { ...s.hands, [who]: hand.filter((id) => id !== a.tileId) };
      if (!s.hands[who].length && !s.finished?.includes(who)) {
        s.finished = [...s.finished ?? [], who];
        s.scores = { ...s.scores, [who]: (s.scores[who] ?? 0) + Math.max(1, s.people.length - (s.finished.length - 1)) };
      }
      if (play2 === "solo") {
        if (s.people.every((p) => s.finished?.includes(p.id))) {
          s.checked = true;
          s.correct = true;
          s.phase = "revealed";
        }
      } else if (s.line.length === c.items.length) {
        s.checked = true;
        s.correct = true;
        s.phase = "revealed";
      } else if (play2 !== "team" && s.people.length) {
        for (let k = 0; k < s.people.length; k++) {
          s.turn = (s.turn + 1) % s.people.length;
          if ((s.hands[currentPerson(s).id] ?? []).length) break;
        }
      }
      break;
    }
    case "pass":
      running();
      ownTurn();
      if (c.kind !== "dominoes" || !s.hands) throw new Error("There is nothing to pass.");
      s.turn = (s.turn + 1) % Math.max(1, s.people.length);
      break;
    case "order":
      running();
      if (!["ranking", "strips", "dominoes"].includes(c.kind) || !sameIds(a.ids, c.items.map((i) => i.id))) throw new Error("Keep every item in the list once.");
      s.order = [...a.ids];
      s.agreed = [];
      s.submitted = false;
      s.checked = false;
      s.correct = null;
      break;
    case "agree":
      running();
      if (!["ranking", "strips"].includes(c.kind) || !member) throw new Error("Only this group can agree its ranking.");
      if (!s.agreed.includes(actor.id)) s.agreed.push(actor.id);
      s.submitted = s.people.every((p) => s.agreed.includes(p.id));
      break;
    case "check":
      running();
      if (c.kind === "tiles") {
        checkTiles(c, s);
        break;
      }
      if (!["strips", "dominoes"].includes(c.kind)) throw new Error("This activity has no order to check.");
      s.checked = true;
      s.correct = c.kind === "dominoes" ? checkDominoes(c.items, s.order) : s.order.every((id, n) => id === c.items[n].id);
      break;
    case "answer": {
      running();
      const item = c.items.find((i) => i.id === a.itemId);
      if (!item || !["findSomeone", "survey", "guessChart", "formFill"].includes(c.kind)) throw new Error("Choose an available question.");
      if (c.kind === "formFill") {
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
      if (c.kind === "guessChart") {
        if (s.round !== 0) throw new Error("The charts have been swapped. Guess your partner\u2019s answers now.");
        s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: String(a.value ?? "").slice(0, 80) };
        break;
      }
      if (c.kind === "survey" && !item.options?.includes(a.value)) throw new Error("Choose one of the available answers.");
      if (c.kind === "findSomeone") {
        if (!s.people.some((p) => p.id === a.value) || a.value === actor.id) throw new Error("Choose a classmate.");
        if (c.settings.nameOnce && Object.entries(s.answers[actor.id] ?? {}).some(([id, value]) => id !== a.itemId && value === a.value)) throw new Error("Choose a name you have not used yet.");
      }
      s.answers[actor.id] = { ...s.answers[actor.id], [a.itemId]: a.value };
      if (a.detail !== void 0) s.details[actor.id] = { ...s.details[actor.id], [a.itemId]: a.detail.slice(0, 1e3) };
      break;
    }
    case "summary":
      running();
      if (c.kind !== "survey" || !member || typeof a.text !== "string") throw new Error("Write a summary of your survey.");
      s.summaries = { ...s.summaries, [actor.id]: a.text.slice(0, 2500) };
      break;
    case "opinion":
      running();
      if (c.kind !== "opinion" || !Number.isFinite(a.value) || a.value < 0 || a.value > 100) throw new Error("Choose a place on the line.");
      if (!actor.teacher && c.settings.pinMove === false && s.opinions[actor.id]) throw new Error("Your pin is already saved.");
      s.opinions[actor.id] = { value: a.value, reason: (a.reason ?? "").slice(0, 1e3) };
      break;
    case "found": {
      running();
      if (c.kind !== "spot" || !member || !Number.isFinite(a.x) || !Number.isFinite(a.y) || a.x < 0 || a.x > 100 || a.y < 0 || a.y > 100) throw new Error("Choose a point inside your picture.");
      const points = { ...s.foundPoints?.[actor.id] }, own = s.found[actor.id] ?? [];
      const existing = Object.entries(points).find(([, point]) => Math.hypot(point.x - a.x, point.y - a.y) <= 3);
      if (existing) {
        delete points[existing[0]];
        s.found[actor.id] = own.filter((id) => id !== existing[0]);
      } else {
        const hit = c.settings.differences?.find((d) => Math.hypot(d.x - a.x, d.y - a.y) <= d.radius);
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
      running();
      if (c.kind !== "languageMaze" || !member) throw new Error("Open your language maze first.");
      s.paths = { ...s.paths, [actor.id]: [] };
      if (s.responseChecks) delete s.responseChecks[actor.id];
      s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
      break;
    case "mazeStep": {
      running();
      if (c.kind !== "languageMaze" || !member || !itemExists(a.itemId)) throw new Error("Choose a cell in your maze.");
      const path = s.paths?.[actor.id] ?? [], key = c.settings.mazePath ?? [];
      if (path.includes(a.itemId)) {
        s.paths = { ...s.paths, [actor.id]: path.slice(0, path.indexOf(a.itemId) + 1) };
        s.completed = (s.completed ?? []).filter((id) => id !== actor.id);
        if (s.responseChecks) delete s.responseChecks[actor.id];
        break;
      }
      const correct = a.itemId === key[path.length] && (!path.length ? a.itemId === mazeStart(c) : mazeAdjacent(c, path.at(-1), a.itemId));
      s.responseChecks = { ...s.responseChecks, [actor.id]: { correct: null, fields: { [a.itemId]: correct }, message: correct ? "" : "Try another touching cell." } };
      if (correct) {
        s.paths = { ...s.paths, [actor.id]: [...path, a.itemId] };
        if (a.itemId === mazeFinish(c)) {
          s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], actor.id])];
          s.responseChecks[actor.id] = { correct: true, fields: {}, message: "You reached Finish." };
        }
      }
      break;
    }
    case "logicMark": {
      running();
      const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [];
      if (c.kind !== "logicGrid" || !member || !Number.isInteger(a.row) || !Number.isInteger(a.col) || a.row < 0 || a.row >= rows.length || a.col < 0 || a.col >= cols.length) throw new Error("Choose a cell in your logic grid.");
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
      running();
      if (c.kind !== "logicGrid" || !member || !itemExists(a.itemId)) throw new Error("Choose a clue.");
      const used = s.usedClues?.[actor.id] ?? [];
      s.usedClues = { ...s.usedClues, [actor.id]: used.includes(a.itemId) ? used.filter((id) => id !== a.itemId) : [...used, a.itemId] };
      break;
    }
    case "submitForm": {
      running();
      if (c.kind !== "formFill" || !member || !a.values || typeof a.values !== "object" || Object.keys(a.values).length > c.items.length) throw new Error("Complete your form first.");
      for (const item of c.items) s = transition(c, s, { type: "answer", itemId: item.id, value: a.values[item.id] ?? (item.fieldKind === "tick" ? "[]" : "") }, actor, now, random);
      s = transition(c, s, { type: "checkResponse" }, actor, now, random);
      break;
    }
    case "checkResponse":
    case "finishResponse": {
      running();
      if (!member || !["logicGrid", "formFill", "cue", "speaking"].includes(c.kind)) throw new Error("Use the controls for this activity.");
      const fields = {};
      if (c.kind === "logicGrid" && !c.settings.logicSolution?.length && (c.settings.logicRows ?? []).some((_, row) => (c.settings.logicColumns ?? []).filter((_2, col) => s.logicMarks?.[actor.id]?.[`${row}:${col}`] === "yes").length !== 1)) throw new Error("Mark one yes in every row before finishing.");
      if (c.kind === "logicGrid" && c.settings.logicSolution?.length) {
        const marks = s.logicMarks?.[actor.id] ?? {};
        (c.settings.logicRows ?? []).forEach((_, row) => (c.settings.logicColumns ?? []).forEach((_2, col) => {
          const cell = `${row}:${col}`;
          fields[cell] = marks[cell] === (c.settings.logicSolution[row] === col ? "yes" : "x");
        }));
      }
      if (c.kind === "formFill") {
        const own = s.answers[actor.id] ?? {}, filled = (item) => item.fieldKind === "tick" ? (own[item.id] ?? "[]") !== "[]" : !!own[item.id]?.trim();
        if (c.items.some((item) => item.required !== false && !filled(item))) throw new Error("Complete the required fields first.");
        for (const item of c.items) if (item.accepted?.some((v) => v.trim())) {
          const normalise2 = (v) => v.trim().toLocaleLowerCase().replace(/\s+/g, " ");
          const normalTick = (v) => {
            let selected;
            try {
              selected = JSON.parse(v);
            } catch {
              selected = v.split(";").map((x) => x.trim());
            }
            return Array.isArray(selected) ? selected.map((x) => normalise2(String(x))).sort().join("\0") : "";
          };
          fields[item.id] = item.accepted.some((value) => item.fieldKind === "tick" ? normalTick(own[item.id] ?? "[]") === normalTick(value) : normalise2(own[item.id] ?? "") === normalise2(value));
        }
      }
      const keyed = Object.keys(fields).length > 0, correct = keyed ? Object.values(fields).every(Boolean) : null;
      s.responseChecks = { ...s.responseChecks, [actor.id]: { correct, fields, message: correct === true ? "All keyed answers are correct." : correct === false ? "Check the marked answers and try again." : "Your response is saved for your teacher." } };
      if (correct !== false) s.completed = [.../* @__PURE__ */ new Set([...s.completed ?? [], actor.id])];
      break;
    }
    case "gotIt":
    case "skip": {
      running();
      ownTurn();
      if (c.kind !== "taboo" || s.endsAt !== null && now >= s.endsAt) throw new Error("This turn has finished.");
      if (a.type === "gotIt" && c.settings.scoring !== false) {
        const who = currentPerson(s);
        const key = who.teamId ?? who.id;
        s.scores[key] = (s.scores[key] ?? 0) + 1;
      }
      s.cardIndex++;
      if (s.cardIndex >= c.items.length) s.phase = "ended";
      break;
    }
    case "timerElapsed":
      running();
      if (c.kind !== "speaking" || c.settings.mode !== "groups" || s.people.length !== 2 || s.endsAt === null || now < s.endsAt) throw new Error("Wait for this speaking turn to finish.");
      advance();
      s.round++;
      s.startedAt = now;
      s.endsAt = now + (c.settings.seconds ?? 60) * 1e3;
      break;
    case "guess": {
      running();
      if (c.kind !== "guessChart" || s.round !== 1) throw new Error("Wait for your teacher to swap the charts.");
      if (!itemExists(a.itemId) || a.value && !itemExists(a.value)) throw new Error("Choose one of the prompts.");
      s.details[actor.id] = { ...s.details[actor.id], [a.itemId]: a.value };
      break;
    }
    case "swap":
      if (c.kind === "guessChart") {
        teacherOnly();
        running();
        s.round = 1;
        break;
      }
      if (!actor.teacher && !(c.kind === "taboo" && state.phase === "running" && state.endsAt !== null && now >= state.endsAt)) teacherOnly();
      if (!["speaking", "taboo"].includes(c.kind) || !["running", "ended"].includes(s.phase)) throw new Error("Start the speaking turns first.");
      advance();
      s.round++;
      s.phase = "running";
      s.startedAt = now;
      s.endsAt = now + (c.settings.seconds ?? 60) * 1e3;
      break;
    case "passLine":
      running();
      if (c.kind !== "passWrite" || actor.teacher || !member) throw new Error("Open your story first.");
      writeLine(c, s, actor.id, a.text, a.round);
      break;
    case "passOn":
      teacherOnly();
      running();
      if (c.kind !== "passWrite") throw new Error("Use the controls for this activity.");
      passStoriesOn(c, s);
      break;
    case "moveTile":
    case "turnTile":
      running();
      if (c.kind !== "tiles") throw new Error("Use the controls for this activity.");
      if (a.type === "moveTile") moveTile(s, a.tileId, a.to);
      else turnTile(s, a.tileId);
      break;
    case "snapTurn":
      running();
      if (c.kind !== "snap") throw new Error("Use the controls for this activity.");
      ownTurn();
      turnSnapCard(s);
      advance();
      break;
    case "snap": {
      running();
      if (c.kind !== "snap" || actor.teacher || !member) throw new Error("Only players can call Snap.");
      const who = state.people.find((p) => p.id === actor.id);
      callSnap(c, s, actor.id, who.teamId ?? actor.id, a.at, (id) => s.people.find((p) => p.id === id)?.name ?? "Someone");
      break;
    }
    case "counterPropose": {
      running();
      if (c.kind !== "counters") throw new Error("Use the controls for this activity.");
      ownTurn();
      proposeCounter(c, s, currentPerson(s).id, a.counter, a.to, state.seq + 1);
      break;
    }
    case "counterVote": {
      running();
      if (c.kind !== "counters" || !actor.teacher && !member) throw new Error("Use the controls for this activity.");
      if (voteCounter(c, s, actor.id, actor.teacher, a.moveId, a.accept) !== null && s.phase === "running") advance();
      break;
    }
    case "counterCancel":
      running();
      if (c.kind !== "counters") throw new Error("Use the controls for this activity.");
      cancelCounter(s, actor.id, actor.teacher);
      break;
    case "counterPass":
      running();
      if (c.kind !== "counters") throw new Error("Use the controls for this activity.");
      ownTurn();
      if (s.counterMove) throw new Error("Wait for the group to answer.");
      advance();
      break;
    default:
      throw new Error("Choose an available action.");
  }
  if (!actor.teacher) s.actorRevisions = { ...s.actorRevisions, [actor.id]: (state.actorRevisions?.[actor.id] ?? 0) + 1 };
  s.seq = state.seq + 1;
  return s;
}
function stateForLearner(c, s, learnerId) {
  const out = structuredClone(s);
  out.paths = s.paths?.[learnerId] ? { [learnerId]: s.paths[learnerId] } : {};
  out.logicMarks = s.logicMarks?.[learnerId] ? { [learnerId]: s.logicMarks[learnerId] } : {};
  out.usedClues = s.usedClues?.[learnerId] ? { [learnerId]: s.usedClues[learnerId] } : {};
  out.responseChecks = s.responseChecks?.[learnerId] ? { [learnerId]: s.responseChecks[learnerId] } : {};
  out.completed = (s.completed ?? []).filter((id) => id === learnerId);
  out.actorRevisions = s.actorRevisions?.[learnerId] !== void 0 ? { [learnerId]: s.actorRevisions[learnerId] } : {};
  if (c.settings.memoryLayout !== "two") delete out.deckSides;
  out.deckMap = Object.fromEntries(Object.entries(s.deckMap ?? {}).filter(([id, entry]) => s.faceUp.includes(id) || s.won[entry.itemId]));
  out.cards = s.cards[learnerId] ? { [learnerId]: s.cards[learnerId] } : {};
  out.marked = s.marked[learnerId] ? { [learnerId]: s.marked[learnerId] } : {};
  out.assignments = s.assignments[learnerId] ? { [learnerId]: s.assignments[learnerId] } : {};
  out.answers = s.answers[learnerId] ? { [learnerId]: s.answers[learnerId] } : {};
  out.details = s.details[learnerId] ? { [learnerId]: s.details[learnerId] } : {};
  out.claims = s.claims[learnerId] ? { [learnerId]: s.claims[learnerId] } : {};
  out.summaries = s.summaries?.[learnerId] ? { [learnerId]: s.summaries[learnerId] } : {};
  out.foundPoints = s.foundPoints?.[learnerId] ? { [learnerId]: s.foundPoints[learnerId] } : {};
  out.found = s.found[learnerId] ? { [learnerId]: s.found[learnerId] } : {};
  if (c.kind === "guessChart" && s.round >= 1) {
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
  if (c.kind === "survey") out.surveyResults = Object.fromEntries(c.items.filter((item) => s.answers[learnerId]?.[item.id]).map((item) => [item.id, surveyCounts(s, item.id)]));
  if (c.kind === "opinion" && !opinionsShown(c, s, learnerId)) out.opinions = s.opinions[learnerId] ? { [learnerId]: s.opinions[learnerId] } : {};
  else if (c.kind === "opinion" && c.settings.showNames === false) out.opinions = Object.fromEntries(Object.values(s.opinions).map((v, n) => [`anonymous-${n}`, v]));
  if (c.kind === "passWrite") passWriteForLearner(c, s, out, learnerId);
  delete out.tileMap;
  if (c.kind === "snap") snapForLearner(out);
  if (c.kind === "bingo") {
    const visibility = learnerCallVisibility(c);
    out.currentCall = visibility === "current" ? s.currentCall : null;
    out.called = visibility === "list" ? [...s.called] : visibility === "current" && s.currentCall ? [s.currentCall] : [];
  }
  return out;
}
function configForLearner(c, s, learnerId) {
  const out = structuredClone(c);
  out.settings.hasAnswerKey = hasActivityKey(c);
  if (s.phase !== "revealed") {
    delete out.settings.mazePath;
    delete out.settings.logicSolution;
    out.items = out.items.map(({ accepted: _key, ...item }) => {
      return item;
    });
  }
  out.items = out.items.map((item) => ({ ...item, ...item.content ? { content: splitKey({ type: "doc", content: item.content }).content.content } : {} }));
  if (c.kind === "bingo") {
    const visibility = learnerCallVisibility(c);
    const visibleCalls = visibility === "list" ? s.called : visibility === "current" && s.currentCall ? [s.currentCall] : [];
    const visibleIds = /* @__PURE__ */ new Set([...s.cards[learnerId] ?? [], ...visibleCalls]);
    const callIds = new Set(visibleCalls);
    out.items = out.items.filter((item) => visibleIds.has(item.id)).map((item) => ({ ...item, call: callIds.has(item.id) ? item.call : void 0 }));
  }
  if (c.kind === "memory") {
    const visible = Object.entries(s.deckMap ?? {}).filter(([id, entry]) => s.faceUp.includes(id) || s.won[entry.itemId]);
    if (s.deckMap) out.items = out.items.filter((item) => visible.some(([, entry]) => entry.itemId === item.id)).map((item) => {
      const a = visible.some(([, entry]) => entry.itemId === item.id && entry.side === "a"), b = visible.some(([, entry]) => entry.itemId === item.id && entry.side === "b");
      return { ...item, ...!a ? { title: "", content: [], picture: void 0 } : {}, ...!b ? { match: "", matchPicture: void 0 } : {} };
    });
  }
  if (c.kind === "dominoes") {
    const tiles = dominoTiles(c.items);
    out.items = s.order.map((id) => out.items.find((item) => item.id === id)).filter(Boolean).map((item) => {
      const tile = tiles.find((t) => t.id === item.id);
      return { ...item, title: tile.left, picture: tile.leftPicture, content: [], match: void 0, matchPicture: void 0, dominoRight: { text: tile.right, ...tile.rightPicture ? { picture: tile.rightPicture } : {} } };
    });
  }
  if (c.kind === "tiles") out.items = tilesForLearner(c, s);
  if (c.kind === "passWrite" && s.phase !== "revealed") out.items = [];
  if (c.kind === "snap" && s.phase !== "revealed") out.items = [];
  if (c.kind === "strips" && s.phase !== "revealed") out.items = s.order.map((id) => out.items.find((item) => item.id === id)).filter(Boolean);
  if (s.phase === "revealed") return out;
  if (c.kind === "cue") out.items = out.items.filter((i) => s.assignments[learnerId]?.includes(i.id));
  if (c.kind === "taboo") out.items = currentPerson(s)?.id === learnerId ? out.items.slice(s.cardIndex, s.cardIndex + 1) : [];
  if (c.kind === "spot") {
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
function withRoll(c, a, randomInt) {
  if (a.type !== "roll") return a;
  if (boardMoverOf(c.settings.mover) === "coin") {
    const coin = randomInt(2) === 0 ? "heads" : "tails";
    return { ...a, coin, die: coin === "heads" ? 1 : 2 };
  }
  const { coin: _coin, ...rest } = a;
  return { ...rest, die: randomInt(6) + 1 };
}
function nextRoller(c, state) {
  if (state.die === null) return currentPerson(state)?.id;
  const t = structuredClone(state);
  if (c.items[t.positions[currentPerson(t)?.id ?? ""] ?? 0]?.special !== "again" && t.people.length) {
    for (let n = 0; n < t.people.length * 2; n++) {
      t.turn = (t.turn + 1) % t.people.length;
      const id = currentPerson(t).id;
      if (!t.skip[id]) break;
      delete t.skip[id];
    }
  }
  return currentPerson(t)?.id;
}
function opinionsShown(c, s, learnerId) {
  return s.phase === "revealed" || c.settings.pinsVisible === "always" || c.settings.pinsVisible === "after" && !!s.opinions[learnerId];
}

// src/lib/calendarPair.ts
var PAIR_STALE = "The suggested time has changed. Check the new time.";
var ROLES = ["A", "B"];
var strings = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
var isPair = (a) => !!a && a.mode === "slots" && !!a.pair && typeof a.pair === "object" && a.pair.off !== true;
function pairFree(a) {
  const p = a?.pair ?? {};
  return { A: strings(p.free?.A), B: strings(p.free?.B) };
}
var slotId = (day, time) => `${day}@${time}`;
function parseSlot(id) {
  const m = /^(\d{1,2})@(\d{2}:\d{2})$/.exec(id);
  return m ? { day: Number(m[1]), time: m[2] } : null;
}
var pairSlots = (a) => a.view === "month" ? [] : calDays(a).flatMap((_, d) => calTimes(a).map((t) => slotId(d, t)));
var pairShared = (free) => free.A.filter((x) => free.B.includes(x));
var pairGrid = (a) => ({ view: a.view, start: a.start, days: a.days, weekday: a.weekday, from: a.from, to: a.to, step: a.step === 30 ? 30 : 60 });
var NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
function pairIssues(a, free = pairFree(a)) {
  if (a.view === "month") return ["Use a day or week view for Find a time together."];
  const slots = new Set(pairSlots(a));
  const out = [];
  for (const role of ROLES) {
    const list = free[role];
    if (list.some((x) => !slots.has(x))) out.push(`Learner ${role}\u2019s week has a free time outside the calendar. Choose the free times again.`);
    else if (new Set(list).size !== list.length) out.push(`Learner ${role}\u2019s week lists a free time twice. Choose the free times again.`);
  }
  if (out.length) return out;
  const shared = pairShared(free).length;
  if (shared === 0) return ["There is no time when both learners are free. Change one of the weeks."];
  if (shared > 1) return [`There are ${NUMBERS[shared] ?? shared} possible times. Leave one time free for both learners.`];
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
  return { revision: Number.isInteger(s.revision) ? Number(s.revision) : 0, offer, confirmed: strings(s.confirmed).filter((r) => r === "A" || r === "B"), done: s.done === true, agreed: typeof s.agreed === "string" ? s.agreed : "" };
}
function pairStep(state, free, role, step) {
  if (role !== "A" && role !== "B") throw new Error("This task isn\u2019t available to you.");
  const s = pairState(state);
  if (step.action === "confirm" && s.offer?.slot === step.slot && s.confirmed.includes(role) && step.revision === s.revision) return s;
  if (s.done) throw new Error("You\u2019ve already agreed a time.");
  if (step.revision !== s.revision) throw new Error(PAIR_STALE);
  if (step.action === "offer") {
    if (!free[role].includes(step.slot)) throw new Error("Choose a time when you\u2019re free.");
    return { ...s, offer: { by: role, slot: step.slot }, confirmed: [], revision: s.revision + 1 };
  }
  if (step.action === "confirm") {
    if (!s.offer || s.offer.slot !== step.slot) throw new Error(PAIR_STALE);
    if (!free[role].includes(step.slot)) throw new Error("You\u2019re busy then. Suggest another time.");
    const confirmed = [...s.confirmed, role];
    const done = ROLES.every((r) => confirmed.includes(r));
    return { ...s, confirmed, done, agreed: done ? step.slot : "" };
  }
  throw new Error("Choose a time, then try again.");
}
function pairView(a, free, state, role, partner) {
  const s = pairState(state);
  return { role, partner, free: [...free[role]], offer: s.offer, revision: s.revision, confirmed: [...s.confirmed], done: s.done, agreed: s.agreed, grid: pairGrid(a) };
}
function pairSignature(a, free) {
  const text = JSON.stringify([pairGrid(a), free.A, free.B]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}
export {
  ACTIVITY_COLOURS,
  ACTIVITY_KINDS,
  ACTIVITY_LABELS,
  BOARD_H,
  BOARD_RULE,
  BOARD_SQUARES,
  BOARD_W,
  CHART_SHAPES,
  FREE_BOARDS,
  PAIR_STALE,
  ROLES,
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
  chartBurst,
  chartInstruction,
  chartShape,
  chartSpots,
  checkDominoes,
  configForLearner,
  configFromNode,
  currentPerson,
  dominoTiles,
  hasActivityKey,
  initialActivity,
  isPair,
  learnerCallVisibility,
  mazeAdjacent,
  mazeFinish,
  mazeStart,
  newPairState,
  nextRoller,
  opinionsShown,
  oppositePairs,
  pairFree,
  pairGrid,
  pairIssues,
  pairLength,
  pairShared,
  pairSignature,
  pairSlotLabel,
  pairSlots,
  pairState,
  pairStep,
  pairView,
  parseItemList,
  parseSlot,
  plainText,
  ringSector,
  sameActivityPictureFrame,
  shuffled,
  slotId,
  stateForLearner,
  surveyCounts,
  transition,
  validateActivity,
  withRoll
};
