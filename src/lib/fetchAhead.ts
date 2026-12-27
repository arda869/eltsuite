import type { DocKind } from './sharedDocs';

// The code of a file's page, fetched while the file is made (or as the pointer reaches the button), so that it is
// there when the file is. When it can't be fetched nothing is said and nothing reloads: opening the file sees to that.

const PART: Partial<Record<DocKind, () => Promise<unknown>>> = {
  lesson: () => import('../pages/LessonEditor'),
  minigame: () => import('../minigames/MiniFile'),
  map: () => import('../tools/ToolFile'), chart: () => import('../tools/ToolFile'),
  talk: () => Promise.all([import('../tools/ToolFile'), import('../tools/TalkFile')]),
  write: () => Promise.all([import('../tools/ToolFile'), import('../tools/WriteFile')]),
  say: () => Promise.all([import('../tools/ToolFile'), import('../tools/SayFile')]),
};
let going = 0;
export const fetchingAhead = () => going > 0;
const quietly = (get: () => Promise<unknown>) => { going++; void get().catch(() => {}).finally(() => { going--; }); };
export function fetchFilePage(kind?: DocKind) {
  quietly(() => import('../pages/DocPage'));
  const part = kind && PART[kind];
  if (part) quietly(part);
}
export const fetchClassPage = () => quietly(() => import('../pages/ClassPage'));
export const fetchLessonPage = () => quietly(() => import('../pages/LessonEditor'));
