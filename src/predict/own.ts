import { coveredClasses } from '../lib/cover';
import { collection, doc, getDoc, getDocFromCache, getDocs, getDocsFromCache, limit, orderBy, query, where, type DocumentData, type Query } from 'firebase/firestore';
import { currentOrg } from '../lib/admin';
import { db } from '../lib/firebase';
import type { SharedDoc } from '../lib/sharedDocs';
import { kvGet, kvSet } from '../search/kv';
import { rested } from '../typing/after';
import type { Brain } from './brain';
import { ABOUT_PEOPLE, onlyMine, onlyMyClass, tasksToRead } from './reading';

// A teacher's first day: predictive typing reads what they have already written, quietly, while the browser has nothing
// else to do. Their own recent lessons and Collab documents only: never what a colleague can write in too, a lesson from
// the Resource Hub or a colleague, notes, comments, chats or answers. What this device already has costs nothing; from the
// server it reads WRITING documents at most, once a week, and then only what has changed.
export const WRITING = 200, PEOPLE = 1000, LESSONS = 20, DOCS = 10, TASKS = 12, WEEK = 7 * 86400e3;
const readKey = (uid: string) => 'typing-read:' + uid, peopleKey = (uid: string) => 'typing-names:' + uid;
/** What to drop, and what to remember, when a teacher clears what it has learned: old lessons aren't read again. */
export const clearedOwn = async (uid: string) => { people.delete(uid); people.delete(uid + ' sure'); await kvSet(readKey(uid), { cleared: true } satisfies Been); await kvSet(peopleKey(uid), undefined); };
type Been = { at?: number; cleared?: boolean; done?: Record<string, number> };
type Row = { id: string } & DocumentData;
type ClassRow = Row & Parameters<typeof onlyMyClass>[1];
type TaskRow = Row & Parameters<typeof tasksToRead>[0][number];

/** Reads from this device where it can, and from the server while there is some of `left`. */
class Reader {
  constructor(public left: number) {}
  async list<T extends Row = Row>(q: Query, most: number, server = true): Promise<T[]> {
    const rows = (s: { docs: { id: string; data: () => DocumentData }[] }) => s.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
    const here = await getDocsFromCache(q).then(rows, () => [] as T[]);
    if (here.length || !server || this.left < 1) return here;
    const s = await getDocs(query(q, limit(Math.min(most, this.left))));
    this.left -= Math.max(1, s.size);
    return rows(s);
  }
}
const ms = (t: unknown) => (typeof t === 'number' ? t : (t as { toMillis?: () => number } | null)?.toMillis?.() ?? 0);
/** Reading can wait until the teacher isn't writing. */
const quiet = () => rested(60000);
/** So many lines in one go, and then it waits again. */
export async function readSlowly(b: Brain, texts: Parameters<Brain['read']>[0], some = 20) {
  for (let i = 0; i < texts.length; i += some) { await quiet(); b.read(texts.slice(i, i + some)); }
}

// ------------------------------------------------------------------ the names to leave out
const people = new Map<string, Promise<string[]>>();
/** The names of everybody in this teacher's classes, and their colleagues: never learnt, and never sent. From what this
 *  device has; `sure` asks the server too, for PEOPLE at most, once a week. It fails when they can't be had. */
export function peopleOf(uid: string, sure: boolean): Promise<string[]> {
  const key = uid + (sure ? ' sure' : '');
  let p = people.get(key);
  if (!p) people.set(key, p = findPeople(uid, sure).catch((e) => { people.delete(key); throw e; }));
  return p;
}
async function findPeople(uid: string, sure: boolean): Promise<string[]> {
  const kept = await kvGet<{ at: number; names: string[] }>(peopleKey(uid)), fresh = !!kept && Date.now() - kept.at < WEEK, ask = sure && !fresh;
  const all = new Set(kept?.names ?? []), add = (...names: unknown[]) => { for (const n of names) if (typeof n === 'string' && n.trim()) all.add(n.trim()); };
  let left = PEOPLE;
  // Asked from the server in full, so a list this device has only a part of isn't taken for all of it.
  const get = async (q: Query, most: number): Promise<Row[]> => {
    if (!ask || left < 1) return new Reader(0).list(q, most, false);
    try { const s = await getDocs(query(q, limit(Math.min(most, left)))); left -= Math.max(1, s.size); return s.docs.map((d) => ({ ...d.data(), id: d.id })); }
    catch (e) { if ((e as { code?: string }).code === 'permission-denied') return []; throw e; }
  };
  const classes = collection(db, 'classes');
  const [own, shared, colleagues] = await Promise.all([get(query(classes, where('teacherId', '==', uid)), 60), get(query(classes, where('teacherIds', 'array-contains', uid)), 20), get(collection(db, 'users', uid, 'colleagues'), 100)]);
  for (const c of colleagues) add(c.name);
  const seen = new Set<string>();
  for (const c of [...own, ...shared, ...(await coveredClasses(uid))] as ({ id: string } & Record<string, unknown>)[]) {
    if (seen.has(c.id)) continue;
    seen.add(c.id); add(...Object.values((c.coTeachers ?? {}) as Record<string, { name?: string }>).map((t) => t.name));
    for (const l of await get(collection(db, 'classes', c.id, 'learners'), 100)) add(l.displayName, l.realName);
  }
  add(...Object.values(currentOrg()?.teachers ?? {}).map((t) => t.name));
  if (ask) await kvSet(peopleKey(uid), { at: Date.now(), names: [...all] });
  return [...all];
}

