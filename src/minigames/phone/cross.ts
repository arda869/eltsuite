import { T } from '../../lib/motion';
import { growFrom } from './grow';
import './phone.css';

// From one place to a game somewhere else, on a phone: from the shelf of games into a lesson, or from one game to the next. The
// game's picture covers the screen until the game itself is there, so the pages in between are never seen.

let cover: HTMLElement | null = null, tired = 0, lent = false;
export const crossing = () => !!cover;
/** Puts the picture over everything. `from`: it grows from there. */
export function cross(picture: string, from?: DOMRect | null) {
  drop();
  const el = document.createElement('div'), img = new Image(), say = document.createElement('span');
  el.className = 'mini-coming is-crossing'; el.setAttribute('role', 'status'); say.className = 'sr-only'; say.textContent = 'One moment…'; img.alt = ''; img.src = picture;
  el.append(img, say); document.body.append(el); cover = el;
  if (from) growFrom(el, from);
  // A game that never comes leaves the page as it is.
  tired = window.setTimeout(arrived, 10_000);
}
const drop = () => { window.clearTimeout(tired); cover?.remove(); cover = null; };
/** The game is there, or won't come. */
export function arrived() {
  if (!cover) return;
  const el = cover; cover = null; window.clearTimeout(tired); window.setTimeout(() => el.remove(), T.pane);
  if (lent) window.setTimeout(() => { if (lent && document.fullscreenElement) void document.exitFullscreen().catch(() => {}); lent = false; }, 400);
}
/** Real full screen is kept from one game to the next: the first lends it, the next one takes it. */
export const lend = () => { if (cover) lent = true; return !!cover; };
export const borrow = () => { const had = lent; lent = false; return had; };
