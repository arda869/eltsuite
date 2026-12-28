// Language mazes with walls. The teacher types the way out and the wrong turns, and the words are laid
// out on a grid of squares: each word on the way out has its own square, each wrong turn is a dead end
// joined to one square on the way (before Finish), and every other square is closed. The open squares
// and their openings form a tree: all joined up, with one fewer opening than open squares. A tree has
// exactly one route between any two squares, so there is exactly one way out.
//
// Squares are numbered row by row from 0. An opening between two touching squares is stored as "a-b"
// (smaller number first), so the layout can be saved as it is (Firestore can't keep nested lists).
// A saved maze keeps its checked layout and is never laid out again when it opens.

export type MazeKind = 'words' | 'sounds';
export type MazeSound = '/j/' | '/w/' | '/r/';
export type MazeSizeId = 'small' | 'medium' | 'large';
export const MAZE_SIZES: { id: MazeSizeId; rows: number; cols: number; label: string }[] = [
  { id: 'small', rows: 4, cols: 5, label: 'Small · 4 × 5' },
  { id: 'medium', rows: 4, cols: 6, label: 'Medium · 4 × 6' },
  { id: 'large', rows: 6, cols: 8, label: 'Large · 6 × 8' },
];
export const MAZE_SOUNDS: MazeSound[] = ['/j/', '/w/', '/r/'];
/** A linking sound turns the learner: /j/ left, /w/ straight on, /r/ right, from the way they face. */
export const SOUND_TURNS: Record<MazeSound, -1 | 0 | 1> = { '/j/': -1, '/w/': 0, '/r/': 1 };
export const TURN_WORDS: Record<-1 | 0 | 1, string> = { [-1]: 'turn left', 0: 'straight on', 1: 'turn right' };
/** Headings: 0 up (north), 1 right (east), 2 down (south), 3 left (west). */
export const HEADING_WORDS = ['up', 'right', 'down', 'left'];

/** The saved maze, on the activity's settings. Cells hold the activity's item ids. */
export type MazeSettings = {
  v: 1; kind: MazeKind; rows: number; cols: number; seed: number;
  cells: (string | null)[]; open: string[];
  heading?: number;      // sound maze: the way the learner faces at Start
  sounds?: MazeSound[];  // sound maze: the linking sound in each phrase on the way out (teacher only)
};
/** A laid-out maze. Cells hold keys (item ids, or the maker's word ids); route is the way out, square by square. */
export type MazeLayout = {
  rows: number; cols: number; cells: (string | null)[]; open: string[]; route: number[];
  kind?: MazeKind; heading?: number; sounds?: MazeSound[]; seed?: number;
};
export type MazeInput = {
  kind: MazeKind; rows: number; cols: number;
  path: string[]; wrong: string[];         // keys, in order
  label?: (key: string) => string;          // the words, to check them; defaults to the key
  heading?: number; sounds?: MazeSound[];
};
export type MazeCheck = 'words' | 'route' | 'wrong' | 'fit';
export type MazeProblem = { check: MazeCheck; message: string; squares: number[] };
export class MazeError extends Error {}

