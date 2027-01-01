import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Loader } from '../components/Loader';
import { setLive, type LiveState } from '../lib/live';
import type { Me } from './data';
import './inLesson.css';

// The class notebook inside a lesson: that lesson's section, in the place of the task. The task stays where it was
// under it, with its answers, and so do the call, the video and the pane on the right. The notebook itself loads
// when it is opened.
const ClassNotebook = lazy(() => import('./ClassNotebook').then((m) => ({ default: m.ClassNotebook })));

/** “Back to the task” goes with the notebook, so the focus goes to the button that opened it. */
const toButton = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('.cnb-open')?.focus({ preventScroll: true }));

/** The teacher's side. While they lead, `live.notebook` says which page they are on, and nothing when they aren't in it. */
export function useTeacherNotebook(classId: string, live: LiveState | null | undefined, leads: boolean, onOpen: () => void) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<string | null>(null);
  const led = useRef(false);
  const said = live?.notebook?.page ?? null;
  useEffect(() => {
    const begins = leads && !led.current;
    led.current = leads;
    if (!leads) return;
    // The teacher's screen was opened again in the middle of the lesson: back to the page the class is on.
    if (begins && !open && said) { setPage(said); setOpen(true); onOpen(); return; }
    const now = open ? page : null;
    if (now === said || (open && !page)) return;
    // Only this screen's own moves are said, so two screens of one teacher don't answer each other.
    void setLive(classId, { notebook: now ? { page: now } : null, ...(now && live?.show === 'teacher' ? { show: 'task' } : {}) }).catch((e) => console.error('notebook follow', e));
  }, [leads, open, page]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    open, page, setPage,
    toggle: () => { if (!open) onOpen(); setOpen(!open); },
    close: () => setOpen(false),
    back: () => { setOpen(false); toButton(); },
  };
}

/** The learner's side: their own choice, or the teacher's while the class follows. `may`: not in an exam. */
export function useLearnerNotebook(live: LiveState | null, liveHere: boolean, synced: boolean, may: boolean) {
  const [own, setOwn] = useState(false);
  const there = liveHere ? live?.notebook?.page ?? null : null;
  // When the class stops following, everyone stays where they are.
  useEffect(() => { if (synced) setOwn(!!there); }, [synced, there]);
  return { open: may && (synced ? !!there : own), follow: synced ? there : null, teacherThere: !!there, toggle: () => setOwn((o) => !o), close: () => setOwn(false), back: () => { setOwn(false); toButton(); } };
}

export function LessonNotebook({ classId, me, item, sees, archived, page, follow, onPage, onBack, pane, onPane }: {
  classId: string; me: Me; item: { id: string; title: string; hidden?: boolean }; /** Who a shown page is for: one learner's first name, or the learners. */ sees?: string; archived?: boolean; page?: string | null; follow?: string | null; onPage?: (pid: string | null) => void; onBack?: () => void; pane?: HTMLElement | null; onPane?: () => void;
}) {
  return (
    <section className="cnb-lesson" aria-label="Class notebook">
      <Suspense fallback={<Loader full label="Opening the notebook" />}>
        <ClassNotebook classId={classId} me={me} lessons={[{ id: item.id, title: item.title || 'Untitled lesson', order: 0, hidden: !!item.hidden }]} archived={archived} only sees={sees}
          start={{ sid: `l-${item.id}`, pid: page }} follow={follow} onPlace={(p) => onPage?.(p.pid)} onBack={onBack} pane={pane} onPane={onPane} />
      </Suspense>
    </section>
  );
}
