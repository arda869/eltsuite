import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import '../editor/element-bar.css';
import '../editor/element-tab.css';

// The chosen square's own settings (its kind, its picture) show at the top of the board game's tab in the
// right-hand pane (BoardPanel.tsx), under “Square 5”. The board draws them (BoardTyping.tsx) and they are
// carried to the tab's slot. With no tab showing (the pane is closed) they wait until the settings are opened.

let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();
export function setSquareSlot(el: HTMLElement | null) {
  if (slot === el) return;
  slot = el;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const get = () => slot;

export function SquarePart({ n, children }: { n: number; style?: CSSProperties; children: ReactNode }) {
  const to = useSyncExternalStore(subscribe, get, get);
  // No bar over the square: it would cover the words on the squares beside it.
  if (!to) return null;
  return createPortal(<div className="ca-sq-bar in-tab" role="group" aria-label={`Square ${n + 1}`}><h4 className="el-sec-title">Square {n + 1}</h4>{children}</div>, to);
}
