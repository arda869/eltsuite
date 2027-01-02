import { MINI_GAMES } from '../minigames/model';
import { LESSON_GAMES } from '../startPages/gamesInLessons';
import type { Entry } from './engine';

// Each minigame, by its name and by what teachers call it (`words` in the games' list, as in the Add window). It
// opens the Minigames app on the games of its kind.
export const MINI_ENTRIES: Entry[] = MINI_GAMES.map((g) => ({ key: 'mini:' + g.k, group: 'Apps', title: g.name, text: g.line, sub: 'Minigames', to: `/minigames?game=${g.k}`, icon: 'minigames', keys: ['minigame', ...(g.words ?? [])].join(', ') }));

// The games played in a lesson (Go fish, Battleships), which teachers look for among the minigames too. Each leads to the
// Minigames page, which says where it is and can make a lesson with it.
export const LESSON_GAME_ENTRIES: Entry[] = LESSON_GAMES.map((g) => ({ key: 'lessongame:' + g.id, group: 'Apps', title: g.name, text: g.line, sub: 'A game in a lesson', to: `/minigames?play=${g.id}`, icon: 'lessons', keys: ['game', ...g.words].join(', ') }));
