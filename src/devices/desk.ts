import type { JSONContent } from '@tiptap/react';
import { learnerEmail } from '../lib/learners';
import { splitKey } from '../lib/questions';
import { serverNow } from '../lib/serverTime';
import { lineTo, type Line } from './line';
import { lessonEnded } from './server/calls';
import { Store, type Who } from './store';
import type { Row } from './plain';

// One desk: its store, and the people its devices belong to. A learner of the class has what is theirs. A made-up
// learner (Learner A, B, …) exists only here: they are in the class list the devices see, and nowhere else.

export type Lesson = { classId: string; itemId: string; /** A standalone lesson. */ file?: { id: string; owner: string; data: Row } };
export type Me = { uid: string; email: string; name: string };
export type Person = { id: string; name: string; made?: boolean };
export type Choice = { version?: number; group?: number };
export const YOU = 'you';
export const MADE = 'made-';
export const MADE_MOST = 8;
const letter = (n: number) => String.fromCharCode(65 + n);
export const madeUp = (n: number): Person => ({ id: MADE + letter(n).toLowerCase(), name: `Learner\u00a0${letter(n)}`, made: true });
export const numberOf = (id: string) => id.charCodeAt(MADE.length) - 97;
export const isMade = (id: string) => id.startsWith(MADE);

const HERE = 'preview-lesson', ITEM = 'lesson';
const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] };

export class Desk {
  readonly store: Store;
  readonly classId: string;
  readonly itemId: string;
  private c: string;
  private families = new Map<string, string[]>();
  private choices = new Map<string, Choice>();
  private sets = 0;
  people: Person[] = [];
  /** Each task that has versions, with their letters or levels. */
  versions: string[] = [];
  groups: string[] = [];
  /** How many real learners the class has. */
  private size = 0;

  constructor(private lesson: Lesson, private me: Me) {
    const { file } = lesson;
    this.classId = file ? HERE : lesson.classId;
    this.itemId = file ? ITEM : lesson.itemId;
    this.c = `classes/${this.classId}`;
    this.store = new Store(file ? this.fromFile : undefined, () => serverNow() - Date.now());
    this.store.shaped = this.shaped;
    this.store.seen = this.seen;
  }
  // A standalone lesson has no class. Its sounds and pictures are read where they are.
  private fromFile = (path: string) => {
    if (!path.startsWith(this.c)) return path;
    const { id, owner } = this.lesson.file!, media = path.startsWith(`${this.c}/media/`) && path.slice(this.c.length);
    return media ? [...new Set([`users/${owner}${media}`, `sharedDocs/${id}${media}`, `users/${this.me.uid}${media}`])] : null;
  };

  /** What learners can't open yet, and is open on these devices: a lesson is looked at before it is shown. */
  shut: { lesson?: 'hidden' | 'locked'; task?: 'hidden' | 'locked' } = {};

  /** `taskId`: the task the teacher is on. */
  async open(taskId = ''): Promise<void> {
    const { store, c } = this, tasks = `${c}/items/${this.itemId}/tasks`;
    if (this.lesson.file) await this.build();
    await Promise.all([store.load(c), store.load(`${c}/items/${this.itemId}`), store.loadList(tasks), store.loadList(`${c}/topics`), store.loadList(`${c}/learners`), store.loadList(`${c}/groupSets`)]);
    const cls = store.peek(c);
    if (!cls) throw new Error('The class could not be read.');
    this.size = Number(cls.learnerCount ?? 0);
    if (cls.classCode) await store.load(`classCodes/${cls.classCode}`);
    for (const [p, r] of store.list(tasks)) if (Array.isArray(r.variants) && r.variants.length) {
      const all = [p.split('/').pop()!, ...(r.variants as string[])];
      all.forEach((id) => this.families.set(id, all));
      const names = all.map((id, i) => String(store.peek(`${tasks}/${id}`)?.variant ?? letter(i)));
      if (names.length > this.versions.length) this.versions = names;
    }
    this.unshut(taskId);
    const sets = store.list(`${c}/groupSets`);
    this.sets = sets.length;
    this.groups = sets.length ? ((sets[0][1].groups as { name: string }[]) ?? []).map((g) => g.name) : [];
    this.people = store.list(`${c}/learners`).filter(([, r]) => r.displayName).map(([p, r]) => ({ id: p.split('/').pop()!, name: String(r.displayName) })).sort((a, b) => a.name.localeCompare(b.name));
    store.again(store.list(tasks).map(([p]) => p));
    // The end of a lesson: what was written together becomes everybody's own, as the server does it.
    let was: Row | null = null;
    store.watch(this.teacher(), `${c}/live/state`, null, (json) => {
      const now = JSON.parse(json) as Row | null;
      if (was?.teaching && !now?.teaching) void lessonEnded(store, this.classId, String(was.itemId)).catch((e) => console.error(e));
      was = now;
      this.teaching = !!now?.teaching;
      this.tell.forEach((f) => f(this.teaching));
    }, () => {});
  }

