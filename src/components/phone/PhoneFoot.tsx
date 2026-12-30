import type { ReactNode } from 'react';
import './phone.css';

// The foot of a file that is made on a phone (a minigame, a flashcard set): its settings, and what it is for. It stands
// under the page, never over it, and gives its place to the keyboard.
export function PhoneFoot({ label, children }: { label: string; children: ReactNode }) {
  return <div className="phone-foot" role="group" aria-label={label}>{children}</div>;
}
