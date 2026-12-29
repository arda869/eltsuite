import { kvDrop, kvGet, kvSet } from '../search/kv';
import { inPieces } from '../typing/after';
import { clearedOwn } from './own';
import { Predictor, type Ctx, type Kept, type Kind } from './engine';

// One person's predictor, kept in this browser only (IndexedDB, under their uid) and shared by every field on the page.
// Other tabs hear what is learnt here, so the last to save has all of it. Loaded when a teacher first writes.
type Said = { do: 'learn'; text: string; ctx: Ctx; had: string[]; weight: number } | { do: 'unlearn'; text: string; kind: Kind } | { do: 'read'; texts: Read[] } | { do: 'clear' };
type Read = { text: string; ctx: Ctx; all: boolean };
export type Brain = { p: Predictor; learn: (text: string, ctx: Ctx, had?: ReadonlySet<string>) => void; unlearn: (text: string, kind: Kind) => void; read: (texts: Read[]) => void; /** People whose names are never learnt, offered or sent. */ names: (list: string[]) => void; touched: () => void };

const keyOf = (uid: string) => 'typing:' + uid;
const all = new Map<string, Promise<Brain>>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('elt-typing');

async function make(uid: string): Promise<Brain> {
  // Somebody may be writing already: a piece at a time, between the keys.
  let p!: Predictor;
  const growing = Predictor.grow(await kvGet<Kept>(keyOf(uid)));
  await inPieces({ next: () => { const s = growing.next(); if (s.value) p = s.value; return s as IteratorResult<unknown>; } }, 0, 4);
  let timer = 0;
  const people = new Set<string>();
  const save = () => { if (!timer) return; window.clearTimeout(timer); timer = 0; void kvSet(keyOf(uid), p.save()); };
  // Soon after the first change, however many follow it.
  const touched = () => { timer ||= window.setTimeout(save, 1500); };
  const tell = (m: Said) => channel?.postMessage({ uid, m });
  const act = (m: Said) => {
    if (m.do === 'learn') p.learn(m.text, m.ctx, new Set(m.had), m.weight);
    else if (m.do === 'unlearn') p.unlearn(m.text, m.kind);
    else if (m.do === 'read') for (const t of m.texts) p.read(t.text, t.ctx, t.all);
    else { window.clearTimeout(timer); timer = 0; p = new Predictor(); p.setNames([...people]); }
  };
  channel?.addEventListener('message', (e: MessageEvent<{ uid: string; m: Said }>) => { if (e.data.uid === uid) act(e.data.m); });
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  const here = (m: Said) => { act(m); if (m.do !== 'clear') touched(); tell(m); };
  return {
    get p() { return p; },
    learn: (text, ctx, had = new Set()) => here({ do: 'learn', text, ctx, had: [...had], weight: 1 }),
    unlearn: (text, kind) => here({ do: 'unlearn', text, kind }),
    read: (texts) => { if (texts.length) here({ do: 'read', texts }); },
    names: (list) => { for (const n of list) people.add(n); p.setNames(list); },
    touched,
  };
}
export function brainOf(uid: string): Promise<Brain> {
  let b = all.get(uid);
  if (!b) all.set(uid, b = make(uid));
  return b;
}
/** Everything learnt from this person goes, here and in their other tabs. */
export async function forget(uid: string) {
  const b = await all.get(uid);
  await kvDrop([keyOf(uid)]);
  await clearedOwn(uid);
  channel?.postMessage({ uid, m: { do: 'clear' } });
  if (b) all.delete(uid);
  window.dispatchEvent(new Event('elt-typing-cleared'));
}
