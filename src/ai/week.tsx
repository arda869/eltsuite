// A teacher's week of AI, as they see it: percentages only. The server holds it as money and never sends any
// (functions/ai/weekly.js). Until a super admin turns the weekly allowance on, nothing here shows.
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, onSnapshot } from 'firebase/firestore';
import { app, db } from '../lib/firebase';
import { useSuper } from '../lib/admin';
import { useAuth } from '../lib/auth';
import { inApp } from '../lib/whichApp';
import './week.css';

/** A job by its name in functions/ai/weekly-estimates.js, with its seconds or characters if it has a size. */
export type AiUse = string | [job: string, size: number];
export type AiWeek = { on: boolean; noLimit?: boolean; none?: boolean; monthOut?: boolean; monthStartsAgainAt?: number; shared?: boolean; startsAgainAt?: number; usedPercent?: number; jobs?: Record<string, [base: number, unit: number]> };

/** Where a teacher sees their week. The AI windows' foot links to it. */
export const AI_WEEK_HREF = '/settings#set-group-plan';

// ---------------------------------------------------------------- one copy for the page

type Entry = { week: AiWeek | null; at: number; asking: boolean };
const kept = new Map<string, Entry>(), listeners = new Set<() => void>();
let version = 0;
const said = () => { version++; listeners.forEach((f) => f()); };
/** A class's AI is its owner's, so inside a class the server is asked about that class. */
const classHere = () => /^\/class\/([\w-]+)/.exec(window.location.pathname)?.[1] ?? '';
// Whether it was on last time, so a button doesn't show credits for a moment and then a percentage.
const LAST = 'ai.week.on';
const lastOn = () => { try { return localStorage.getItem(LAST) === '1'; } catch { return false; } };

async function load(uid: string, classId: string, older = 30000) {
  const key = uid + '|' + classId, was = kept.get(key), now = Date.now();
  if (was?.asking || was && now - was.at < older && !(was.week?.startsAgainAt && was.week.startsAgainAt <= now)) return;
  kept.set(key, { week: was?.week ?? null, at: now, asking: true });
  try {
    const { data } = await httpsCallable<{ classId: string }, AiWeek>(getFunctions(app, 'us-central1'), 'aiWeek', { timeout: 30000 })({ classId });
    kept.set(key, { week: data, at: Date.now(), asking: false });
    try { localStorage.setItem(LAST, data.on ? '1' : '0'); } catch { /* It only saves a flicker. */ }
  } catch {
    // Nothing is stopped here because of it: the server decides when a job starts.
    kept.set(key, { week: was?.week ?? null, at: Date.now(), asking: false });
  }
  said();
}
let who = '';
/** Something that uses AI has just ended, so the week has moved. The server settles it a moment after it answers. */
export function aiWeekMoved() {
  if (!who) return;
  window.setTimeout(() => void load(who, classHere(), 0), 900);
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** The teacher's week, or null while it isn't known (and for learners, always). */
export function useAiWeek(): AiWeek | null {
  const { user, profile } = useAuth(), uid = profile?.role === 'teacher' ? user?.uid ?? '' : '', classId = classHere();
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    if (!uid) return;
    who = uid;
    const ask = () => { if (document.visibilityState === 'visible') void load(uid, classId); };
    ask();
    window.addEventListener('focus', ask);
    return () => window.removeEventListener('focus', ask);
  }, [uid, classId]);
  return uid ? kept.get(uid + '|' + classId)?.week ?? null : null;
}
/** Is the weekly allowance on? Decides between today's words and the week's. */
export function useWeekOn() { const w = useAiWeek(); return w ? w.on : lastOn(); }

/** The same outside a component: the last answer we had. */
export const weekIsOn = lastOn;

// ---------------------------------------------------------------- words

