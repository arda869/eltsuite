import { readMany, readOne } from './real';
import { same, search, steps, treeAt, treePut, written, type Cond, type Op, type Row, type Tree } from './plain';
import { mayList, mayRead, type Look } from './mayRead';

// What the devices of one desk have for a database. It reads each real record once, when a device first asks for it, and
// keeps every change here, in the teacher's own page: nothing is ever sent. It goes when the desk is closed.

export type Who = { uid: string; email: string; name: string; teacher: boolean; learnerId: string };
const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/'));
const refused = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });

// The lesson starts as if nobody were in it, so the devices are never mixed up with a lesson being taught now. The
// teacher's messages, calls and notifications have no place here.
const EMPTY = /^(classes\/[^/]+\/(presence|live|groupRooms|ready|video|sessionPrivate)(\/|$)|(chats|chatPins|callRings|callLogs|callRooms|callLinks|sessions|sessionInvites|outbox|pushTokens|studios|usage|quiet|laterMessages|appErrors|schwaQuestions|quizRuns|quizCodes|lessonRecordings|aiBudgets|orgInvites|proxyLog)(\/|$))/;

export class Store {
  private rows = new Map<string, Row | null>();
  private times = new Map<string, number>();
  private asked = new Map<string, Promise<void>>();
  private wholes = new Set<string>();
  private turn: Promise<unknown> = Promise.resolve();
  private watching = new Set<{ place: string; whole: boolean; look: () => void }>();
  private due = new Set<string>();
  private tree: Tree = {};
  private treeWatching = new Set<{ path: string[]; look: () => void }>();
  private treeDue: string[][] = [];
  /** Every record as it is kept, and as one learner sees it: what the teacher chose for a device (desk.ts). */
  shaped: ((path: string, row: Row) => Row) | null = null;
  seen: ((who: Who, path: string, row: Row) => Row) | null = null;

  /** `origin`: where a record comes from. Its own place, others to look in one after another, or nowhere (null). */
  constructor(private origin: (path: string) => string | string[] | null = (p) => p, private skew: () => number = () => 0) {}
  now = () => Date.now() + this.skew();

  // ---- what is there

  peek(path: string): Row | null { return this.rows.get(path) ?? null; }
  private once(key: string, read: () => Promise<void>) {
    let p = this.asked.get(key);
    if (!p) this.asked.set(key, (p = read()));
    return p;
  }
  private shape(path: string, row: Row | null) { return row && this.shaped ? this.shaped(path, row) : row; }
  private keep(path: string, row: Row | null) { if (!this.rows.has(path)) this.rows.set(path, this.shape(path, row)); }
  async load(path: string): Promise<Row | null> {
    if (!this.rows.has(path)) {
      const from = EMPTY.test(path) || this.wholes.has(parentOf(path)) ? null : this.origin(path);
      if (!from) this.keep(path, null);
      else await this.once(path, async () => {
        let row: Row | null = null;
        for (const p of [from].flat()) if ((row = await readOne(p))) break;
        this.keep(path, row);
      });
    }
    return this.peek(path);
  }
  async loadList(place: string, conds: Cond[] = []): Promise<void> {
    if (this.wholes.has(place) || EMPTY.test(place + '/')) return;
    const from = this.origin(place), narrow = conds.some((c) => !('o' in c));
    if (!from || Array.isArray(from)) return;
    await this.once(place + '?' + (narrow ? JSON.stringify(conds) : ''), async () => {
      for (const [id, row] of await readMany(from, narrow ? conds : [])) this.keep(`${place}/${id}`, row);
      if (!narrow) this.wholes.add(place);
    });
  }
  /** Records that are only here. `whole`: places with nothing real in them. */
  seed(rows: Record<string, Row>, whole: string[] = []) {
    for (const [p, r] of Object.entries(rows)) this.place(p, r);
    whole.forEach((p) => this.wholes.add(p));
  }
  list(place: string, conds: Cond[] = []): [string, Row][] {
    const deep = place.split('/').length + 1, out: [string, Row][] = [];
    for (const [p, r] of this.rows) if (r && p.startsWith(place + '/') && p.split('/').length === deep) out.push([p, r]);
    return search(out, conds);
  }
  paths() { return [...this.rows].filter(([, r]) => r).map(([p]) => p); }

  // ---- as somebody sees it

