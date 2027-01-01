import { useMemo } from 'react';
import { showUndo } from '../../components/UndoToast';
import type { ClassDoc, Item } from '../../lib/classes';
import { useTeacherClasses } from '../../lib/coteach';
import { useTeacherSessions, type Cut, type Occurrence } from '../../lib/sessions';
import { clashLine } from './clash';
import { shortDay } from './dates';
import { SessionDialog } from './SessionDialog';
import '../timetable.css';

/** The calendar's own form, on a class's times from its next lesson on. No `cut`: none of them has been taught yet. */
export function ChangeTimes({ c, o, items, cut, me, onClose }: { c: ClassDoc; o: Occurrence; items: Item[]; cut?: Cut; me: { uid: string; name: string }; onClose: () => void }) {
  const { classes } = useTeacherClasses(me.uid), active = useMemo(() => (classes ?? [c]).filter((x) => x.status === 'active'), [classes, c]);
  const sessions = useTeacherSessions(me.uid, active.map((x) => x.id)), others = sessions.flatMap((s) => (s.id !== o.s.id ? [s] : cut ? [cut.before] : []));
  return (
    <SessionDialog init={cut ? cut.after : { ...o.s, start: o.start }} of={{ s: o.s, week: o.week, start: o.start, which: cut ? 'later' : 'all', cut }} classes={active.some((x) => x.id === c.id) ? active : [c, ...active]} items={{ [c.id]: items }} me={me}
      clash={(at) => clashLine(at, others, active)} onClose={onClose} onSaved={(_t, _s, _n, undo) => undo && showUndo(`Changed the lessons from ${shortDay(o.start)} on`, undo)} />
  );
}
