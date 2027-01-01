import { useId, useState } from 'react';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { hasVideoRoom, modeOfItem } from '../lib/lessonMode';
import { dayAndTime } from '../lib/days';
import { useAppOn } from '../lib/admin';
import { letGo, lessonOf, nextLessonAt, occurrences, useClassSessionsState, type Session } from '../lib/sessions';
import { DateTimeField } from './DateTimeField';
import { Window } from './Window';

export const toLocal = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

// The class's next times that no other lesson has: up to three.
export const freeTimes = (sessions: Session[], items: Item[], item?: Item, now = Date.now()) =>
  occurrences(sessions, now, now + 60 * 864e5).filter((o) => { const has = lessonOf(o, items); return o.s.kind === 'class' && o.start > now - 3600e3 && (!has || has.id === item?.id); })
    .map((o) => o.start).filter((t, i, all) => all.indexOf(t) === i).slice(0, 3);
const theirs = (name: string) => `${name}${/s$/i.test(name) ? '’' : '’s'}`;

// When a lesson happens, with its own video link, or when self-practice is due. A lesson's class offers its next times first.
export function ItemDateWindow({ c, item, items, sessions, onClose }: { c: ClassDoc; item: Item; items: Item[]; sessions: Session[]; onClose: () => void }) {
  const lesson = item.type === 'lesson';
  const [at, setAt] = useState(lesson ? (item.schedule?.at ? toLocal(item.schedule.at) : '') : item.due ? toLocal(item.due) : '');
  // Worked out once, when the window opens: a choice never moves while the teacher reads it.
  const [times] = useState(() => (lesson ? freeTimes(sessions, items, item) : [])), name = useId();
  const [pick, setPick] = useState<number | 'other'>(() => (item.schedule?.at ? times.find((t) => toLocal(t) === toLocal(item.schedule!.at)) ?? 'other' : times[0] ?? 'other'));
  const [next] = useState(() => nextLessonAt(sessions));
  const [url, setUrl] = useState(item.schedule?.url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A link kept from before still shows, so nothing is lost when the lesson's type changes.
  const withLink = lesson && (hasVideoRoom(modeOfItem(item)) || !!item.schedule?.url);
  async function save(clear = false) {
    if (busy) return;
    const link = url.trim();
    // Unchanged, the moment is kept: in the hour that comes twice, the words alone would give the first of the two.
    const was = lesson ? item.schedule?.at : item.due;
    const ms = clear ? null : pick !== 'other' ? pick : !at ? null : was && at === toLocal(was) ? was : new Date(at).getTime();
    if (ms && withLink && link && !/^https:\/\//i.test(link)) return setError('The video link should start with https://');
    setBusy(true);
    setError('');
    try {
      await updateItem(c.id, item.id, lesson ? { schedule: ms ? { at: ms, ...(link ? { url: link } : {}) } : null } : { due: ms });
      if (lesson) await letGo(sessions, item.id, ms);
      onClose();
    } catch {
      setError('We couldn’t save the date. Check your connection and try again.');
      setBusy(false);
    }
  }
  const had = lesson ? !!item.schedule?.at : !!item.due;
  return (
    <Window
      size="sm"
      kicker={item.title}
      title={lesson ? 'Date and time' : 'Due date'}
      onClose={onClose}
      onSubmit={() => void save()}
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        {had && <button type="button" className="btn" disabled={busy} onClick={() => void save(true)}>Remove the date</button>}
        <button type="submit" className="btn primary" disabled={busy || (pick === 'other' && !at && !had)}>{busy ? 'Saving…' : 'Save'}</button>
      </>}
    >
      {times.length > 0 && (
        <fieldset className="dt-times">
          <legend>{theirs(c.name)} next times</legend>
          {[...times, 'other' as const].map((t) => (
            <label key={t} className={pick === t ? 'on' : ''}>
              <input type="radio" name={name} checked={pick === t} data-autofocus={pick === t || undefined} onChange={() => setPick(t)} />
              {t === 'other' ? 'Another time…' : dayAndTime(t)}
            </label>
          ))}
        </fieldset>
      )}
      {pick === 'other' && <DateTimeField label="Date and time" time={lesson ? undefined : '23:59'} value={at} onChange={setAt} focus={!times.length} next={next} />}
      {withLink && (
        <label className="field"><span>Video link (optional)</span>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={c.meeting?.url ? 'Leave this empty to use the class link' : 'For example, a Zoom or Meet link'} />
        </label>
      )}
    </Window>
  );
}

/** The same window from the lesson itself, which has no list of its class's times. */
export function LessonDateWindow(p: Omit<Parameters<typeof ItemDateWindow>[0], 'sessions'>) {
  const withCalendar = useAppOn()('timetable'), times = useClassSessionsState(withCalendar ? p.c.id : undefined);
  return withCalendar && !times ? null : <ItemDateWindow {...p} sessions={times ?? []} />;
}
