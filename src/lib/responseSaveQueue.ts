import type { Responses } from './questions';

export type ResponseBase = { learnerUid: string; learnerId: string; itemId: string; taskId: string };
export type ResponseSaveState = 'saved' | 'unsaved' | 'saving' | 'waiting' | 'error';
type Entry = {
  base: ResponseBase;
  responses: Responses;
  revision: number;
  savedRevision: number;
  state: ResponseSaveState;
  timer?: number;
  running?: Promise<boolean>;
  /** The last save was turned down, not held up: an exam's time is over, for one. */
  refused?: boolean;
  /** Each answer changed here and not saved yet, with when it was changed. */
  edits: Record<string, number>;
  /** What the database had for this task when this device last heard from it. */
  known?: Responses;
  /** It waited: another device may have saved something newer since. */
  held?: boolean;
};
/** What a save has to know to leave newer answers from another device alone. */
export type SaveChange = { edits: Record<string, number>; known?: Responses; held: boolean };

// The database gives an answer's parts back in an order of its own.
const plain = (v: unknown): string => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const sameAnswer = (a: unknown, b: unknown) => a === b || plain(a) === plain(b);
/** The answers changed here against what the database has now. One that nobody else touched is saved. One changed on
 *  two devices goes to the one that changed it last; `left` are those another device changed after this one. */
export function newerOnly(mine: Responses, change: SaveChange, theirs: Responses, theirsAt: number): { save: Responses; left: string[] } {
  const save: Responses = {}, left: string[] = [];
  for (const id of Object.keys(mine)) {
    const touched = !sameAnswer(theirs[id], change.known?.[id]) && !sameAnswer(theirs[id], mine[id]);
    if (touched && theirsAt > (change.edits[id] ?? 0)) left.push(id);
    else save[id] = mine[id];
  }
  return { save, left };
}

/** A learner's answers kept on this device that haven't gone yet (ResponseSaveQueue): “ll.answerDraft:class:lesson:person:task”. */
export function answersKept(uid: string, storage: Pick<Storage, 'key' | 'length'> = localStorage) {
  let n = 0;
  try { for (let i = 0; i < storage.length; i++) { const at = (storage.key(i) ?? '').split(':'); if (at[0] === 'll.answerDraft' && at[3] === uid) n++; } } catch { /* storage blocked: nothing was kept */ }
  return n;
}
/** One serial save lane per activity. A later activity cannot cancel or overtake this one. */
export class ResponseSaveQueue {
  private entries = new Map<string, Entry>();
  private disposed = false;
  constructor(
    private readonly scope: string,
    /** Given the answers changed here only. Answers it gives back are newer ones from another device, kept in place of these. */
    private readonly save: (base: ResponseBase, responses: Responses, change: SaveChange) => Promise<void | Responses>,
    private readonly changed: () => void,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & Partial<Pick<Storage, 'key' | 'length'>> = localStorage,
    private readonly now: () => number = Date.now,
    /** Told about answers of this device that gave way to newer ones: the words as they were here. */
    private readonly gaveWay: (taskId: string, mine: Responses) => void = () => {},
  ) {}

