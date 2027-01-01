import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { db } from './firebase';
import { tell } from './ask';
import { localZone } from './tz';

// The public holidays of each country, from our own files in public/holidays (made by scripts/public-holidays.mjs), so no
// service is asked. They are only offered: a day without lessons is made when the teacher adds one (lib/holidays.ts).
// Nothing here knows about one teacher except the hook at the end, so a school's list can use the rest.

export type Country = { /** Its name. */ n: string; /** Its time zones. */ z: string[]; /** Its regions, when they differ. */ r?: Record<string, string>; /** From this year, some feasts are missing. */ gaps?: number; /** The days off are only said each year. */ late?: 1 };
export type Countries = { /** The first and the last year of the files. */ from: number; to: number; countries: Record<string, Country> };
/** One line of a country's file: a holiday, its days (l) when more than one, by the moon (m), the regions that have it (r) unless all do, and the first day of each year's. */
export type Row = { n: string; l?: number; m?: 1; r?: string[]; d: string[] };
export type PublicDay = { name: string; /** The first and the last day, YYYY-MM-DD. */ from: string; to: string; /** The date may move by a day. */ moves: boolean };

const files = new Map<string, Promise<unknown>>();
function file<T>(name: string): Promise<T> {
  const had = files.get(name);
  if (had) return had as Promise<T>;
  const f = fetch(`/holidays/${name}.json`).then((r) => { if (!r.ok) throw new Error(`holidays/${name}: ${r.status}`); return r.json() as Promise<T>; });
  files.set(name, f);
  f.catch(() => files.delete(name)); // one that didn't arrive is asked for again next time
  return f;
}
export const loadCountries = () => file<Countries>('index');
export const loadCountry = (code: string) => file<Row[]>(code);

export const plusDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
/** The day a year later: 29 February has 28 February. */
export const yearLater = (day: string) => { const next = `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`; return next.endsWith('02-29') ? `${next.slice(0, 4)}-02-28` : next; };
/** The holidays of a country, or of one of its regions, in the order of their days. */
export function daysOf(rows: Row[], region = ''): PublicDay[] {
  return rows.filter((r) => !r.r || r.r.includes(region || '-')).flatMap((r) => r.d.map((from) => ({ name: r.n, from, to: plusDays(from, (r.l ?? 1) - 1), moves: !!r.m })))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : 1));
}
/** Those with a day between two days, both counted. */
export const between = (days: PublicDay[], from: string, to: string) => days.filter((d) => d.to >= from && d.from <= to);
/** What each day is called. */
export function namesByDay(days: PublicDay[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const d of days) for (let x = d.from; x <= d.to; x = plusDays(x, 1)) out.set(x, out.has(x) ? `${out.get(x)}, ${d.name}` : d.name);
  return out;
}
/** Where this device is: by its time zone, which says it best. The region of its language says it when the zone is none
 *  (UTC) or belongs to more than one country. Nothing when neither is known, or when we have no file for that country. */
export function guessCountry(all: Record<string, Country>, zone: string, languages: readonly string[]): string {
  const by = Object.keys(all).filter((c) => all[c].z.includes(zone)), none = /^(UTC|GMT|Etc\/.*)$/.test(zone);
  const said = languages.map((l) => /-([A-Z]{2})\b/.exec(l)?.[1] ?? '').filter((c) => (none ? c in all : by.includes(c)));
  return by.length === 1 ? by[0] : said[0] ?? by[0] ?? '';
}

/** Kept with the teacher's account (users/{uid}.publicHolidays), beside their video settings. */
export type PublicPrefs = { country?: string; region?: string; show?: boolean };
export function usePublicHolidays(uid?: string) {
  const [prefs, setPrefs] = useState<PublicPrefs | null>(null), [guess, setGuess] = useState('');
  const [days, setDays] = useState<PublicDay[] | null>(null), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    setPrefs(null);
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (d) => setPrefs((was) => { const now = (d.data()?.publicHolidays as PublicPrefs | undefined) ?? {}; return was && JSON.stringify(was) === JSON.stringify(now) ? was : now; }), () => setPrefs({}));
  }, [uid]);
  const unknown = !!prefs && !prefs.country;
  useEffect(() => {
    if (!unknown) return;
    let on = true;
    void loadCountries().then((i) => on && setGuess(guessCountry(i.countries, localZone(), navigator.languages ?? [])), () => on && setFailed(true));
    return () => { on = false; };
  }, [unknown, tries]);
  const country = prefs ? prefs.country ?? guess : '', region = prefs?.country ? prefs.region ?? '' : '';
  useEffect(() => {
    setDays(null);
    if (!country) return;
    let on = true;
    setFailed(false);
    void loadCountry(country).then((rows) => on && setDays(daysOf(rows, region)), () => on && setFailed(true));
    return () => { on = false; };
  }, [country, region, tries]);
  const save = useCallback(async (more: PublicPrefs) => {
    if (!prefs) return;
    const next = { country, region, show: prefs?.show ?? true, ...more };
    setPrefs(next); // at once, also without a connection
    await updateDoc(doc(db, 'users', uid!), { publicHolidays: next }).catch((e) => { console.error(e); void tell('We couldn’t save your choice of public holidays. Check your connection and try again.'); });
  }, [uid, country, region, prefs]);
  return { /** What the teacher chose has arrived. Until then no switch is shown and nothing is saved over it. */ ready: !!prefs, /** The teacher's choice, or the guess; nothing when neither is known. */ country, region, show: prefs?.show ?? true, /** Nothing while they load. */ days, failed, again: () => { setFailed(false); setTries((n) => n + 1); }, save };
}