const curly = (text: string) => `‘${text}’`;
export const openKey = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;
export function parseOpen(key: string): [number, number] | null {
  const m = /^(\d+)-(\d+)$/.exec(key);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
/** The squares above, right of, below and left of a square (-1 off the grid). */
export function neighbours(i: number, rows: number, cols: number): [number, number, number, number] {
  return [i >= cols ? i - cols : -1, i % cols < cols - 1 ? i + 1 : -1, i + cols < rows * cols ? i + cols : -1, i % cols ? i - 1 : -1];
}
/** Which way a step goes: 0 up, 1 right, 2 down, 3 left; -1 when the squares don't touch side by side. */
export function headingOf(from: number, to: number, cols: number): number {
  const dx = to % cols - from % cols, dy = Math.floor(to / cols) - Math.floor(from / cols);
  return dx === 0 && dy === -1 ? 0 : dx === 1 && dy === 0 ? 1 : dx === 0 && dy === 1 ? 2 : dx === -1 && dy === 0 ? 3 : -1;
}
/** A turn from the way you face: -1 left, 0 straight on, 1 right, 2 back. */
export const turnOf = (facing: number, heading: number) => { const t = (heading - facing + 4) % 4; return t === 3 ? -1 : t as 0 | 1 | 2; };
const norm = (text: string) => text.trim().normalize('NFKC').toLowerCase();

/** The linking sound a phrase probably has, from the spelling of its first word. The teacher confirms it. */
export function guessSound(phrase: string): MazeSound | null {
  const first = phrase.trim().toLowerCase().split(/\s+/)[0]?.replace(/[^a-z']/g, '') ?? '';
  if (!first || phrase.trim().split(/\s+/).length < 2) return null;
  if (/(r|re)$/.test(first)) return '/r/';
  if (/(o|u|w|oo|ue|ou)$/.test(first)) return '/w/';
  if (/(e|i|y|ee|ay|ey)$/.test(first)) return '/j/';
  return null;
}

function checkInput(m: MazeInput) {
  const label = m.label ?? ((k: string) => k);
  if (!Number.isInteger(m.rows) || !Number.isInteger(m.cols) || m.rows < 2 || m.cols < 2 || m.rows > 8 || m.cols > 8) throw new MazeError('Choose a maze size.');
  if (m.path.length < 2) throw new MazeError('Add at least two words to the way out.');
  if (!m.wrong.length) throw new MazeError('Add at least one wrong turn.');
  if (m.path.length + m.wrong.length > m.rows * m.cols) throw new MazeError(`There are ${m.path.length + m.wrong.length} words and ${m.rows * m.cols} squares. Choose a larger size or use fewer words.`);
  const words = [...m.path, ...m.wrong].map(label);
  const empty = words.findIndex(w => !w.trim());
  if (empty >= 0) throw new MazeError('One of the boxes is empty. Type a word in it or remove it.');
  const seen = new Map<string, string>();
  for (const w of words) { const n = norm(w); if (seen.has(n)) throw new MazeError(`${curly(w.trim())} is in the maze twice. Use each word once.`); seen.set(n, w); }
  if (m.kind === 'sounds') {
    if (!Number.isInteger(m.heading) || m.heading! < 0 || m.heading! > 3) throw new MazeError('Choose which way learners face at Start.');
    if (m.sounds?.length !== m.path.length - 1 || m.sounds.some(s => !(s in SOUND_TURNS))) throw new MazeError('Choose the linking sound in every phrase on the way out, except the last.');
  }
}

/** Lays out a maze. The same input and seed always give the same maze. Throws a MazeError that says what to change. */
export function makeMaze(m: MazeInput, seed = 1): MazeLayout {
  checkInput(m);
  const { rows, cols, path, wrong, kind } = m;
  let r = seed >>> 0, budget = 60000;
  const shuffle = <T,>(values: T[]) => {
    const a = [...values];
    for (let i = a.length - 1; i > 0; i--) { r = (Math.imul(1664525, r) + 1013904223) >>> 0; const j = Math.floor((i + 1) * r / 4294967296); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const finish = (route: number[]): MazeLayout | null => {
    const used = new Set(route), leaves = new Map<number, number>();
    // In a sound maze, nothing waits behind the learner at Start: every way there is a turn or straight on.
    route.forEach((v, i) => { if (i < path.length - 1) neighbours(v, rows, cols).forEach((n, h) => { if (n >= 0 && !used.has(n) && !leaves.has(n) && !(kind === 'sounds' && i === 0 && h === ((m.heading ?? 0) + 2) % 4)) leaves.set(n, v); }); });
    if (leaves.size < wrong.length) return null;
    const cells: (string | null)[] = Array(rows * cols).fill(null), open: string[] = [];
    route.forEach((v, i) => { cells[v] = path[i]; if (i) open.push(openKey(route[i - 1], v)); });
    shuffle([...leaves]).slice(0, wrong.length).forEach(([v, p], i) => { cells[v] = wrong[i]; open.push(openKey(v, p)); });
    open.sort((a, b) => parseOpen(a)![0] - parseOpen(b)![0] || parseOpen(a)![1] - parseOpen(b)![1]);
    return { rows, cols, cells, open, route, kind, seed, ...(kind === 'sounds' ? { heading: m.heading, sounds: [...m.sounds!] } : {}) };
  };
  const walk = (route: number[], heading: number): MazeLayout | null => {
    if (--budget < 0) return null;
    if (route.length === path.length) return finish(route);
    const at = route[route.length - 1], next = neighbours(at, rows, cols);
    const choices = kind === 'sounds' ? [(heading + SOUND_TURNS[m.sounds![route.length - 1]] + 4) % 4] : shuffle([0, 1, 2, 3]);
    for (const h of choices) {
      const b = next[h];
      if (b >= 0 && !route.includes(b)) { const found = walk([...route, b], h); if (found) return found; }
    }
    return null;
  };
  for (const start of shuffle(Array.from({ length: rows * cols }, (_, i) => i))) {
    const found = walk([start], m.heading ?? 0);
    if (found) return found;
    if (budget < 0) break;
  }
  throw new MazeError(kind === 'sounds'
    ? 'We couldn’t fit these turns in this size. Try another layout, a larger size or fewer wrong turns, or check the sounds.'
    : 'We couldn’t fit this maze. Try another layout, a larger size or fewer wrong turns.');
}

/** About how many characters fit in a square on an A4 page, per line and in all. */
export function mazeSquareFit(rows: number, cols: number) {
  const width = 180 / cols, height = Math.min(width, 190 / rows); // mm: the A4 text width, and the room under the instruction
  const perLine = Math.max(4, Math.floor((width - 5) / 1.85));   // Fraunces 10.2pt: about 1.85 mm a character
  const lines = Math.max(1, Math.floor((height - 7) / 5.4));      // 10.2pt at 1.5 line height, under a Start or Finish label
  return { perLine, lines };
}

/** What is wrong with a maze, in plain words, with the squares to show. An empty list means it works. */
export function mazeProblems(l: MazeLayout, o: { label?: (key: string) => string; wrong?: string[]; fit?: boolean } = {}): MazeProblem[] {
  const out: MazeProblem[] = [];
  const { rows, cols, cells, route } = l;
  const word = (i: number) => curly((o.label ?? ((k: string) => k))(cells[i] ?? '').trim() || `square ${i + 1}`);
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 2 || cols < 2 || rows > 8 || cols > 8 || cells.length !== rows * cols) return [{ check: 'route', message: 'The maze grid is incomplete. Make the maze again.', squares: [] }];
  const active = cells.map((k, i) => k === null ? -1 : i).filter(i => i >= 0);
  // Words: each once.
  const seen = new Map<string, number>();
  for (const i of active) {
    const n = norm((o.label ?? ((k: string) => k))(cells[i]!));
    if (!n) out.push({ check: 'words', message: `Square ${i + 1} has no word. Type one in it.`, squares: [i] });
    else if (seen.has(n)) out.push({ check: 'words', message: `${word(i)} is in the maze twice. Use each word once.`, squares: [seen.get(n)!, i] });
    else seen.set(n, i);
  }
  // Openings: between touching open squares, each once.
  const edges: [number, number][] = [], keys = new Set<string>();
  for (const key of l.open) {
    const e = parseOpen(key);
    if (!e || e[0] >= cells.length || e[1] >= cells.length || headingOf(e[0], e[1], cols) < 0 || keys.has(openKey(...e))) { out.push({ check: 'route', message: 'An opening joins squares that don’t touch. Make the maze again.', squares: [] }); continue; }
    keys.add(openKey(...e));
    if (cells[e[0]] === null || cells[e[1]] === null) { const w = cells[e[0]] === null ? e[1] : e[0]; out.push({ check: 'wrong', message: `There is an opening into an empty square next to ${word(w)}. Close it.`, squares: [e[0], e[1]] }); continue; }
    edges.push(e);
  }
  const isOpen = (a: number, b: number) => keys.has(openKey(a, b));
  // The way out: at least two squares, each once, each opening onto the next.
  const onRoute = new Set(route);
  if (route.length < 2 || onRoute.size !== route.length || route.some(i => !Number.isInteger(i) || i < 0 || i >= cells.length || cells[i] === null)) out.push({ check: 'route', message: 'The way out needs at least two squares, each used once. Make the maze again.', squares: [] });
  else {
    for (let n = 1; n < route.length; n++) if (!isOpen(route[n - 1], route[n])) out.push({ check: 'route', message: `The way out is blocked between ${word(route[n - 1])} and ${word(route[n])}. Open the wall between them.`, squares: [route[n - 1], route[n]] });
    // A second way: an opening between two squares on the way that aren't next to each other on it.
    for (const [a, b] of edges) if (onRoute.has(a) && onRoute.has(b) && Math.abs(route.indexOf(a) - route.indexOf(b)) !== 1) out.push({ check: 'route', message: `There’s a shortcut between ${word(a)} and ${word(b)}. Close one opening or choose another layout.`, squares: [a, b] });
    if (l.kind === 'sounds' && l.sounds && Number.isInteger(l.heading)) {
      let facing = l.heading!;
      for (let n = 1; n < route.length; n++) {
        const step = headingOf(route[n - 1], route[n], cols), sound = l.sounds[n - 1];
        if (!sound || step < 0 || turnOf(facing, step) !== SOUND_TURNS[sound]) { out.push({ check: 'route', message: `The turn after ${word(route[n - 1])} doesn’t match its sound${sound ? ` ${sound}` : ''}. Change the sound or choose another layout.`, squares: [route[n - 1], route[n]] }); break; }
        facing = step;
      }
    }
  }
  // Wrong turns: each a dead end, joined only to one square on the way before Finish.
  const finish = route[route.length - 1];
  for (const i of active.filter(i => !onRoute.has(i))) {
    const links = edges.filter(([a, b]) => a === i || b === i).map(([a, b]) => a === i ? b : a);
    if (!links.length) out.push({ check: 'wrong', message: `Learners can’t reach ${word(i)}. Open one wall between it and a square on the way out.`, squares: [i] });
    else if (links.length > 1 || !onRoute.has(links[0])) out.push({ check: 'wrong', message: `${word(i)} isn’t a dead end. Close walls around it until it has one opening, onto the way out.`, squares: [i, ...links] });
    else if (links[0] === finish) out.push({ check: 'wrong', message: `${word(i)} opens onto Finish. Join it to a square earlier on the way out.`, squares: [i, finish] });
  }
  if (o.wrong) {
    const off = new Set(active.filter(i => !onRoute.has(i)).map(i => cells[i]));
    const missing = o.wrong.filter(k => !off.has(k));
    if (missing.length || off.size !== o.wrong.length) out.push({ check: 'wrong', message: 'Not every wrong turn is in the maze. Make the maze again.', squares: [] });
  }
  // Every square joined up with one fewer opening than squares: a tree, so only one way through.
  if (!out.length && edges.length !== active.length - 1) out.push({ check: 'route', message: 'There is more than one way through. Close an opening or choose another layout.', squares: [] });
  if (o.fit) {
    const { perLine, lines } = mazeSquareFit(rows, cols);
    for (const i of active) {
      const text = (o.label ?? ((k: string) => k))(cells[i]!).trim();
      const longest = Math.max(...text.split(/\s+/).map(w => w.length));
      if (longest > perLine || text.length > perLine * lines) { out.push({ check: 'fit', message: `${word(i)} is too long for a square on paper. Use a shorter phrase${cols > 5 ? ', or choose Small for bigger squares' : ''}.`, squares: [i] }); break; }
    }
  }
  return out;
}

/** The squares you can step to from a square, through its openings. */
export function mazeOpenings(l: Pick<MazeLayout, 'rows' | 'cols' | 'cells' | 'open'>, at: number): { to: number; heading: number }[] {
  const keys = new Set(l.open);
  return neighbours(at, l.rows, l.cols).map((to, heading) => ({ to, heading })).filter(({ to }) => to >= 0 && l.cells[to] !== null && keys.has(openKey(at, to)));
}

/** Opens or closes the wall between two touching squares. */
export function toggleWall(l: MazeLayout, a: number, b: number): MazeLayout {
  const key = openKey(a, b);
  return { ...l, open: l.open.includes(key) ? l.open.filter(k => k !== key) : [...l.open, key].sort((x, y) => parseOpen(x)![0] - parseOpen(y)![0] || parseOpen(x)![1] - parseOpen(y)![1]) };
}

/** Finds the way out by itself, from Start to Finish, through the openings: how many there are, up to two. */
export function countWaysOut(l: Pick<MazeLayout, 'rows' | 'cols' | 'cells' | 'open'>, start: number, finish: number): number {
  let ways = 0;
  const visit = (at: number, seen: Set<number>) => {
    if (ways > 1) return;
    if (at === finish) { ways++; return; }
    for (const { to } of mazeOpenings(l, at)) if (!seen.has(to)) { seen.add(to); visit(to, seen); seen.delete(to); }
  };
  visit(start, new Set([start]));
  return ways;
}

/** The activity settings for a laid-out maze whose cells hold item ids: the maze, and the private way out. */
export function mazeSettingsOf(l: MazeLayout) {
  const path = l.route.map(i => l.cells[i]!);
  const maze: MazeSettings = { v: 1, kind: l.kind ?? 'words', rows: l.rows, cols: l.cols, seed: l.seed ?? 1, cells: [...l.cells], open: [...l.open], ...(l.kind === 'sounds' ? { heading: l.heading ?? 0, sounds: [...(l.sounds ?? [])] } : {}) };
  return { maze, mazePath: path, mazeStart: path[0], mazeFinish: path.at(-1)!, mazeCols: l.cols };
}

/** The saved maze as a layout again, with its way out (from the private path). */
export function layoutOf(m: MazeSettings, path: string[]): MazeLayout {
  return { rows: m.rows, cols: m.cols, cells: [...m.cells], open: [...m.open], route: path.map(id => m.cells.indexOf(id)), kind: m.kind, seed: m.seed, ...(m.kind === 'sounds' ? { heading: m.heading, sounds: m.sounds && [...m.sounds] } : {}) };
}
