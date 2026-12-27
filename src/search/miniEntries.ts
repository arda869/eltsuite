import { MINI_GAMES } from '../minigames/model';
import type { Entry } from './engine';

// Each minigame, by its name and by what teachers call it (`words` in the games' list, as in the Add window). It
// opens the Minigames app on the games of its kind.
export const MINI_ENTRIES: Entry[] = MINI_GAMES.map((g) => ({ key: 'mini:' + g.k, group: 'Apps', title: g.name, text: g.line, sub: 'Minigames', to: `/minigames?game=${g.k}`, icon: 'minigames', keys: ['minigame', ...(g.words ?? [])].join(', ') }));
