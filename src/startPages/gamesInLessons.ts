import { ADD_CARDS } from '../editor/addCatalogue';

// The games that are played inside a lesson and not as a minigame: Add, then Games. The Minigames page and Search lead to
// them, because that is where teachers look. Their names and words are the Add window's.
export type LessonGame = { id: string; name: string; line: string; words: string[]; /** What the lesson is made with (communicative/newActivity.ts). */ kind: string };
export const LESSON_GAMES: LessonGame[] = ADD_CARDS.filter((c) => c.group === 'games').flatMap((c) => {
  const kind = c.kinds.find((k) => k.key.startsWith('activity-') && !k.coming)?.key.slice('activity-'.length);
  return kind && c.kinds[0].key === 'activity-' + kind ? [{ id: c.id, name: c.name, line: c.line, words: [...c.words, ...c.kinds.map((k) => k.name.toLowerCase())], kind }] : [];
});