/** Never less than a job can take. */
export const pct = (n: number) => (n <= 0 ? '0%' : n < 1 ? 'less than 1%' : Math.ceil(n - 1e-6) + '%');
/** What has gone, or is left. */
const gone = (n: number) => (n <= 0 ? '0%' : n < 1 ? 'less than 1%' : Math.floor(n + 1e-6) + '%');
export function percentFor(week: AiWeek | null, uses: AiUse[]): number | null {
  if (!week?.on || week.noLimit || week.none || !week.jobs || !uses.length) return null;
  let sum = 0;
  for (const use of uses) { const [job, size] = typeof use === 'string' ? [use, 0] : use, rate = week.jobs[job]; if (!rate) return null; sum += rate[0] + rate[1] * size; }
  return sum;
}
export type Stop = 'none' | 'month' | 'never' | 'over' | 'left' | '';
/** Why a job can't start now, if it can't: said before anything starts, never after. */
export function stopFor(week: AiWeek | null, uses: AiUse[]): Stop {
  if (!week?.on || week.noLimit) return '';
  if (week.none) return 'none';
  if (week.monthOut) return 'month';
  const needs = percentFor(week, uses), left = 100 - (week.usedPercent ?? 0);
  if (needs !== null && needs > 100) return 'never';
  if (left <= 0) return 'over';
  return needs !== null && needs > left + 1e-9 ? 'left' : '';
}
/** How many of these, in order, fit in what is left. */
export function thatFit(week: AiWeek | null, jobs: AiUse[][]): number {
  if (!week?.on || week.noLimit) return jobs.length;
  if (week.monthOut) return 0;
  let left = 100 - (week.usedPercent ?? 0), n = 0;
  for (const uses of jobs) { left -= percentFor(week, uses) ?? 0; if (week.none || left < -1e-9) break; n++; }
  return n;
}
export const usesWords = (n: number) => (n < 1 ? 'Uses less than 1% of this week’s AI' : `Uses about ${pct(n)} of this week’s AI`);
/** The day the week starts again, where the teacher is: Monday 00:00 UTC is still Sunday in the Americas. */
export const startsAt = (now = Date.now()) => { const d = Math.floor(now / 864e5); return (d - ((d + 3) % 7) + 7) * 864e5; };
export const startsDay = (timeZone?: string, now = Date.now()) => new Date(startsAt(now)).toLocaleDateString('en-GB', { weekday: 'long', timeZone });
const again = () => `Starts again on ${startsDay()}.`;
/** The limit for all teachers together is used up: nobody’s doing, and it says when it is back, by the reader’s own clock. */
export const monthOutWords = (week: AiWeek) => `The AI that all teachers share has been used up for this month. It starts again on ${new Date(week.monthStartsAgainAt ?? Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. All your work is safe, and everything that doesn’t use AI still works.`;
export function stopWords(week: AiWeek, uses: AiUse[], why = stopFor(week, uses)): string {
  const whose = week.shared ? 'this class’s AI for the week' : 'this week’s AI';
  if (why === 'none') return week.shared ? 'The class owner’s plan doesn’t include making things with AI. Everything else in ELT Suite works.' : 'Your plan doesn’t include making things with AI. Everything else in ELT Suite works, and what you’ve made is still here.';
  if (why === 'month') return monthOutWords(week);
  if (why === 'never') return 'This needs more than a whole week’s AI, so it can’t be made. Choose something shorter or smaller.';
  if (why === 'left') return `This needs about ${pct(percentFor(week, uses) ?? 0)}, and there’s ${gone(100 - (week.usedPercent ?? 0))} of ${whose} left. ${again()}`;
  if (why === 'over') return `${week.shared ? 'This class has used all of its AI for this week. It comes from the class owner’s allowance.' : 'You’ve used all of this week’s AI.'} ${again()} All your work is safe, and everything that doesn’t use AI still works.`;
  return '';
}

// ---------------------------------------------------------------- the quiet line at the foot of an AI window

const WITH_MEDIA = new Set(['taskMake', 'lessonTasks', 'importTask', 'importLesson']);
/** One bar, drawn the same everywhere. The words beside it say the same. */
export function WeekBar({ percent, next = 0 }: { percent: number; next?: number }) {
  const used = Math.min(100, Math.max(0, percent)), more = Math.min(100 - used, Math.max(0, next));
  return <span className={'aw-bar' + (used >= 100 ? ' is-out' : used >= 80 ? ' is-near' : '')} aria-hidden="true"><i style={{ width: used + '%' }} />{more > 0 && <i className="aw-next" style={{ width: Math.max(1, more) + '%' }} />}</span>;
}
export function AiWeekLine({ uses = [] }: { uses?: AiUse[] }) {
  const week = useAiWeek();
  if (!week?.on || week.noLimit) return null;
  const used = week.usedPercent ?? 0, why = stopFor(week, uses), needs = percentFor(week, uses), media = !why && !uses.includes('taskPicture') && uses.some((u) => WITH_MEDIA.has(typeof u === 'string' ? u : u[0]));
  const picture = media ? percentFor(week, ['taskPicture']) : null;
  return (
    <span className={'aw-line' + (why ? ' is-stop' : '')} role={why ? 'status' : undefined}>
      {why ? <span>{stopWords(week, uses, why)}</span> : <>
        {needs !== null && <span>{usesWords(needs)}.{picture !== null && ` Each picture adds about ${pct(picture)}.`}</span>}
        {used >= 80 && <span>Most of {week.shared ? 'this class’s AI for this week' : 'this week’s AI'} is used. {again()}</span>}
      </>}
      {/* An app has no other tab to open Settings in, and what was typed here would go. */}
      {!week.none && (inApp()
        ? <span className="aw-see"><WeekBar percent={used} next={why ? 0 : needs ?? 0} /><span>{gone(used)} used</span></span>
        : <a href={AI_WEEK_HREF} target="_blank" rel="noreferrer" className="aw-see" aria-label={`${week.shared ? 'This class’s AI this week' : 'Your AI this week'}: ${gone(used)} used. Opens in a new tab`}><WeekBar percent={used} next={why ? 0 : needs ?? 0} /><span>{gone(used)} used</span></a>)}
    </span>
  );
}

