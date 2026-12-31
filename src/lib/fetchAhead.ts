import { AppFiles, ClassPage, DocPage, HomePage, LearnerHome, LearnerLesson, LearnerNotebookPage, LessonEditor, MediaArchive, PeoplePage, ResourceHubPage, TeacherHome, TimetablePage } from './pages';
import { quietly } from './quietly';
import type { DocKind } from './sharedDocs';
export { fetchingAhead } from './quietly';

// The code of a file's page, fetched while the file is made (or as the pointer reaches the button), so that it is
// there when the file is. When it can't be fetched nothing is said and nothing reloads: opening the file sees to that.

const PART: Partial<Record<DocKind, () => Promise<unknown>>> = {
  lesson: () => LessonEditor.fetch(),
  pdf: () => import('../pdf/PdfFile'), flash: () => import('../flash/FlashSet'),
  minigame: () => import('../minigames/MiniFile'),
  survey: () => import('../surveys/SurveyFile'),
  map: () => import('../tools/ToolFile'), chart: () => import('../tools/ToolFile'),
  talk: () => Promise.all([import('../tools/ToolFile'), import('../tools/TalkFile')]),
  write: () => Promise.all([import('../tools/ToolFile'), import('../tools/WriteFile')]),
  say: () => Promise.all([import('../tools/ToolFile'), import('../tools/SayFile')]),
};
export function fetchFilePage(kind?: DocKind) {
  quietly(() => DocPage.fetch());
  const part = kind && PART[kind];
  if (part) quietly(part);
}
// The windows of a lesson a teacher opens most, once the lesson itself is on the page.
export const fetchLessonWindows = () => quietly(() => Promise.all([
  import('../editor/InsertGallery'), import('../editor/PictureDialog'), import('../components/WorksheetDialog'), import('../components/ShareDialog'), import('../components/LivePanel'),
  import('../components/rooms/LessonCall'), import('../editor/MiniGameSetup'), import('../communicative/ActivityPanel'), import('../media/MediaDialog'), import('../lessons/useSheet').then((m) => m.fetchSheetEngine()), import('../lessons/PaperPane'),
]));
export const fetchDocumentWindows = () => quietly(() => Promise.all([import('../editor/InsertGallery'), import('../editor/PictureDialog'), import('../media/MediaDialog'), import('../collab/export')]));
export const fetchClassPage = () => quietly(ClassPage.fetch);
export const fetchHubPreview = () => quietly(() => import('../resourceHub/ResourceDetail'));
export const fetchChats = () => quietly(() => import('../pages/MessagesPage'));
export const fetchLessonPage = () => quietly(LessonEditor.fetch);
/** A learner's lesson: from their class home it is what they open next. */
export const fetchLearnerLesson = () => quietly(LearnerLesson.fetch);

// A teacher's pages by their address. Read as soon as it is known who is signed in: the page's code comes while their
// profile is read, not after it.
const PAGES: [RegExp, { fetch: () => Promise<unknown> }][] = [
  [/^\/$/, HomePage],
  [/^\/classes\/?$/, TeacherHome],
  [/^\/class\/[^/]+\/lesson\//, LessonEditor],
  [/^\/class\/[^/]+\/?$/, ClassPage],
  [/^\/my-files\/?$/, MediaArchive],
  [/^\/(lessons|flashcards|language-feedback|minigames|surveys|collab|reading|pdf|media)\/?$/, AppFiles],
  [/^\/doc\//, DocPage],
  [/^\/timetable\/?$/, TimetablePage],
  [/^\/people\/?$/, PeoplePage],
  [/^\/resource-hub\/?$/, ResourceHubPage],
];
// A learner's: their class, a lesson in it, their notebook and their messages.
const LEARNER_PAGES: typeof PAGES = [
  [/^\/$/, LearnerHome],
  [/^\/learn\/[^/]+\/?$/, LearnerLesson],
  [/^\/notebook\/?$/, LearnerNotebookPage],
  [/^\/people\/?$/, PeoplePage],
];
export function fetchPageAt(pathname: string, teacher = true) {
  const page = (teacher ? PAGES : LEARNER_PAGES).find(([at]) => at.test(pathname));
  if (page) quietly(page[1].fetch);
}
/** Where a teacher most likely goes next, once this page has been still for a moment. Not on a connection that saves data. */
export function fetchNextPage(get: () => void, still = 2000) {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return () => {};
  // Code that comes takes the phone a moment too: only while nothing else is being done.
  let on = true;
  const t = window.setTimeout(() => idly(() => { if (on) get(); }), still);
  return () => { on = false; window.clearTimeout(t); };
}
/** The places along the bottom of a phone, one at a time and only while nothing else is being done. */
export function fetchPlaces(teacher: boolean) {
  const left = teacher ? [HomePage, TeacherHome, ClassPage, PeoplePage, TimetablePage, LessonEditor, MediaArchive] : [LearnerHome, LearnerLesson, PeoplePage, LearnerNotebookPage];
  let on = true;
  const next = () => {
    const p = on && left.shift();
    if (p) idly(() => { if (on) quietly(() => p.fetch().finally(next)); });
  };
  const stop = fetchNextPage(next);
  return () => { on = false; stop(); };
}
const idly = (run: () => void) => void ('requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 4000 }) : (window as Window).setTimeout(run, 300));