  private look = (who: Who): Look => ({ who, row: (p) => this.peek(p), load: (p) => this.load(p), now: this.now() });
  async readAs(who: Who, path: string): Promise<Row | null> {
    const row = await this.load(path);
    if (!(await mayRead(this.look(who), path, row))) throw refused();
    const now = this.peek(path);
    return now && this.seen ? this.seen(who, path, now) : now;
  }
  async listAs(who: Who, place: string, conds: Cond[]): Promise<[string, Row][]> {
    await this.loadList(place, conds);
    const look = this.look(who);
    if (!(await mayList(look, place))) throw refused();
    const out: [string, Row][] = [];
    for (const [p, r] of this.list(place, conds.filter((c) => !('l' in c)))) if (await mayRead(look, p, r)) out.push([p, this.seen ? this.seen(who, p, r) : r]);
    const most = conds.find((c): c is { l: number } => 'l' in c);
    return most ? out.slice(0, most.l) : out;
  }
  /** Tells now, and again each time what they would see is not the same. */
  watch(who: Who, path: string, conds: Cond[] | null, tell: (json: string) => void, fail: (code: string) => void) {
    let last: string | null = null, on = true, busy = false, again = false;
    const look = async () => {
      if (busy) { again = true; return; }
      busy = true;
      do {
        again = false;
        try {
          const json = JSON.stringify(conds ? await this.listAs(who, path, conds) : await this.readAs(who, path));
          if (on && json !== last) { last = json; tell(json); }
        } catch (e) { if (on) { stop(); fail((e as { code?: string }).code ?? 'unavailable'); } }
      } while (on && again);
      busy = false;
    };
    const mine = { place: path, whole: !!conds, look: () => void look() };
    const stop = () => { on = false; this.watching.delete(mine); };
    this.watching.add(mine);
    void look();
    return stop;
  }
  // What a learner may see of one record can hang on another: a task on its lesson, its answers on what the teacher shows.
  private changed(path: string) {
    if (!this.due.size) queueMicrotask(() => {
      const due = this.due;
      this.due = new Set();
      const place = new Set([...due].map(parentOf));
      const opens = [...due].some((p) => /^classes\/[^/]+(\/(topics|items|live|answers|examRuns)\/[^/]+|\/items\/[^/]+\/tasks\/[^/]+)?$/.test(p));
      for (const w of [...this.watching]) if ((w.whole ? place.has(w.place) : due.has(w.place)) || (opens && /\/(items|private|views|tasks)(\/|$)/.test(w.place))) w.look();
    });
    this.due.add(path);
  }

  // ---- writing, here and nowhere else

  /** False when something read for it has changed since, so it is worked out again. */
  commit(ops: Op[], read: [string, number][] = []): Promise<boolean> {
    const run = async () => {
      await Promise.all(ops.map((o) => this.load(o.p)));
      if (read.some(([p, n]) => this.time(p) !== n)) return false;
      const now = this.now(), next = new Map<string, Row | null>();
      for (const o of ops) next.set(o.p, written(next.has(o.p) ? next.get(o.p)! : this.peek(o.p), o, now));
      for (const [p, r] of next) this.place(p, r);
      return true;
    };
    const mine = this.turn.then(run, run);
    this.turn = mine.catch(() => {});
    return mine;
  }
  private place(p: string, r: Row | null) {
    const row = this.shape(p, r);
    if (this.rows.has(p) && same(row, this.peek(p))) return;
    this.rows.set(p, row);
    this.times.set(p, this.time(p) + 1);
    this.changed(p);
  }
  time(path: string) { return this.times.get(path) ?? 0; }
  /** What shapes these records has changed: another version for a device. */
  again(paths: string[]) { for (const p of paths) { const r = this.peek(p); if (r) this.place(p, r); } }

  // ---- the Realtime Database: always empty to begin with

  treeRead(path: string): unknown {
    if (path === '.info/connected') return true;
    if (path === '.info/serverTimeOffset') return this.skew();
    return treeAt(this.tree, steps(path));
  }
  treeWrite(puts: [string, unknown][]) {
    const now = this.now();
    for (const [p, v] of puts) {
      const at = steps(p);
      if (!at.length) continue;
      this.tree = treePut(this.tree, at, v, now);
      this.treeChanged(at);
    }
  }
  private treeChanged(at: string[]) {
    if (!this.treeDue.length) queueMicrotask(() => {
      const due = this.treeDue;
      this.treeDue = [];
      for (const w of [...this.treeWatching]) if (due.some((d) => d.every((k, i) => i >= w.path.length || w.path[i] === k))) w.look();
    });
    this.treeDue.push(at);
  }
  treeWatch(path: string, tell: (json: string) => void) {
    let last: string | null = null;
    const look = () => { const json = JSON.stringify(this.treeRead(path)); if (json !== last) { last = json; tell(json); } };
    const mine = { path: steps(path), look };
    this.treeWatching.add(mine);
    queueMicrotask(() => { if (this.treeWatching.has(mine)) look(); });
    return () => void this.treeWatching.delete(mine);
  }
}
