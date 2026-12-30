import { auth } from '../lib/firebase';

// Where a person was in a longer recording, on this device only, apart for each person. The latest fifty.

export const LONG = 60; // seconds: a shorter one simply begins again
const MANY = 50;
type Places = Record<string, [t: number, at: number]>;
const shelf = () => { const uid = auth.currentUser?.uid; return uid ? `ll.places.${uid}` : ''; };
const read = (): Places => { try { return (JSON.parse(localStorage.getItem(shelf()) ?? '{}') as Places) ?? {}; } catch { return {}; } };
const write = (all: Places) => { try { localStorage.setItem(shelf(), JSON.stringify(all)); } catch { /* no room: it begins again next time */ } };

/** Nearly at its end, or hardly begun: the next time it starts from the beginning. */
export const worthKeeping = (t: number, long: number) => long >= LONG && t >= 5 && t < long - Math.max(5, long * 0.03);
export function keepPlace(key: string, t: number, long: number) {
  if (!shelf()) return;
  const all = read();
  if (worthKeeping(t, long)) all[key] = [Math.round(t * 10) / 10, Date.now()];
  else if (key in all) delete all[key];
  else return;
  const over = Object.keys(all).sort((a, b) => all[b][1] - all[a][1]).slice(MANY);
  for (const k of over) delete all[k];
  write(all);
}
export function placeOf(key: string, long: number) {
  if (!shelf()) return 0;
  const t = Number(read()[key]?.[0]);
  return worthKeeping(t, long) ? t : 0;
}
