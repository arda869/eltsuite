import { useEffect, useRef } from 'react';
import { askChoice } from '../lib/ask';

// Work that isn’t saved yet, in Media Editor: the same questions for a recording and a video.
export type Kind = 'recording' | 'video';
const GOES = 'Everything you’ve recorded or changed since you last saved goes. You can’t undo this.';

// Discard: true when it may go.
export const askDiscard = async (kind: Kind) =>
  (await askChoice(`Discard this ${kind}? ${GOES}`, { ok: `Discard ${kind}`, cancel: 'Keep editing', danger: true })) === 'ok';

// Discard changes in a video that has been saved: back to how it was then.
export const askGoBack = async () =>
  (await askChoice('Discard your changes? The video goes back to how it was when you last saved. You can’t undo this.', { ok: 'Discard changes', cancel: 'Keep editing', danger: true })) === 'ok';

// Leaving (the icon at the top left, or Back). canSave is false while there is nothing to save, only things to lose.
export async function askLeave(kind: Kind, canSave = true): Promise<'save' | 'discard' | 'stay'> {
  if (!canSave) return (await askDiscard(kind)) ? 'discard' : 'stay';
  const a = await askChoice(`Save this ${kind} before you leave? You have changes that aren’t saved yet. If you discard it, they go, and you can’t undo that.`, { ok: 'Save and leave', alt: kind === 'video' ? 'Discard changes' : `Discard ${kind}`, cancel: 'Keep editing' });
  return a === 'ok' ? 'save' : a === 'alt' ? 'discard' : 'stay';
}

// Closing or reloading the tab: the browser asks first, and only while something would be lost. Call the
// result once the teacher has saved or said to discard, as the editor may close its own tab straight away.
export function useUnloadWarning(unsaved: boolean) {
  const now = useRef(unsaved);
  now.current = unsaved;
  const free = useRef(false);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!now.current || free.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return () => { free.current = true; };
}
