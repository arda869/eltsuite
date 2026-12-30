import { lazy, useState, type ComponentType } from 'react';

// The pages people go between most. Each is code of its own, fetched when it is first opened or a moment before
// (lib/fetchAhead). One that is here already is drawn at once: React's own lazy() shows the waiting screen for a blink even then.
type Any = ComponentType<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
function page<C extends Any>(load: () => Promise<C>) {
  let got: C | undefined;
  const fetch = () => load().then((x) => (got = x));
  const Later = lazy(() => fetch().then((x) => ({ default: x as Any })));
  const Page = (p: object) => { const [Now] = useState<Any | undefined>(() => got); return Now ? <Now {...p} /> : <Later {...p} />; };
  return Object.assign(Page as unknown as C, { fetch });
}
export const HomePage = page(() => import('../pages/HomePage').then((m) => m.HomePage));
export const TeacherHome = page(() => import('../pages/TeacherHome').then((m) => m.TeacherHome));
export const ClassPage = page(() => import('../pages/ClassPage').then((m) => m.ClassPage));
export const LessonEditor = page(() => import('../pages/LessonEditor').then((m) => m.LessonEditor));
export const MediaArchive = page(() => import('../pages/MediaArchive').then((m) => m.MediaArchive));
export const AppFiles = page(() => import('../pages/AppFiles').then((m) => m.AppFiles));
export const DocPage = page(() => import('../pages/DocPage').then((m) => m.DocPage));
export const TimetablePage = page(() => import('../pages/TimetablePage').then((m) => m.TimetablePage));
export const PeoplePage = page(() => import('../pages/people/PeoplePage').then((m) => m.default));
export const ResourceHubPage = page(() => import('../resourceHub/ResourceHubPage').then((m) => m.default));
export const LearnerHome = page(() => import('../pages/LearnerHome').then((m) => m.LearnerHome));
export const LearnerLesson = page(() => import('../pages/LearnerLesson').then((m) => m.LearnerLesson));
export const LearnerNotebookPage = page(() => import('../notebook/LearnerNotebookPage').then((m) => m.LearnerNotebookPage));
