import { collection, doc, onSnapshot, orderBy, query, where, type DocumentReference, type Query } from 'firebase/firestore';
import { db } from './firebase';
import { keptPlace } from './livePlace';

// What a page reads first, asked for together with its code and with the person's profile, not one after another. Far from
// the database every one of those waits is a trip there and back. The page listens to the same things as it always does:
// the database gives it what has come already, over the same connection, so nothing is read twice. Nothing is shown,
// written or marked as seen here, and what a person may not read is refused here as it is on the page.

const HOLD = 20_000;
type Held = { again: () => void };
const held = new Map<string, Held>();
/** Listens until the page does. Never dropped before it has an answer: asking again for something while a refusal is on
 *  its way breaks Firestore for the whole page (sharedDocs.ts, follow). */
function hold(who: string, [name, what, next]: What) {
  const key = `${who} ${name}`, was = held.get(key);
  if (was) return was.again();
  let answered = false, timer = 0, stop = () => {};
  const drop = () => { held.delete(key); stop(); };
  const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(() => (answered ? drop() : wait()), HOLD); };
  held.set(key, { again: wait });
  const told = () => { answered = true; }, refused = () => { window.clearTimeout(timer); held.delete(key); };
  stop = what.type === 'document' ? onSnapshot(what, { includeMetadataChanges: true }, (s) => { if (!s.metadata.fromCache) told(); }, refused)
    : onSnapshot(what, { includeMetadataChanges: true }, (s) => {
      if (s.metadata.fromCache || answered) return;
      told();
      const then = next?.(s.docs.map((d) => ({ ...d.data(), id: d.id })));
      if (then) hold(who, then);
    }, refused);
  wait();
}

export type Reader = { uid: string; teacher: boolean; /** A learner's class, once it is known. */ classId?: string };
type Row = { id: string; [field: string]: unknown };
type What = [name: string, what: DocumentReference | Query, /** What is asked for once this has come. */ next?: (rows: Row[]) => What | undefined];
const one = (...path: string[]): What => [path.join('/'), doc(db, path.join('/'))];
const all = (...path: string[]): What => [path.join('/'), collection(db, path.join('/'))];
const shown = (...path: string[]): What => [path.join('/') + '?shown', query(collection(db, path.join('/')), where('hidden', '==', false))];
const mine = (of: string, field: string, uid: string, how: '==' | 'array-contains' = '=='): What => [`${of}?${field}`, query(collection(db, of), where(field, how, uid))];

/** What the page at this address reads first. The same questions, word for word, as the page asks (test/data-ahead.test.mjs). */
export function firstReads(pathname: string, who: Reader): What[] {
  const at = pathname.split('/').filter(Boolean), id = (s?: string) => (s && /^[A-Za-z0-9_-]{1,120}$/.test(s) ? s : ''), { uid } = who;
  if (!who.teacher) {
    const c = who.classId;
    if (!c) return [];
    const k = ['classes', c];
    if (!at.length) return [one(...k), shown(...k, 'topics'), shown(...k, 'items'), one(...k, 'live', 'state')];
    if (at[0] === 'learn' && id(at[1]) && at.length === 2) {
      const lesson = [...k, 'items', at[1]];
      return [one(...k), one(...lesson), one(...k, 'live', 'state'), [`${lesson.join('/')}/tasks?open`, query(collection(db, [...lesson, 'tasks'].join('/')), where('hidden', '==', false), where('locked', '==', false)),
        // Their answers to the task the lesson opens at.
        (rows) => { const own = rows.filter((t) => t.kind !== 'section' && !t.restricted).sort((a, b) => Number(a.order) - Number(b.order)), kept = keptPlace(uid, at[1]), t = own.find((x) => x.id === kept) ?? own[0]; return t && one(...k, 'answers', `${t.id}_${uid}`); }]];
    }
    return [];
  }
  const classes = () => [mine('classes', 'teacherId', uid), mine('classes', 'teacherIds', uid, 'array-contains')], files = () => [mine('sharedDocs', 'owner', uid), mine('sharedDocs', 'memberIds', uid, 'array-contains')];
  const times = () => [mine('sessions', 'owner', uid), mine('sessions', 'attendees', uid, 'array-contains')];
  if (!at.length) return [...classes(), ...files(), ...times()];
  if (at[0] === 'classes' && at.length === 1) return classes();
  if (at[0] === 'timetable' && at.length === 1) return [...classes(), ...times()];
  if (at[0] === 'people' && at.length === 1) return [mine('chats', 'members', uid, 'array-contains'), ...classes()];
  if (at[0] === 'my-files' && at.length === 1) return files();
  if (at[0] === 'class' && id(at[1])) {
    const k = ['classes', at[1]];
    if (at.length === 2) return [one(...k), all(...k, 'topics'), all(...k, 'items'), all(...k, 'learners')];
    if (at[2] === 'lesson' && id(at[3]) && at.length === 4) return [one(...k), one(...k, 'items', at[3]), one(...k, 'live', 'state'), [`${k.join('/')}/items/${at[3]}/tasks?order`, query(collection(db, [...k, 'items', at[3], 'tasks'].join('/')), orderBy('order'))]];
  }
  if (at[0] === 'doc' && id(at[1]) && at.length === 2) return [one('sharedDocs', at[1])];
  return [];
}
/** Asks for them. Not from a link that lets a person in first (?share=): until it has, the file would be refused. */
export function readAhead(pathname: string, search: string, who: Reader) {
  if (/[?&]share=/.test(search)) return;
  for (const what of firstReads(pathname, who)) hold(who.uid, what);
}
