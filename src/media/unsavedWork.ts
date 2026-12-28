import { useEffect, useRef } from 'react';
import { askChoice } from '../lib/ask';
import type { Why } from './keeper';

// Work that isn’t saved yet, in Media Editor: the same questions for a recording and a video.
export type Kind = 'recording' | 'video';
const GOES = 'You’ll lose everything you’ve recorded or changed since you last saved. You can’t undo this.';

// Discard: true when it may go.
export const askDiscard = async (kind: Kind) =>
  (await askChoice(`Discard this ${kind}? ${GOES}`, { ok: `Discard ${kind}`, cancel: 'Keep editing', danger: true })) === 'ok';

// Discard changes in a video that has been saved: back to how it was then.
export const askGoBack = async () =>
  (await askChoice('Discard your changes? You’ll go back to the last saved version of the video. You can’t undo this.', { ok: 'Discard changes', cancel: 'Keep editing', danger: true })) === 'ok';

// Leaving (the icon at the top left, or Back). canSave is false while there is nothing to save, only things to lose.
export async function askLeave(kind: Kind, canSave = true): Promise<'save' | 'discard' | 'stay'> {
  if (!canSave) return (await askDiscard(kind)) ? 'discard' : 'stay';
  const a = await askChoice(`Save this ${kind} before you leave? You have unsaved changes. If you discard them, you can’t undo this.`, { ok: 'Save and leave', alt: kind === 'video' ? 'Discard changes' : `Discard ${kind}`, cancel: 'Keep editing' });
  return a === 'ok' ? 'save' : a === 'alt' ? 'discard' : 'stay';
}

// A recording keeps itself in My Files. These say why it isn't there just now, and where it is meanwhile.
export const NOT_KEPT: Record<Exclude<Why, 'used'>, string> = {
  offline: 'You’re offline. Your work is in this browser for now, and goes to My Files when you’re connected again.',
  full: 'Your space is full, so your work is only in this browser for now. Delete something in My Files, and we’ll save your work there.',
  failed: 'We couldn’t save your work in My Files. It’s in this browser, and we’ll keep trying.',
  changed: 'This recording was changed somewhere else. What you’ve done here is only in this browser.',
  gone: 'This recording was deleted somewhere else. What you’ve done here is only in this browser.',
};
export const askGoWithout = async (why: Why | null, drafted: boolean) => drafted
  ? (await askChoice(`Leave before your work is in My Files? ${why === 'offline' ? 'You’re offline, so we couldn’t save it there. ' : 'We couldn’t save it there. '}Your work stays in this browser on this computer for 30 days. Open the recording here again to carry on.`, { ok: 'Leave', cancel: 'Stay here' })) === 'ok'
  : (await askChoice('Leave and lose this recording? We couldn’t save it in My Files or keep it in this browser. You can download it first, from the File menu. You can’t undo this.', { ok: 'Leave without saving', cancel: 'Stay here', danger: true })) === 'ok';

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
