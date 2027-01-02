import { MARKING_AGAIN } from '../lib/markingAgain';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { said } from '../lib/said';
import { onDevice } from '../devices/base/where';
import { isLate } from '../../functions/learning/late.js';
import { dayAndTime, time } from '../lib/days';
import { serverNow, useServerOffset } from '../lib/serverTime';
import { cityOf, localZone } from '../lib/tz';
import { PageFrame } from '../components/PageFrame';
import { joinLiveLesson, VideoButton } from '../components/VideoCall';
import { noVideoUntil, NO_VIDEO_LEARNER } from '../lib/videoStop';
import { SharedRecordings } from '../components/Recordings';
import { cancelledIn, comingUp, isNow, titleOf, useClassSessions, whenText as sessionWhen } from '../lib/sessions';
import { external, joinText, joinUrl, videoLabel } from '../lib/meetings';
import { tr, useClassTerms } from '../lib/terms';
import { AccountNudge } from '../components/AccountNudge';
import { fetchLearnerLesson, fetchNextPage } from '../lib/fetchAhead';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, doc, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { AnnouncementBoard } from '../components/AnnouncementBoard';
import { useMyRecaps } from '../lib/recap';
import { LearnerBar } from '../components/LearnerBar';
import { PhoneHead, usePhone } from '../components/phone';
import { Full } from '../flash/Full';
import './learner-home-phone.css';
import { CoverArt } from '../components/Covers';
import { isProxyTab } from '../lib/proxy';
import { useMyClassChats } from '../messages/classChat/useClassChats';
import { discussionIsOn, useThreads, useUnreadThreads } from '../lib/discussion';
import { messageRules, useOrgShown } from '../lib/classRules';
import { useMyExtraTime } from '../lib/exam';
import { useMySupport } from '../lib/support';
import { minutesFor } from '../../functions/learning/extra-time.js';
import { CLASS_OVER, classIsOver, type ClassDoc, type Item, type Topic } from '../lib/classes';
import { NOT_IN_CLASS } from '../lib/joining';
import { miniLookOf, strongAccent } from '../lib/lessonStyle';
import { onGamePhone } from '../minigames/phone/phone';
import { dueText, shownItems, whatNext } from '../lib/lessonOpen';
import { theme } from '../lib/themes';
import { hadIn, isLive, joinTo, liveRef, type LiveState } from '../lib/live';
import { useMyNotes, useNotebook, type Entry } from '../lib/notebook';
import { Practise, dueWordCount, useFlash } from '../components/Practise';
import { copyBackAt } from '../lib/needs';
import { useNewFeedback } from '../lib/newFeedback';
import { mistakesDue, useMistakes } from '../lib/mistakes';
import { usePresenceBeat } from '../lib/presenceBeat';
import { NoticeToasts } from '../components/NoticeToasts';
import { AnnouncementCards } from '../components/AnnouncementCards';
import { LiveWho } from '../components/LiveWho';
import { AvatarPicker } from '../components/AvatarPicker';
import { useOpenCall } from '../lib/calls';
import { ItemTile } from '../components/LessonModeSwitch';
import { hostOf } from '../editor/linkUrl';
import { AskLearner } from '../beside/AskCard';
import { NoteText } from '../beside/noteText';
import { examWord, GROUP_LABEL, GROUP_ONE, groupOf, GROUPS, isAlone, isWork, isSelfPractice, kindLine, toolOf, type Group } from '../lib/itemKind';
import { hasVideoRoom, learnersOpenIt, modeOfItem } from '../lib/lessonMode';
import { useOf } from '../flash/deck';
import { DEFAULT_DONE, learnerStatus, type LearnerRecord } from '../flash/classReport';
import { hasTeacher } from '../../functions/orgs/no-teacher.js';
import { allSent, toCorrect } from '../lib/toCorrect';
import { keptPlace } from '../lib/livePlace';
import { tidy } from '../lib/lessonEnd';
import { reviewPlan } from '../flash/review';
import { itemResult, learnerStatusText, isIn, nowPct, pointsOf, useMyAnswersState, type ItemResult, type Status } from '../lib/reports';
import { says, tasksSay, type WorkUnit } from '../lib/lessonWork';
import { UiIcon } from '../components/UiIcon';
import { newHere } from '../lib/openedHere';
import { firstToDo, learnerCount, lessonMark, useReadUnits, type LessonMark } from '../lib/learnerCount';
import { shortDay } from '../pdf/given/words';
import { answerPath } from '../surveys/store';
import { begunHere } from '../surveys/unsentPlaces';
import { useClassAsks } from '../surveys/useClassAsks';
import { PdfTile } from '../pdf/given/PdfTile';

// A learner's games, on a phone: its code comes with the first look at it.
const GamesShelf = lazy(() => import('../components/GamesShelf').then((m) => ({ default: m.GamesShelf })));

function whenText(at: number) {
  return at < serverNow() ? `Started at ${time(at)}` : dayAndTime(at, serverNow());
}

