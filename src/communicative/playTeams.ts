// Playing in teams, for a class with no phones: the teacher plays for each team on the class board. A team sits in the
// game as one player, so every activity keeps the rules it has. The server uses this file too (engine.ts).
import type { ActivityConfig, ActivityKind, Participant } from './model';

export type PlayTeam = { id: string; name: string };
/** The activities that take turns or keep score between players, with nothing a player has to see alone. */
export const TEAM_KINDS: readonly ActivityKind[] = ['board', 'counters', 'memory', 'snap', 'taboo', 'dominoes', 'backToBoard'];
export const TEAM_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const TEAM_COUNT = { min: 2, max: TEAM_LETTERS.length, name: 30 } as const;
/** The colour each letter keeps (playerColours, players.tsx): the ones that look least alike come first. */
export const TEAM_COLOURS: Record<string, number> = { A: 3, B: 0, C: 5, D: 2, E: 4, F: 7 };

const idOf = (letter: string) => `team-${letter.toLowerCase()}`;
export const letterOf = (team: Pick<PlayTeam, 'id'>) => team.id.slice(-1).toUpperCase();
const newTeam = (letter: string): PlayTeam => ({ id: idOf(letter), name: `Team ${letter}` });
export const firstTeams = (): PlayTeam[] => TEAM_LETTERS.slice(0, TEAM_COUNT.min).map(newTeam);
/** One more team, with the first letter nobody has. The same list when there is no room. */
export function addTeam(teams: readonly PlayTeam[]): PlayTeam[] {
  const letter = TEAM_LETTERS.find(l => !teams.some(t => t.id === idOf(l)));
  return letter ? [...teams, newTeam(letter)] : [...teams];
}
/** The teams as they are kept: 2 to 6, each with its own letter, and a name (its first one when the box is empty). Null when they aren't teams. */
export function cleanTeams(raw: unknown): PlayTeam[] | null {
  if (!Array.isArray(raw) || raw.length < TEAM_COUNT.min || raw.length > TEAM_COUNT.max) return null;
  const out: PlayTeam[] = [];
  for (const t of raw as Partial<PlayTeam>[]) {
    const letter = TEAM_LETTERS.find(l => idOf(l) === t?.id);
    if (!letter || out.some(x => x.id === t.id)) return null;
    out.push({ id: idOf(letter), name: (typeof t.name === 'string' ? t.name.replace(/\s+/g, ' ').trim().slice(0, TEAM_COUNT.name).trim() : '') || `Team ${letter}` });
  }
  return out;
}
export const teamPlayer = (team: PlayTeam): Participant => ({ id: team.id, name: team.name, letter: letterOf(team) });
/** The activity as teams play it: one game for the class, turns in the order of the list, and the teacher decides. */
export function configForTeams(c: ActivityConfig): ActivityConfig {
  const { teamNames: _names, turnOrderIds: _order, ...settings } = c.settings; void _names; void _order;
  return { ...c, settings: { ...settings, playTeams: true, way: 'class', mode: 'class', teamScoring: false, turnOrder: 'fixed',
    ...(c.kind === 'dominoes' ? { dominoPlay: 'hands' as const } : {}), ...(c.kind === 'counters' ? { counterAccept: 'teacher' as const } : {}), ...(c.kind === 'backToBoard' ? { guesserChange: 'each' as const } : {}) } };
}
/** “Team A and Team B take turns.” */
export const takeTurns = (teams: readonly PlayTeam[]) => { const names = teams.map(t => t.name); return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} take turns.`; };
