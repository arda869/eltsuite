import { useEffect, useMemo, useRef, useState } from 'react';
import { asHandedIn } from '../lib/versions';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { AiButton } from '../components/AiMark';
import { PageFrame } from '../components/PageFrame';
import { TopBar } from '../components/TopBar';
import { CheckQueue, type CheckRow } from '../feedback/CheckQueue';
import { ClassMistakes } from '../feedback/ClassMistakes';
import { markOpened, useChecks, type FeedbackCheck } from '../feedback/checks';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { useLearners } from '../lib/learners';
import { groupOf, namesOf } from '../lib/markWork';
import { groupKey } from '../lib/needs';
import type { AnswerDoc, Task } from '../lib/tasks';
import { MainNav } from '../pages/ColleaguesPage';
import { inExam, sendBack, suggest, useSuggestions, useTaskChecks } from './checks';
import { lengthOf, markWords, nodeOf, sayOf, type SayAnswer, type SayAttrs, type SentTry, type SayBack, type Suggested } from './model';
import { backOf, draftMissing, draftOf, keptOwn, OnlyForYou, refused, SayReview, type Draft } from './SayReview';
import { sayRows } from './summary';
import './pronunciation.css';

// Everyone's recordings for one pronunciation practice, in the queue every tool uses (src/feedback/CheckQueue.tsx). The
// teacher opens one, listens, and sends. Only a suggestion with nothing unsure in it can go from the list.

type Held = FeedbackCheck<{ file: string }, Partial<Draft>>;
type One = { uid: string; uids: string[]; name: string; who: string; answer: AnswerDoc; last: SentTry; says: SayBack[]; sent?: SayBack; s?: Suggested; held?: Held };

/** What would go now from the list, or null when nobody has suggested or changed anything. */
const draftFor = (o: One, a: SayAttrs): Draft | null => (o.held && o.s?.status === 'ready' ? { ...draftOf(o.s, a), ...o.held.edit } : null);
const lines = (b: SayBack) => <>{b.words && <span>{b.words.map((x) => `${x.word}: ${x.ok ? 'clear' : 'not yet'}`).join(', ')}</span>}{b.clear && <span>{b.clear}</span>}{b.work.map((x, i) => <span key={i}>{x.text}</span>)}</>;
export function sayRow(o: One, a: SayAttrs): CheckRow {
  const d = draftFor(o, a), mark = a.feedback.kind === 'mark', lack = d ? draftMissing(d, markWords(a), mark) : '', b = o.sent ?? (d ? backOf(d, a, o.s, o.last.id, false) : null), of = b?.words?.length ?? 0;
  return {
    id: o.uid, uid: o.uid, name: o.name, state: o.sent ? 'given' : d ? 'waiting' : 'none', opened: !!o.held?.opened && !lack,
    reasons: o.sent ? [] : d ? (lack ? [d.work.some((p) => p.ask && !p.out) ? 'Not sure. Please listen' : mark ? 'You say which words were clear' : 'Nothing written yet'] : o.s?.clear?.unproven && !o.held?.opened ? ['Not sure. Please listen'] : []) : o.s?.poor ? ['We couldn’t hear this well'] : [],
    mark: mark && of && (o.sent || !lack) ? `${b!.words!.filter((x) => x.ok).length} of ${of}` : undefined,
    brief: b ? lines(b) : <span>{o.says.length ? 'A new recording' : 'A recording'}{o.last.secs ? `, ${lengthOf(o.last.secs)}` : ''}</span>,
  };
}