  // Learners' devices read only what learners may (mayRead.ts), so the lesson, its topic and the task the teacher came from are opened
  // here, and nowhere else. Other hidden tasks stay as learners have them.
  private unshut(taskId: string) {
    const { store, c, itemId } = this, item = `${c}/items/${itemId}`;
    const how = (r: Row | null) => (r?.hidden === true ? 'hidden' as const : r?.locked === true ? 'locked' as const : undefined), open = (path: string) => { const r = store.peek(path), was = how(r); if (r && was) store.seed({ [path]: { ...r, hidden: false, locked: false } }); return was; };
    const lesson = open(item), topicId = store.peek(item)?.topicId, topic = topicId ? open(`${c}/topics/${topicId}`) : undefined;
    const tasks = taskId ? (this.families.get(taskId) ?? [taskId]).map((id) => open(`${item}/tasks/${id}`)) : [];
    this.shut = { lesson: [lesson, topic].includes('hidden') ? 'hidden' : lesson ?? topic, task: tasks.find((x) => x === 'hidden') ?? tasks.find(Boolean) };
  }

  private teaching = false;
  private tell = new Set<(on: boolean) => void>();
  /** Whether a lesson is being taught on these devices. */
  onTeaching(f: (on: boolean) => void) { this.tell.add(f); f(this.teaching); return () => { this.tell.delete(f); }; }

