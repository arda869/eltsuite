import type { MiniGame, MiniLook } from '../minigames/model';
import { kindOf } from '../minigames/kinds';
import { SCENE_FOOT } from '../minigames/shape';
import '../minigames/minigames.css';
import type { WorldApi } from '../minigames/world';
import { fetched } from './pack';

// The picture on the cover of a downloaded game, and behind its start screen: the game’s own world, drawn here with the
// teacher’s own first question in it, without its score and clue. The pictures the app has of each game (worlds) show
// words nobody in this class has seen, so where a game can’t be drawn its picture is made soft until none can be read.

const W = 1280, H = 960, QUALITY = 0.82;
export type GameArt = { url: string; /** The colour of the cover: that of the picture’s own sky or wall. */ colour: string };

export async function miniArt(game: MiniGame, look: MiniLook, picture: (src: string) => Promise<string>): Promise<GameArt> {
  try { return finish(await drawn(game, look, picture)); } catch (e) { console.warn('The cover of the game has its usual picture.', e); }
  const { pictureOf } = await import('../minigames/worlds');
  return finish(await shipped(pictureOf(game.game, look), 26));
}
/** A picture that has no words in it, as it is. */
export const shippedArt = async (url: string): Promise<GameArt> => finish(await shipped(url, 0));

const canvasOf = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
async function drawn(game: MiniGame, look: MiniLook, picture: (src: string) => Promise<string>) {
  const { canDraw } = await import('../lib/canDraw');
  if (!canDraw(look === 'simple')) throw Error('We couldn’t draw this game on this device.');
  const [{ ctxOf, newPlay, momentOf }, simple, world] = await Promise.all([import('../minigames/rules'), look === 'simple' ? import('../minigames/flat/engine') : null, look === 'simple' ? null : import('../minigames/three/engine')]);
  const dress = await import('../minigames/dressDraw').then((m) => m.dressFor(game, look, picture)).catch(() => null);
  // The letters its signs are written in. A letter that comes later would be missing from the picture.
  await Promise.all(['40px "Lilita One"', '700 40px Karla', '600 40px Fraunces'].map((f) => document.fonts.load(f).catch(() => [])));
  const canvas = canvasOf(), play = newPlay('cover', 0), room = { w: W, h: H, frame: { x: 0, y: 0, w: W, h: H } }, off = () => {};
  let at = 0;
  const api: WorldApi = {
    game, seed: 'cover:1', calm: true, me: '', people: () => [{ id: '', name: '' }], hits: off, sound: off, right: off, wrong: off, placed: off, mended: off, keyed: off, caught: off, steer: off, reply: off, listen: off, tally: off, say: off,
    read: async () => false, now: () => ctxOf(game, play, at, '', [], true), picture, dress, face: () => ({ img: null }), mine: () => true, turn: () => null,
  };
  const made = simple ? await simple.startFlat(canvas, game.game, api, room, () => at) : await world!.startEngine(canvas, game.game, look, api, room, () => at, off);
  try {
    const first = momentOf(game, play, 0);
    made.world.load(first?.i ?? 0, 0, {});
    // A little way into the question, when everything has come to its place.
    for (; at < 1.6; at += 1 / 30) made.world.tick(1 / 30, at);
    made.resize(room);
    // Read at once: a 3D picture is gone from its canvas when the browser has shown it.
    // A game whose question is on a card has nothing in the foot of its frame, where the card stands.
    const high = kindOf(game.game).card ? Math.round(H * SCENE_FOOT) : H, out = canvasOf(W, high); out.getContext('2d')!.drawImage(canvas, 0, 0);
    return out;
  } finally { made.dispose(); }
}
async function shipped(url: string, soft: number) {
  const img = await createImageBitmap(await fetched(url)), out = canvasOf(img.width, img.height), g = out.getContext('2d')!;
  // Made small and then large again: soft in every browser, and nothing written is left in it.
  if (soft) { const few = canvasOf(40, 30); few.getContext('2d')!.drawImage(img, 0, 0, 40, 30); g.imageSmoothingQuality = 'high'; g.drawImage(few, 0, 0, img.width, img.height); } else g.drawImage(img, 0, 0);
  return out;
}
function finish(canvas: HTMLCanvasElement): GameArt {
  // Where the picture fades into the cover: a band across its upper part.
  const { width: w, height: h } = canvas, g = canvasOf(48, 18).getContext('2d')!;
  g.drawImage(canvas, 0, h * 0.02, w, h * 0.45, 0, 0, 48, 18);
  const webp = canvas.toDataURL('image/webp', QUALITY);
  return { url: webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', QUALITY), colour: mainColour(g.getImageData(0, 0, 48, 18).data) };
}
/** The colour there is most of, not the average of them all: a sky with red and yellow balloons in it is blue, not grey. */
export function mainColour(d: ArrayLike<number>) {
  const bins = Array.from({ length: 18 }, () => ({ n: 0, x: 0, y: 0, s: 0 }));
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255], top = Math.max(r, g, b), c = top - Math.min(r, g, b); if (c < 0.03) continue;
    const hue = ((top === r ? (g - b) / c : top === g ? 2 + (b - r) / c : 4 + (r - g) / c) * 60 + 360) % 360, bin = bins[Math.floor(hue / 20) % 18], a = (hue * Math.PI) / 180, many = 0.15 + c;
    bin.n += many; bin.x += Math.cos(a) * many; bin.y += Math.sin(a) * many; bin.s += (c / top) * many;
  }
  // A colour on the edge between two bins counts in both.
  const best = bins.map((b, i) => [bins[(i + 17) % 18], b, bins[(i + 1) % 18]]).reduce((a, b) => (sum(b, 'n') > sum(a, 'n') ? b : a)), n = sum(best, 'n');
  if (!n) return '#5b6b7a';
  const hue = ((Math.atan2(sum(best, 'y'), sum(best, 'x')) * 180) / Math.PI + 360) % 360, sat = Math.max(0.34, Math.min(0.62, (sum(best, 's') / n) * 0.9)), light = 0.42, a = sat * Math.min(light, 1 - light);
  const at = (k: number) => { const q = (k + hue / 30) % 12; return Math.round(255 * (light - a * Math.max(-1, Math.min(q - 3, 9 - q, 1)))).toString(16).padStart(2, '0'); };
  return `#${at(0)}${at(8)}${at(4)}`;
}
const sum = (list: { n: number; x: number; y: number; s: number }[], k: 'n' | 'x' | 'y' | 's') => list.reduce((t, b) => t + b[k], 0);
