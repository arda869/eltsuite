import { saidOr } from '../lib/saidOr';
import { plural } from '../lib/count';
import { ClassSelect, type PickClass } from '../components/ClassPick';
import { teacherPanel } from '../ai/teacherPanel';
// Questions for a live quiz, drafted by AI from a short description and, if you like, a class and a lesson.
import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { notSession } from '../lib/classes';
import { AiLive } from '../ai/live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { AiButton } from '../components/AiMark';
import { useAiActivity } from '../components/AiActivity';
import { AiActions, AiDraft, AiExamples, AiField, AiFootnote, AiHeader, AiMore, AiNotice, AiUses } from '../ai/kit';
import { NSelect } from '../components/Select';
type GameRound = { id: string; prompt: string; answer: string; choices: string[] };

const writeQuestions = liveCallable<Record<string, unknown>, { rounds: GameRound[] }>('classroomGameDraft', { timeout: 300000 });
const EXAMPLES = [
  'A1 adults recognising places in a town',
  'Past simple irregular verbs for B1 teenagers',
  'Food and drink vocabulary for young learners',
  'Prepositions of place with classroom objects',
];

function QuizDraftPanel({ gameId, existingCount = 0, onApply }: { gameId: string; existingCount?: number; onApply: (r: GameRound[], append?: boolean) => void }) {
  const type = 'show';
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState(''), [classId, setClassId] = useState(''), [lessonId, setLessonId] = useState('');
  const [classes, setClasses] = useState<PickClass[]>([]), [lessons, setLessons] = useState<{ id: string; name: string }[]>([]);
  const [made, setDraft] = useState<GameRound[] | null>(null), [working, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState('');
  const live = useLiveAi(), busy = working || live.showing, draft = live.showing ? null : made;
  useAiActivity({ active: busy, title: 'Game questions', detail: 'Writing your questions…', error });
  useEffect(() => { if (!user || !open) return; void getDocs(query(collection(db, 'classes'), where('teacherId', '==', user.uid))).then(s => setClasses(s.docs.filter(d => notSession(d.data())).map(d => ({ ...(d.data() as PickClass), id: d.id, name: d.data().name || 'Class' })))).catch(() => {}); }, [user, open]);
  useEffect(() => { setLessonId(''); setLessons([]); if (classId) void getDocs(collection(db, 'classes', classId, 'items')).then(s => setLessons(s.docs.filter(d => d.data().kind !== 'topic' && d.data().type !== 'material').map(d => ({ id: d.id, name: d.data().title || 'Lesson' })))).catch(() => {}); }, [classId]);

  const create = async () => {
    if (busy || !description.trim()) return;
    setBusy(true); setError(''); setDone('');
    try {
      const r = await live.run(writeQuestions, { id: gameId, type, description, classId, lessonId, requestId: crypto.randomUUID() });
      setDraft(r.data.rounds);
    } catch (e) {
      if (!wasStopped(e)) setError(saidOr(e, 'We couldn’t write the questions. Try again in a moment.'));
    } finally { setBusy(false); }
  };
  const use = (append: boolean) => {
    if (!draft) return;
    onApply(draft, append);
    setDone(append ? `${plural(draft.length, 'question')} added. Check them below, then save.` : `${plural(draft.length, 'question')} ${draft.length === 1 ? 'is' : 'are'} in the editor. Check ${draft.length === 1 ? 'the question' : 'them'} below, then save.`);
    setDraft(null);
  };
  const className = classes.find(c => c.id === classId)?.name, lessonName = lessons.find(l => l.id === lessonId)?.name;

  if (!open) return <div className="game-draft game-draft-closed">
    <AiButton type="button" className="btn" onClick={() => setOpen(true)}>Write questions with AI</AiButton>
    <span className="hint">Describe what learners should practise. You check every question before it’s added.</span>
    {done && <AiNotice kind="success" onDismiss={() => setDone('')}>{done}</AiNotice>}
  </div>;

  return <section className="game-draft" aria-label="Write questions with AI">
    <AiHeader level={3} title="Write questions with AI" lede="Multiple-choice questions for the learners you describe. You check them before they’re added." onClose={() => { if (!busy) setOpen(false); }} closeDisabled={busy}>
      <AiUses items={['Your description', className && `Class: ${className}`, lessonName && `Lesson: ${lessonName}`]} />
    </AiHeader>
    {!draft && <>
      <div className="ai-live-form" hidden={busy}>
      <AiField label="What should learners practise?" hint="The level, who the learners are, and the language or topic are enough.">
        <textarea value={description} disabled={busy} rows={2} maxLength={1000} onChange={e => setDescription(e.target.value)} placeholder="For example: A1 adults recognising places in a town" />
      </AiField>
      <AiExamples examples={EXAMPLES} disabled={busy} onPick={setDescription} />
      <AiMore summary={classId ? `Context: ${className || 'a class'}${lessonName ? ' · ' + lessonName : ''}` : 'Use a class or lesson for context'}>
        <div className="aik-field-row">
          <AiField label="Class" optional hint="Uses the level and age of the class.">
            <ClassSelect value={classId} disabled={busy} classes={classes} first="No class" onChange={setClassId} />
          </AiField>
          {classId && <AiField label="Lesson" optional hint="The questions practise the language in the lesson.">
            <NSelect aria-label="Lesson" value={lessonId} disabled={busy} onChange={e => setLessonId(e.target.value)}><option value="">No lesson</option>{lessons.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</NSelect>
          </AiField>}
        </div>
      </AiMore>
      </div>
      {busy
        ? <AiLive live={live} {...suiteWork.game} classId={classId || undefined} className="is-small" />
        : <AiActions note={description.trim()?undefined:"Describe the questions or choose an example to begin."}><AiButton type="button" className="btn primary" disabled={!description.trim()} credits={1} uses="quiz" onClick={() => void create()}>Write questions</AiButton></AiActions>}
      {error && <AiNotice kind="error" action={() => void create()} actionDisabled={busy || !description.trim()}>{error} Your description is still here.</AiNotice>}
    </>}
    {draft && <AiDraft title={plural(draft.length, 'question')} meta={description.slice(0, 80)} actions={<>
      <button type="button" className="btn primary" onClick={() => use(false)}>{existingCount ? 'Replace my questions' : 'Use these questions'}</button>
      {existingCount > 0 && <button type="button" className="btn" onClick={() => use(true)}>Add to my questions</button>}
      <AiButton type="button" className="btn" disabled={busy} credits={1} uses="quiz" onClick={() => { setDraft(null); void create(); }}>Write another set</AiButton>
      <button type="button" className="btn link" onClick={() => setDraft(null)}>Discard</button>
    </>} note={existingCount > 0 ? `You already have ${plural(existingCount, 'question')}. Replace ${existingCount === 1 ? 'that one' : 'them'}, or add these at the end. You can edit everything before you save.` : 'You can edit every question before you save.'}>
      <ol className="aik-items">{draft.map(r => <li key={r.id}><span>{r.prompt}<br /><span className="aik-item-answer">{r.answer}</span>{r.choices.length > 0 && <p className="aik-item-sub">Other options: {r.choices.join(' · ')}</p>}</span></li>)}</ol>
    </AiDraft>}
    {done && <AiNotice kind="success" onDismiss={() => setDone('')}>{done}</AiNotice>}
    <AiFootnote>Only your description is sent, with the class level and lesson text if you choose them. Learners’ names are never sent.</AiFootnote>
  </section>;
}

export const QuizDraft = teacherPanel(QuizDraftPanel);
