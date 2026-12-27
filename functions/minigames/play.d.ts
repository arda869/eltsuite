import type { MiniGame } from '../../src/minigames/model';
import type { ToSay } from '../speech/say-text.js';
export function forGuest(game: MiniGame, title: string, look?: string): MiniGame;
export function saysOf(game: Pick<MiniGame, 'game' | 'items'>): ToSay[];