/** A lesson begun before lessons said what there is to do in them: its tasks are read, so it is counted as the others are. */
function ReadUnits({ classId, item, learnerId, onRead }: { classId: string; item: Item; learnerId: string; onRead: (id: string, units: WorkUnit[]) => void }) {
  const units = useReadUnits(classId, item, learnerId), now = JSON.stringify(units);
  useEffect(() => { if (units) onRead(item.id, units); }, [now, item.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** “Done”, “3 of 5 done” or “New” beside a lesson. */
const Mark = ({ m, late }: { m: LessonMark; late?: boolean }) => m.text ? <span className={`lh-mark is-${m.state}`}>{m.state === 'done' && <UiIcon name="check" size={14} />}{m.text}{late ? ' · late' : ''}</span> : null;

/** The time a test gives this learner: its own, with the extra time the teacher gave them in it or always. */
function MyMinutes({ classId, item, learnerId }: { classId: string; item: Item; learnerId: string }) {
  const here = useMyExtraTime(classId, `i_${item.id}`, learnerId), always = useMySupport()?.extra;
  return here === undefined ? null : <span className="hint">{minutesFor(item.exam!.minutes, here ?? (always ? { percent: always } : null))} min</span>;
}

/** More things to do than this are behind “Show all”. */
const TODO_MOST = 6;

export function LearnerHome({ classId, name }: { classId: string; name: string }) {
  const { user, profile } = useAuth();
  useClassTerms(classId);
  useServerOffset();
  usePresenceBeat(classId, user?.uid, { name, learnerId: profile?.role === 'learner' ? profile.learnerId : '', itemId: '', taskId: '', avatar: profile?.avatar });
  const navigate = useNavigate();
  const [c, setC] = useState<ClassDoc | null | undefined>(() => lastKnown(`learner class ${classId}`));
  const [topicsData, setTopics] = useState<Topic[] | null>(() => lastKnown(`learner topics ${classId}`) ?? null);
  const [itemsData, setItems] = useState<Item[] | null>(() => lastKnown(`learner items ${classId}`) ?? null);
  const [loadError, setLoadError] = useState(false);
  const topics = topicsData ?? [];
  const items = itemsData ?? [];
  // First visit: invite the learner to choose a picture.
  const inCall = !!useOpenCall(); // a picture can wait until the call is over
  const [askPicture, setAskPicture] = useState(() => {
    if (isProxyTab() || onDevice) return false; // a teacher viewing as the learner is not asked to choose their picture
    try { return sessionStorage.getItem(`ll.pictureLater:${user?.uid ?? ''}`) !== '1'; }
    catch { return true; }
  });
  const closePicture = () => {
    try { sessionStorage.setItem(`ll.pictureLater:${user?.uid ?? ''}`, '1'); } catch { /* keep the choice for this screen */ }
    setAskPicture(false);
  };
  const [live, setLiveState] = useState<LiveState | null | undefined>(undefined);
  // Never over a live lesson, where Join is what matters: it goes when a lesson starts and comes back when the lesson is over.
  const inLesson = live === undefined || isLive(live);
  // A lesson is what they open next: its code comes once their lessons are here and the page is still, not before. Not on a connection that saves data.
  const here = !!items.length;
  useEffect(() => (here ? fetchNextPage(fetchLearnerLesson) : undefined), [here]);

  useEffect(() => {
    setC(lastKnown(`learner class ${classId}`));
    setTopics(lastKnown(`learner topics ${classId}`) ?? null);
    setItems(lastKnown(`learner items ${classId}`) ?? null);
    setLoadError(false);
    // What can't be read any more isn't shown from memory either.
    const gone = () => { for (const k of ['class', 'topics', 'items']) keepKnown(`learner ${k} ${classId}`, undefined); setLoadError(true); };
    const unsubs = [
      onSnapshot(doc(db, 'classes', classId), (s) => setC(keepKnown(`learner class ${classId}`, s.exists() ? ({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }) : null)), gone),
      onSnapshot(query(collection(db, 'classes', classId, 'topics'), where('hidden', '==', false)), (s) => setTopics(keepKnown(`learner topics ${classId}`, s.docs.map((d) => ({ id: d.id, ...d.data() }) as Topic))), gone),
      onSnapshot(query(collection(db, 'classes', classId, 'items'), where('hidden', '==', false)), (s) => setItems(keepKnown(`learner items ${classId}`, s.docs.map((d) => ({ id: d.id, ...d.data() }) as Item))), gone),
    ];
    unsubs.push(onSnapshot(liveRef(classId), (s) => setLiveState(s.exists() ? (s.data() as LiveState) : null), () => setLiveState((was) => was ?? null)));
    return () => unsubs.forEach((u) => u());
  }, [classId]);

  // On a phone the lessons have a place of their own in the bar.
  const [params, setParams] = useSearchParams(), shelf = onGamePhone(), onGames = shelf && !classIsOver(c) && params.get('part') === 'games', phone = usePhone(), onlyLessons = phone && params.get('show') === 'lessons';
  const t = theme(c?.themeColor);
  const teacherName = hasTeacher(c) ? (c as (ClassDoc & { teacherName?: string }) | null)?.teacherName : undefined;
  // An archived class: nothing to do, practise or come to any more. What they did, and what was written on it, stays to read.
  const classOver = classIsOver(c);
  const learnerId = profile?.role === 'learner' ? profile.learnerId : undefined;
  const { list: answers, loaded: answersLoaded, error: answersError } = useMyAnswersState(classId, user?.uid, false, '', true);
  const visible = shownItems(items, topics, learnerId, answers);
  const teachers = c ? [c.teacherId, ...Object.keys(c.coTeachers ?? {}), ...Object.keys(c.coverTeachers ?? {})] : [];
  // A lesson with printouts is done on paper in class: it shows its name and date, and doesn't open. A
  // learner who answered it on screen before can still open their answers.
  const onPaper = (i: Item) => !learnersOpenIt(modeOfItem(i)) && !answers.some((a) => a.itemId === i.id) && !(isLive(live) && live!.itemId === i.id);
  const lockedItem = (i: Item) => i.locked || !!topics.find((tp) => tp.id === i.topicId)?.locked;
  // The open list is in the address, so leaving a self-practice or a game comes back to the list it is in.
  const setPart = (part: Group | 'games') => setParams((p) => { const n = new URLSearchParams(p); if (part !== 'lesson') n.set('part', part); else n.delete('part'); return n; }, { replace: true });
  const section = GROUPS.find((g) => g === params.get('part')) ?? 'lesson';
  const asks = useClassAsks(classId, visible.flatMap((i) => (i.tool === 'survey' && i.survey?.survey ? [i.survey.survey] : [])), profile?.role === 'learner');
  const tagged = useTaggedWords(classId, profile?.role === 'learner' ? user?.uid ?? '' : '');
  const [practising, setPractising] = useState<'cards' | 'review' | null>(null);
  const recaps = useMyRecaps(classId, user?.uid);
  useMyClassChats(learnerId, c && !isProxyTab() && !c.session && messageRules(c).chat ? classId : undefined);
  const talks = discussionIsOn(c, useOrgShown(c?.org));
  const threads = useThreads(talks ? classId : '', user && profile?.role === 'learner' ? { uid: user.uid, name: profile.displayName, learnerId: profile.learnerId, teacher: false } : null);
  const unreadThreads = useUnreadThreads(classId, threads, user?.uid);
  // What the teacher wrote on their work and they haven't read, in lessons they can open.
  const fresh = useNewFeedback(profile?.role === 'learner' ? classId : '', user?.uid, answers).list.filter((f) => visible.some((i) => i.id === f.itemId && !lockedItem(i) && !onPaper(i)));
  const toReadMark = (i: Item) => fresh.some((f) => f.itemId === i.id) && <Mark m={{ state: 'new', text: 'Feedback to read' }} />;
  const inSection = visible.filter((i) => groupOf(i) === section);
  const groups = [
    ...[...topics].filter((tp) => !tp.hidden).sort((a, b) => a.order - b.order).map((tp) => ({ tp, list: inSection.filter((i) => i.topicId === tp.id).sort((a, b) => a.order - b.order) })),
    { tp: { id: '_none', name: 'Other', order: 9999 } as Topic, list: inSection.filter((i) => !i.topicId || !topics.some((tp) => tp.id === i.topicId)).sort((a, b) => a.order - b.order) },
  ].filter((g) => g.list.length > 0);
  // Writing the teacher asked them to correct: it waits under To do until the corrections are sent.
  const sentBack = classOver ? [] : answers.flatMap((a) => { const i = visible.find((x) => x.id === a.itemId && !lockedItem(x) && !onPaper(x)), qid = toCorrect(a)[0]; return i && qid ? [{ i, taskId: a.taskId, qid }] : []; });
  const isBack = (i: Item) => sentBack.some((x) => x.i.id === i.id);
  const decks = useMyDecks(classId, user?.uid, visible);
  // A PDF the teacher gave the class has its own card: what is still to do first, and what was handed in for a week.
  // One count for the lists, Carry on, To do and My progress, the same as the end of the lesson gives (lib/learnerCount).
  const [read, setRead] = useState<Record<string, WorkUnit[]>>({});
  const inWords = (i: Item) => i.type === 'exam' || i.type === 'flashcards' || !!i.givenPdf;
  /** A self-practice with no tasks yet, or not known yet to have any: nothing to offer. */
  const empty = (i: Item) => i.taskCount === 0 || countOf(i)?.of === 0 || (i.type !== 'lesson' && !inWords(i) && i.taskCount === undefined && !countOf(i));
  const countOf = (i: Item) => (inWords(i) ? null : learnerCount(i, answers, learnerId ?? '', read[i.id]));
  // One thing on its own isn’t counted (“0 of 1 done”): it is started, and a game is played.
  const markOf = (i: Item, r: ItemResult): LessonMark => {
    if (isBack(i)) return { state: 'part', text: 'To correct' };
    const m = lessonMark(r, countOf(i)), tool = toolOf(i);
    if (classOver && m.state === 'new') return { state: 'new', text: '' };
    // Nothing to answer in it: New until it is opened.
    if (!m.text && r.status === 'not-started' && !classOver && user && newHere(user.uid, classId, i)) return { state: 'new', text: 'New' };
    return tool && m.state === 'part' ? { ...m, text: 'Started' } : tool === 'minigame' && m.state === 'done' ? { ...m, text: 'Played' } : m;
  };
  // A set to practise on your own says New until it is opened or started; how far it is, is said beside its name.
  const newSet = (i: Item) => !classOver && i.type === 'flashcards' && !!user && (!decks?.[i.id] || decks[i.id].status === 'not-started') && !i.due && newHere(user.uid, classId, i) && <Mark m={{ state: 'new', text: 'New' }} />;
  const finished = (i: Item, r: ItemResult) => !isBack(i) && (inWords(i) ? isIn(r.status) : markOf(i, r).state === 'done');
  // Every self-practice and exam that isn't done: the ones with a date first, soonest first, then the ones without one or more
  // than a week late. What is finished is under Work you've done, late or not. Work sent back has a row of its own.
  const dated = (i: Item) => !!i.due && (i.type === 'homework' || i.type === 'exam' || i.due > Date.now() - 7 * 86400000);
  const todo = classOver ? [] : visible
    .filter((i) => !i.givenPdf && !isBack(i) && (isSelfPractice(i.type) || i.type === 'exam') && (i.type === 'flashcards' ? !!i.due || !!decks?.[i.id] : !empty(i)))
    .map((i) => { const r = itemResult(i, answers, learnerId); return { i, r: i.type === 'flashcards' && decks?.[i.id] ? { ...r, status: decks[i.id].status } : r }; })
    .filter(({ i, r }) => !finished(i, r))
    .sort((a, b) => Number(dated(b.i)) - Number(dated(a.i)) || (dated(a.i) ? a.i.due! - b.i.due! : 0));
  const fromTeacher = classOver ? [] : visible.filter((i) => i.givenPdf && !lockedItem(i)).map((i) => ({ i, r: itemResult(i, answers, learnerId), back: Math.max(0, ...answers.filter((a) => a.itemId === i.id).map(copyBackAt)), at: answers.find((a) => a.itemId === i.id)?.updatedAt?.toMillis?.() ?? 0 })).map((x) => ({ ...x, at: Math.max(x.at, x.back) }))
    .map((x) => ({ ...x, done: x.r.status === 'submitted' || x.r.status === 'marked' })).filter((x) => !x.done || Date.now() - x.at < 7 * 86400000)
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.done ? b.at - a.at : (a.i.due ?? Infinity) - (b.i.due ?? Infinity)));
  const firstName = name.split(' ')[0];
  // Progress: lessons worked on and where to carry on. Scores stay in teacher reports.
  const lessons = visible.filter((i) => i.type === 'lesson' && !onPaper(i) && countOf(i)?.of !== 0);
  const lessonsDone = lessons.filter((i) => finished(i, itemResult(i, answers, learnerId))).length;
  // Work already done, newest first, so a learner can open it again and read what the teacher wrote.
  const lastAt = (id: string) => Math.max(0, ...answers.filter((a) => a.itemId === id).map((a) => a.updatedAt?.toMillis?.() ?? 0));
  const past = visible
    .filter((i) => isWork(i) && !onPaper(i) && !lockedItem(i) && i.type !== 'flashcards')
    .map((i) => ({ i, r: itemResult(i, answers, learnerId), at: lastAt(i.id) }))
    .filter(({ i, r }) => !isBack(i) && (isIn(r.status) || finished(i, r)))
    .sort((a, b) => b.at - a.at);
  const [allPast, setAllPast] = useState(false), [allTodo, setAllTodo] = useState(false);
  // The one thing to do next, from everything they can open and do on their own. A lesson planned for later waits for its day.
  const madeAt = (i: Item) => i.schedule?.at ?? (i as { createdAt?: { toMillis?: () => number } }).createdAt?.toMillis?.() ?? 0;
  const work = visible.filter((i) => isWork(i) && !isBack(i) && !onPaper(i) && !lockedItem(i) && (i.type === 'flashcards' ? decks?.[i.id] : !empty(i))).map((i) => {
    const r = itemResult(i, answers, learnerId), status = i.type === 'flashcards' ? decks![i.id].status : finished(i, r) ? 'submitted' as const : r.status;
    return { i, r, status, due: i.givenPdf || dated(i) ? i.due : null, at: lastAt(i.id), made: madeAt(i) };
  });
  // A survey the class is asked is something to do too: in its own row, or one of its own when it was sent without one.
  const askOf = (i: Item) => (i.tool === 'survey' ? asks.find((a) => a.id === i.survey?.survey) : undefined);
  const begun = (a: (typeof asks)[number]) => a.open && !a.done && begunHere(a.id, user?.uid, a.round);
  const openRow = visible.filter((i) => i.tool === 'survey' && !lockedItem(i)), bare: Item[] = asks.filter((a) => a.direct && !openRow.some((i) => i.survey?.survey === a.id)).map((a) => ({ id: `survey:${a.id}`, title: a.title, type: 'material', tool: 'survey', topicId: null, order: -a.at, survey: { survey: a.id } }) as unknown as Item);
  const pathOf = (i: Item) => (i.id.startsWith('survey:') ? answerPath(i.id.slice(7), classId) : `/learn/${i.id}`);
  const askMark = (i: Item): LessonMark | null => { const a = askOf(i); return a ? a.done ? { state: 'done', text: 'Done' } : begun(a) ? { state: 'part', text: 'You’ve started this' } : { state: 'new', text: 'New' } : null; };
  for (const i of [...openRow, ...bare]) { const a = askOf(i); if (a && (a.open || a.done)) work.push({ i, r: itemResult(i, [], learnerId), status: a.done ? 'submitted' : begun(a) ? 'in-progress' : 'not-started', due: null, at: 0, made: a.at }); }
  // Carry on goes to the task they were in, in this tab; otherwise to the first one not done yet.
  const carryTo = (i: Item, status: string) => {
    const open = status === 'in-progress' && !inWords(i) && !keptPlace(user?.uid, i.id) ? firstToDo(i, answers, learnerId ?? '', read[i.id]) : '';
    return pathOf(i) + (open ? `?task=${encodeURIComponent(open)}` : '');
  };
  // The page at the end of a lesson has what they got and what their teacher wrote. An exam or a word set has its own.
  const doneAt = (i: Item) => pathOf(i) + (i.type === 'exam' || inWords(i) || i.id.startsWith('survey:') || i.tool ? '' : '?end');
  // Only what their teacher marked by hand, which the task itself shows too; what the app checked is on the page.
  const gotOf = (i: Item, r: ItemResult) => { const p = r.held || r.marking ? null : pointsOf(allSent(answers).filter((a) => a.itemId === i.id).map((a) => ({ ...a, score: 0, total: 0, blank: {} }))); return p?.total ? `Marked · ${tidy(p.score)} of ${tidy(p.total)} points` : ''; };
  const nextUp = classOver ? null : whatNext(work.filter((w) => w.status !== 'not-started' || w.i.type !== 'lesson' || !(w.i.schedule?.at && w.i.schedule.at > serverNow())));
  const allDone = !classOver && !nextUp && !sentBack.length && !!decks && work.some((w) => isIn(w.status));
  // The newest begun and not saying what is in them: an older one is counted by its number of tasks.
  const toRead = visible.filter((i) => isWork(i) && !inWords(i) && !says(i) && !onPaper(i) && !lockedItem(i) && (itemResult(i, answers, learnerId).status === 'in-progress' || (i.type !== 'lesson' && i.taskCount === undefined))).sort((a, b) => lastAt(b.id) - lastAt(a.id)).slice(0, 24);
  const latestThreads = threads.filter((x) => x.approved && !x.hidden).slice(0, 3);
  const liveNow = isLive(live) ? items.find((i) => i.id === live!.itemId) : undefined;
  // What comes next, the same as the teacher sees: a time in the timetable with its lesson, and its video room when it is
  // online, or a lesson with a time of its own. Only lessons shown to learners. In the learner's own time zone.
  const sessions = useClassSessions(classId);
  const next = classOver ? undefined : comingUp(sessions, { [classId ?? '']: visible }, undefined, undefined, { [classId ?? '']: hadIn(live) })[0], nextSession = next?.o, nextLesson = next?.item;
  // A class that would be before it, or soon, and is cancelled: nobody waits for it.
  const off = classOver ? undefined : cancelledIn(sessions, Date.now(), Math.min(next?.at ?? Infinity, Date.now() + 14 * 864e5))[0];
  const soon = !!nextLesson && next!.at - Date.now() < 15 * 60000;
  const showCall = !classOver && !!c?.meeting?.url && (c.meeting.visibility === 'always' || (!!liveNow && hasVideoRoom(modeOfItem(liveNow))) || (c.meeting.visibility === 'before15' && soon && !!nextLesson && hasVideoRoom(modeOfItem(nextLesson))));
  // Only an online lesson has a call; a link the teacher typed for one lesson always shows.
  const nextOnline = !!nextLesson && hasVideoRoom(modeOfItem(nextLesson));
  const nextLink = nextLesson?.schedule?.url || (nextOnline && c?.meeting?.url && (c.meeting.visibility === 'always' || soon) ? c.meeting.url : '');

  if (loadError || answersError || c === null) {
    return <main className="shell" role="alert" style={{ padding: '40px' }}>We couldn’t load your class. Check your connection and refresh this page.</main>;
  }
  if (c === undefined || topicsData === null || itemsData === null || !answersLoaded) {
    return <main className="shell" role="status" style={{ padding: '40px' }}>Loading your class…</main>;
  }

  const lists = (
    <>
          <nav className="tabs home-tabs" aria-label="Sections">
            {GROUPS.map((t) => {
              const n = [...visible.filter((i) => (isWork(i) || askOf(i)) && groupOf(i) === t), ...(t === 'lesson' ? bare : [])].length;
              if ((t === 'exam' || t === 'test') && !n) return null;
              return (
                <button key={t} className={section === t && !onGames ? 'on' : ''} onClick={() => setPart(t)}>
                  {GROUP_LABEL[t]} {n > 0 && <span className="count">{n}</span>}
                </button>
              );
            })}
            {shelf && !classOver && <button className={onGames ? 'on' : ''} onClick={() => setPart('games')}>Games</button>}
          </nav>
          {onGames ? <Suspense fallback={<p className="hint" role="status">One moment…</p>}><GamesShelf classId={classId} items={visible.filter((i) => isWork(i) && i.type !== 'exam' && i.type !== 'flashcards' && !i.givenPdf && !lockedItem(i) && !onPaper(i))} answers={answers} learnerId={learnerId ?? ''} look={miniLookOf(c)}
            me={learnerId && !isProxyTab() ? { key: learnerId, name, role: 'learner', classId, authUid: user?.uid } : null} /></Suspense> :
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {section === 'lesson' && bare.length > 0 && <div className="topic"><div className="topic-head"><span className="topic-name static">Surveys</span></div><ul className="items">{bare.map((i) => <li key={i.id} className="item"><ItemTile item={i} size="sm" label={false} />{askOf(i)!.open ? <Link to={pathOf(i)} className="title">{i.title}</Link> : <span className="title">{i.title}</span>}<span className="status">{kindLine(i)}</span><Mark m={askMark(i)!} /></li>)}</ul></div>}
            {groups.length === 0 ? bare.length > 0 && section === 'lesson' ? null : (
              <p className="sub" style={{ margin: 0 }}>
                {section === 'lesson' ? tr('No lessons yet. They’ll be here when your teacher shares them.') : `No ${GROUP_LABEL[section].toLowerCase()} yet.`}
              </p>
            ) : (
              groups.map(({ tp, list }) => (
                <div key={tp.id} className="topic">
                  {topics.length > 0 && (
                    <div className="topic-head">
                      <span className="topic-name static">{tp.name}</span>
                    </div>
                  )}
                  <ul className="items">
                    {list.map((i) => {
                      const r = itemResult(i, answers, learnerId), tool = toolOf(i), away = tool === 'link' && !i.video ? i.link?.url : undefined;
                      if (tool === 'note') return <li key={i.id} className="item is-note"><NoteText note={i.note} /></li>;
                      // One press answers it, here in the list.
                      if (i.ask && !lockedItem(i)) return <li key={i.id} className="item is-ask"><ItemTile item={i} size="sm" label={false} /><div className="bs-inlist"><Link to={`/learn/${i.id}`} className="title">{i.title}</Link>{user && <AskLearner c={c ?? null} item={i} me={{ uid: user.uid, learnerId: learnerId ?? '', name }} />}</div></li>;
                      return (
                        <li key={i.id} className={'item' + (lockedItem(i) ? ' is-locked' : '')}>
                          <ItemTile item={i} size="sm" label={!isAlone(i)} />
                          {onPaper(i) ? (
                            <span className="title paper-title">{i.title}</span>
                          ) : lockedItem(i) ? (
                            <span className="title locked-title" title={tr('Your teacher will open this soon')}>
                              {i.title}
                              <svg className="lock-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="locked">
                                <rect x="5" y="11" width="14" height="10" rx="2" />
                                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                              </svg>
                            </span>
                          ) : away ? (
                            <span className="bs-away"><a href={away} target="_blank" rel="noopener noreferrer" className="title">{i.title}</a><small>{`${i.link?.about ? `${i.link.about} ` : ''}Opens ${hostOf(away)}. It leaves ELT Suite.`}</small></span>
                          ) : (
                            <Link to={`/learn/${i.id}`} className="title">
                              {i.title}
                            </Link>
                          )}
                          <span className="status">
                            {isAlone(i) ? kindLine(i) : ''}
                            {i.type === 'lesson' && i.schedule?.at ? said(i.schedule.at, { weekday: 'short', day: 'numeric', month: 'short' }) + (onPaper(i) ? ' · On paper in class' : '') : onPaper(i) ? 'On paper in class' : ''}
                            {isAlone(i) && ((i.type === 'practice' && r.pct !== null && !i.givenPdf?.quiet) || (inWords(i) && r.status !== 'not-started')) ? ' · ' : ''}
                            {i.type === 'practice' && r.marking ? MARKING_AGAIN : i.type === 'practice' && r.pct !== null && !i.givenPdf?.quiet ? `Last: ${nowPct(r)}%` : inWords(i) && r.status !== 'not-started' ? learnerStatusText(i, r) : ''}
                          </span>
                          {/* When it has to be in, in place of “New”, until it is done. */}
                          {!!i.due && !classOver && !onPaper(i) && !finished(i, i.type === 'flashcards' && decks?.[i.id] ? { ...r, status: decks[i.id].status } : r) && <span className="lh-due">{dueText(i.due, serverNow())}</span>}
                          {toReadMark(i) || (!onPaper(i) && !lockedItem(i) && !inWords(i) && isWork(i) && !(i.due && markOf(i, r).state === 'new') && <Mark m={markOf(i, r)} />)}
                          {!lockedItem(i) && !onPaper(i) && newSet(i)}
                          {!lockedItem(i) && !(classOver && askMark(i)?.state === 'new') && askMark(i) && <Mark m={askMark(i)!} />}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </section>}
    </>
  );
  const words = !classOver && user && profile?.role === 'learner' && <MyWords teachers={teachers} classId={classId} uid={user.uid} name={profile.displayName} learnerId={profile.learnerId} sets={visible.filter((i) => i.type === 'flashcards' && !lockedItem(i))} decks={decks} tagged={tagged} open={!!practising} onOpen={() => setPractising('cards')} onMistakes={() => setPractising('review')} />;
  const talk = talks && latestThreads.length > 0 && <section className="lh-card">
              <span className="row-between">
                <h2>Discussion</h2>
                <Link className="btn link small" to="/discuss">
                  Open{unreadThreads ? ` · ${unreadThreads} new` : ''}
                </Link>
              </span>
                <ul className="lh-threads">
                  {latestThreads.map((x) => (
                    <li key={x.id}>
                      <Link to={`/discuss/${x.id}`}>
                        <span>{x.title}</span>
                        <span className="hint">
                          {x.replyCount} {x.replyCount === 1 ? 'reply' : 'replies'}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
            </section>;
  // On a phone the lessons have a place of their own, so Home has only the three newest.
  const latest = visible.filter((i) => i.type === 'lesson' && !lockedItem(i) && !onPaper(i)).sort((a, b) => madeAt(b) - madeAt(a) || b.order - a.order).slice(0, 3);
  const newest = (
    <section className="lh-card lh-newest">
      <span className="row-between"><h2>Lessons</h2><Link className="btn link small" to="/?show=lessons">All lessons</Link></span>
      {latest.length ? <ul className="items">
        {latest.map((i) => <li key={i.id} className="item"><ItemTile item={i} size="sm" label={!isAlone(i)} /><Link to={`/learn/${i.id}`} className="title">{i.title}</Link>{toReadMark(i) || <Mark m={markOf(i, itemResult(i, answers, learnerId))} />}</li>)}
      </ul> : <span className="hint">{tr('No lessons yet. They’ll be here when your teacher shares them.')}</span>}
    </section>
  );
  // What to do now comes first: the class that is about to start, else the work they have begun.
  const classSoon = !!nextSession && isNow(nextSession, 15);
  const nextWhy = nextUp && [
    nextUp.i.type === 'exam' ? GROUP_ONE[groupOf(nextUp.i)] : nextUp.i.tool === 'survey' && 'Survey', nextUp.due ? dueText(nextUp.due, serverNow()) : nextUp.status === 'not-started' && 'New',
    nextUp.r.again ? learnerStatusText(nextUp.i, nextUp.r) : nextUp.status === 'in-progress' && (countOf(nextUp.i)?.of ? tasksSay(countOf(nextUp.i)!) : 'You’ve started this'),
  ].filter(Boolean).join(' · ');
  const nextCard = liveNow ? null : nextUp ? (
            <Link className="lh-carry" to={carryTo(nextUp.i, nextUp.status)}>
              <span className="eyebrow">What’s next?</span>
              <span className="lh-carry-title">{nextUp.i.title}</span>
              <span className="hint">{nextWhy}</span>
              <span className="lh-carry-go">{nextUp.i.type === 'exam' ? `Open the ${examWord(nextUp.i)}` : nextUp.status === 'in-progress' ? 'Carry on' : 'Start'}</span>
            </Link>
          ) : allDone && !fresh.length && <p className="lh-alldone"><UiIcon name="check" size={20} />You’ve done everything for now. Well done.</p>;
  const freshCard = fresh.length > 0 && (
    <Link className="lh-carry is-read" to={`/learn/${fresh[0].itemId}?task=${encodeURIComponent(fresh[0].taskId)}&see=${encodeURIComponent(fresh[0].qid)}`}>
      <span className="lh-carry-title">{tr(`${fresh[0].by ?? 'Your teacher'} has looked at your ${fresh[0].is}`)}</span>
      <span className="hint">{items.find((i) => i.id === fresh[0].itemId)?.title}{fresh.length > 1 ? ` · ${fresh.length - 1} more to read after this` : ''}</span>
      <span className="lh-carry-go">Read the feedback</span>
    </Link>
  );
  // The one shown as What's next isn't in To do as well.
  const otherTodo = nextCard && nextUp ? todo.filter((x) => x.i.id !== nextUp.i.id) : todo;
  return (
    <div className="shell" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text, ['--accent-strong' as string]: strongAccent(t.accent) }}>
      {toRead.map((i) => <ReadUnits key={i.id} classId={classId} item={i} learnerId={learnerId ?? ''} onRead={(id, units) => setRead((was) => ({ ...was, [id]: units }))} />)}
      <AnnouncementCards live={live} classId={classId} learnerId={profile?.role === 'learner' ? profile.learnerId : ''} />
      <NoticeToasts classId={classId} to={profile?.role === 'learner' ? profile.learnerId : ''} link={(i, tk) => (i === 'disc' ? `/discuss/${tk}` : `/learn/${i}?task=${tk}`)} />
      <LearnerBar classId={classId} c={c} title={onlyLessons ? 'Lessons' : 'Home'} on={onlyLessons ? 'lessons' : 'home'} />
      {profile && !profile.avatar && askPicture && !inLesson && !inCall && <AvatarPicker classIds={[classId]} onClose={closePicture} />}

      {c === null || c?.status === 'deleted' ? (
        <p className="placeholder">{tr(NOT_IN_CLASS)}</p>
      ) : (
        onlyLessons ? <PageFrame kind="read" className="lh"><h1 className="sr-only">Lessons</h1><div className="lh-main">{lists}</div></PageFrame> :
        <PageFrame kind="read" className="lh">
          {user && <AccountNudge uid={user.uid} required={c?.accounts?.email === 'required'} />}
          <section className={'lh-hero' + (answersLoaded && !answers.length ? ' is-new' : '')}>
            <div className="lh-hello">
              <span className="eyebrow accent">
                {c?.name}
                {c?.level ? ` · ${c.level}` : ''}
              </span>
              <h1 className="page-title">Hello, {firstName}</h1>
              {teacherName && <span className="sub lh-teacher">{tr('Your teacher')}: {teacherName}</span>}
              <span className="sub">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            </div>
            {c && <CoverArt cover={c.cover} classId={classId} className="lh-cover" />}
          </section>
          <div className="lh-cols">
          <div className="lh-main">

          {liveNow && (
            <section className="live-card">
              <span className="live-dot" aria-hidden="true" />
              <span className="lc-text">
                <span className="eyebrow accent">Live now</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{liveNow.title}</span>
                <span className="hint">{live?.teacherName ?? tr('Your teacher')} is teaching</span>
                {!live?.video && noVideoUntil(c) && hasVideoRoom(modeOfItem(liveNow)) && <span className="hint">{NO_VIDEO_LEARNER}</span>}
                <LiveWho classId={classId} itemId={liveNow.id} teacherName={live?.teacherName} selfId={profile?.role === 'learner' ? profile.learnerId : ''} compact />
              </span>
              {showCall && (
                <a className="btn" href={c!.meeting!.url} target="_blank" rel="noopener noreferrer">
                  Join call
                </a>
              )}
              <Link className="btn primary" to={joinTo(live!)} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); joinLiveLesson(c, live!, hasVideoRoom(modeOfItem(liveNow)), navigate); }}>
                Join lesson
              </Link>
            </section>
          )}

          {classOver && (
            <section className="lh-card lh-over" role="status">
              <h2>{CLASS_OVER}</h2>
              <p>{tr('You can still open your lessons and read your work and what your teacher wrote. You can’t answer any more.')}</p>
            </section>
          )}
          {freshCard}
          {!classSoon && nextCard}

          {off && !liveNow && (
            <section className="live-card next-card is-off" style={{ boxShadow: 'none' }}>
              <span className="lc-text">
                <span className="eyebrow">Cancelled</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{c?.name}</span>
                <span className="hint">{sessionWhen(off.start)}{off.off?.name ? ` · ${off.off.name}` : ''}</span>
                <span className="hint">There is no class at this time.</span>
              </span>
            </section>
          )}
          {nextSession && !liveNow ? (
            <section className={'live-card next-card' + (isNow(nextSession, 15) ? ' soon' : '')}>
              {isNow(nextSession, 0) && <span className="live-dot" aria-hidden="true" />}
              <span className="lc-text">
                <span className="eyebrow accent">{isNow(nextSession, 0) ? 'Class now' : 'Next class'}</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{nextLesson?.title ?? titleOf(nextSession, visible, c?.name)}</span>
                <span className="hint">
                  {sessionWhen(nextSession.start)} · {cityOf(localZone())} · {nextSession.s.online ? (external(nextSession.s) ? `Online, ${videoLabel(nextSession.s.video?.kind)}` : 'Online') : nextSession.s.place || 'In person'}
                </span>
              </span>
              {joinUrl(nextSession.s) ? (
                isNow(nextSession, 15) ? (
                  <a className="btn primary small-btn" href={joinUrl(nextSession.s)!} target="_blank" rel="noopener noreferrer">
                    {joinText(nextSession.s)}
                  </a>
                ) : (
                  <span className="hint">The link opens 15 minutes before</span>
                )
              ) : nextLesson?.schedule?.url ? (
                <a className={'btn' + (soon ? ' primary' : '')} href={nextLesson.schedule.url} target="_blank" rel="noopener noreferrer">
                  Join call
                </a>
              ) : (
                !external(nextSession.s) && (
                  <>
                    {nextSession.s.online && c?.video?.url && isNow(nextSession, 15) && <VideoButton c={c} name={name} />}
                    {nextSession.s.online && c?.video?.url && !isNow(nextSession, 15) && <span className="hint">The video opens 15 minutes before</span>}
                  </>
                )
              )}
            </section>
          ) : nextLesson && !liveNow && (
            <section className="live-card next-card">
              <span className="lc-text">
                <span className="eyebrow accent">Next lesson</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{nextLesson.title}</span>
                <span className="hint">
                  {whenText(next.at)} · {cityOf(localZone())}
                </span>
              </span>
              {nextLink && (
                <a className={'btn' + (soon ? ' primary' : '')} href={nextLink} target="_blank" rel="noopener noreferrer">
                  Join call
                </a>
              )}
            </section>
          )}

          {showCall && !liveNow && !(nextLesson && nextLink) && (
            <section className="live-card">
              <span className="live-dot" aria-hidden="true" />
              <span className="lc-text">
                <span className="eyebrow accent">Class call</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{c?.name}</span>
              </span>
              <a className="btn primary" href={c!.meeting!.url} target="_blank" rel="noopener noreferrer">
                Join call
              </a>
            </section>
          )}


          {practising && user && profile?.role === 'learner' && (
            <PractiseWords teachers={teachers} classId={classId} uid={user.uid} name={profile.displayName} learnerId={profile.learnerId} start={practising} tagged={tagged} onClose={() => setPractising(null)} />
          )}

          {classSoon && nextCard}

          {answersLoaded && fromTeacher.length > 0 && (
            <section className="lh-card gv-from">
              <h2>From your teacher</h2>
              <ul>
                {fromTeacher.map(({ i, r, done, back }) => (
                  <li key={i.id}><Link to={`/learn/${i.id}`}>
                    <PdfTile />
                    <span><b>{i.title}</b><small className={!done && isLate(serverNow(), i.due) ? 'late' : ''}>{done ? `${back ? 'Given back' : 'Handed in'}${r.marking ? ` · ${MARKING_AGAIN}` : r.total && !r.toMark && !i.givenPdf?.quiet ? ` · ${r.score} of ${r.total} right` : ''}` : i.due ? (isLate(serverNow(), i.due) ? dueText(i.due, serverNow()) : `Hand in by ${shortDay(i.due)}`) : r.status === 'not-started' ? 'Not started' : 'Not handed in yet'}</small></span>
                  </Link></li>
                ))}
              </ul>
            </section>
          )}

          {otherTodo.length + sentBack.length > 0 && (
            <section className="todo">
              <h2 style={{ fontSize: 16 }}>To do</h2>
              <ul className="todo-list">
                {sentBack.map(({ i, taskId, qid }) => (
                  <li key={taskId} className="todo-item is-back">
                    <ItemTile item={i} size="sm" label={!isAlone(i)} />
                    <Link to={`/learn/${i.id}?task=${encodeURIComponent(taskId)}&see=${encodeURIComponent(qid)}`} className="title">Correct your writing</Link>
                    <span className="todo-meta"><span className="hint">{i.title}</span><span className="lh-mark is-new">Not sent yet</span></span>
                  </li>
                ))}
                {(allTodo ? otherTodo : otherTodo.slice(0, TODO_MOST)).map(({ i, r }) => (
                  <li key={i.id} className={'todo-item s-' + r.status + (lockedItem(i) ? ' is-locked' : '')}>
                    <ItemTile item={i} size="sm" label={!isAlone(i)} />
                    {lockedItem(i) ? (
                      <span className="title locked-title">{i.title}</span>
                    ) : (
                      <Link to={`/learn/${i.id}`} className="title">
                        {i.title}
                      </Link>
                    )}
                    <span className="todo-meta">
                      {i.due && <span className={'todo-due' + (isLate(serverNow(), i.due) && r.status !== 'submitted' && r.status !== 'marked' ? ' over' : '')}>{dueText(i.due, serverNow())}</span>}
                      {i.type === 'exam' && i.exam?.minutes && !i.due ? <MyMinutes classId={classId} item={i} learnerId={learnerId ?? ''} /> : null}
                      {inWords(i) ? <span className={'rp-status s-' + r.status}>
                        {learnerStatusText(i, r)}
                        {r.late ? ' · late' : ''}
                      </span> : <Mark m={markOf(i, r)} late={r.late} />}
                    </span>
                  </li>
                ))}
              </ul>
              {otherTodo.length > TODO_MOST && <button type="button" className="btn link small" aria-expanded={allTodo} onClick={() => setAllTodo((x) => !x)}>{allTodo ? 'Show fewer' : `Show all ${otherTodo.length}`}</button>}
            </section>
          )}

          {phone ? <>{words}{talk}{onGames ? lists : newest}</> : lists}
          </div>
          <aside className="lh-side">
            {!phone && words}
            <section className="lh-card lh-progress">
              <h2>My progress</h2>
              <div className="lh-bar" role="img" aria-label={`${lessonsDone} of ${lessons.length} lessons done`}>
                <i style={{ width: lessons.length ? `${(lessonsDone / lessons.length) * 100}%` : 0 }} />
              </div>
              <span className="hint">
                {lessonsDone} of {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'} done
              </span>
              {past.length > 0 && <>
                <h3 className="lh-past-h">Work you’ve done</h3>
                <ul className="lh-past">
                  {(allPast ? past : past.slice(0, 4)).map(({ i, r }) => (
                    <li key={i.id}>
                      <Link to={doneAt(i)}>{i.title}</Link>
                      <span className="hint">{inWords(i) ? learnerStatusText(i, r) : (r.status === 'marked' && gotOf(i, r)) || (r.status === 'marked' ? learnerStatusText(i, r) : 'Done')}{r.late ? ' · late' : ''}</span>
                    </li>
                  ))}
                </ul>
                {past.length > 4 && <button type="button" className="btn link small" aria-expanded={allPast} onClick={() => setAllPast((x) => !x)}>{allPast ? 'Show fewer' : `Show all ${past.length}`}</button>}
              </>}
            </section>
            {profile?.role === 'learner' && <AnnouncementBoard classId={classId} learnerId={profile.learnerId} />}
          {profile?.role === 'learner' && <SharedRecordings classId={classId} />}
          {recaps.length > 0 && (
            <section className="recaps lh-card">
              <h2 style={{ fontSize: 16 }}>Lesson recaps</h2>
              <ul className="recap-list">
                {recaps.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <Link to={`/recap/${r.itemId}`}>
                      <span className="recap-list-title">{r.lessonTitle}</span>
                      <span className="hint">
                        {said(r.date, { day: 'numeric', month: 'short' })}
                        {r.comment ? tr(' · with a comment from your teacher') : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

            {!phone && talk}
          </aside>
          </div>
        </PageFrame>
      )}
    </div>
  );
}

/** `due`: the cards to review today. */
type Decks = Record<string, { status: Status; due: number }>;
/** How far the learner is with each flashcard set they study on their own, read once; null until it is known. */
function useMyDecks(classId: string, uid: string | undefined, shown: Item[]): Decks | null {
  const sets = shown.filter((i) => i.type === 'flashcards' && i.deck && useOf(i.deckUse).who === 'individual'), any = sets.length > 0;
  const [mine, setMine] = useState<Record<string, LearnerRecord> | null>(null);
  useEffect(() => {
    setMine(null);
    if (!any || !uid) return;
    let on = true;
    getDocs(query(collection(db, 'classes', classId, 'deckProgress'), where('uid', '==', uid)))
      .then((s) => { if (on) setMine(Object.fromEntries(s.docs.map((d) => [String(d.data().deckKey), d.data() as LearnerRecord]))); }, (e) => console.error('flashcards so far', e));
    return () => { on = false; };
  }, [classId, uid, any]);
  if (!any) return {};
  return mine && Object.fromEntries(sets.map((i) => {
    const rec = mine[`i_${i.id}`], s = learnerStatus(useOf(i.deckUse).done ?? DEFAULT_DONE, rec, i.deck!.cards.map((c) => c.id));
    return [i.id, { status: s === 'done' ? 'submitted' : s === 'started' ? 'in-progress' : 'not-started', due: reviewPlan(i.deck!.cards, rec?.cards ?? {}).due.length }];
  }));
}

// The words this learner, or the teacher, tagged to practise on the notebook's pages, beside the older notebook's.
function useTaggedWords(classId: string, uid: string): Entry[] {
  const [list, setList] = useState<Entry[]>([]);
  useEffect(() => {
    if (!classId || !uid) return setList([]);
    let on = true;
    void import('../notebook/words').then(async ({ newWords, wordKey }) => {
      const { docs } = await getDocs(query(collection(db, 'classes', classId, 'myNotes'), where('uid', '==', uid), where('kind', '==', 'flash')));
      const known = new Set(docs.map((d) => String(d.data().entryId)));
      const words = await newWords(classId, uid, (k) => known.has(`nb-${k}`));
      if (on) setList(words.map((w) => ({ id: `nb-${wordKey(w.word)}`, type: 'vocab', status: 'published', addedBy: '', addedByName: '', data: { word: w.word, def: { meaning: w.meaning } } }) as Entry));
    }).catch((e) => console.error('new words', e));
    return () => { on = false; };
  }, [classId, uid]);
  return list;
}

type Who = { classId: string; uid: string; name: string; learnerId: string; /** The class's teachers, now. */ teachers: string[] };

// My words: the class flashcard sets and the notebook words due today.
/** The older notebook's words: this learner's own and a teacher's, never a classmate's. */
const myEntries = (list: Entry[], uid: string, teachers: string[]) => list.filter((e) => e.addedBy === uid || teachers.includes(e.addedBy));
function MyWords({ classId, uid, name, learnerId, teachers, sets, decks, tagged, open, onOpen, onMistakes }: Who & { tagged: Entry[]; sets: Item[]; decks: Decks | null; open: boolean; onOpen: () => void; onMistakes: () => void }) {
  const entries = myEntries(useNotebook(classId, { uid, name, learnerId, teacher: false }), uid, teachers);
  const mine = useMyNotes(classId, uid);
  const { map } = useFlash(classId, uid);
  const { total, due } = dueWordCount([...entries, ...tagged], mine, map);
  const mistakes = mistakesDue(useMistakes(classId, uid)).length;
  // Nothing to practise and no sets: there is no box until there is something in it.
  if (!total && !mistakes && !sets.length) return null;
  return (
    <section className="lh-card lh-words" aria-label="My words">
      <h2>My words</h2>
      {total > 0 ? (
        <span className="lh-words-due">
          <b>{due}</b>
          <span className="hint">{due === 1 ? 'word to practise today' : 'words to practise today'}</span>
          <button type="button" className="btn small-btn" disabled={open} onClick={onOpen}>
            Practise
          </button>
        </span>
      ) : (
        <span className="hint">No new words yet. Write a word in your class notebook and press Practise this word.</span>
      )}
      {mistakes > 0 && (
        <span className="lh-words-due">
          <b>{mistakes}</b>
          <span className="hint">{mistakes === 1 ? 'mistake to practise' : 'mistakes to practise'}</span>
          <button type="button" className="btn small-btn" disabled={open} onClick={onMistakes}>
            Practise mistakes
          </button>
        </span>
      )}
      {sets.length > 0 && (
        <ul className="lh-sets">
          {sets.map((i) => (
            <li key={i.id}>
              <Link to={`/learn/${i.id}`}>
                <span>{i.title}</span>
                {decks?.[i.id]?.due ? <span className="lh-mark is-new">{decks[i.id].due} to review today</span> : <span className="hint">{i.deck?.cards.length ?? 0} {(i.deck?.cards.length ?? 0) === 1 ? 'card' : 'cards'}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PractiseWords({ classId, uid, name, learnerId, teachers, start, tagged, onClose }: Who & { tagged: Entry[]; start: 'cards' | 'review'; onClose: () => void }) {
  const entries = myEntries(useNotebook(classId, { uid, name, learnerId, teacher: false }), uid, teachers);
  const mine = useMyNotes(classId, uid);
  // It opens at the top of the page, and the button that opened it may be far below.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'start' }); ref.current?.focus({ preventScroll: true }); }, [start]);
  const phone = usePhone(), title = start === 'review' ? 'Practise my mistakes' : 'Practise my words';
  if (phone) return <Full label={title} className="lh-full" onClose={onClose} head={<PhoneHead back={{ label: 'Home', onClick: onClose }} title={title} />}><Practise classId={classId} uid={uid} entries={[...entries, ...tagged]} mine={mine} start={start} /></Full>;
  return (
    <section ref={ref} tabIndex={-1} className="lh-card lh-practise" aria-label={start === 'review' ? 'Practise my mistakes' : 'Practise my words'}>
      <span className="row-between">
        <h2>{start === 'review' ? 'Practise my mistakes' : 'Practise my words'}</h2>
        <button type="button" className="btn small-btn" onClick={onClose}>
          Close
        </button>
      </span>
      <Practise classId={classId} uid={uid} entries={[...entries, ...tagged]} mine={mine} start={start} />
    </section>
  );
}
