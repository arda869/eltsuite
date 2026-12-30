import { lazy, Suspense, type ReactNode } from 'react';
import { LearnerBar } from '../components/LearnerBar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Item } from '../lib/classes';
import { isAlone, toolOf } from '../lib/itemKind';
import { useLearners } from '../lib/learners';
import { strongAccent } from '../lib/lessonStyle';
import { theme } from '../lib/themes';
import { hostOf } from '../editor/linkUrl';
import { AskLearner, AskTeacher } from './AskCard';
import { NoteText } from './noteText';
import './beside.css';

// The page of something in a class that has no task: a quick question, a survey, a file, a folder, and a web link or a note reached by
// its own address (a link the teacher copied, a search). A document, a PDF, a recording and a video open as their task.
const Survey = lazy(() => import('../surveys/LessonSurvey').then((m) => ({ default: m.ClassSurveyCard })));
const Files = lazy(() => import('./GivenFiles').then((m) => ({ default: m.Files })));
/** Whether this item has a page of its own here. */
export const besidePage = (i?: Item | null) => !!i && isAlone(i) && (['ask', 'survey', 'file', 'folder', 'note'].includes(toolOf(i) ?? '') || (toolOf(i) === 'link' && !i.video));

function Given({ c, item, teacher }: { c: ClassDoc | null; item: Item; teacher?: boolean }) {
  const tool = toolOf(item);
  if (!c) return <p className="placeholder">One moment…</p>;
  if (tool === 'survey' && item.survey) return <Suspense fallback={<p className="placeholder">One moment…</p>}><Survey held={item.survey} title={item.title} itemId={item.id} classId={c.id} className={c.name} teacher={teacher} closed={c.status !== 'active' && c.status !== 'session'} /></Suspense>;
  if (tool === 'note') return <section className="bs-card"><NoteText note={item.note} /></section>;
  if (tool === 'link' && item.link) return (
    <section className="bs-card">
      {item.link.about && <p>{item.link.about}</p>}
      <p className="hint">{`This page is on ${hostOf(item.link.url)}. It opens in a new tab and leaves ELT Suite.`}</p>
      <a className="btn primary" href={item.link.url} target="_blank" rel="noopener noreferrer">Open the page</a>
    </section>
  );
  return <Suspense fallback={<p className="placeholder">One moment…</p>}><Files classId={c.id} item={item} teacher={teacher} /></Suspense>;
}

export function BesideTeacher({ c, item }: { c: ClassDoc | null; item: Item }) {
  const learners = useLearners(c?.id ?? '') ?? [];
  const note = item.hidden ? 'Hidden from learners' : item.locked ? 'Locked' : '';
  return (
    <div className="shell deck-shell bs-shell">
      <TopBar file title={item.title} path={[{ label: 'Classes', to: '/classes' }, { label: c?.name ?? 'Class', to: `/class/${c?.id ?? ''}` }]} />
      <Page item={item}>{note && <p className="deck-when">{note}</p>}
        {item.ask && c ? <><section className="bs-card"><p className="bs-q">{item.ask.q}</p><p className="hint">{[item.ask.closed ? 'This question is closed.' : 'Learners can change their answer until you close the question.', item.ask.show === 'after' ? 'After they answer, they see the numbers, never the names.' : 'They don’t see the results.'].join(' ')}</p></section><AskTeacher classId={c.id} item={item} learners={learners} /></> : <Given c={c} item={item} teacher />}
      </Page>
    </div>
  );
}
export function BesideLearner({ c, item }: { c: ClassDoc | null; item: Item }) {
  const { user, profile } = useAuth(), t = theme(c?.themeColor), learnerId = profile?.role === 'learner' ? profile.learnerId : '';
  return (
    <div className="shell lesson-shell deck-shell bs-shell is-learner" style={{ ['--accent' as string]: strongAccent(t.accent), ['--accent-text' as string]: t.text, ['--accent-strong' as string]: strongAccent(t.accent) }}>
      <LearnerBar classId={c?.id ?? ''} c={c} title={item.title} inside back={{ label: 'Home', to: '/' }} />
      <Page item={item}>
        {item.locked ? <div className="ma-empty"><strong>This is closed for now</strong><span className="hint">You can open it when your teacher opens it again.</span></div>
          : item.ask && user ? <section className="bs-card"><p className="bs-q">{item.ask.q}</p><AskLearner c={c} item={item} me={{ uid: user.uid, learnerId, name: profile?.displayName ?? user.displayName ?? '' }} /></section>
          : <Given c={c} item={item} />}
      </Page>
    </div>
  );
}
const Page = ({ item, children }: { item: Item; children: ReactNode }) => <main className="deck-page bs-page"><h1 className={toolOf(item) === 'ask' || toolOf(item) === 'note' ? 'sr-only' : 'bs-title'}>{item.title}</h1>{children}</main>;
