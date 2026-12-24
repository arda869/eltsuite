import { coverMarkup } from '../components/Covers';
import { kvGet, kvSet } from '../search/kv';
import type { ClassDoc, Item } from './classes';
import { densityOf } from './density';
import { lessonStyleOf } from './lessonStyle';
import { theme } from './themes';

// The first two printed pages of a class lesson, as pictures, for the next lesson on Home. They are made from
// the print document itself, so they are the pages the teacher would hand out. The last lesson's pages are kept
// in this browser, one set for each person, and shown at once next time.

export type LessonPages = { pages: string[] };
type Kept = LessonPages & { lesson: string; look: string; at: number };

const FRESH = 10 * 60000; // pages this new are used as they are: reading a lesson costs a read for every task
const opened = new Set<string>(); // lessons opened since this page loaded: they may have changed
/** Called when a lesson opens in the editor, so Home draws its pages again. */
export const lessonOpened = (itemId: string) => void opened.add(itemId);

const print = (text: string) => { let a = 5381; for (let i = 0; i < text.length; i++) a = ((a << 5) + a) ^ text.charCodeAt(i); return `${text.length}-${(a >>> 0).toString(36)}`; };
const key = (uid: string) => `home-pages:${uid}`;
const going = new Map<string, Promise<LessonPages | null>>();

/** What is kept for this lesson, and whether it can be shown without looking at the lesson again. */
export async function keptPages(uid: string, itemId: string): Promise<{ pages: string[]; fresh: boolean } | null> {
  const kept = await kvGet<Kept>(key(uid));
  if (kept?.lesson !== itemId || !kept.pages?.length) return null;
  return { pages: kept.pages, fresh: !opened.has(itemId) && Date.now() - kept.at < FRESH };
}

/** Reads the lesson and draws its first two pages, or gives the kept ones when nothing on them has changed.
 *  Null when the lesson has nothing to print yet. */
export function lessonPages(uid: string, c: ClassDoc, item: Item): Promise<LessonPages | null> {
  const running = going.get(item.id);
  if (running) return running;
  const made = make(uid, c, item).finally(() => going.delete(item.id));
  going.set(item.id, made);
  return made;
}

async function make(uid: string, c: ClassDoc, item: Item): Promise<LessonPages | null> {
  const [{ gatherLesson }, { flattenWithSections }, { sheetPictures, sheetSounds }, { worksheetHtml }, { worksheetPictures }] = await Promise.all([
    import('./transfer'), import('./worksheet'), import('./sheetMedia'), import('./worksheetHtml'), import('./pdfMake'),
  ]);
  opened.delete(item.id);
  const { title, tasks } = await gatherLesson(c.id, item.id);
  // What Print prints: every task learners can see, each with its Version A.
  const ids = new Set(tasks.flatMap((t, i) => (t.kind !== 'section' && !t.hidden && t.print?.show !== 'screen' && (!t.family || t.family === t.id) ? [i] : [])));
  const items = flattenWithSections(tasks, ids, lessonStyleOf(c));
  if (!items.some((x) => x.kind === 'task')) return null;
  const density = densityOf(item);
  const [media, sounds, cover] = await Promise.all([sheetPictures(c.id, items), sheetSounds(c.id, items), coverMarkup(c.cover, c.id).catch(() => '')]);
  const html = worksheetHtml(title, items, {
    lessonStyle: lessonStyleOf(c), mono: false, header: true, key: false, notes: false, qr: true, paper: 'A4', columns: density === 'dense' ? 2 : 1, density, size: 'standard', clear: false,
    exam: item.type === 'exam', marks: item.type === 'exam', accent: theme(c.themeColor).accent, className: c.name, level: c.level, learner: false, cover, origin: location.origin, media, sounds, code: null,
  });
  const look = print(html);
  const kept = await kvGet<Kept>(key(uid));
  const pages = kept?.lesson === item.id && kept.look === look && kept.pages.length ? kept.pages : (await worksheetPictures(html, { max: 2, pixelRatio: 1, quality: 0.85 })).pages;
  if (!pages.length) return null;
  await kvSet(key(uid), { lesson: item.id, look, pages, at: Date.now() } satisfies Kept);
  return { pages };
}
