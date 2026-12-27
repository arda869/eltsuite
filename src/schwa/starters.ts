import type { PlaceId } from '../lib/shortcutTable';

// The questions Schwa offers before anything is asked: the three a new teacher on that page is likeliest to have.
// Each is the id of a written answer (functions/schwa/answers.js); test/schwa.test.mjs checks they are all there.

export const ANYWHERE = ['groups', 'lesson-copy', 'easier'];
export const STARTERS: Record<string, string[]> = {
  home: ['class-make', 'apps', 'hub'],
  classes: ['class-make', 'learners-add', 'co-teacher'],
  class: ['lesson-make', 'learners-join', 'self-practice'],
  lesson: ['add-task', 'as-learner', 'print'],
  files: ['upload', 'folder', 'bin'],
  collab: ['doc-make', 'doc-share', 'doc-suggest'],
  doc: ['doc-share', 'doc-history', 'doc-header'],
  pdf: ['pdf', 'pdf-join', 'pdf-send'],
  calendar: ['session', 'repeat', 'call'],
  people: ['invite', 'chat', 'message-learner'],
  hub: ['lesson-make', 'easier', 'print'],
  flashcards: ['cards-make', 'cards-import', 'lesson-cards'],
  cards: ['cards-import', 'cards-class', 'cards-print'],
  media: ['record', 'speech', 'video'],
  minigames: ['minigame', 'games', 'hub'],
  pronunciation: ['pronunciation', 'ipa', 'stress'],
  'ai-conversation': ['ai-talk', 'pronunciation', 'ai-task'],
  writing: ['writing-task', 'to-mark', 'ai-task'],
  map: ['map', 'chart', 'picture'],
  chart: ['chart', 'map', 'picture'],
  settings: ['dark', 'text-size', 'account'],
};
// An open file says what it is (useShortcutPlace); a page is known by its address.
const OPEN: Partial<Record<PlaceId, string>> = { lesson: 'lesson', collab: 'doc', pdf: 'pdf', media: 'media', flashset: 'cards', flashcards: 'cards' };
const PAGES: Record<string, string> = {
  '/': 'home', '/classes': 'classes', '/lessons': 'lesson', '/my-files': 'files', '/collab': 'collab', '/pdf': 'pdf', '/timetable': 'calendar', '/people': 'people', '/resource-hub': 'hub', '/flashcards': 'flashcards',
  '/media': 'media', '/minigames': 'minigames', '/pronunciation': 'pronunciation', '/ai-conversation': 'ai-conversation', '/writing-feedback': 'writing', '/map-maker': 'map', '/chart-maker': 'chart', '/settings': 'settings',
};
/** The three for this page: `path` is its address, `at` what the page says it is. */
export function startersFor(path: string, at: PlaceId[] = []): string[] {
  const page = path.replace(/(.)\/$/, '$1'), open = at.map((x) => OPEN[x]).find(Boolean);
  return STARTERS[PAGES[page] ?? (/^\/class\/[^/]+$/.test(page) ? 'class' : open ?? '')] ?? ANYWHERE;
}
