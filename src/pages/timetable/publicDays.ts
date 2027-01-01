import { createContext, useCallback, useMemo, useState } from 'react';
import { dayOf } from '../../lib/holidays';
import { namesByDay, usePublicHolidays } from '../../lib/publicHolidays';

/** The public holiday on a day, for every view of the calendar; and its name opens the list there. */
export const PublicDays = createContext<{ on: (day: number) => string; open: (day: number) => void }>({ on: () => '', open: () => {} });

/** The public holidays of the calendar: their names on its days, and the list, open at a day or not. */
export function usePublicDays(uid: string, before: () => void) {
  const all = usePublicHolidays(uid), { days, show } = all, [at, setAt] = useState<string | null>(null);
  const names = useMemo(() => (show && days ? namesByDay(days) : null), [show, days]);
  const open = useCallback((day: number) => { before(); setAt(dayOf(day)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...all, /** The day the list is open at. */ at, close: () => setAt(null), names: useMemo(() => ({ on: (day: number) => names?.get(dayOf(day)) ?? '', open }), [names, open]) };
}
export type PublicList = ReturnType<typeof usePublicDays>;
