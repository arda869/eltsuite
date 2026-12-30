import { useEffect, useState, useSyncExternalStore } from 'react';
import * as Y from 'yjs';
import { ySyncPluginKey } from 'y-prosemirror';
import { Awareness } from 'y-protocols/awareness';
import { RtdbProvider } from '../collab/provider';
import { pageKey, type Me } from './data';
import { onRow } from './rows';
import { keepVersions } from './historyCore';
import type { KeptFile } from './files';

// What is on one page: a Y.Doc of its own, so a large notebook opens one page at a time. Everything on the page
// is in one map, `items`: notes (whose words are a shared text inside), pictures, shapes and strokes of the pen.
// Places are in the page's own pixels, from its top left corner, whatever the zoom or the screen.

type Base = { id: string; x: number; y: number; by: string; t: number };
export type NoteItem = Base & { k: 'note'; w: number };
export type PicItem = Base & { k: 'pic'; w: number; h: number; src: string; alt?: string; credit?: string };
/** p: x, y and how hard the pen pressed (0 to 100), one after another, from (x, y). */
export type InkItem = Base & { k: 'ink'; p: number[]; c: string; s: number; m?: boolean };
export type ShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse';
/** From (x, y) to (x + w, y + h): a line can go up or to the left, so either can be less than 0. */
export type ShapeItem = Base & { k: 'shape'; f: ShapeKind; w: number; h: number; c: string; s: number };
/** A file to download (files.ts). */
export type FileItem = Base & KeptFile & { k: 'file'; w: number; h: number };
export type Item = NoteItem | PicItem | FileItem | InkItem | ShapeItem;
export type NewItem = { [K in Item['k']]: Omit<Extract<Item, { k: K }>, 'id' | 'by' | 't'> }[Item['k']];
export type Look = { colour?: string; lines?: '' | 'ruled' | 'squared' };

const MINE = 'notebook'; // changes this person can undo
const QUIET = 'notebook-quiet'; // an empty note as it opens, and going again when nothing was typed

/** A note with nothing in it. */
export const blankText = (f: Y.XmlFragment | undefined) => !f || !/[^\s]/.test(f.toString().replace(/<\/?paragraph[^>]*>/g, ''));

export class PageDoc {
  doc = new Y.Doc();
  provider: RtdbProvider;
  items = this.doc.getMap<Y.Map<unknown>>('items');
  look = this.doc.getMap<string>('look');
  undo: Y.UndoManager;
  private list: Item[] = [];
  private byId = new Map<string, Item>();
  private heard = new Set<() => void>();

  private stop = () => {};

  /** `old`: the page as it was kept earlier (history.ts), read from here and tied to nothing. */
  constructor(classId: string, public pid: string, readonly me: Me, writable: boolean, readonly old?: Uint8Array) {
    if (old) this.provider = { awareness: new Awareness(this.doc), whenSynced: (f: () => void) => f(), destroy: () => {} } as unknown as RtdbProvider;
    else this.provider = new RtdbProvider(pageKey(classId, pid), this.doc, me.uid, writable, me.teacher);
    if (writable && !old) this.stop = keepVersions({ classId, pid, doc: this.doc, me, ready: () => this.provider.synced, quiet: QUIET, blank: () => this.list.every((i) => i.k === 'note' && blankText(this.text(i.id))) });
    this.undo = new Y.UndoManager([this.items, this.look], { trackedOrigins: new Set([MINE, ySyncPluginKey]), captureTimeout: 600, captureTransaction: (tr) => tr.meta.get('addToHistory') !== false });
    this.items.observeDeep(this.read);
    if (old) Y.applyUpdate(this.doc, old);
  }
  private read = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
    const ids = new Set<string>();
    for (const e of events) {
      if (e.target === this.items) e.changes.keys.forEach((_, id) => ids.add(id));
      else if (e.path.length === 1) ids.add(String(e.path[0])); // deeper: words in a note, which its editor draws
    }
    if (!ids.size) return;
    for (const id of ids) {
      const m = this.items.get(id);
      if (m) this.byId.set(id, { ...Object.fromEntries([...m.entries()].filter(([k]) => k !== 'text')), id } as Item);
      else this.byId.delete(id);
    }
    this.list = [...this.byId.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    this.heard.forEach((f) => f());
  };
  subscribe = (f: () => void) => { this.heard.add(f); return () => void this.heard.delete(f); };
  all = () => this.list;
  get = (id: string) => this.byId.get(id);
  text = (id: string) => this.items.get(id)?.get('text') as Y.XmlFragment | undefined;

  /** Learners move and take away what they added; a teacher, anything. Everyone may write in any note. */
  mayChange = (i: Item) => this.me.teacher || i.by === this.me.uid;

