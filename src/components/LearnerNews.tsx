import { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Under a learner's bar: one short line of news at a time (the lesson has started, a message from the teacher).
// It moves the page down and never covers it. The bar holds the place for it (LearnerBar.tsx).
let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();
export const newsSlot = (el: HTMLElement | null) => { if (el === slot) return; slot = el; listeners.forEach((f) => f()); };

export function LearnerNews({ label, mark, children, actions }: { label: string; mark: ReactNode; children: ReactNode; actions: ReactNode }) {
  const at = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => slot);
  if (!at) return null;
  return createPortal(
    <div className="news" role="status" aria-label={label}>
      <span className="news-mark" aria-hidden="true">{mark}</span>
      <span className="news-words">{children}</span>
      <span className="news-acts">{actions}</span>
    </div>, at);
}
