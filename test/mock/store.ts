// Shared localStorage-backed store with cross-tab change events, for the mock Firebase.
type Listener = () => void;
const listeners = new Set<Listener>();
export function load<T>(key: string, empty: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : empty;
  } catch {
    return empty;
  }
}
export function persist(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  queueMicrotask(() => listeners.forEach((l) => l()));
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
  recent.set(key, [...(recent.get(key) ?? []).filter((w) => Date.now() - w.at < 5000), { n: count, at: Date.now(), change }]);
  persist(key, s);
}
function again(key: string) {
  const mine = recent.get(key);
  if (!mine?.length) return;
  const s = load<Store>(key, {}), seen = s[WROTE] as Record<string, number> | undefined;
  if (!seen) return; // emptied, or filled by the test itself
  const lost = mine.filter((w) => w.n > (seen[TAB] ?? 0));
  if (!lost.length) return;
  console.debug(`stand-in: ${lost.length} written again after another tab (${key})`);
  for (const w of lost) try { w.change(s); } catch { /* what it changed has gone since */ }
  s[WROTE] = { ...seen, [TAB]: count };
  persist(key, s);
}
export function subscribe(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}
window.addEventListener('storage', (e) => { if (e.key) again(e.key); listeners.forEach((l) => l()); });
