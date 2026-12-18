// Four-sided tiles: square tiles with a word on each edge. The teacher writes pairs (go = went); each pair is
// split across one touching edge of a solved grid, and the outside edges stay blank. Learners move and turn the
// tiles until every touching edge holds a pair.
import type { ActivityConfig, ActivityIssue } from './model';
import type { ActivityState } from './state';

/** Top, right, bottom, left. */
export type TileEdges = [string, string, string, string];
export const TILE_GRIDS = [[2, 2], [2, 3], [3, 3], [3, 4], [4, 4]] as const;
export const tileGrid = (c: ActivityConfig) => {
  const rows = c.settings.tileRows ?? 3, cols = c.settings.tileCols ?? 3;
  // The editor offers the usual sizes; any grid of 2 to 4 rows and columns works (an import can choose one).
  const ok = (n: number) => n === 2 || n === 3 || n === 4;
  return ok(rows) && ok(cols) ? { rows, cols } : { rows: 3, cols: 3 };
};
/** How many pairs a grid needs: one for every touching edge. */
export const tilePairsNeeded = (rows: number, cols: number) => rows * (cols - 1) + (rows - 1) * cols;
const norm = (v: string) => v.trim().toLocaleLowerCase().replace(/\s+/g, ' ');

export function validateTiles(c: ActivityConfig): ActivityIssue[] {
  const out: ActivityIssue[] = [], { rows, cols } = tileGrid(c), need = tilePairsNeeded(rows, cols);
  if (c.items.length !== need) out.push({ field: 'items', message: `A ${rows} × ${cols} set of tiles needs ${need} pairs. You have ${c.items.length}.` });
  c.items.forEach((item, n) => { if (!item.title.trim() || !item.match?.trim()) out.push({ field: `items.${n}.match`, message: `Pair ${n + 1} needs a word on both sides.` }); });
  return out;
}

/** Turn edges clockwise a number of quarter turns: the top word moves to the right. */
export function turned(edges: readonly string[], turns: number): TileEdges {
  const k = ((turns % 4) + 4) % 4;
  return [0, 1, 2, 3].map(i => edges[(i - k + 4) % 4] ?? '') as TileEdges;
}

/** The solved grid, tile by tile in reading order. Pairs fill each tile's right edge, then its bottom edge. */
export function solvedTiles(c: ActivityConfig): TileEdges[] {
  const { rows, cols } = tileGrid(c), tiles = Array.from({ length: rows * cols }, () => ['', '', '', ''] as TileEdges);
  let k = 0;
  const place = (a: number, aSide: number, b: number, bSide: number) => {
    const item = c.items[k], flip = k % 2 === 1; k++;
    if (!item) return;
    // Every other pair is the other way round, so no tile has all the first halves.
    tiles[a][aSide] = (flip ? item.match : item.title)?.trim() ?? '';
    tiles[b][bSide] = (flip ? item.title : item.match)?.trim() ?? '';
  };
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    const at = r * cols + col;
    if (col < cols - 1) place(at, 1, at + 1, 3);
    if (r < rows - 1) place(at, 2, at + cols, 0);
  }
  return tiles;
}

/** Deal the tiles: each has a random name (so its name says nothing about its place), a place and a turn. */
export function dealTiles(c: ActivityConfig, random: () => number): Pick<ActivityState, 'tileMap' | 'tilePlaces' | 'tileTurns' | 'tileChecks'> {
  const { rows, cols } = tileGrid(c), count = rows * cols, tileMap: NonNullable<ActivityState['tileMap']> = {};
  for (let at = 0; at < count; at++) {
    let id = '';
    for (let tries = 0; tries < 32 && (!id || tileMap[id]); tries++) id = 't' + Math.floor(random() * 4294967295).toString(36) + Math.floor(random() * 4294967295).toString(36);
    if (tileMap[id]) throw new Error('Shuffle the tiles again.');
    tileMap[id] = { at, offset: Math.floor(Math.max(0, Math.min(0.999999, random())) * 4) };
  }
  const ids = Object.keys(tileMap), places = [...ids];
  for (let i = places.length - 1; i > 0; i--) { const j = Math.floor(Math.max(0, Math.min(0.999999, random())) * (i + 1)); [places[i], places[j]] = [places[j], places[i]]; }
  return { tileMap, tilePlaces: places, tileTurns: Object.fromEntries(ids.map(id => [id, 0])), tileChecks: {} };
}

