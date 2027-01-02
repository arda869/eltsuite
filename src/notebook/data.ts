import { serverNow } from '../lib/serverTime';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { get, onValue, ref, set, update } from 'firebase/database';
import { httpsCallable, getFunctions } from 'firebase/functions';
import { app, db, rtdb } from '../lib/firebase';

// A class notebook: sections (one for each lesson, and any a teacher adds), their pages, and on each page a
// canvas everyone in the class writes on together (pageDoc.ts).
//
// classes/{c}/nbSections/{sid}      one section. A lesson's is `l-{itemId}`, made the first time it's opened
// classes/{c}/nbPages/{pid}         one page: its title and place in the section
// classes/{c}/nbMedia/{id}          pictures on the pages (media.ts)
// realtime: notebookPages/{c}/{pid}   what is on the page, as a shared Y.Doc
//           notebookFlags/{c}         what learners may open and change, which the rules for the page read
//           notebookAccess/{c}        who is in the class, written by the server only
//
// `shown` on a section and a page is one yes or no, kept by whoever changes it: learners can only ask for what
// is shown, so the title of a hidden page never reaches them.

export type Section = { id: string; title: string; itemId?: string | null; colour?: number | null; order: number; hidden?: boolean; shown: boolean; by: string; at: number; deletedAt?: number | null; deletedByName?: string; purgeRequestedAt?: number };
export type Page = { id: string; sid: string; title: string; order: number; level: number; hidden?: boolean; locked?: boolean; shown: boolean; by: string; byName: string; at: number; deletedAt?: number | null; deletedBy?: string; /** Kept when a teacher deletes it. A learner deletes only their own, which has their name. */ deletedByName?: string; purgeRequestedAt?: number };
export type Lesson = { id: string; title: string; order: number; hidden?: boolean };
export type Me = { uid: string; name: string; teacher: boolean };
/** A section as the list shows it: a lesson nobody has written in yet has no record. */
export type Tab = { id: string; title: string; itemId?: string; colour: number; hidden: boolean; order: number; doc?: Section; lessonHidden?: boolean };

export const COLOURS = [
  { name: 'Amber', c: '#d49b3a' }, { name: 'Plum', c: '#8d6bab' }, { name: 'Slate', c: '#5f7fb0' }, { name: 'Clay', c: '#c07a54' }, { name: 'Lagoon', c: '#3f8e9a' },
  { name: 'Rose', c: '#b85f86' }, { name: 'Indigo', c: '#5a5fb0' }, { name: 'Stone', c: '#8a7a66' },
];
export const colourOf = (n: number) => COLOURS[((n % COLOURS.length) + COLOURS.length) % COLOURS.length].c;
export const DEEPEST = 2;
export const DAYS_KEPT = 30;
export const daysLeft = (at: number) => Math.max(0, DAYS_KEPT - Math.floor((Date.now() - at) / 864e5));
export const lessonSection = (itemId: string) => `l-${itemId}`;
export const pageKey = (classId: string, pid: string) => `notebookPages/${classId}/${pid}`;
export const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const sections = (c: string) => collection(db, 'classes', c, 'nbSections');
const pages = (c: string) => collection(db, 'classes', c, 'nbPages');
const sectionRef = (c: string, id: string) => doc(db, 'classes', c, 'nbSections', id);
const pageRef = (c: string, id: string) => doc(db, 'classes', c, 'nbPages', id);
const flag = (c: string, sub: string) => ref(rtdb, `notebookFlags/${c}/${sub}`);