// An AI button in a window's foot tells the foot what it uses, so every AI window says it in the same place.
type Tell = (id: string, uses: AiUse[] | null) => void;
// `said`: the line gives this button's figure, so the button doesn't.
const FootUses = createContext<{ tell: Tell; said: boolean } | null>(null);
export function AiFoot({ children }: { children: (line: ReactNode) => ReactNode }) {
  const [asked, setAsked] = useState<Record<string, AiUse[]>>({});
  const tell = useMemo<Tell>(() => (id, uses) => setAsked((was) => { const next = { ...was }; if (uses) next[id] = uses; else delete next[id]; return next; }), []);
  const all = Object.values(asked), said = all.length === 1, foot = useMemo(() => ({ tell, said }), [tell, said]);
  // Two AI actions side by side: each button has its own figure, so the line says only how the week stands.
  return <FootUses.Provider value={foot}>{children(all.length ? <AiWeekLine uses={all.length === 1 ? all[0] : []} /> : null)}</FootUses.Provider>;
}
/** What an AI button shows and says of the week. `inFoot`: the foot says the rest. `said`: the foot gives its figure. */
export function useAiUses(uses: AiUse[]) {
  const id = useId(), foot = useContext(FootUses), tell = foot?.tell, week = useAiWeek(), key = JSON.stringify(uses);
  useLayoutEffect(() => { if (!tell || !uses.length) return; tell(id, JSON.parse(key) as AiUse[]); return () => tell(id, null); }, [tell, id, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const on = week ? week.on : lastOn(), stop = uses.length ? stopFor(week, uses) : '';
  return { on, percent: percentFor(week, uses), stop, words: week && stop ? stopWords(week, uses, stop) : '', inFoot: !!foot, said: !!foot?.said };
}

// ---------------------------------------------------------------- for the teacher's own pages

const weekNow = () => { const day = Math.floor(Date.now() / 864e5); return new Date((day - ((day + 3) % 7)) * 864e5).toISOString().slice(0, 10); };
/** How much of this week’s AI the signed-in teacher has used, as a whole percentage: one small record of their own, kept
 * up to date while it is shown. Null while it isn’t known, when the weekly allowance is off, and for super admins. */
export function useAiUsed(): number | null {
  const { user, profile } = useAuth(), noLimit = useSuper(), uid = profile?.role === 'teacher' && noLimit === false ? user?.uid ?? '' : '';
  const [on, setOn] = useState(false), [use, setUse] = useState<{ week?: string; percent?: number } | null>(null);
  useEffect(() => { setOn(false); return uid ? onSnapshot(doc(db, 'publicSettings', 'aiWeek'), (s) => setOn(s.data()?.on === true), () => setOn(false)) : undefined; }, [uid]);
  useEffect(() => { setUse(null); return uid && on ? onSnapshot(doc(db, 'aiWeekUse', uid), (s) => setUse(s.data() ?? {}), () => setUse(null)) : undefined; }, [uid, on]);
  return on && use ? (use.week === weekNow() ? use.percent ?? 0 : 0) : null;
}
/** Under a teacher’s week in Settings, only while the AI that all teachers share is used up for the month. */
export function AiMonthOut() {
  const week = useAiWeek();
  return week?.monthOut ? <p className="hint" role="status">{monthOutWords(week)}</p> : null;
}
