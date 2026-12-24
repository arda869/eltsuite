// What a game on a grid tells its picture. No 3D here: the plain version draws from it too.
export type Which = 'mine' | 'theirs';
export const WHICH: readonly Which[] = ['mine', 'theirs'];
export type SeaView = { ships: { id: string; long: number; cell: string; down: boolean; sunk: boolean; held?: boolean; bad?: boolean }[]; shots: Record<string, 'miss' | 'hit'>; shut: string[]; /** A shot in the air over this square, waiting for the answer. */ air: string | null };
export type LineView = { cells: string[]; /** The rest of your own picture, faint. */ guide: string[]; more: string[]; next: string | null; wrong: string | null; done: boolean };
export type GridView = {
  rows: number; cols: number; foot: boolean; big: Which; pick: string | null; /** Whose turn it is to speak. */ turn: Which | null;
  seas?: Record<Which, SeaView>; lines?: Record<Which, LineView>;
  /** What has just happened, once for each `key`. */ news: { key: string; on: Which; is: 'miss' | 'hit' | 'sunk' | 'mark' | 'wrong' | 'win' | 'lost' | 'place'; cell?: string } | null;
};
export type Corners = Record<Which, { x: number; y: number }[]>;
