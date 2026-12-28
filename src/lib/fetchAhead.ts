import { quietly } from './quietly';
import type { DocKind } from './sharedDocs';
export { fetchingAhead } from './quietly';

// The code of a file's page, fetched while the file is made (or as the pointer reaches the button), so that it is
// there when the file is. When it can't be fetched nothing is said and nothing reloads: opening the file sees to that.

const PART: Partial<Record<DocKind, () => Promise<unknown>>> = {
  lesson: () => import('../pages/LessonEditor'),
  pdf: () => import('../pdf/PdfFile'), flash: () => import('../flash/FlashSet'),
  minigame: () => import('../minigames/MiniFile'),
  map: () => import('../tools/ToolFile'), chart: () => import('../tools/ToolFile'),
  talk: () => Promise.all([import('../tools/ToolFile'), import('../tools/TalkFile')]),
  write: () => Promise.all([import('../tools/ToolFile'), import('../tools/WriteFile')]),
  say: () => Promise.all([import('../tools/ToolFile'), import('../tools/SayFile')]),
};
export function fetchFilePage(kind?: DocKind) {
  quietly(() => import('../pages/DocPage'));
  const part = kind && PART[kind];
  if (part) quietly(part);
}
// The windows of a lesson a teacher opens most, once the lesson itself is on the page.
export const fetchLessonWindows = () => quietly(() => Promise.all([
  import('../editor/InsertGallery'), import('../editor/PictureDialog'), import('../components/WorksheetDialog'), import('../components/ShareDialog'), import('../components/LivePanel'),
  import('../components/rooms/LessonCall'), import('../editor/MiniGameSetup'), import('../communicative/ActivityPanel'), import('../media/MediaDialog'), import('../lessons/useSheet').then((m) => m.fetchSheetEngine()), import('../lessons/PaperPane'),
]));
export const fetchDocumentWindows = () => quietly(() => Promise.all([import('../editor/InsertGallery'), import('../editor/PictureDialog'), import('../media/MediaDialog'), import('../collab/export')]));
export const fetchClassPage = () => quietly(() => import('../pages/ClassPage'));
export const fetchHubPreview = () => quietly(() => import('../resourceHub/ResourceDetail'));
export const fetchChats = () => quietly(() => import('../pages/MessagesPage'));
export const fetchLessonPage = () => quietly(() => import('../pages/LessonEditor'));

// A teacher's pages by their address. Read as soon as it is known who is signed in: the page's code comes while their
// profile is read, not after it.
const PAGES: [RegExp, () => Promise<unknown>][] = [
  [/^\/$/, () => import('../pages/HomePage')],
  [/^\/classes\/?$/, () => import('../pages/TeacherHome')],
  [/^\/class\/[^/]+\/lesson\//, () => import('../pages/LessonEditor')],
  [/^\/class\/[^/]+\/?$/, () => import('../pages/ClassPage')],
  [/^\/my-files\/?$/, () => import('../pages/MediaArchive')],
  [/^\/(lessons|flashcards|language-feedback|map-maker|chart-maker|minigames|collab|reading|pdf|media)\/?$/, () => import('../pages/AppFiles')],
  [/^\/doc\//, () => import('../pages/DocPage')],
  [/^\/timetable\/?$/, () => import('../pages/TimetablePage')],
  [/^\/people\/?$/, () => import('../pages/people/PeoplePage')],
  [/^\/resource-hub\/?$/, () => import('../resourceHub/ResourceHubPage')],
];
// A learner's two: their class and a lesson in it.
const LEARNER_PAGES: typeof PAGES = [
  [/^\/$/, () => import('../pages/LearnerHome')],
  [/^\/learn\/[^/]+\/?$/, () => import('../pages/LearnerLesson')],
];
export function fetchPageAt(pathname: string, teacher = true) {
  const page = (teacher ? PAGES : LEARNER_PAGES).find(([at]) => at.test(pathname));
  if (page) quietly(page[1]);
}
/** Where a teacher most likely goes next, once this page has been still for a moment. Not on a connection that saves data. */
export function fetchNextPage(get: () => void, still = 2000) {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return () => {};
  const t = window.setTimeout(get, still);
  return () => window.clearTimeout(t);
}