export type Access = 'teacher' | 'viewer' | 'learner';
/** What this person may do here. Asked of the server once, the first time someone opens the class's notebook. */
export function useNotebookAccess(classId: string, uid: string) {
  const [state, setState] = useState<{ role: Access | null; archived: boolean; failed: boolean }>({ role: null, archived: false, failed: false });
  useEffect(() => {
    let asked = false, dead = false, off = () => {}, timer = 0;
    const askServer = () => {
      if (asked) return;
      asked = true;
      httpsCallable<{ classId: string }, unknown>(getFunctions(app, 'us-central1'), 'openClassNotebook')({ classId }).then(() => { if (!dead) { off(); listen(); } }, (e) => {
        console.error('notebook', e);
        if (dead) return;
        setState((s) => ({ ...s, failed: !s.role }));
        timer = window.setTimeout(() => { asked = false; off(); listen(); }, 5000);
      });
    };
    const listen = () => {
      off = onValue(ref(rtdb, `notebookAccess/${classId}/who/${uid}`), (s) => {
        const kept = s.val() as Access | number | null, role = typeof kept === 'number' ? (kept > serverNow() ? 'teacher' as Access : null) : kept; // a number: a cover teacher's last moment
        if (role) setState((x) => ({ ...x, role, failed: false }));
        else { setState((x) => ({ ...x, role: null })); askServer(); }
      }, askServer);
    };
    listen();
    const offArchived = onValue(ref(rtdb, `notebookAccess/${classId}/archived`), (s) => setState((x) => ({ ...x, archived: !!s.val() })), () => {});
    return () => { dead = true; window.clearTimeout(timer); off(); offArchived(); };
  }, [classId, uid]);
  return state;
}

const inBin = (x: Section | Page) => !!x.deletedAt && !x.purgeRequestedAt && daysLeft(x.deletedAt) > 0;
export type Tree = { sections: Section[]; pages: Page[]; hiddenSections: Record<string, boolean>; bin: { sections: Section[]; pages: Page[] }; loaded: boolean };
export function useTree(classId: string, teacher: boolean, ready: boolean): Tree {
  const [s, setS] = useState<Section[] | null>(null);
  const [p, setP] = useState<Page[] | null>(null);
  const [flags, setFlags] = useState<Record<string, { h?: boolean }> | null>(null);
  useEffect(() => {
    if (!ready) return;
    const rows = <T,>(set: (r: T[]) => void) => (snap: { docs: { id: string; data: () => unknown }[] }) => set(snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T));
    const a = onSnapshot(teacher ? sections(classId) : query(sections(classId), where('shown', '==', true)), rows<Section>(setS), (e) => console.error('notebook sections', e));
    const b = onSnapshot(teacher ? pages(classId) : query(pages(classId), where('shown', '==', true)), rows<Page>(setP), (e) => console.error('notebook pages', e));
    // Which sections aren't ready, for learners: only their ids, so a lesson's section isn't offered as an empty one.
    const c = onValue(flag(classId, 's'), (v) => setFlags((v.val() as Record<string, { h?: boolean }>) ?? {}), () => setFlags({}));
    return () => { a(); b(); c(); };
  }, [classId, teacher, ready]);
  return useMemo(() => ({
    sections: (s ?? []).filter((x) => !x.deletedAt), pages: (p ?? []).filter((x) => !x.deletedAt).sort((x, y) => x.order - y.order),
    bin: { sections: (s ?? []).filter(inBin), pages: (p ?? []).filter(inBin).sort((x, y) => x.order - y.order) },
    hiddenSections: Object.fromEntries(Object.entries(flags ?? {}).filter(([, v]) => v?.h).map(([k]) => [k, true])), loaded: !!s && !!p && !!flags,
  }), [s, p, flags]);
}

/** The tabs on the left: every lesson in the class's order, then lessons that have gone, then a teacher's own. */
export function tabsOf(tree: Tree, lessons: Lesson[], teacher: boolean): Tab[] {
  const byId = new Map(tree.sections.map((s) => [s.id, s]));
  const out: Tab[] = [];
  lessons.forEach((l, i) => {
    const id = lessonSection(l.id), d = byId.get(id);
    byId.delete(id);
    if (!teacher && !d && tree.hiddenSections[id]) return;
    out.push({ id, title: l.title, itemId: l.id, colour: d?.colour ?? l.order, hidden: !!d?.hidden || !!l.hidden, lessonHidden: !!l.hidden, order: i, doc: d });
  });
  const rest = [...byId.values()].sort((a, b) => Number(!a.itemId) - Number(!b.itemId) || a.order - b.order);
  rest.forEach((d, i) => out.push({ id: d.id, title: d.title, colour: d.colour ?? lessons.length + i, hidden: !!d.hidden, order: d.order, doc: d }));
  return out;
}