export function SayCheck() {
  const { classId = '', itemId = '', taskId = '', nodeId = '' } = useParams(), [params, setParams] = useSearchParams(), navigate = useNavigate();
  const [c, setC] = useState<ClassDoc | null>(), [lesson, setLesson] = useState(''), [task, setTask] = useState<Task | null>(), [answers, setAnswers] = useState<AnswerDoc[]>(), [failed, setFailed] = useState(false), learners = useLearners(classId);
  useEffect(() => {
    const no = () => setFailed(true), stops = [
      onSnapshot(doc(db, 'classes', classId), (s) => setC(s.exists() ? ({ id: s.id, ...s.data() } as ClassDoc) : null), no),
      onSnapshot(doc(db, 'classes', classId, 'items', itemId), (s) => setLesson(String(s.data()?.title ?? '')), no),
      onSnapshot(doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId), (s) => setTask(s.exists() ? ({ id: s.id, ...s.data() } as Task) : null), no),
      onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', taskId)), (s) => setAnswers(s.docs.map((d) => asHandedIn(d.data() as AnswerDoc))), no),
    ];
    return () => stops.forEach((x) => x());
  }, [classId, itemId, taskId]);
  const tries = useTaskChecks(classId, taskId, nodeId), { checks, failed: noChecks } = useChecks<{ file: string }, Partial<Draft>>(classId, `say_${taskId}_${nodeId}`), can = useSuggestions();
  const node = useMemo(() => nodeOf(task?.content, nodeId), [task, nodeId]), a = useMemo(() => sayOf(node?.attrs), [node]);
  const all = useMemo<One[]>(() => {
    const seen = new Set<string>(), people = learners ?? [];
    return (answers ?? []).flatMap((x) => {
      const l = people.find((p) => p.authUid === x.learnerUid), last = (x.responses?.[nodeId] as unknown as SayAnswer | undefined)?.files?.at(-1), group = groupOf(answers!, x, people), key = group && groupKey(x);
      if (!l || !last || (key && seen.has(key))) return [];
      if (key) seen.add(key);
      const says = x.marks?.[nodeId]?.say ?? [], held = (checks ?? []).find((h) => h.uid === x.learnerUid && h.draft.file === last.id);
      return [{ uid: x.learnerUid, uids: group ? group.people.map((p) => p.authUid!) : [x.learnerUid], name: group?.name ?? l.displayName, who: group ? namesOf(group) : l.displayName.split(' ')[0], answer: x, last, says, sent: says.find((b) => b.file === last.id), s: tries[x.learnerUid]?.[last.id], held }];
    }).sort((x, y) => x.name.localeCompare(y.name));
  }, [answers, learners, checks, tries, nodeId]);
  const open = params.get('of'), now = all.find((o) => !!open && o.uids.includes(open)), sendOpen = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => { if (now?.held && !now.held.opened) void markOpened(classId, now.held.id); }, [now?.held?.id, now?.held?.opened, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (id: string | null) => setParams(id ? { of: id } : {}, { replace: !!open && !!id });
  const [asking, setAsking] = useState<{ done: number; of: number } | null>(null), [note, setNote] = useState(''), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const waiting = all.filter((o) => !o.sent && (!o.s || o.s.status === 'failed') && !keptOwn(classId, o.last.id));
  const everyone = async () => {
    setNote(''); let failedOnes = 0;
    const list = [...waiting];
    for (let i = 0; i < list.length && alive.current; i++) { setAsking({ done: i, of: list.length }); try { await suggest({ classId, taskId, learnerUid: list[i].uid, nodeId }, list[i].last.id); } catch (e) { failedOnes += 1; if ((e as { code?: string }).code === 'functions/resource-exhausted') { setNote((e as Error).message); break; } } }
    if (!alive.current) return;
    setAsking(null); if (failedOnes) setNote((n) => n || `We couldn’t listen to ${failedOnes === 1 ? 'one recording' : `${failedOnes} recordings`}. Please listen yourself, or try again.`);
  };
  const send = async (ids: string[]) => {
    if (now && ids.length === 1 && ids[0] === now.uid && sendOpen.current) return sendOpen.current();
    const jobs = ids.map((id) => {
      const o = all.find((x) => x.uid === id)!, d = draftFor(o, a), lack = d ? draftMissing(d, markWords(a), a.feedback.kind === 'mark') : 'Listen to it first.';
      if (!d || lack) throw refused(lack);
      return { o, d };
    });
    for (const { o, d } of jobs) {
      const back = backOf(d, a, o.s, o.last.id, d.again && !(await inExam({ classId, taskId, nodeId, learnerUid: o.uid }, itemId))), was = o.answer.corrections?.[nodeId]?.status;
      for (const learnerUid of o.uids) await sendBack({ classId, taskId, nodeId, learnerUid }, itemId, o.says, back, was === 'resubmitted' || was === 'open', learnerUid === o.uid ? o.held?.id : undefined);
    }
  };
  // What to work on, from what was sent. A suggestion nobody has checked is not counted.
  const summed = useMemo(() => sayRows(all.map((o) => ({ uid: o.uid, name: o.name, say: o.says }))), [all]);
  const gone = c === null || task === null || (task && !node), missing = (learners ?? []).filter((l) => l.authUid && !all.some((o) => o.uids.includes(l.authUid!))).sort((x, y) => x.displayName.localeCompare(y.displayName));
  return (
    <div className="shell k-check">
      <TopBar app="pronunciation" title={task?.title || 'Recordings to check'} path={[...(c ? [{ label: c.name, to: `/class/${classId}` }] : [{ label: 'Pronunciation', to: '/pronunciation' }]), ...(lesson && lesson !== task?.title ? [{ label: lesson, to: `/class/${classId}/lesson/${itemId}` }] : [])]}><MainNav on="" /></TopBar>
      <PageFrame kind="plain" label="Recordings to check">
        {gone ? <div className="empty"><strong>We can’t open this</strong><p>The practice may have been deleted, or it belongs to another class.</p><button type="button" className="btn" onClick={() => navigate(`/class/${classId}`)}>Go to the class</button></div>
          : failed || noChecks ? <p role="alert">We couldn’t load the recordings. Check your connection and open this page again.</p>
          : !c || !task || !learners || !answers || !checks ? <p role="status">One moment…</p>
          : <CheckQueue rows={all.map((o) => sayRow(o, a))} one="recording" many="recordings" still="Still to listen to" open={now?.uid ?? null} onOpen={go} onSend={send} own
              tools={all.length > 0 && <div className="wfr-ask">
                {can?.ready && waiting.length > 0 && <><AiButton type="button" className="btn" disabled={!!asking} onClick={() => void everyone()}>{asking ? `Listening to ${asking.done + 1} of ${asking.of}…` : waiting.length === 1 ? 'Suggest feedback' : `Suggest feedback for ${waiting.length} recordings`}</AiButton><p>You check each one before you send it.</p></>}
                {can && !can.ready && <p>Suggested feedback isn’t switched on yet. Open a recording, listen, then write what you want to say. Everything else works.</p>}
                {note && <p role="alert">{note}</p>}
                {missing.length > 0 && <p>Not recorded yet: {missing.map((l) => l.displayName).join(', ')}</p>}
              </div>}
              aside={summed.length > 0 ? <ClassMistakes rows={summed} many="recordings" what="What to work on" onOpen={go} /> : undefined}>
              {now && <div className="chw sy-check" key={now.uid}>
                <section className="chw-left" aria-label={now.who}><SayReview {...{ classId, itemId, taskId, nodeId }} attrs={node!.attrs ?? {}} answer={now.answer} uids={now.uids} who={now.who} queue={sendOpen} /></section>
                <div className="chw-side"><OnlyForYou {...{ classId, taskId, nodeId }} learnerUid={now.uid} who={now.who} fileId={now.last.id} words={markWords(a)} a={a} /></div>
              </div>}
            </CheckQueue>}
      </PageFrame>
    </div>
  );
}
