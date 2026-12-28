import { readThing } from './thing';

// Hears every paste on the site before anything else does. What it does with one of ours is in paste.ts, which the editors
// load; on a page without an editor it is loaded the first time it is needed.
type Take = (at: Element | null, html: string, text: string, plain?: boolean) => boolean;
let take: Take | null = null;
export const takeWith = (f: Take) => { take = f; };
let shift = false;
const key = (e: KeyboardEvent) => { shift = e.shiftKey; };
const paste = (e: ClipboardEvent) => {
  const d = e.clipboardData, at = e.target as Element | null;
  if (!d) return;
  const html = d.getData('text/html');
  // Ctrl+Shift+V pastes a link as it is.
  if (take ? !take(at, html, d.getData('text/plain'), shift) : !readThing(html)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!take) void import('./paste').then((m) => m.pasteThing(at, html, ''), () => {});
};
// A script that only reads the editors' code (a test, a release step) has no page.
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', key, true);
  document.addEventListener('keyup', key, true);
  document.addEventListener('paste', paste, true);
}
/** Paste chosen in the menu of a text box, which puts in only words: true when it was one of ours, and has been seen to. */
export async function pasteThingFrom(field: Element): Promise<boolean> {
  if (typeof navigator.clipboard?.read !== 'function') return false;
  const item = (await navigator.clipboard.read())[0], html = item?.types.includes('text/html') ? await (await item.getType('text/html')).text() : '';
  return !!readThing(html) && (await import('./paste')).pasteThing(field, html, '');
}