const say = (what: string) => (e: unknown) => console.error('notebook ' + what, e);
const sectionFlag = (c: string, id: string, hidden: boolean, by: string) => set(flag(c, `s/${id}`), { by, ...(hidden ? { h: true } : {}) });
type Flags = { s: string; by: string; h?: boolean; l?: boolean; d?: boolean };
const pageFlags = (p: Pick<Page, 'sid' | 'by' | 'hidden' | 'locked' | 'deletedAt'>): Flags => ({ s: p.sid, by: p.by, ...(p.hidden ? { h: true } : {}), ...(p.locked ? { l: true } : {}), ...(p.deletedAt ? { d: true } : {}) });

/** Makes the section's record if it has none, and gives it back. */
async function ensureSection(c: string, me: Me, tab: Tab) {
  if (tab.doc) return;
  void sectionFlag(c, tab.id, tab.hidden, me.uid).catch(say('section flag'));
  await setDoc(sectionRef(c, tab.id), { title: tab.title.slice(0, 200), itemId: tab.itemId ?? null, order: tab.order, hidden: false, shown: !tab.hidden, by: me.uid, at: Date.now(), deletedAt: null }).catch((e) => {
    // Someone else opened it at the same moment: theirs is the record.
    if ((e as { code?: string }).code !== 'permission-denied') throw e;
  });
}

export async function addPage(c: string, me: Me, tab: Tab, list: Page[], o: { title?: string; level?: number; after?: string; id?: string } = {}) {
  await ensureSection(c, me, tab);
  const mine = list.filter((p) => p.sid === tab.id).sort((a, b) => a.order - b.order);
  const at = o.after ? mine.findIndex((p) => p.id === o.after) : -1;
  const before = at >= 0 ? mine[at].order : mine.at(-1)?.order ?? 0, next = at >= 0 ? mine[at + 1]?.order : undefined;
  const id = o.id ?? newKey();
  const page: Omit<Page, 'id'> = { sid: tab.id, title: o.title ?? '', order: next === undefined ? before + 1 : (before + next) / 2, level: o.level ?? 0, hidden: false, locked: false, shown: !tab.hidden, by: me.uid, byName: me.name.slice(0, 100), at: Date.now(), deletedAt: null };
  // The flag first: the page can't be written on, or read, until it is there.
  void set(flag(c, `p/${id}`), pageFlags(page)).catch(say('page flag'));
  await setDoc(pageRef(c, id), page);
  return id;
}

export async function addSection(c: string, me: Me, title: string, list: Section[], colour: number) {
  const id = newKey();
  void sectionFlag(c, id, false, me.uid).catch(say('section flag'));
  await setDoc(sectionRef(c, id), { title: title.slice(0, 200), itemId: null, colour, order: Math.max(0, ...list.map((s) => s.order)) + 1, hidden: false, shown: true, by: me.uid, at: Date.now(), deletedAt: null });
  return id;
}

export const renamePage = (c: string, id: string, title: string) => updateDoc(pageRef(c, id), { title: title.slice(0, 200) });
export const setPageLevel = (c: string, id: string, level: number) => updateDoc(pageRef(c, id), { level: Math.max(0, Math.min(DEEPEST, level)) });
export async function setPage(c: string, p: Page, patch: { hidden?: boolean; locked?: boolean }, sectionShown: boolean) {
  const next = { ...p, ...patch };
  await update(flag(c, `p/${p.id}`), { h: next.hidden || null, l: next.locked || null });
  await updateDoc(pageRef(c, p.id), { ...patch, shown: !next.hidden && sectionShown });
}
/** The first page of a lesson's section: the app makes it for the class when somebody opens the notebook, so it isn't
    that person's, and only a teacher renames or deletes it. The rules know it by its id too. */
export const firstPage = (sid: string) => `${sid}-1`;
export const ownPage = (p: Pick<Page, 'id' | 'by'>, me: Me) => me.teacher || (p.by === me.uid && !p.id.startsWith('l-'));
/** Deleted pages wait in the notebook's bin for 30 days. A learner's own Undo is for a short while: `w` says it was them. */
export async function deletePage(c: string, me: Me, p: Page) {
  void update(flag(c, `p/${p.id}`), { d: true, ...(me.teacher ? {} : { w: me.uid }) }).catch(say('page flag'));
  await updateDoc(pageRef(c, p.id), { deletedAt: serverNow(), deletedBy: me.uid, shown: false, ...(me.teacher ? { deletedByName: me.name.slice(0, 100) } : {}) });
}
export async function restorePage(c: string, p: Page, sectionShown: boolean) {
  void update(flag(c, `p/${p.id}`), { d: null, w: null }).catch(say('page flag'));
  await updateDoc(pageRef(c, p.id), { deletedAt: null, shown: !p.hidden && sectionShown });
}

