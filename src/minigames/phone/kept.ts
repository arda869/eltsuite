import type { MiniGame, MiniKind } from '../model';

// What a phone remembers of the minigames, on this device only: which games' first moves have been shown, and the best score of
// each game. None of it is sent anywhere, and none of it is a mark.

const read = <V,>(key: string, or: V): V => { try { return JSON.parse(localStorage.getItem(key) ?? '') as V; } catch { return or; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* Nothing is kept: a private window, or no room. */ } };

const SHOWN = 'mini-shown';
/** Nobody has been shown how this game is touched on this device yet. */
export const firstTime = (game: MiniKind) => { const l = read<unknown>(SHOWN, []); return !(Array.isArray(l) && l.includes(game)); };
export const wasShown = (game: MiniKind) => { if (firstTime(game)) { const l = read<unknown>(SHOWN, []); write(SHOWN, [...(Array.isArray(l) ? l : []), game]); } };

const BESTS = 'mini-bests', MOST = 200;
type Bests = Record<string, { b: number; t: number }>;
/** A short name for a text, always the same one. It can't be read back. */
export function shortOf(s: string) { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
/** One game with these words and settings, for this person: a teacher's change makes another game of it. */
export const gameKey = (g: MiniGame, me: string) => shortOf(JSON.stringify([me, g.game, g.items.map((i) => [i.w, i.c]), g.settings.time, g.settings.lives]));
export const bestOf = (key: string): number | undefined => { const b = read<Bests>(BESTS, {})?.[key]?.b; return typeof b === 'number' ? b : undefined; };
/** The best is kept, and the games played longest ago are let go. */
export function keepBest(key: string, score: number, now = Date.now()) {
  const all = read<Bests>(BESTS, {}) ?? {}, was = all[key]?.b;
  const next = { ...all, [key]: { b: Math.max(score, typeof was === 'number' ? was : 0), t: now } }, keys = Object.keys(next).sort((x, y) => next[y].t - next[x].t).slice(0, MOST);
  write(BESTS, Object.fromEntries(keys.map((k) => [k, next[k]])));
}
