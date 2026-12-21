import { useEffect, useState } from 'react';
import { deleteField, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

// Home is a grid of tiles, four columns wide. Each teacher can change which tiles show and how wide
// each is; the layout is kept on their profile (users/{uid}.homeTiles) and comes back on any device.

export type TileKey = 'next' | 'today' | 'needs' | 'classes' | 'files' | 'messages' | 'hub' | 'make';
export type TileWidth = 1 | 2 | 4;
export type Tile = { k: TileKey; w: TileWidth };

export const TILE_NAMES: Record<TileKey, string> = {
  next: 'Up next',
  today: 'Today',
  needs: 'Needs you',
  classes: 'Classes',
  files: 'My Files',
  messages: 'Messages',
  hub: 'Resource Hub',
  make: 'Make something',
};

export const DEFAULT_TILES: Tile[] = [
  { k: 'next', w: 2 },
  { k: 'today', w: 1 },
  { k: 'needs', w: 1 },
  { k: 'classes', w: 1 },
  { k: 'files', w: 1 },
  { k: 'messages', w: 1 },
  { k: 'hub', w: 1 },
  { k: 'make', w: 4 },
];

export const WIDTHS: TileWidth[] = [1, 2, 4];
export const widthName = (w: TileWidth) => (w === 1 ? 'Narrow' : w === 2 ? 'Half' : 'Full width');

// A saved layout, checked: unknown tiles, repeats and odd widths are left out.
export function cleanTiles(v: unknown): Tile[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: Tile[] = [];
  for (const t of v) {
    const k = (t as { k?: unknown })?.k;
    const w = Number((t as { w?: unknown })?.w);
    if (typeof k !== 'string' || !(k in TILE_NAMES) || seen.has(k)) continue;
    seen.add(k);
    out.push({ k: k as TileKey, w: (WIDTHS.includes(w as TileWidth) ? w : 1) as TileWidth });
  }
  return out;
}

// The teacher's Home layout, live: the default until they change it.
export function useHomeTiles(uid: string) {
  const [saved, setSaved] = useState<Tile[] | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (s) => setSaved(cleanTiles(s.data()?.homeTiles)), () => setSaved(null));
  }, [uid]);
  return { tiles: saved ?? DEFAULT_TILES, changed: !!saved, ready: saved !== undefined };
}

export const saveHomeTiles = (uid: string, tiles: Tile[]) => updateDoc(doc(db, 'users', uid), { homeTiles: tiles.map((t) => ({ k: t.k, w: t.w })) });
export const resetHomeTiles = (uid: string) => updateDoc(doc(db, 'users', uid), { homeTiles: deleteField() });
