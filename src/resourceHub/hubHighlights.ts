// What makes the Hub's home feel chosen: the Pick of the week a super admin sets in Publishing, and the
// activities teachers on ELT Suite used most in the last 30 days.
import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';

export type HubPick = { activityId: string; note: string; chosenAt: number; chosenBy: string };
const pickRef = () => doc(db, 'resourceHubSettings', 'pick');

/** The Pick of the week, or null when none is set (the home then has no Pick of the week). */
export function useHubPick(): HubPick | null {
  const { user } = useAuth();
  const [pick, setPick] = useState<HubPick | null>(null);
  useEffect(() => {
    if (!user) { setPick(null); return; }
    return onSnapshot(pickRef(), snapshot => {
      const value = snapshot.data() as Partial<HubPick> | undefined;
      setPick(value?.activityId ? { activityId: value.activityId, note: value.note ?? '', chosenAt: value.chosenAt ?? 0, chosenBy: value.chosenBy ?? '' } : null);
    }, () => setPick(null));
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return pick;
}

export const savePick = (activityId: string, note: string, uid: string) => setDoc(pickRef(), { activityId, note: note.trim(), chosenAt: Date.now(), chosenBy: uid });
export const clearPick = () => deleteDoc(pickRef());

/** How many times each activity was used (a PDF made, copied into a Class, taught live) in the last 30 days. */
export type HubUse = { activityId: string; uses: number };
const DAY = 86_400_000;
export const USAGE_DAYS = 30;
/** “Most used this month” shows only when this many activities have been used, each at least MIN_USES
 *  times in the last 30 days. Fewer, and a ranking would say more about chance than about teachers. */
export const MIN_RANKED = 4;
export const MIN_USES = 2;

export function usesIn(days: Record<string, number> | undefined, now = Date.now()): number {
  const from = new Date(now - (USAGE_DAYS - 1) * DAY).toISOString().slice(0, 10);
  return Object.entries(days ?? {}).reduce((sum, [day, n]) => day >= from ? sum + (Number(n) || 0) : sum, 0);
}

/** The ranking, most used first, or empty while there isn't enough use to rank fairly. */
export function rankUses(rows: { id: string; days?: Record<string, number> }[], known: Set<string>, now = Date.now()): HubUse[] {
  const ranked = rows.filter(row => known.has(row.id)).map(row => ({ activityId: row.id, uses: usesIn(row.days, now) }))
    .filter(row => row.uses >= MIN_USES).sort((a, b) => b.uses - a.uses || a.activityId.localeCompare(b.activityId));
  return ranked.length >= MIN_RANKED ? ranked : [];
}

/** Daily totals of use, as teachers may read them (resourceHubUsage/{activityId}). */
export function useHubUsage(): { id: string; days?: Record<string, number> }[] {
  const { user } = useAuth();
  const [rows, setRows] = useState<{ id: string; days?: Record<string, number> }[]>([]);
  useEffect(() => {
    if (!user) { setRows([]); return; }
    return onSnapshot(collection(db, 'resourceHubUsage'), snapshot => setRows(snapshot.docs.map(item => ({ id: item.id, days: item.data().days }))), () => setRows([]));
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}
