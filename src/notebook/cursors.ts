import type { Awareness } from 'y-protocols/awareness';

// Other people's cursors in a note: a thin line in their colour, with their first name while they write. The name
// goes a moment after they stop, so it doesn't lie over the line above.
type Who = { name?: string; color?: string };
export function drawCursor(user: Who, id?: number): HTMLElement {
  const caret = document.createElement('span'), name = document.createElement('div');
  caret.className = 'collaboration-cursor__caret cnb-caret';
  caret.style.borderColor = user.color ?? '';
  caret.setAttribute('aria-hidden', 'true'); // not part of the words
  caret.dataset.client = String(id ?? '');
  name.className = 'collaboration-cursor__label';
  name.style.backgroundColor = user.color ?? '';
  name.textContent = (user.name ?? '').split(' ')[0];
  caret.append(name);
  return caret;
}
/** What they have selected, in their colour (notebook.css). */
export const drawSelection = (user: Who) => ({ class: 'cnb-theirs', style: `--who:${user.color ?? '#8a857e'}` });

/** Each time somebody's cursor moves, their name shows again. */
export function showNames(aw: Awareness, root: HTMLElement) {
  const on = ({ updated }: { updated: number[] }) => requestAnimationFrame(() => {
    for (const id of updated) root.querySelectorAll(`.cnb-caret[data-client="${id}"] .collaboration-cursor__label`).forEach((el) => el.getAnimations().forEach((a) => { a.cancel(); a.play(); }));
  });
  aw.on('change', on);
  return () => aw.off('change', on);
}
