import { useSyncExternalStore } from 'react';

// Gapped text and Highlight are written in the task itself (PackText.tsx); the button that makes a gap or marks
// a word is in their settings (PackPanel.tsx). This says what is selected in the text, and does what is pressed.
export type PackWriting = {
  id: string;
  /** The text on the page this is about (one that closes takes back only its own). */
  from: object;
  /** Words are selected that can become a gap or be marked. */
  ready: boolean;
  /** The selection is in words that are marked already. */
  marked: boolean;
  act: () => void;
  /** Gapped text: put sentence i back where its gap is. */
  back: (i: number) => void;
};
let now: PackWriting | null = null;
const listeners = new Set<() => void>();
export function setPackWriting(next: PackWriting | null, from?: object) {
  if (!next && now?.from !== from) return;
  now = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const usePackWriting = (id: string) => { const w = useSyncExternalStore(subscribe, () => now, () => now); return w?.id === id ? w : null; };