  // As the server makes a lesson that is taught from a file (functions/resource-hub/session.js), without a copy of its
  // sounds and pictures. Every learner gets a version of their own, so all can be seen side by side.
  private async build() {
    const { id, data } = this.lesson.file!, { store, c } = this, at = { __ts: store.now() };
    await Promise.all([store.loadList(`sharedDocs/${id}/tasks`), store.loadList(`sharedDocs/${id}/taskNotes`)]);
    const rows = store.list(`sharedDocs/${id}/tasks`, [{ o: [['order'], 'asc'] }]).map(([p, r]) => ({ ...r, id: p.split('/').pop()! }) as Row & { id: string });
    const out: Record<string, Row> = {}, base = `${c}/items/${ITEM}/tasks`;
    for (const row of rows) {
      const { id: taskId, dist: _d, audience: _a, allowed: _l, restricted: _r, variants: _v, family: _f, ...rest } = row; // eslint-disable-line @typescript-eslint/no-unused-vars
      const family = row.family ? rows.filter((x) => x.family === row.family) : [], main = family.length > 1 ? family.find((x) => x.id === row.family) ?? family[0] : null, other = !!main && main !== row;
      const { content, key, activities } = row.kind === 'section' ? { content: EMPTY, key: {}, activities: {} } : splitKey((row.content ?? EMPTY) as JSONContent);
      out[`${base}/${taskId}`] = { ...rest, content: other ? null : (content as Row), hidden: !!row.hidden, locked: !!row.locked, createdAt: at, anchor: row.anchor || taskId,
        ...(main ? { family: main.id, variant: row.variant || letter(family.indexOf(row)) } : {}), ...(main === row ? { variants: family.filter((x) => x !== row).map((x) => x.id), dist: { mode: 'same', sameId: taskId } } : {}), ...(other ? { restricted: true, allowed: [] } : {}) } as Row;
      out[`${base}/${taskId}/private/key`] = JSON.parse(JSON.stringify(key)) as Row;
      out[`${base}/${taskId}/private/activities`] = JSON.parse(JSON.stringify({ nodes: activities })) as Row;
      if (other) out[`${base}/${taskId}/private/body`] = { content };
      const notes = store.peek(`sharedDocs/${id}/taskNotes/${taskId}`);
      if (notes) out[`${base}/${taskId}/private/notes`] = notes;
    }
    const title = String(data.title ?? '') || 'Lesson', plain = (o: Row) => JSON.parse(JSON.stringify(o)) as Row;
    store.seed({
      ...out,
      [`${c}/items/${ITEM}`]: plain({ topicId: null, type: 'lesson', title, order: 0, hidden: false, locked: false, taskCount: rows.length, mode: data.mode, density: data.density, spelling: data.spelling, createdAt: at }),
      [`classCodes/${HERE}`]: { classId: HERE, teacherId: this.me.uid, className: title, roster: [], createdAt: at },
      // A learner in a live lesson reads “Live lesson” above its title. Nothing is live here, so nothing is said.
      [c]: plain({ teacherId: this.me.uid, name: '', level: '', themeColor: data.themeColor ?? 'flame', kind: 'language', classCode: HERE, status: 'session', learnerCount: 0, meeting: null, lessonStyle: ['young', 'exam'].includes(String(data.lessonStyle)) ? data.lessonStyle : 'adult', messaging: { mode: 'off', learnerElements: false }, discussion: { learnersStart: false },
        session: { fileId: id, itemId: ITEM, title, org: null, code: '123456', codeExpiresAt: store.now() + 864e5, startedAt: store.now(), endedAt: null, expiresAt: store.now() + 864e5 }, createdAt: at }),
    });
  }

  // ---- versions and groups of made-up learners

  private target(learnerId: string, taskId: string): string | null {
    const all = this.families.get(taskId);
    if (!all || !isMade(learnerId)) return null;
    const chosen = this.choices.get(learnerId)?.version;
    // Where learners choose their own, they choose on the device too.
    if (chosen === undefined && (this.store.peek(`${this.c}/items/${this.itemId}/tasks/${all[0]}`)?.dist as { mode?: string } | null)?.mode === 'choose') return null;
    return all[(chosen ?? numberOf(learnerId)) % all.length];
  }
  private taskAt = (path: string) => { const p = path.split('/'); return p.length === 6 && p[4] === 'tasks' && path.startsWith(`${this.c}/items/${this.itemId}/`) ? p[5] : null; };
  private made = () => [...this.here].filter(isMade);
  private shaped = (path: string, row: Row): Row => {
    // No call runs here, so the class has no video room. Made-up learners count as learners of it.
    if (path === this.c) return { ...row, video: null, ...(this.made().length ? { learnerCount: this.size + this.made().length } : {}) };
    const task = this.taskAt(path), made = this.made();
    if (!made.length) return row;
    if (task && row.restricted) {
      const given = made.map((id) => [id, this.target(id, task)] as const).filter(([, t]) => t);
      if (!given.length) return row;
      const others = ((row.allowed as string[]) ?? []).filter((id) => !given.some(([l]) => l === id));
      return { ...row, allowed: [...others, ...given.filter(([, t]) => t === task).map(([l]) => l)] };
    }
    if (path.startsWith(`${this.c}/groupSets/`) && Array.isArray(row.groups) && row.groups.length && !(row.groups as { members: string[] }[]).some((g) => g.members?.some((m) => made.includes(m)))) {
      const groups = row.groups as { members: string[] }[];
      return { ...row, groups: groups.map((g, i) => ({ ...g, members: [...(g.members ?? []), ...made.filter((id) => (this.choices.get(id)?.group ?? 0) % groups.length === i)] })) };
    }
    return row;
  };
  private seen = (who: Who, path: string, row: Row): Row => {
    const task = who.teacher ? null : this.taskAt(path), to = task && this.target(who.learnerId, task);
    return to && to !== task ? { ...row, content: null, restricted: true, allowed: [] } : row;
  };
  choice(id: string): Required<Choice> { const c = this.choices.get(id); return { version: c?.version ?? (this.versions.length ? numberOf(id) % this.versions.length : 0), group: c?.group ?? 0 }; }
  choose(id: string, choice: Choice) {
    this.choices.set(id, { ...this.choices.get(id), ...choice });
    const { store, c } = this;
    if (choice.group !== undefined) for (const [p, r] of store.list(`${c}/groupSets`)) {
      const groups = (r.groups as { members: string[] }[]).map((g, i, all) => ({ ...g, members: [...(g.members ?? []).filter((m) => m !== id), ...(choice.group! % all.length === i ? [id] : [])] }));
      void store.commit([{ k: 'update', p, f: [[['groups'], groups]] }]);
    }
    store.again(store.list(`${c}/items/${this.itemId}/tasks`).map(([p]) => p));
  }

