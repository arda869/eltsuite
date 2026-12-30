import type { Store, Who } from './store';
import type { Cond, Op } from './plain';
import { callServer } from './server/calls';

// What a device can ask of the desk. The two are pages of their own, so everything between them is JSON: each makes its
// own objects from it. A device has nothing else to reach a database with.

export type Line = {
  who: Who;
  /** The page it opens. */
  path: string;
  /** A phone or a tablet: fingers, and no mouse. */
  touch: boolean;
  get(path: string): Promise<string>;
  list(path: string, conds: string): Promise<string>;
  watch(path: string, conds: string | null, tell: (json: string) => void, fail: (code: string) => void): () => void;
  commit(ops: string, read: string): Promise<boolean>;
  time(path: string): number;
  treeGet(path: string): string;
  treeWatch(path: string, tell: (json: string) => void): () => void;
  treePut(puts: string): void;
  /** What happens to the place when this device goes. */
  treeLast(path: string, puts: string | null): void;
  /** One change of a place, worked out by the device from what is there. undefined leaves it. */
  treeTurn(path: string, turn: (json: string) => string | undefined): string | undefined;
  call(name: string, data: string): Promise<string>;
  now(): number;
  say(what: 'ready' | 'at' | 'cannot', about?: string): void;
};

export function lineTo(store: Store, who: Who, path: string, touch: boolean, say: Line['say']): { line: Line; close: () => void } {
  let open = true;
  const stops = new Set<() => void>(), last = new Map<string, [string, unknown][]>();
  const kept = (stop: () => void) => { stops.add(stop); return () => { stops.delete(stop); stop(); }; };
  const still = () => { if (!open) throw Object.assign(new Error('This device is closed.'), { code: 'cancelled' }); };
  const line: Line = {
    who, path, touch, say,
    now: store.now,
    get: async (p) => { still(); return JSON.stringify(await store.readAs(who, p)); },
    list: async (p, conds) => { still(); return JSON.stringify(await store.listAs(who, p, JSON.parse(conds) as Cond[])); },
    watch: (p, conds, tell, fail) => (open ? kept(store.watch(who, p, conds === null ? null : (JSON.parse(conds) as Cond[]), tell, fail)) : () => {}),
    commit: async (ops, read) => { still(); return store.commit(JSON.parse(ops) as Op[], JSON.parse(read) as [string, number][]); },
    time: (p) => store.time(p),
    treeGet: (p) => JSON.stringify(store.treeRead(p)),
    treeWatch: (p, tell) => (open ? kept(store.treeWatch(p, tell)) : () => {}),
    treePut: (puts) => { if (open) store.treeWrite(JSON.parse(puts) as [string, unknown][]); },
    treeLast: (p, puts) => { if (puts === null) last.delete(p); else last.set(p, [...(last.get(p) ?? []), ...(JSON.parse(puts) as [string, unknown][])]); },
    treeTurn: (p, turn) => {
      const next = open ? turn(JSON.stringify(store.treeRead(p))) : undefined;
      if (next !== undefined) store.treeWrite([[p, JSON.parse(next)]]);
      return next;
    },
    call: async (name, data) => { still(); return JSON.stringify((await callServer(store, who, name, JSON.parse(data) as Record<string, unknown>)) ?? null); },
  };
  return { line, close: () => { open = false; stops.forEach((s) => s()); stops.clear(); for (const puts of last.values()) store.treeWrite(puts); } };
}
