import type { GridEv } from './TimeGrid';

/** Ms a finger rests on a session before it is lifted, and before its menu opens while the finger is still down. */
export const LIFT = 400, MENU = 900;

/** What a finger carries over the calendar: the session’s name and the time it would have if it were let go now. */
export function liftCard(ev: GridEv, when: string) {
  const card = document.createElement('div'), name = document.createElement('b'), time = document.createElement('span');
  card.className = 'ttb-lift';
  card.style.setProperty('--ev', ev.color);
  name.textContent = ev.title;
  time.textContent = when;
  card.append(name, time);
  return { card, say: (text: string) => { time.textContent = text; } };
}

/** Held still: the menu a right-click opens. */
export const heldMenu = (el: HTMLElement) => ({
  after: MENU,
  open: (x: number, y: number) => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y })),
});
