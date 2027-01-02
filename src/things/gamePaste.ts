// Something copied with “Copy to paste later” and pasted where a game's words are written (things/paste.ts asks here).
// Kept apart so that neither side loads the other.
import type { Thing } from './thing';

const lists = new Map<Element, (t: Thing) => void>();
export function hearGamePaste(el: Element, take: (t: Thing) => void) { lists.set(el, take); return () => void (lists.get(el) === take && lists.delete(el)); }
export const gameTaking = (field: Element) => [...lists].find(([el]) => el.contains(field))?.[1];

/** Cards chosen in a set and copied: the clipboard has them as rows for any program, and here says which cards they are. */
const MARK = 'data-elt-cards';
export const cardsMark = (setId: string, ids: string[]) => `${MARK}="${[setId, ...ids].map(encodeURIComponent).join(' ')}"`;
export function markedCards(html: string): { setId: string; ids: string[] } | null {
  const m = html.match(new RegExp(`${MARK}="([^"]+)"`)); if (!m) return null;
  try { const [setId, ...ids] = m[1].split(' ').map(decodeURIComponent); return setId && ids.length ? { setId, ids } : null; } catch { return null; }
}
