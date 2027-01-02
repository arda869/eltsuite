import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppOn } from '../lib/admin';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { fetchLessonPage } from '../lib/fetchAhead';
import { tr } from '../lib/terms';
import { makeThing } from '../lib/useMaking';
import { LevelChip } from '../resourceHub/LevelChip';
import { atItsLevel } from '../lib/readyLessons';
import type { ReadyLesson } from './readyList';
import { UiIcon } from './UiIcon';

// The first lesson of a class: up to three that are ready to teach (which ones: lib/readyLessons.ts), then the Resource Hub
// or an empty lesson. One press puts a copy in the class and opens it. The pictures and the lists come only here.
const ReadyPicture = lazy(() => import('./ReadyPicture'));
/** The Hub is waited for this long, then only our own templates are offered. */
const WAIT = 6000;

export function ReadyLessons({ c, topicNow, own }: { c: ClassDoc; topicNow: () => string | null; /** The button for a lesson of their own. */ own: (label: string) => ReactNode }) {
  const { user } = useAuth(), navigate = useNavigate();
  const hub = useAppOn()('resourcehub'), language = c.kind !== 'training';
  const [list, setList] = useState<ReadyLesson[] | null>(language ? null : []);
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const one = c.learnerCount === 1;
  useEffect(() => {
    if (!language) return setList([]);
    let on = true;
    void import('./readyList').then((m) => m.readyFor(c, hub, WAIT)).then((x) => on && setList(x), () => on && setList([]));
    return () => { on = false; };
  }, [c.id, c.level, c.ages, c.learningProfile?.ageGroup, one, hub, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const some = list === null || list.length > 0, noneAt = !!list && language && !atItsLevel(list, c);
  const add = async (x: ReadyLesson) => {
    if (busy) return;
    setBusy(x.id); setError('');
    await makeThing({ kind: 'lesson', line: 'Making your copy…', thing: 'copy', where: c.name, opens: fetchLessonPage, failed: () => setError(`We couldn’t put “${x.title}” in the class. Check your connection and try again.`) },
      async () => `/class/${c.id}/lesson/${await (await import('./readyList')).copyReady(x, c.id, topicNow(), user?.uid)}`, navigate);
    setBusy('');
  };
  return (
    <div className={'cw-step' + (some ? ' cw-ready' : '')}>
      <UiIcon name="classes" size={24} />
      <span>
        <h2>{some ? 'Choose your first lesson' : 'Make your first lesson'}</h2>
        <p>{some ? tr('These are ready to teach. Add one and you get your own copy to change. It stays hidden from learners until you show it or teach it live.')
          : 'Start with an empty lesson. Teach it online or face-to-face, with devices or printouts. You can group lessons into topics now or later.'}</p>
        {noneAt && <p>{some ? `We have no ready lessons at ${c.level} yet. These are the nearest, so read them through first.` : `We have no ready lessons at ${c.level} for this class yet.`}</p>}
      </span>
      {some && <ul className="cw-ready-list" aria-busy={list === null || undefined} aria-label="Ready lessons">
        {list === null ? [1, 2, 3].map((n) => <li key={n} className="is-coming" aria-hidden="true" />) : list.map((x) => (
          <li key={x.id}>
            <span className="cw-ready-pic" data-light-ok="" aria-hidden="true"><Suspense fallback={null}><ReadyPicture x={x} /></Suspense></span>
            <h3>{x.title}</h3>
            <p>{x.about}</p>
            <small><LevelChip level={x.level} />{x.minutes > 0 && `${x.minutes} min`}</small>
            <button type="button" className="btn" disabled={!!busy} aria-label={`Add “${x.title}” to the class`} onClick={() => void add(x)}>Add to the class</button>
          </li>
        ))}
      </ul>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="cw-ready-more">
        {some && hub && <Link className="btn" to={`/resource-hub?classId=${encodeURIComponent(c.id)}`}>More ready lessons</Link>}
        {own(some ? 'Empty lesson' : 'Make a lesson')}
      </div>
    </div>
  );
}
