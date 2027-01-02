import { doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import { coverMarkup } from '../components/Covers';
import { kvDrop, kvGet, kvSet } from '../search/kv';
import type { ClassDoc, Item } from './classes';
import { lessonStyleOf } from './lessonStyle';
import { auth, db } from './firebase';
import { theme } from './themes';

// The first two printed pages of a class lesson, as pictures, for the next lesson on Home. They are made from
// the print document itself, so they are the pages the teacher would hand out. The last lesson's pages are kept
// in this browser, one set for each person, and shown at once next time. Lesson cards in My Files and Lessons show
// the top of the same first page (cardPage, below).

export type LessonPages = { pages: string[] };
type Kept = LessonPages & { lesson: string; look: string; at: number };

const FRESH = 10 * 60000; // pages this new are used as they are: reading a lesson costs a read for every task
const opened = new Set<string>(); // lessons opened since this page loaded: they may have changed
const touched = new Map<string, number>(); // the same for its card, with the time
/** Called when a lesson opens in the editor and when the teacher leaves it, so Home and its card look at it again. */
export function lessonOpened(itemId: string) {
  opened.add(itemId);
  touched.set(itemId, Date.now());
  const k = cardKey(itemId);
  void kvGet<Card>(k).then((was) => { if (was) return kvSet(k, { ...was, at: 0 } satisfies Card); });
}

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

type Sheet = { html: string; look: string };
/** The lesson as Print prints it, and a mark that changes when anything on its pages does. */
async function sheetOf(c: ClassDoc, itemId: string, exam: boolean, media = c.id): Promise<Sheet | null> {
  const [{ gatherLesson }, { flattenWithSections }, { sheetPictures, sheetSounds }, { worksheetHtml }] = await Promise.all([
    import('./transfer'), import('./worksheet'), import('./sheetMedia'), import('./worksheetHtml'),
  ]);
  const { title, tasks, density, minutes } = await gatherLesson(c.id, itemId);
  // What Print prints: every task learners can see, each with its Version A.
  const ids = new Set(tasks.flatMap((t, i) => (t.kind !== 'section' && !t.hidden && t.print?.show !== 'screen' && (!t.family || t.family === t.id) ? [i] : [])));
  const items = flattenWithSections(tasks, ids, lessonStyleOf(c));
  if (!items.some((x) => x.kind === 'task')) return null;
  const [pictures, sounds, cover] = await Promise.all([sheetPictures(media, items), sheetSounds(media, items), coverMarkup(c.cover, media).catch(() => '')]);
  const html = worksheetHtml(title, items, {
    lessonStyle: lessonStyleOf(c), mono: false, header: true, key: false, notes: false, qr: true, paper: 'A4', columns: density === 'dense' ? 2 : 1, density, size: 'standard', clear: false,
    exam, minutes, marks: exam, accent: theme(c.themeColor).accent, className: c.name, level: c.level, learner: false, cover, origin: location.origin, media: pictures, sounds, code: null,
  });
  return { html, look: print(html) };
}
const draw = async (html: string, max: number) => (await (await import('./pdfMake')).worksheetPictures(html, { max, pixelRatio: 1, quality: 0.85 })).pages;

async function make(uid: string, c: ClassDoc, item: Item): Promise<LessonPages | null> {
  opened.delete(item.id);
  const at = Date.now(), sheet = await sheetOf(c, item.id, item.type === 'exam');
  if (!sheet) return null;
  const kept = await kvGet<Kept>(key(uid));
  const pages = kept?.lesson === item.id && kept.look === sheet.look && kept.pages.length ? kept.pages : await draw(sheet.html, 2);
  if (!pages.length) return null;
  await kvSet(key(uid), { lesson: item.id, look: sheet.look, pages, at } satisfies Kept);
  return { pages };
}

// ---------------------------------------------------------------- on a lesson's card
// The first page, small; the card shows its top. Each is drawn once and kept in this browser, the latest few hundred for each
// person. It is looked at again when its card says something changed, after the lesson was open here, and once a
// day for what a colleague or another computer changed; that look reads the tasks and draws only if they differ.

export type CardLesson = {
  classId: string; itemId: string; exam?: boolean;
  /** Where its pictures are: the class, or a lesson file's owner. */ media: string;
  /** A lesson file's own style; a class lesson has its class's. */ style?: string;
  /** What the card already knows: its title, its class, when it changed. */ says: string;
};
type Card = { at: number; says: string; rows: string; look: string; /** Empty when there is nothing to print. */ url: string };
const KEEP = 300, DAY = 864e5;
const cardKey = (itemId: string) => `lesson-card:${auth.currentUser?.uid ?? ''}:${itemId}`;
const listKey = () => `lesson-cards:${auth.currentUser?.uid ?? ''}`;

/** What is kept for this card, and whether it can be shown without looking at the lesson again. */
export async function keptCard(l: CardLesson): Promise<{ url: string; fresh: boolean } | null> {
  const k = await kvGet<Card>(cardKey(l.itemId));
  return k ? { url: k.url, fresh: k.says === l.says && k.at > (touched.get(l.itemId) ?? 0) && Date.now() - k.at < DAY } : null;
}

// One at a time, and only for a card that is still on the screen when its turn comes.
type Turn = { l: CardLesson; wanted: () => boolean; done: (url: string | null) => void };
const line: Turn[] = [];
let busy = false;
const quiet = () => new Promise<void>((ok) => ('requestIdleCallback' in window ? window.requestIdleCallback(() => ok(), { timeout: 1500 }) : setTimeout(ok, 100)));
async function run() {
  if (busy) return;
  busy = true;
  for (let t = line.shift(); t; t = line.shift()) {
    if (!t.wanted()) { t.done(null); continue; }
    await quiet();
    t.done(await card(t.l).catch(() => null));
    await new Promise((ok) => setTimeout(ok, 250)); // room for clicks and typing between two pages
  }
  busy = false;
}
/** The lesson's first page. Null when it couldn't be made or its card has gone; empty when nothing prints. */
export const cardPage = (l: CardLesson, wanted: () => boolean) => new Promise<string | null>((done) => { line.push({ l, wanted, done }); void run(); });

async function card(l: CardLesson): Promise<string> {
  const uid = auth.currentUser?.uid ?? '', at = Date.now(), k = cardKey(l.itemId), was = await kvGet<Card>(k);
  if (was && (await keptCard(l))?.fresh) return was.url; // another card of the same lesson was first
  const { tasksCol, fileLessonOf, lessonBase } = await import('./tasks'), file = fileLessonOf(l.classId);
  const [row, tasks, cls] = await Promise.all([
    getDoc(doc(db, ...lessonBase(l.classId, l.itemId))), getDocs(query(tasksCol(l.classId, l.itemId), orderBy('order'))), file ? null : getDoc(doc(db, 'classes', l.classId)),
  ]);
  const c = (file ? { id: l.classId, name: '', lessonStyle: l.style } : { id: l.classId, ...cls!.data() }) as unknown as ClassDoc;
  const rows = print(JSON.stringify([row.get('title'), row.get('density'), l.exam, c.name, c.level, c.themeColor, c.cover, c.lessonStyle, tasks.docs.map((d) => [d.id, d.data()])]));
  const keep = async (look: string, url: string) => {
    await kvSet(k, { at, says: l.says, rows, look, url } satisfies Card);
    const list = { ...(await kvGet<Record<string, number>>(listKey())), [k]: at }, old = Object.entries(list).sort((a, b) => b[1] - a[1]).slice(KEEP).map(([x]) => x);
    for (const x of old) delete list[x];
    await kvSet(listKey(), list);
    await kvDrop(old);
    return url;
  };
  if (was?.rows === rows) return keep(was.look, was.url);
  const sheet = await sheetOf(c, l.itemId, !!l.exam, l.media);
  if (!sheet) return keep('', '');
  if (was?.look === sheet.look && was.url) return keep(was.look, was.url);
  // Home may have drawn this very page already.
  const home = await kvGet<Kept>(key(uid));
  const page = home?.lesson === l.itemId && home.look === sheet.look ? home.pages[0] : (await draw(sheet.html, 1))[0];
  return keep(sheet.look, await small(page));
}

/** The page at twice the size a card shows it. Narrow cards show most of it. */
async function small(page: string): Promise<string> {
  const img = new Image();
  img.src = page;
  await img.decode();
  const c = document.createElement('canvas'), k = Math.min(1, 560 / img.naturalWidth);
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