  // ---- whose device

  private here = new Set<string>();
  teacher = (): Who => ({ uid: this.me.uid, email: this.me.email, name: this.me.name, teacher: true, learnerId: '' });
  /** A learner with a device is in the class: a made-up one joins it, and a real one who has never signed in can. */
  private async learner(person: Person): Promise<Who> {
    const { store, c, classId } = this, at = `${c}/learners/${person.id}`, was = await store.load(at);
    const uid = String(was?.authUid || `preview-${person.id}`), row = { learnerId: person.id, displayName: person.name };
    const [member, user, cls] = await Promise.all([store.load(`${c}/members/${uid}`), store.load(`users/${uid}`), store.load(c)]);
    const rows: Record<string, Row> = {};
    if (!was?.authUid) rows[at] = { ...(was ?? { displayName: person.name, createdAt: { __ts: store.now() } }), authUid: uid };
    if (!member) rows[`${c}/members/${uid}`] = row;
    if (!user) rows[`users/${uid}`] = { role: 'learner', classId, ...row };
    if (person.made && cls?.classCode) {
      const code = `classCodes/${cls.classCode}`, kept = store.peek(code), roster = (kept?.roster as Person[]) ?? [];
      if (!roster.some((x) => x.id === person.id)) rows[code] = { ...(kept ?? { classId }), roster: [...roster, { id: person.id, name: person.name }] };
    }
    if (!this.here.has(person.id)) {
      this.here.add(person.id);
      store.seed(rows);
      if (person.made) store.again([c, ...[...store.list(`${c}/items/${this.itemId}/tasks`), ...(this.sets ? store.list(`${c}/groupSets`) : [])].map(([p]) => p)]);
    }
    return { uid, email: learnerEmail(person.id), name: person.name, teacher: false, learnerId: person.id };
  }
  /** Everybody with a device is in the lesson before the first one opens, so an activity puts them together from its start. */
  async join(ids: string[]) {
    const { store, c, itemId } = this;
    for (const person of ids.map((id) => (id === YOU ? null : this.personOf(id)))) if (person) {
      const who = await this.learner(person);
      store.seed({ [`${c}/presence/${who.uid}`]: { itemId, name: person.name, learnerId: person.id, at: { __ts: store.now() } } });
    }
  }
  personOf(id: string): Person | null { return isMade(id) ? madeUp(numberOf(id)) : this.people.find((p) => p.id === id) ?? null; }
  async connect(id: string, taskId: string, touch: boolean, at: string | null, say: Line['say']) {
    const person = id === YOU ? null : this.personOf(id), who = person ? await this.learner(person) : this.teacher();
    // The task the teacher is on; the learner's own version of it.
    const task = (person && this.target(person.id, taskId)) || taskId, on = task ? `?task=${encodeURIComponent(task)}` : '';
    return lineTo(this.store, who, at ?? (who.teacher ? `/class/${this.classId}/lesson/${this.itemId}${on}` : `/learn/${this.itemId}${on}`), touch, say);
  }
}