/** A section comes back with the pages that went with it. */
export async function restoreSection(c: string, s: Section, own: Page[]) {
  const shown = !s.hidden, b = writeBatch(db);
  b.update(sectionRef(c, s.id), { deletedAt: null, shown });
  for (const p of own) b.update(pageRef(c, p.id), { deletedAt: null, shown: shown && !p.hidden });
  await b.commit();
  if (shown) await set(flag(c, `s/${s.id}/h`), null);
}
/** For good, at the clean-up's next run (scripts/file-bin-cleanup.mjs). */
export async function purgePages(c: string, list: Page[], s?: Section) {
  const b = writeBatch(db), at = Date.now();
  for (const p of list) b.update(pageRef(c, p.id), { purgeRequestedAt: at });
  if (s) b.update(sectionRef(c, s.id), { purgeRequestedAt: at });
  await b.commit();
}

/** Puts a page, and the sub-pages under it, before another page of its section (or last). */
export async function movePage(c: string, list: Page[], id: string, before: string | null) {
  const block = withSubpages(list, id), rest = list.filter((p) => !block.includes(p));
  const at = before ? rest.findIndex((p) => p.id === before) : rest.length;
  if (at < 0) return;
  const next = [...rest.slice(0, at), ...block, ...rest.slice(at)], b = writeBatch(db);
  next.forEach((p, i) => { if (p.order !== i + 1) b.update(pageRef(c, p.id), { order: i + 1 }); });
  await b.commit();
}
export function withSubpages(list: Page[], id: string) {
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return [];
  let j = i + 1;
  while (j < list.length && list[j].level > list[i].level) j++;
  return list.slice(i, j);
}

export async function setSection(c: string, me: Me, tab: Tab, patch: { title?: string; colour?: number; hidden?: boolean }, list: Page[]) {
  if (!tab.doc) await ensureSection(c, me, tab);
  if (patch.hidden === undefined) return updateDoc(sectionRef(c, tab.id), patch);
  const shown = !patch.hidden && !tab.lessonHidden;
  await set(flag(c, `s/${tab.id}`), { by: tab.doc?.by ?? me.uid, ...(shown ? {} : { h: true }) });
  const b = writeBatch(db);
  b.update(sectionRef(c, tab.id), { ...patch, shown });
  for (const p of list) if (p.sid === tab.id) b.update(pageRef(c, p.id), { shown: shown && !p.hidden });
  await b.commit();
}
export async function deleteSection(c: string, me: Me, tab: Tab, list: Page[]) {
  await set(flag(c, `s/${tab.id}/h`), true);
  const b = writeBatch(db), at = Date.now();
  b.update(sectionRef(c, tab.id), { deletedAt: at, deletedByName: me.name.slice(0, 100), shown: false });
  for (const p of list) if (p.sid === tab.id) b.update(pageRef(c, p.id), { deletedAt: at, deletedBy: me.uid, deletedByName: me.name.slice(0, 100), shown: false });
  await b.commit();
}
/** A teacher's screen puts right what changed with the lessons: a new name, or a lesson hidden or shown since. */
export async function matchLessons(c: string, me: Me, tabs: Tab[], tree: Tree) {
  for (const t of tabs) {
    if (!t.doc || !t.itemId) continue;
    const shown = !t.doc.hidden && !t.lessonHidden;
    if (t.doc.title !== t.title.slice(0, 200)) await updateDoc(sectionRef(c, t.id), { title: t.title.slice(0, 200) });
    if (t.doc.shown !== shown || !!tree.hiddenSections[t.id] === shown) await setSection(c, me, t, { hidden: !!t.doc.hidden }, tree.pages);
  }
}
export const readFlags = async (c: string) => (await get(flag(c, ''))).val();