// ------------------------------------------------------------------ reading
let busy = '';
/** Reads their recent lessons and documents, once a week on this device. How many documents came from the server. */
export async function readOwn(uid: string, b: Brain, wanted: () => boolean): Promise<number> {
  if (busy === uid) return 0;
  busy = uid;
  const been = (await kvGet<Been>(readKey(uid))) ?? {};
  if (been.cleared || (been.at && Date.now() - been.at < WEEK)) return 0;
  const done = been.done ?? {}, r = new Reader(WRITING);
  // Taken at the start, so another tab doesn't read them too; given back if it couldn't be finished.
  await kvSet(readKey(uid), { at: Date.now(), done });
  let whole = false;
  try { whole = await readAll(uid, b, r, done, wanted); }
  finally { if (!(await kvGet<Been>(readKey(uid)))?.cleared) await kvSet(readKey(uid), { ...(whole ? { at: Date.now() } : {}), done }); }
  return WRITING - r.left;
}
async function readAll(uid: string, b: Brain, r: Reader, done: Record<string, number>, wanted: () => boolean): Promise<boolean> {
  b.names(await peopleOf(uid, false).catch(() => []));
  const [classes, files, received] = await Promise.all([
    r.list<ClassRow>(query(collection(db, 'classes'), where('teacherId', '==', uid)), 20),
    r.list<Row & SharedDoc>(query(collection(db, 'sharedDocs'), where('owner', '==', uid)), 40),
    r.list(collection(db, 'users', uid, 'received'), 20),
  ]);
  // A copy keeps the name it came with.
  const theirs = new Set(received.map((x) => String(x.title ?? '').trim().toLowerCase()).filter(Boolean)), given = (title?: string) => theirs.has((title ?? '').trim().toLowerCase());
  type Found = { key: string; at: number; level?: string; tasks: Query };
  const lessons: Found[] = files.filter((f) => f.kind === 'lesson' && !f.deletedAt && onlyMine(uid, f) && !given(f.title)).map((f) => ({ key: f.id, at: ms(f.updatedAt), tasks: collection(db, 'sharedDocs', f.id, 'tasks') }));
  for (const c of classes.filter((x) => onlyMyClass(uid, x)).slice(0, 12)) {
    const items = await r.list(query(collection(db, 'classes', c.id, 'items'), orderBy('createdAt', 'desc')), 5);
    for (const x of items) if (!x.deletedAt && !x.givenPdf && x.type !== 'flashcards' && x.type !== 'material' && !given(x.title)) lessons.push({ key: c.id + '/' + x.id, at: Math.max(ms(x.updatedAt), ms(x.createdAt)), level: c.level, tasks: collection(db, 'classes', c.id, 'items', x.id, 'tasks') });
  }
  const news = (x: { key: string; at: number }) => done[x.key] !== x.at;
  const docs = files.filter((f) => f.kind === 'doc' && !f.deletedAt && f.searchAt && onlyMine(uid, f) && !given(f.title) && !ABOUT_PEOPLE.test(f.title ?? '')).map((f) => ({ key: f.id, at: f.searchAt! })).filter(news).sort((a, z) => z.at - a.at).slice(0, DOCS);
  // The newest are read last, so they count as the latest.
  for (const l of lessons.filter(news).sort((a, z) => z.at - a.at).slice(0, LESSONS).reverse()) {
    await quiet();
    if (!wanted()) return false;
    const tasks = await r.list<TaskRow>(l.tasks, TASKS).catch(() => null);
    if (!tasks?.length) continue;
    await readSlowly(b, tasksToRead(tasks.filter((t) => !given(t.title)), l.level));
    done[l.key] = l.at;
  }
  for (const d of docs) {
    await quiet();
    if (!wanted()) return false;
    const at = doc(db, 'sharedDocs', d.key, 'index', 'text');
    const s = await getDocFromCache(at).catch(() => (r.left-- > 0 ? getDoc(at).catch(() => null) : null));
    if (!s?.exists()) continue;
    const lines = String(s.get('text') ?? '').slice(0, 20000).split('\n').filter((x) => x.trim()).slice(0, 200).map((text) => ({ text, ctx: { kind: 'doc' as const }, all: false }));
    await readSlowly(b, lines);
    done[d.key] = d.at;
  }
  return true;
}