  add(item: NewItem, o: { quiet?: boolean; fill?: (f: Y.XmlFragment) => void } = {}) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    this.doc.transact(() => {
      const m = new Y.Map<unknown>();
      for (const [k, v] of Object.entries({ ...item, by: this.me.uid, t: Date.now() })) if (v !== undefined) m.set(k, v);
      if (item.k === 'note') {
        const f = new Y.XmlFragment();
        m.set('text', f);
        this.items.set(id, m);
        if (o.fill) o.fill(f); else f.insert(0, [new Y.XmlElement('paragraph')]);
      } else this.items.set(id, m);
    }, o.quiet ? QUIET : MINE);
    return id;
  }
  patch(changes: Record<string, Record<string, unknown>>) {
    this.undo.stopCapturing();
    this.doc.transact(() => { for (const [id, p] of Object.entries(changes)) { const m = this.items.get(id); if (m) for (const [k, v] of Object.entries(p)) m.set(k, v); } }, MINE);
  }
  remove(ids: string[], quiet = false) {
    if (!quiet) this.undo.stopCapturing();
    this.doc.transact(() => ids.forEach((id) => this.items.delete(id)), quiet ? QUIET : MINE);
  }
  setLook(p: Look) {
    this.doc.transact(() => {
      for (const [k, v] of Object.entries(p)) if (v) this.look.set(k, v); else this.look.delete(k);
      // A page that gets its lines puts its notes on them, and Undo takes both back.
      if (p.lines) for (const i of this.list) if (i.k === 'note' && onRow(i.y) !== i.y) this.items.get(i.id)?.set('y', onRow(i.y));
    }, MINE);
  }
  /** The page as it was: its things and its look. Undo takes it back again. */
  goBack(state: Uint8Array) {
    const was = new Y.Doc();
    Y.applyUpdate(was, state);
    this.undo.stopCapturing();
    this.doc.transact(() => {
      for (const id of [...this.items.keys()]) this.items.delete(id);
      was.getMap<Y.Map<unknown>>('items').forEach((m, id) => this.items.set(id, m.clone()));
      for (const k of [...this.look.keys()]) this.look.delete(k);
      was.getMap<string>('look').forEach((v, k) => this.look.set(k, v));
    }, MINE);
    this.undo.stopCapturing();
    was.destroy();
  }
  destroy() {
    // A teacher's screen folds a long list of changes as it leaves, so the page opens quickly next time.
    this.items.unobserveDeep(this.read);
    this.undo.destroy();
    this.stop();
    this.provider.destroy();
    this.doc.destroy();
  }
}

export function usePageDoc(classId: string, pid: string | null, me: Me, writable: boolean) {
  const [page, setPage] = useState<PageDoc | null>(null);
  useEffect(() => {
    if (!pid) return setPage(null);
    const p = new PageDoc(classId, pid, me, writable);
    setPage(p);
    return () => { setPage(null); p.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, pid, me.uid, me.name, me.teacher, writable]);
  return page?.pid === pid ? page : null;
}
export const useItems = (page: PageDoc) => useSyncExternalStore(page.subscribe, page.all);
export function useLook(page: PageDoc): Look {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); page.look.observe(f); return () => page.look.unobserve(f); }, [page]);
  return page.look.toJSON() as Look;
}
export function useUndo(page: PageDoc | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!page) return;
    const f = () => tick((n) => n + 1), on = ['stack-item-added', 'stack-item-popped', 'stack-cleared'] as const;
    on.forEach((e) => page.undo.on(e, f));
    return () => on.forEach((e) => page.undo.off(e, f));
  }, [page]);
  return { undo: !!page?.undo.canUndo(), redo: !!page?.undo.canRedo() };
}

export type Person = { id: number; uid: string; name: string; color: string; sel?: string[]; ink?: { p: number[]; c: string; s: number; m?: boolean } | null };
/** The others on this page, one row for each screen they have it open on. */
export function usePeople(page: PageDoc | null): Person[] {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    if (!page) return setPeople([]);
    const aw = page.provider.awareness;
    let was = '', due = false, on = true;
    const read = () => {
      due = false;
      if (!on) return;
      const now = [...aw.getStates()].filter(([id, s]) => id !== page.doc.clientID && (s.user as { name?: string } | undefined)?.name && (s.user as { uid?: string }).uid !== page.me.uid).map(([id, s]): Person => {
        const u = s.user as { uid: string; name: string; color: string }, n = s.cnb as { sel?: string[]; ink?: Person['ink'] } | undefined;
        return { id, uid: u.uid, name: u.name, color: u.color, sel: n?.sel, ink: n?.ink };
      }), key = JSON.stringify(now);
      if (key !== was) { was = key; setPeople(now); } // a cursor that moves is the note's own business
    };
    // Not at once: a note being drawn says who is in it, and nothing may change then.
    const f = () => { if (!due) { due = true; queueMicrotask(read); } };
    f(); aw.on('change', f);
    return () => { on = false; aw.off('change', f); };
  }, [page]);
  return people;
}
