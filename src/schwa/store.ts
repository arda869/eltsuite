import { useSyncExternalStore } from 'react';
import type { Heard } from './count';
import type { TipId } from './tips';

// Schwa's one small state, shared by its place in the bar (SchwaSpot), the part that draws it awake (Stage) and
// the part that counts (watch.ts). Everything else is loaded when it is needed.

/** What a tip or Show me is about: the lesson, class or task where it was noticed. */
export type About = { path?: string; cls?: string; item?: string; task?: string; check?: () => boolean };
export type Now =
  | { mode: 'doze' }
  | { mode: 'open'; ask?: string }
  | { mode: 'tip'; id: TipId; about: About }
  | { mode: 'show'; title: string; steps: string[]; about: About; tip?: TipId };
export type State = { on: boolean; first: boolean; spot: HTMLElement | null; now: Now };

let state: State = { on: false, first: false, spot: null, now: { mode: 'doze' } };
const subs = new Set<() => void>();
export const schwa = () => state;
export function setSchwa(p: Partial<State>) {
  if (Object.entries(p).every(([k, v]) => state[k as keyof State] === v)) return;
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
export const useSchwa = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), schwa);
export const rest = () => setSchwa({ now: { mode: 'doze' } });
export const openSchwa = (ask?: string) => setSchwa({ now: { mode: 'open', ask } });

/** Something happened that a tip counts. Does nothing, and loads nothing, unless Schwa may speak first. */
export function notice(what: Heard, about?: About) {
  if (state.on && state.first) void import('./watch').then((m) => m.heard(what, about)).catch(() => {});
}
