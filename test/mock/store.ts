// Shared localStorage-backed store with cross-tab change events, for the mock Firebase.
type Listener = () => void;
// Each with the store it is about: news of one database is none to a listener on the other. Without one, it hears of both.
const listeners = new Map<Listener, string | undefined>();
const tell = (key: string | null) => { for (const [l, k] of [...listeners]) if (!key || !k || k === key) l(); };
function stored<T>(key: string, empty: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : empty;
  } catch {
    return empty;
  }
}
/** What the store holds, with every write of this tab in it, also in the moment another tab's older copy has
 *  landed and this tab hasn't been told yet (see WROTE). */
export function load<T>(key: string, empty: T): T {
  const s = stored(key, empty), lost = lostFrom(key, s as Store);
  return lost.length ? made(s as Store, lost) as T : s;
}
/** The same, to look at and never to change: a store that is as it was isn't read again for every listener. */
const looked = new Map<string, { raw: string; s: unknown }>();
export function peek<T>(key: string, empty: T): T {
  const raw = localStorage.getItem(key), was = looked.get(key);
  if (raw && was?.raw === raw) return was.s as T;
  const s = stored(key, empty);
  if (!raw || lostFrom(key, s as Store).length) return load(key, empty);
  looked.set(key, { raw, s });
  return s;
}
/** The server's time. A test gives a page a wrong clock of its own (Date) and says here how far off it is, in ms. */
export const serverSkew = () => { try { return Number(sessionStorage.getItem('mockServerSkew')) || 0; } catch { return 0; } };
export const serverTime = () => Date.now() + serverSkew();
export function persist(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  queueMicrotask(() => tell(key));
}
// The whole store is one value, so two tabs that write in the same moment would lose one of the two writes, which the
// real database never does. Every write leaves its tab's count in the store (WROTE). When another tab's copy arrives
// without this tab's last count, that copy was made before the write: the write is made again on top of it.
const WROTE = '~wrote';
const TAB = Math.random().toString(36).slice(2);
type Store = Record<string, unknown>;
const recent = new Map<string, { n: number; at: number; change: (s: Store) => void }[]>();
let count = 0;
export function mutate(key: string, change: (s: Store) => void) {
  const s = load<Store>(key, {});
  change(s);
  s[WROTE] = { ...(s[WROTE] as Record<string, number> | undefined), [TAB]: ++count };
  recent.set(key, [...(recent.get(key) ?? []).filter((w) => Date.now() - w.at < 60000), { n: count, at: Date.now(), change }]);
  persist(key, s);
}
function lostFrom(key: string, s: Store) {
  const mine = recent.get(key), seen = mine?.length ? s?.[WROTE] as Record<string, number> | undefined : undefined;
  return !mine || !seen ? [] : mine.filter((w) => w.n > (seen[TAB] ?? 0)); // no counts: emptied, or filled by the test itself
}
function made(s: Store, lost: { change: (s: Store) => void }[]) {
  for (const w of lost) try { w.change(s); } catch { /* what it changed has gone since */ }
  return s;
}
function again(key: string) {
  const s = stored<Store>(key, {}), lost = lostFrom(key, s);
  if (!lost.length) return;
  console.debug(`stand-in: ${lost.length} written again after another tab (${key})`);
  made(s, lost);
  s[WROTE] = { ...(s[WROTE] as Record<string, number>), [TAB]: count };
  persist(key, s);
}
export function subscribe(l: Listener, key?: string, what?: string) {
  // What is listened to now, for tests that nothing goes on once its page is left.
  const now = ((globalThis as { __listening?: Map<Listener, string> }).__listening ??= new Map());
  listeners.set(l, key);
  if (what) now.set(l, what);
  return () => (now.delete(l), listeners.delete(l));
}
window.addEventListener('storage', (e) => { if (e.key) again(e.key); tell(e.key); });
