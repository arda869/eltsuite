import { useSyncExternalStore } from 'react';

// An element's settings live in a tab of the right-hand pane (src/editor/ElementTab.tsx), beside the
// pane's own content (“Teach live”). The element bar (src/editor/ElementBar.tsx) says which element is
// chosen and draws its settings into the tab's host; the pane says whether there is a host at all. Where
// there is none (the pane is closed, the screen is narrow), the bar offers “Settings” instead.

export type ElementTabState = {
  /** The chosen element's name, or null when none is chosen. */
  name: string | null;
  /** The element's tab is in front (not the pane's own content). */
  front: boolean;
  /** Where the settings are drawn: the tab's body in the pane. */
  host: HTMLElement | null;
  /** Opens the pane when the teacher has closed it. */
  open: (() => void) | null;
  /** This page has no pane at all just now (the task has nothing to set there): on a wide screen the
   * element's settings stand at the right by themselves, over the page's margin, and nothing moves. */
  floats: boolean;
  /** The element bar that chose it (a page can hold several editors). */
  owner: object | null;
};

let state: ElementTabState = { name: null, front: false, host: null, open: null, floats: false, owner: null };
const listeners = new Set<() => void>();
function set(next: Partial<ElementTabState>) {
  const merged = { ...state, ...next };
  if (merged.name === state.name && merged.front === state.front && merged.host === state.host && merged.open === state.open && merged.floats === state.floats && merged.owner === state.owner) return;
  state = merged;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export const elementTab = () => state;
export const useElementTab = () => useSyncExternalStore(subscribe, elementTab, elementTab);
/** The element bar: an element is chosen (its name), or none is. */
export function chooseElement(owner: object, name: string | null) {
  if (name !== null) set({ name, owner });
  else if (state.owner === owner) set({ name: null, owner: null, front: false });
}
/** Bring the element's tab to the front, or put the pane's own content back. */
export const frontElementTab = (front: boolean) => set({ front });
export const setElementTabHost = (host: HTMLElement | null) => set({ host });
export const setElementPaneOpener = (open: (() => void) | null) => set({ open });
export const setElementFloats = (floats: boolean) => set({ floats });
