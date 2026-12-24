// What a game on a grid tells its picture. No 3D here: the plain version draws from it too.
export type Which = 'mine' | 'theirs';
export const WHICH: readonly Which[] = ['mine', 'theirs'];
export type SeaView = { ships: { id: string; long: number; cell: string; down: boolean; sunk: boolean; held?: boolean; bad?: boolean }[]; shots: Record<string, 'miss' | 'hit'>; shut: string[]; /** A shot in the air over this square, waiting for the answer. */ air: string | null };
export type LineView = { cells: string[]; /** The rest of your own picture, faint. */ guide: string[]; more: string[]; next: string | null; wrong: string | null; done: boolean };
export type GridView = {
  rows: number; cols: number; foot: boolean; /** Both boards the same size, side by side. */ even?: boolean; big: Which; pick: string | null; /** Whose turn it is to speak. */ turn: Which | null;
  seas?: Record<Which, SeaView>; lines?: Record<Which, LineView>;
  /** What has just happened, once for each `key`. */ news: { key: string; on: Which; is: 'miss' | 'hit' | 'sunk' | 'mark' | 'wrong' | 'win' | 'lost' | 'place'; cell?: string } | null;
};
export type Corners = Record<Which, { x: number; y: number }[]>;

/** The square `r:c` of the game as `c:r`, and back: for a picture whose two lists of headings have changed places. */
export const turnCell = (id: string) => id.split(':').reverse().join(':');
/** The same game with its rows and columns changed over. Only for ships: a line picture would come out on its side. */
export function turnView(v: GridView): GridView {
  const list = (all: string[]) => all.map(turnCell), one = (id: string | null) => (id ? turnCell(id) : id);
  const sea = (s: SeaView): SeaView => ({ ships: s.ships.map((x) => ({ ...x, cell: turnCell(x.cell), down: !x.down })), shots: Object.fromEntries(Object.entries(s.shots).map(([k, is]) => [turnCell(k), is])), shut: list(s.shut), air: one(s.air) });
  return { ...v, rows: v.cols, cols: v.rows, pick: one(v.pick), ...(v.seas ? { seas: { mine: sea(v.seas.mine), theirs: sea(v.seas.theirs) } } : {}), news: v.news?.cell ? { ...v.news, cell: turnCell(v.news.cell) } : v.news };
}
