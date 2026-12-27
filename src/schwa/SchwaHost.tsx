import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useAppSwitches } from '../lib/admin';
import { db } from '../lib/firebase';
import { useStatus } from '../lib/status';
import { useEngine } from '../lib/callEngine';
import { usePhone } from '../lib/useMedia';
import { lessonOnPaper } from './hooks';
import type { Kept } from './limits';
import { notice, setSchwa, useSchwa } from './store';

const Stage = lazy(() => import('./Stage'));

export type SchwaPrefs = { bar: boolean; first: boolean; kept: Kept };
/** The teacher's two choices and what Schwa has said, from their account. */
export function useSchwaPrefs(uid?: string | null): SchwaPrefs | null {
  const [p, setP] = useState<SchwaPrefs | null>(null);
  useEffect(() => {
    if (!uid) return setP(null);
    return onSnapshot(doc(db, 'users', uid), (s) => {
      const v = (s.data()?.schwa ?? {}) as { bar?: boolean; first?: boolean } & Partial<Kept>;
      setP({ bar: v.bar !== false, first: v.first !== false, kept: { tips: v.tips ?? {}, nots: v.nots ?? 0, quiet: v.quiet ?? 0 } });
    }, () => {});
  }, [uid]);
  return p;
}

// One for the whole app: decides whether Schwa is in the bar, hears what no single screen can tell it (a grey row
// pressed, keys in a document set to Viewing), and draws it when it is awake. For teachers. On a phone it only answers.
export function SchwaHost() {
  const { user, profile } = useAuth();
  if (!user || profile?.role !== 'teacher') return null;
  return <ForTeacher uid={user.uid} />;
}
function ForTeacher({ uid }: { uid: string }) {
  const prefs = useSchwaPrefs(uid), { ready, of } = useAppSwitches(), { sharing } = useEngine(), { now, spot, on } = useSchwa();
  const { pathname } = useLocation(), phone = usePhone();
  const mine = useStatus(useMemo(() => [uid], [uid]))[uid], busy = !!mine?.call || !!mine?.cls || mine?.set === 'busy' || mine?.set === 'teaching';
  // Never on the screen the class sees.
  const here = ready && !!prefs?.bar && of('schwa').on && !sharing, first = here && !!prefs?.first && !phone; // its tips point at a computer's controls
  useEffect(() => { setSchwa(here ? { on: true, first } : { on: false, first: false, now: { mode: 'doze' } }); }, [here, first]);
  useEffect(() => () => setSchwa({ on: false, first: false, now: { mode: 'doze' } }), []);
  useEffect(() => { if (first && prefs) void import('./watch').then((m) => m.tellWatch({ kept: prefs.kept, busy })).catch(() => {}); }, [first, prefs, busy]);
  useEffect(() => { if (first && prefs) void import('./watch').then((m) => m.arrived(pathname)).catch(() => {}); }, [first, prefs, pathname]);
  useEffect(() => {
    if (!first) return;
    let last = 0;
    const active = () => { const t = Date.now(); if (t - last < 500) return; last = t; void import('./watch').then((m) => m.tellWatch({ input: t })).catch(() => {}); };
    const press = (e: PointerEvent) => {
      active();
      const at = e.target as Element | null;
      if (!at?.closest) return;
      // The row for applying a look, pressed while it is grey.
      const grey = at.closest('[role=menuitem]:disabled');
      if (grey?.textContent?.startsWith('Apply text formatting')) { if ([...grey.parentElement!.children].some((r) => r.textContent?.startsWith('Copy text formatting') && !(r as HTMLButtonElement).disabled)) notice(['look-refused']); }
      // A title or an instruction, while the lesson is shown as a learner sees it. Answers are not counted.
      else if (at.closest('.task-instr, .frame-head, .task-title') && !at.closest('button, a, input, textarea, [data-qid]') && document.querySelector('.as-learner-btn[aria-pressed=true], .as-learner-btn.active, .as-learner-btn.on')) notice(['learner-press']);
    };
    const key = (e: KeyboardEvent) => {
      active();
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') { const l = lessonOnPaper(); if (l) notice(['print-key', l]); return; }
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || !location.pathname.startsWith('/doc/')) return;
      if ((e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable=true], [role=dialog], [role=menu], [role=listbox]')) return;
      // A letter key in a document set to Viewing: that it was pressed, not which one.
      const mode = document.querySelector('.cd-mode button');
      if (/\p{L}/u.test(e.key) && mode?.textContent?.includes('Viewing')) notice(['viewing-key']);
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', press, true); document.removeEventListener('keydown', key, true); };
  }, [first]);
  useEffect(() => { notice(['learner-left']); notice(['viewing-left']); }, [pathname]);
  // Out of the bar (teaching live, a page with no bar): nothing to say, and no window left behind.
  useEffect(() => { if (!spot && (now.mode === 'open' || now.mode === 'tip')) { const t = window.setTimeout(() => setSchwa({ now: { mode: 'doze' } }), 400); return () => window.clearTimeout(t); } }, [spot, now.mode]);
  return <Suspense fallback={null}>{on && now.mode !== 'doze' && <Stage uid={uid} />}</Suspense>;
}