/** Each tile's own face: its solved edges, turned by its hidden offset. This is all a learner receives. */
export function tileFaces(c: ActivityConfig, s: Pick<ActivityState, 'tileMap'>): Record<string, TileEdges> {
  const fromItems = c.items.filter(item => item.tileEdges?.length === 4);
  if (fromItems.length) return Object.fromEntries(fromItems.map(item => [item.id, item.tileEdges as TileEdges]));
  const solved = solvedTiles(c);
  return Object.fromEntries(Object.entries(s.tileMap ?? {}).map(([id, t]) => [id, turned(solved[t.at] ?? ['', '', '', ''], t.offset)]));
}
/** The words on a tile as it lies now. */
export const shownEdges = (faces: Record<string, TileEdges>, s: Pick<ActivityState, 'tileTurns'>, id: string) => turned(faces[id] ?? ['', '', '', ''], s.tileTurns?.[id] ?? 0);

/** Every touching edge in the grid, named h{row}-{col} (to the right of a tile) or v{row}-{col} (below it). */
export function touchingEdges(rows: number, cols: number) {
  const out: { key: string; a: number; aSide: number; b: number; bSide: number }[] = [];
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    const at = r * cols + col;
    if (col < cols - 1) out.push({ key: `h${r}-${col}`, a: at, aSide: 1, b: at + 1, bSide: 3 });
    if (r < rows - 1) out.push({ key: `v${r}-${col}`, a: at, aSide: 2, b: at + cols, bSide: 0 });
  }
  return out;
}

/** Check every touching edge: the two words must be the two halves of one of the teacher's pairs. */
export function checkTileEdges(c: ActivityConfig, s: Pick<ActivityState, 'tileMap' | 'tilePlaces' | 'tileTurns'>): Record<string, boolean> {
  const { rows, cols } = tileGrid(c), faces = tileFaces(c, s), places = s.tilePlaces ?? [];
  const pairs = new Set(c.items.flatMap(item => [`${norm(item.title)}\u0000${norm(item.match ?? '')}`, `${norm(item.match ?? '')}\u0000${norm(item.title)}`]));
  return Object.fromEntries(touchingEdges(rows, cols).map(e => {
    const a = shownEdges(faces, s, places[e.a])[e.aSide], b = shownEdges(faces, s, places[e.b])[e.bSide];
    return [e.key, !!a.trim() && !!b.trim() && pairs.has(`${norm(a)}\u0000${norm(b)}`)];
  }));
}

export function moveTile(s: ActivityState, tileId: unknown, to: unknown): void {
  const places = s.tilePlaces ?? [], from = places.indexOf(String(tileId));
  if (from < 0 || !Number.isInteger(to) || (to as number) < 0 || (to as number) >= places.length) throw new Error('Choose a tile and a place on the grid.');
  const next = [...places]; [next[from], next[to as number]] = [next[to as number], next[from]];
  s.tilePlaces = next; clearCheck(s);
}
export function turnTile(s: ActivityState, tileId: unknown): void {
  if (!s.tilePlaces?.includes(String(tileId))) throw new Error('Choose a tile to turn.');
  s.tileTurns = { ...s.tileTurns, [String(tileId)]: ((s.tileTurns?.[String(tileId)] ?? 0) + 1) % 4 }; clearCheck(s);
}
const clearCheck = (s: ActivityState) => { s.checked = false; s.correct = null; s.tileChecks = {}; };

export function checkTiles(c: ActivityConfig, s: ActivityState): void {
  s.tileChecks = checkTileEdges(c, s); s.checked = true; s.correct = Object.values(s.tileChecks).every(Boolean);
  if (s.correct) s.completed = s.people.map(p => p.id);
}
/** Show the answer: every tile in its place, the right way up. */
export function solveTiles(c: ActivityConfig, s: ActivityState): void {
  const places: string[] = [], turns: Record<string, number> = {};
  for (const [id, t] of Object.entries(s.tileMap ?? {})) { places[t.at] = id; turns[id] = (4 - t.offset) % 4; }
  if (places.length) { s.tilePlaces = places; s.tileTurns = turns; s.tileChecks = checkTileEdges(c, s); s.checked = true; s.correct = true; }
}

/** The tiles a learner's device receives: their faces only, in name order, never the pairs or their places. */
export function tilesForLearner(c: ActivityConfig, s: ActivityState) {
  const faces = tileFaces(c, s);
  return Object.keys(faces).sort().map(id => ({ id, title: '', tileEdges: faces[id] }));
}

/** The answer key in one line: the pairs. */
export const tilesKeyText = (c: ActivityConfig) => c.items.map(item => `${item.title.trim()} – ${(item.match ?? '').trim()}`).join('; ');
