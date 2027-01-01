import { isHere } from './whichApp';
import { inCallLesson } from './callSeat';

// A teacher who is a learner in someone else's class opens that class in the same tab. While it is open, this tab is
// signed in as the learner and nothing of the teacher's is in it: everything the tab had kept for the teacher is put
// aside under one key, and put back on the way out. The teacher's own sign-in is not in the tab's storage, so it is
// never touched here or in other tabs. Several classes can be open at once, each in a tab of its own.
//
// lib/firebase.ts imports this file first: it decides whose tab this is before anyone signs in.

const KEY = 'll.proxy'; // the sign-in of a tab that isn't its browser's own (lib/proxy.ts)
const KEPT = 'll.teacherTab'; // what the tab had kept for the teacher
export type LearningTab = { learning: true; classId: string; className: string; teacherName: string; name: string; path: string; token?: string; email?: string; password?: string; signedIn?: boolean };

export function learningNow(): LearningTab | null {
  if (inCallLesson) return null;
  try {
    const p = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return p?.learning ? p : null;
  } catch {
    return null;
  }
}
export const isLearningTab = () => !!learningNow();
/** Teachers' pages. Going to one of them, by any way, is leaving the class. */
export const forTheTeacher = (path: string) => /^\/(classes|timetable|join|learning)(\/|$)/.test(path);
/** The address that opens a page of a class as its learner. */
export const learningPath = (classId: string, to = '') => `/learning/${encodeURIComponent(classId)}${to && to !== '/' ? `?to=${encodeURIComponent(to)}` : ''}`;
/** Only a page of our own, never an address that could lead elsewhere or round in a circle. */
export const ownPage = (to: string | null | undefined) => (to && /^\/(?![/\\])/.test(to) && !forTheTeacher(to) ? to : '/');

/** From the teacher's tab into the class. The page loads again as the learner. */
export function goIn(info: Omit<LearningTab, 'learning'>) {
  const kept: Record<string, string> = {};
  for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i)!; kept[k] = sessionStorage.getItem(k)!; }
  sessionStorage.clear();
  sessionStorage.setItem(KEPT, JSON.stringify(kept));
  sessionStorage.setItem(KEY, JSON.stringify({ ...info, learning: true } satisfies LearningTab));
  window.location.replace(ownPage(info.path));
}
/** What a page still has to save before the tab changes hands. */
export const beforeLeaving = new Set<() => Promise<unknown>>();
/** The tab is the teacher's again. The page has to load again after this. */
export function handBack() {
  let kept: Record<string, string> = {};
  try { kept = JSON.parse(sessionStorage.getItem(KEPT) ?? '{}'); } catch { /* nothing was kept */ }
  sessionStorage.clear();
  for (const [k, v] of Object.entries(kept)) sessionStorage.setItem(k, v);
}

if (typeof window !== 'undefined') {
  // Where storage is blocked, even asking what it is throws, and would stop everything that is loaded with this.
  try { if (typeof sessionStorage !== 'undefined') boot(); } catch { /* storage or history is blocked: the tab stays the teacher's */ }
}
function boot() {
  if (inCallLesson) return;
  const marked = (s: unknown) => (s as { learning?: string } | null)?.learning ?? '';
  const path = location.pathname + location.search + location.hash;
  let now = learningNow();
  const way = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
  // Back and Forward go between the teacher's pages and the class's. Each step remembers whose it was.
  if (now && (forTheTeacher(location.pathname) || (way === 'back_forward' && !marked(history.state)))) { handBack(); now = null; }
  if (!now && marked(history.state)) window.location.replace(learningPath(marked(history.state), path));
  const mine = now?.classId ?? '';
  if (mine) {
    const push = history.pushState.bind(history), replace = history.replaceState.bind(history);
    const mark = (s: unknown) => ({ ...(s && typeof s === 'object' ? s : {}), learning: mine });
    history.pushState = (s, t, u) => push(mark(s), t, u);
    history.replaceState = (s, t, u) => replace(mark(s), t, u);
    replace(mark(history.state), '');
    // A page of the class opened in another tab: that tab has to be signed in to the class too.
    const inNewTab = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || !isHere(a) || a.hasAttribute('download')) return;
      if (e.button === 0 && !(e.ctrlKey || e.metaKey || e.shiftKey) && a.target !== '_blank') return;
      if (e.button > 1 || !/^\/($|(learn|recap|discuss|notebook|people|messages|settings|doc)(\/|$))/.test(a.pathname)) return;
      e.preventDefault();
      window.open(learningPath(mine, a.pathname + a.search + a.hash), '_blank', 'noopener');
    };
    window.addEventListener('click', inNewTab, true);
    window.addEventListener('auxclick', inNewTab, true);
  }
  // A page the browser kept from before the tab changed hands.
  window.addEventListener('pageshow', (e) => { if (e.persisted && (learningNow()?.classId ?? '') !== mine) window.location.reload(); });
}
