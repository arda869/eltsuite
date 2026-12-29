import { useEffect } from 'react';

// What the page that is open can do, found in Search (Ctrl+K) as well as in its menus. The page hands over a few
// commands while it is open; nothing is asked of it until Search opens.
export type HereCommand = { title: string; keys?: string; sub: string; icon: string; run: () => void };
let from: (() => HereCommand[]) | null = null;
export const commandsHere = () => from?.() ?? [];
export function useCommandsHere(list: () => HereCommand[]) {
  useEffect(() => { from = list; return () => { if (from === list) from = null; }; });
}