  private key(taskId: string) { return `ll.answerDraft:${this.scope}:${taskId}`; }
  private notify(entry: Entry, state: ResponseSaveState) {
    entry.state = state;
    if (!this.disposed) this.changed();
  }
  status(taskId: string): ResponseSaveState { return this.entries.get(taskId)?.state ?? 'saved'; }
  latest(taskId: string): Responses | null { return this.entries.get(taskId)?.responses ?? null; }
  hasUnsaved(taskId: string): boolean {
    const e = this.entries.get(taskId);
    return !!e && (e.revision > e.savedRevision || e.state === 'error');
  }
  draft(taskId: string, base: ResponseBase): Responses | null {
    const existing = this.entries.get(taskId);
    if (existing && this.hasUnsaved(taskId)) return existing.responses;
    try {
      const saved = this.storage.getItem(this.key(taskId));
      if (!saved) return null;
      const parsed = JSON.parse(saved) as { responses?: Responses; updatedAt?: number; edits?: Record<string, number>; known?: Responses };
      if (!parsed.responses || typeof parsed.responses !== 'object') return null;
      // A draft kept before each answer had its own time: all of it was changed when the draft was.
      const edits = parsed.edits ?? Object.fromEntries(Object.keys(parsed.responses).map(id => [id, parsed.updatedAt ?? 0]));
      this.entries.set(taskId, { base, responses: parsed.responses, revision: 1, savedRevision: 0, state: 'unsaved', edits, known: parsed.known, held: true });
      this.changed();
      this.schedule(taskId);
      return parsed.responses;
    } catch { return null; }
  }
  /** The tasks with answers kept on this device that the database doesn't have: written without a connection, or as the
   *  lesson was closed. */
  waiting(): string[] {
    const found = new Set([...this.entries.keys()].filter(id => this.hasUnsaved(id))), start = this.key('');
    try {
      for (let i = 0; i < (this.storage.length ?? 0); i++) { const k = this.storage.key?.(i); if (k?.startsWith(start) && k.length > start.length) found.add(k.slice(start.length)); }
    } catch { /* What can't be read isn't sent. */ }
    return [...found];
  }
  /** `changed`: the answers this change is about. Without it, those that differ from what was here. */
  update(base: ResponseBase, responses: Responses, changed?: string[]) {
    const old = this.entries.get(base.taskId);
    const entry: Entry = old ?? { base, responses: {}, revision: 0, savedRevision: 0, state: 'saved', edits: {}, known: this.heard.get(base.taskId) };
    const before = old ? entry.responses : entry.known ?? {}, at = this.now();
    for (const id of changed ?? Object.keys(responses).filter(id => !sameAnswer(responses[id], before[id]))) entry.edits[id] = at;
    entry.base = base;
    entry.responses = responses;
    entry.revision += 1;
    if (!navigator.onLine) entry.held = true;
    this.entries.set(base.taskId, entry);
    this.keep(entry);
    this.notify(entry, navigator.onLine ? 'unsaved' : 'waiting');
    this.schedule(base.taskId);
  }
  private keep(entry: Entry) {
    const { responses, edits, known } = entry;
    try { this.storage.setItem(this.key(entry.base.taskId), JSON.stringify({ responses, updatedAt: this.now(), edits, known })); } catch { /* Firestore still receives the save. */ }
  }
  private heard = new Map<string, Responses>();
  /** What the database has now, from any device. Answers being changed here stay; the others follow it. Gives what to show. */
  seen(taskId: string, saved: Responses): Responses {
    this.heard.set(taskId, saved);
    const entry = this.entries.get(taskId);
    if (!entry) return saved;
    // A save on its way, or one that waited, still has to be compared with what was known before it.
    if (!entry.held && !entry.running) entry.known = { ...saved, ...Object.fromEntries(Object.keys(entry.edits).map(id => [id, entry.known?.[id]])) } as Responses;
    entry.responses = { ...saved, ...Object.fromEntries(Object.keys(entry.edits).filter(id => Object.hasOwn(entry.responses, id)).map(id => [id, entry.responses[id]])) };
    return entry.responses;
  }
  private schedule(taskId: string) {
    const entry = this.entries.get(taskId);
    if (!entry || this.disposed) return;
    window.clearTimeout(entry.timer);
    entry.timer = window.setTimeout(() => { void this.flush(taskId); }, 600);
  }
  async flush(taskId: string): Promise<boolean> {
    const entry = this.entries.get(taskId);
    if (!entry) return true;
    window.clearTimeout(entry.timer);
    if (entry.running) return entry.running.then(ok => !ok ? false : this.hasUnsaved(taskId) ? this.flush(taskId) : true);
    if (entry.revision <= entry.savedRevision) return true;
    if (!navigator.onLine) { entry.held = true; this.notify(entry, 'waiting'); return false; }
    entry.running = (async () => {
      while (entry.savedRevision < entry.revision) {
        const revision = entry.revision;
        // Only what was changed here goes, so an answer given on another device isn't put back.
        const edits = { ...entry.edits }, responses = Object.fromEntries(Object.keys(edits).map(id => [id, entry.responses[id]])) as Responses;
        this.notify(entry, 'saving');
        try {
          const newer = Object.keys(edits).length ? await this.save(entry.base, responses, { edits, known: entry.known, held: !!entry.held }) : undefined;
          // The time alone can't tell: two changes can come within a thousandth of a second.
          for (const id of Object.keys(edits)) if (entry.edits[id] === edits[id] && sameAnswer(entry.responses[id], responses[id])) delete entry.edits[id];
          const now: Responses = { ...responses, ...(newer || {}) };
          entry.known = { ...entry.known, ...now };
          for (const id of Object.keys(newer ?? {})) if (!(id in entry.edits)) entry.responses = { ...entry.responses, [id]: now[id] };
          entry.held = false;
          entry.savedRevision = revision;
          entry.refused = false;
          if (newer && Object.keys(newer).length) this.gaveWay(taskId, Object.fromEntries(Object.keys(newer).map(id => [id, responses[id]])) as Responses);
          if (revision === entry.revision) {
            try { this.storage.removeItem(this.key(taskId)); } catch { /* No local fallback available. */ }
            this.notify(entry, 'saved');
          }
        } catch (error) {
          entry.refused = (error as { code?: string } | null)?.code === 'permission-denied';
          entry.held = true;
          this.notify(entry, navigator.onLine ? 'error' : 'waiting');
          // Held up, not turned down: it goes again by itself.
          if (!entry.refused && !this.disposed) { window.clearTimeout(entry.timer); entry.timer = window.setTimeout(() => { void this.flush(taskId); }, 5000); }
          return false;
        }
      }
      return true;
    })().finally(() => { entry.running = undefined; });
    return entry.running;
  }
  async flushAll(): Promise<boolean> {
    const results = await Promise.all([...this.entries.keys()].map(id => this.flush(id)));
    return results.every(Boolean);
  }
  /** Whether a save was turned down, so that trying again can't help. */
  refused(): boolean { return [...this.entries.values()].some(e => !!e.refused && e.revision > e.savedRevision); }
  /** Lets go of everything that isn't saved: the exam is handed in without it. Gives what it was, by task. */
  letGo(): Record<string, Responses> {
    const gone: Record<string, Responses> = {};
    for (const [id, entry] of this.entries) {
      window.clearTimeout(entry.timer);
      if (entry.revision <= entry.savedRevision) continue;
      gone[id] = Object.fromEntries(Object.keys(entry.edits).map(q => [q, entry.responses[q]])) as Responses;
      entry.edits = {};
      entry.held = false;
      entry.savedRevision = entry.revision;
      entry.refused = false;
      entry.state = 'saved';
      try { this.storage.removeItem(this.key(id)); } catch { /* Nothing kept on this device. */ }
    }
    if (!this.disposed) this.changed();
    return gone;
  }
  retry(taskId: string) { return this.flush(taskId); }
  reconnect() { for (const [id, entry] of this.entries) if (entry.revision > entry.savedRevision && !entry.running) void this.flush(id); }
  activate() {
    this.disposed = false;
    for (const [id, entry] of this.entries) if (entry.revision > entry.savedRevision) this.schedule(id);
  }
  dispose() {
    this.disposed = true;
    for (const entry of this.entries.values()) window.clearTimeout(entry.timer);
  }
}
