import { canDraw } from '../lib/canDraw';
import { quietly } from '../lib/quietly';
import { ctxOf, markOf, momentOf, type MiniPlay } from './rules';
import type { Engine } from './three/engine';
import type { MiniGame, MiniKind, MiniLook } from './model';
import type { Room } from './three/open';
import type { WorldApi } from './world';

// What stands behind a game's card before Play: its own first scene, with the teacher's words, drawn once and kept as a
// picture. Nothing of the game stays behind it: the graphics are given back before the picture is shown, and only one
// is drawn at a time, however many games a lesson has. Until it is there, and where it can't be drawn, the still
// picture of the world stands there (worlds/).

/** How far into the first word the picture is taken, in seconds: by then what comes in has come. */
const AT = 1.5;
/** What's missing is a test of memory, so its things keep their backs to the learner until Play. */
const HIDDEN = new Set<MiniKind>(['missing']);
const safe = (g: MiniGame): MiniGame => (HIDDEN.has(g.game) ? { ...g, items: g.items.map((_, i) => ({ w: '?' + '\u200b'.repeat(i), c: '' })) } : g);

/** A device that draws in 3D without graphics hardware would hold the page up for seconds, so it keeps the still picture.
 * `window.__miniScene` draws it all the same, for a test. */
export const quick = (look: MiniLook) => {
  if (!canDraw(look === 'simple')) return false;
  if (look === 'simple' || (window as { __miniScene?: boolean }).__miniScene) return true;
  const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info'), name = String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
};

/** Where no picture is drawn, the game's code is still fetched before Play is pressed. */
export const fetchWorlds = () => { void loaded().then(quiet).then(() => quietly(() => import('./three/engine'))); };

type Ask = { game: MiniGame; look: MiniLook; play: MiniPlay; room: Room; api: WorldApi; dress: () => Promise<WorldApi['dress']>; off: () => boolean };
let line: Promise<unknown> = Promise.resolve();
const made = new Map<string, string>(), MOST = 16;
export const coverKey = (game: MiniGame, look: MiniLook, play: MiniPlay, room: Room) => JSON.stringify([look, game.game, game.items, game.settings, play.k, play.go, play.a, Math.round(room.w / 40), Math.round(room.h / 40)]);
export const keptCover = (key: string) => made.get(key) ?? '';

/** Waits for a moment when the page has nothing better to do. */
const quiet = () => new Promise<void>((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 200)));
/** Anything pressed meanwhile is answered first. */
const breath = () => new Promise<void>((r) => setTimeout(r, 30));
const loaded = () => new Promise<void>((r) => (document.readyState === 'complete' ? r() : window.addEventListener('load', () => r(), { once: true })));

/** The picture's address, or '' when somebody no longer wants it or it couldn't be drawn. */
export function coverOf(key: string, ask: Ask): Promise<string> {
  const next = line.then(async () => {
    await loaded(); await quiet();
    if (ask.off()) return '';
    if (made.has(key)) return made.get(key)!;
    try { return await draw(key, ask); } catch (e) { if (!ask.off()) console.warn('The card keeps the still picture.', e); return ''; }
  });
  line = next;
  return next;
}

async function draw(key: string, { game: given, look, play, room, api, dress, off }: Ask): Promise<string> {
  const game = safe(given), hidden = game !== given;
  const start = look === 'simple' ? (await import('./flat/engine')).startFlat : await import('./three/engine').then(({ startEngine }) => (c: HTMLCanvasElement, k: MiniKind, ...rest: [WorldApi, Room, () => number]) => startEngine(c, k, look, ...rest, () => { /* The still picture stays. */ }));
  const worn = hidden ? null : await dress().catch(() => null); if (off()) return '';
  const from = play.e, first = momentOf(game, play, from); if (!first) return '';
  let t = from;
  // It is only looked at: nothing pressed, said, heard or counted comes out of it.
  const none = () => { /* Nothing comes of a picture. */ };
  const inert: WorldApi = { ...api, game, dress: worn, calm: true, hits: none, sound: none, right: none, wrong: none, placed: none, mended: none, caught: none, steer: none, reply: none, listen: none, tally: none, keyed: none, say: none, mine: () => false, read: async () => false, rest: async () => { await breath(); return !off(); }, now: () => ctxOf(game, play, t, api.me, api.people(), true) };
  await quiet(); if (off()) return '';
  const canvas = document.createElement('canvas');
  const engine: Engine = await start(canvas, game.game, inert, room, () => t);
  try {
    if (off()) return '';
    engine.world.load(first.i, first.from, markOf(play, first.i));
    const until = Math.max(from, first.from + AT);
    for (let i = 0; t < until && i < 200; i++) { t = Math.min(until, t + 0.1); engine.world.tick(0.1, t); }
    // Pictures and faces the scene asked for come in a moment.
    await breath(); await breath(); if (off()) return '';
    engine.resize(room);
    const k = Math.min(1, 1600 / Math.max(canvas.width, canvas.height)), flat = document.createElement('canvas');
    flat.width = Math.round(canvas.width * k); flat.height = Math.round(canvas.height * k);
    flat.getContext('2d')!.drawImage(canvas, 0, 0, flat.width, flat.height); // at once: WebGL lets go of what it drew
    const blob = await new Promise<Blob | null>((r) => flat.toBlob(r, 'image/jpeg', 0.88));
    flat.width = flat.height = 1;
    if (!blob) return '';
    const url = URL.createObjectURL(blob); made.set(key, url);
    if (made.size > MOST) { const [old, gone] = made.entries().next().value as [string, string]; made.delete(old); window.setTimeout(() => URL.revokeObjectURL(gone), 5000); }
    return url;
  } finally { engine.dispose(); }
}
