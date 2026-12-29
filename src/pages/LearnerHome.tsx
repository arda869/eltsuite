import { isLate } from '../../functions/learning/late.js';
import { dayAndTime, time } from '../lib/days';
import { serverNow, useServerOffset } from '../lib/serverTime';
import { cityOf, localZone } from '../lib/tz';
import { PageFrame } from '../components/PageFrame';
import { joinLiveLesson, VideoButton } from '../components/VideoCall';
import { SharedRecordings } from '../components/Recordings';
import { comingUp, isNow, titleOf, useClassSessions, whenText as sessionWhen } from '../lib/sessions';
import { external, joinText, joinUrl, videoLabel } from '../lib/meetings';
import { tr, useClassTerms } from '../lib/terms';
import { AccountNudge } from './SettingsPage';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { AnnouncementBoard } from '../components/AnnouncementBoard';
import { useMyRecaps } from '../lib/recap';
import { LearnerBar } from '../components/LearnerBar';
import { usePhone } from '../components/phone';
import { CoverArt } from '../components/Covers';
import { isProxyTab } from '../lib/proxy';
import { useMyClassChats } from '../messages/classChat/useClassChats';
import { discussionIsOn, useThreads, useUnreadThreads } from '../lib/discussion';
import { messageRules, useOrgShown } from '../lib/classRules';
import type { ClassDoc, Item, Topic } from '../lib/classes';
import { NOT_IN_CLASS } from '../lib/joining';
import { carryOnOf, dueText, shownItems } from '../lib/lessonOpen';
import { theme } from '../lib/themes';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { useMyNotes, useNotebook, type Entry } from '../lib/notebook';
import { Practise, dueWordCount, useFlash } from '../components/Practise';
import { useMistakes } from '../lib/mistakes';
import { usePresenceBeat } from '../lib/presenceBeat';
import { NoticeToasts } from '../components/NoticeToasts';
import { AnnouncementCards } from '../components/LiveExtras';
import { LiveWho } from '../components/LiveWho';
import { AvatarPicker } from '../components/AvatarPicker';
import { ItemTile } from '../components/LessonModeSwitch';
import { GROUP_LABEL, groupOf, isSelfPractice, type Group } from '../lib/itemKind';
import { hasVideoRoom, learnersOpenIt, modeOfItem } from '../lib/lessonMode';
import { itemResult, learnerStatusText, useMyAnswersState } from '../lib/reports';
import { tasksSay } from '../lib/lessonWork';
import { useTasksDone } from '../lib/learnerCount';
import type { AnswerDoc } from '../lib/tasks';
import { shortDay } from '../pdf/given/words';
import { PdfTile } from '../pdf/given/PdfTile';

function whenText(at: number) {
  return at < serverNow() ? `Started at ${time(at)}` : dayAndTime(at, serverNow());
}

/** “4 of 5 tasks are done”, as the end of the lesson says it. `or`: what to say while that isn't known. */
function TasksDone({ classId, item, answers, learnerId, or = '' }: { classId: string; item: Item; answers: AnswerDoc[]; learnerId: string; or?: string }) {
  const n = useTasksDone(classId, item, answers, learnerId);
  return <>{n?.of ? tasksSay(n) : or}</>;
}

export function LearnerHome({ classId, name }: { classId: string; name: string }) {
  const { user, profile } = useAuth();
  useClassTerms(classId);
  useServerOffset();
  usePresenceBeat(classId, user?.uid, { name, learnerId: profile?.role === 'learner' ? profile.learnerId : '', itemId: '', taskId: '', avatar: profile?.avatar });
  const navigate = useNavigate();
  const [c, setC] = useState<ClassDoc | null | undefined>(undefined);
  const [topicsData, setTopics] = useState<Topic[] | null>(null);
  const [itemsData, setItems] = useState<Item[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const topics = topicsData ?? [];
  const items = itemsData ?? [];
  // First visit: invite the learner to choose a picture.
  const [askPicture, setAskPicture] = useState(() => {
    if (isProxyTab()) return false; // a teacher viewing as the learner is not asked to choose their picture
    try { return sessionStorage.getItem(`ll.pictureLater:${user?.uid ?? ''}`) !== '1'; }
    catch { return true; }
  });
  const closePicture = () => {
    try { sessionStorage.setItem(`ll.pictureLater:${user?.uid ?? ''}`, '1'); } catch { /* keep the choice for this screen */ }
    setAskPicture(false);
  };
  const [live, setLiveState] = useState<LiveState | null | undefined>(undefined);
  // Not over a live lesson: it waits until the lesson is over. Once open it stays, whatever starts behind it.
  const [pictureTime, setPictureTime] = useState(false);
  const inLesson = live === undefined || isLive(live);
  useEffect(() => { if (!inLesson) setPictureTime(true); }, [inLesson]);

  useEffect(() => {
    setC(undefined);
    setTopics(null);
    setItems(null);
    setLoadError(false);
    const unsubs = [
      onSnapshot(doc(db, 'classes', classId), (s) => setC(s.exists() ? ({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }) : null), () => setLoadError(true)),
      onSnapshot(query(collection(db, 'classes', classId, 'topics'), where('hidden', '==', false)), (s) => setTopics(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Topic)), () => setLoadError(true)),
      onSnapshot(query(collection(db, 'classes', classId, 'items'), where('hidden', '==', false)), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Item)), () => setLoadError(true)),
    ];
    unsubs.push(onSnapshot(liveRef(classId), (s) => setLiveState(s.exists() ? (s.data() as LiveState) : null), () => setLiveState((was) => was ?? null)));
    return () => unsubs.forEach((u) => u());
  }, [classId]);

  // On a phone the lessons have a place of their own in the bar.
  const [params] = useSearchParams(), onlyLessons = usePhone() && params.get('show') === 'lessons';
  const t = theme(c?.themeColor);
  const visible = shownItems(items, topics);
  // A lesson with printouts is done on paper in class: it shows its name and date, and doesn't open. A
  // learner who answered it on screen before can still open their answers.
  const onPaper = (i: Item) => !learnersOpenIt(modeOfItem(i)) && !answers.some((a) => a.itemId === i.id) && !(isLive(live) && live!.itemId === i.id);
  const lockedItem = (i: Item) => i.locked || !!topics.find((tp) => tp.id === i.topicId)?.locked;
  const [section, setSection] = useState<Group>('lesson');
  const tagged = useTaggedWords(classId, profile?.role === 'learner' ? user?.uid ?? '' : '');
  const [practising, setPractising] = useState<'cards' | 'review' | null>(null);
  const learnerId = profile?.role === 'learner' ? profile.learnerId : undefined;
  const { list: answers, loaded: answersLoaded, error: answersError } = useMyAnswersState(classId, user?.uid);
  const recaps = useMyRecaps(classId, user?.uid);
  useMyClassChats(learnerId, c && !isProxyTab() && !c.session && messageRules(c).chat ? classId : undefined);
  const talks = discussionIsOn(c, useOrgShown(c?.org));
  const threads = useThreads(talks ? classId : '', user && profile?.role === 'learner' ? { uid: user.uid, name: profile.displayName, learnerId: profile.learnerId, teacher: false } : null);
  const unreadThreads = useUnreadThreads(classId, threads, user?.uid);
  const inSection = visible.filter((i) => groupOf(i.type) === section);
  const groups = [
    ...[...topics].filter((tp) => !tp.hidden).sort((a, b) => a.order - b.order).map((tp) => ({ tp, list: inSection.filter((i) => i.topicId === tp.id).sort((a, b) => a.order - b.order) })),
    { tp: { id: '_none', name: 'Other', order: 9999 } as Topic, list: inSection.filter((i) => !i.topicId || !topics.some((tp) => tp.id === i.topicId)).sort((a, b) => a.order - b.order) },
  ].filter((g) => g.list.length > 0);
  // Self-practice with a date (older homework without one too) and exams that still need doing,
  // soonest first; done ones stay for a week, and practice and flashcards leave a week after their date.
  const todo = visible
    .filter((i) => !i.givenPdf && (i.type === 'homework' || i.type === 'exam' || (isSelfPractice(i.type) && !!i.due && i.due > Date.now() - 7 * 86400000)))
    .map((i) => ({ i, r: itemResult(i, answers, learnerId) }))
    .filter(({ i, r }) => r.status !== 'marked' && !(r.status === 'submitted' && (!i.due || Date.now() - i.due > 7 * 86400000) && i.type !== 'exam'))
    .sort((a, b) => (a.i.due ?? Infinity) - (b.i.due ?? Infinity));
  // A PDF the teacher gave the class has its own card: what is still to do first, and what was handed in for a week.
  const fromTeacher = visible.filter((i) => i.givenPdf && !lockedItem(i)).map((i) => ({ i, r: itemResult(i, answers, learnerId), at: answers.find((a) => a.itemId === i.id)?.updatedAt?.toMillis?.() ?? 0 }))
    .map((x) => ({ ...x, done: x.r.status === 'submitted' || x.r.status === 'marked' })).filter((x) => !x.done || Date.now() - x.at < 7 * 86400000)
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.done ? b.at - a.at : (a.i.due ?? Infinity) - (b.i.due ?? Infinity)));
  const firstName = name.split(' ')[0];
  // Progress: lessons worked on and where to carry on. Scores stay in teacher reports.
  const lessons = visible.filter((i) => i.type === 'lesson' && !onPaper(i));
  const lessonsDone = lessons.filter((i) => answers.some((a) => a.itemId === i.id && (a.checked || a.examSubmittedMs || Object.keys(a.responses ?? {}).length))).length;
  // Work already done, newest first, so a learner can open it again and read what the teacher wrote.
  const lastAt = (id: string) => Math.max(0, ...answers.filter((a) => a.itemId === id).map((a) => a.updatedAt?.toMillis?.() ?? 0));
  const past = visible
    .filter((i) => !onPaper(i) && !lockedItem(i) && i.type !== 'flashcards')
    .map((i) => ({ i, r: itemResult(i, answers, learnerId), at: lastAt(i.id) }))
    .filter(({ r }) => r.status === 'submitted' || r.status === 'marked')
    .sort((a, b) => b.at - a.at);
  const [allPast, setAllPast] = useState(false);
  const carryOn = carryOnOf(visible.filter((i) => !i.givenPdf && !onPaper(i) && !lockedItem(i) && i.type !== 'flashcards').map((i) => { const r = itemResult(i, answers, learnerId); return { i, r, status: r.status, due: todo.some((t) => t.i.id === i.id) ? i.due : null, at: lastAt(i.id) }; }), serverNow());
  const latestThreads = threads.filter((x) => x.approved && !x.hidden).slice(0, 3);
  const liveNow = isLive(live) ? items.find((i) => i.id === live!.itemId) : undefined;
  // What comes next, the same as the teacher sees: a time in the timetable with its lesson, and its video room when it is
  // online, or a lesson with a time of its own. Only lessons shown to learners. In the learner's own time zone.
  const sessions = useClassSessions(classId);
  const next = comingUp(sessions, { [classId ?? '']: visible })[0], nextSession = next?.o, nextLesson = next?.item;
  const soon = !!nextLesson && next!.at - Date.now() < 15 * 60000;
  const showCall = !!c?.meeting?.url && (c.meeting.visibility === 'always' || (!!liveNow && hasVideoRoom(modeOfItem(liveNow))) || (c.meeting.visibility === 'before15' && soon && !!nextLesson && hasVideoRoom(modeOfItem(nextLesson))));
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
            {(['lesson', 'self', 'exam'] as const).map((t) => {
              const n = visible.filter((i) => groupOf(i.type) === t).length;
              if (t === 'exam' && !n) return null;
              return (
                <button key={t} className={section === t ? 'on' : ''} onClick={() => setSection(t)}>
                  {GROUP_LABEL[t]} {n > 0 && <span className="count">{n}</span>}
                </button>
              );
            })}
          </nav>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {groups.length === 0 ? (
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
                      const r = itemResult(i, answers, learnerId);
                      return (
                        <li key={i.id} className={'item' + (lockedItem(i) ? ' is-locked' : '')}>
                          <ItemTile item={i} size="sm" label />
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
                          ) : (
                            <Link to={`/learn/${i.id}`} className="title">
                              {i.title}
                            </Link>
                          )}
                          <span className="status">
                            {i.type === 'lesson' && i.schedule?.at ? new Date(i.schedule.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + (onPaper(i) ? ' · On paper in class' : r.status !== 'not-started' ? ' · ' : '') : onPaper(i) ? 'On paper in class' : ''}
                            {i.type === 'practice' && r.pct !== null ? `Last: ${r.pct}%` : r.status !== 'not-started' ? learnerStatusText(i, r) : ''}
                            {i.due ? ` · ${dueText(i.due, serverNow())}` : ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </section>
    </>
  );
  return (
    <div className="shell" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      <AnnouncementCards live={live} classId={classId} learnerId={profile?.role === 'learner' ? profile.learnerId : ''} />
      <NoticeToasts classId={classId} to={profile?.role === 'learner' ? profile.learnerId : ''} link={(i, tk) => (i === 'disc' ? `/discuss/${tk}` : `/learn/${i}?task=${tk}`)} />
      <LearnerBar classId={classId} c={c} title={onlyLessons ? 'Lessons' : 'Home'} on={onlyLessons ? 'lessons' : 'home'} />
      {profile && !profile.avatar && askPicture && pictureTime && <AvatarPicker classIds={[classId]} onClose={closePicture} />}

      {c === null || c?.status === 'deleted' ? (
        <p className="placeholder">{tr(NOT_IN_CLASS)}</p>
      ) : (
        onlyLessons ? <PageFrame kind="read" className="lh"><h1 className="sr-only">Lessons</h1><div className="lh-main">{lists}</div></PageFrame> :
        <PageFrame kind="read" className="lh">
          {user && <AccountNudge uid={user.uid} required={c?.accounts?.email === 'required'} />}
          <section className="lh-hero">
            <div className="lh-hello">
              <span className="eyebrow accent">
                {c?.name}
                {c?.level ? ` · ${c.level}` : ''}
              </span>
              <h1 className="page-title">Hello, {firstName}</h1>
              <span className="sub">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            </div>
            {c && <CoverArt cover={c.cover} classId={classId} className="lh-cover" />}
          </section>
          <div className="lh-cols">
          <div className="lh-main">

          {liveNow && (
            <section className="live-card">
              <span className="live-dot" aria-hidden="true" />
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span className="eyebrow accent">Live now</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{liveNow.title}</span>
                <span className="hint">{live?.teacherName ?? tr('Your teacher')} is teaching</span>
                <LiveWho classId={classId} itemId={liveNow.id} teacherName={live?.teacherName} selfId={profile?.role === 'learner' ? profile.learnerId : ''} compact />
              </span>
              {showCall && (
                <a className="btn" href={c!.meeting!.url} target="_blank" rel="noopener noreferrer">
                  Join call
                </a>
              )}
              <Link className="btn primary" to={`/learn/${liveNow.id}`} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); joinLiveLesson(c, live!, hasVideoRoom(modeOfItem(liveNow)), navigate); }}>
                Join lesson
              </Link>
            </section>
          )}

          {nextSession && !liveNow ? (
            <section className={'live-card next-card' + (isNow(nextSession, 15) ? ' soon' : '')}>
              {isNow(nextSession, 0) && <span className="live-dot" aria-hidden="true" />}
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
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
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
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
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span className="eyebrow accent">Class call</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{c?.name}</span>
              </span>
              <a className="btn primary" href={c!.meeting!.url} target="_blank" rel="noopener noreferrer">
                Join call
              </a>
            </section>
          )}


          {practising && user && profile?.role === 'learner' && (
            <PractiseWords classId={classId} uid={user.uid} name={profile.displayName} learnerId={profile.learnerId} start={practising} tagged={tagged} onClose={() => setPractising(null)} />
          )}

          {carryOn && !liveNow && (
            <Link className="lh-carry" to={`/learn/${carryOn.i.id}`}>
              <span className="eyebrow">{carryOn.status === 'not-started' ? 'Do this first' : 'Carry on'}</span>
              <span className="lh-carry-title">{carryOn.i.title}</span>
              <span className="hint">
                {carryOn.r.again || carryOn.status === 'not-started' || carryOn.i.type === 'exam' ? learnerStatusText(carryOn.i, carryOn.r) : <TasksDone classId={classId} item={carryOn.i} answers={answers} learnerId={learnerId ?? ''} or={learnerStatusText(carryOn.i, carryOn.r)} />}
                {isLate(serverNow(), carryOn.i.due) && ` · ${dueText(carryOn.i.due!, serverNow())}`}
              </span>
              <span className="lh-carry-go" aria-hidden="true">→</span>
            </Link>
          )}

          {answersLoaded && fromTeacher.length > 0 && (
            <section className="lh-card gv-from">
              <h2>From your teacher</h2>
              <ul>
                {fromTeacher.map(({ i, r, done }) => (
                  <li key={i.id}><Link to={`/learn/${i.id}`}>
                    <PdfTile />
                    <span><b>{i.title}</b><small className={!done && isLate(serverNow(), i.due) ? 'late' : ''}>{done ? `Handed in${r.total && !r.toMark ? ` · ${r.score} of ${r.total} right` : ''}` : i.due ? (isLate(serverNow(), i.due) ? dueText(i.due, serverNow()) : `Hand in by ${shortDay(i.due)}`) : r.status === 'not-started' ? 'Not started' : 'Started'}</small></span>
                  </Link></li>
                ))}
              </ul>
            </section>
          )}

          {todo.length > 0 && (
            <section className="todo">
              <h2 style={{ fontSize: 16 }}>To do</h2>
              <ul className="todo-list">
                {todo.map(({ i, r }) => (
                  <li key={i.id} className={'todo-item s-' + r.status + (lockedItem(i) ? ' is-locked' : '')}>
                    <ItemTile item={i} size="sm" label />
                    {lockedItem(i) ? (
                      <span className="title locked-title">{i.title}</span>
                    ) : (
                      <Link to={`/learn/${i.id}`} className="title">
                        {i.title}
                      </Link>
                    )}
                    <span className="todo-meta">
                      {i.due && <span className={'todo-due' + (isLate(serverNow(), i.due) && r.status !== 'submitted' && r.status !== 'marked' ? ' over' : '')}>{dueText(i.due, serverNow())}</span>}
                      {i.type === 'exam' && i.exam?.minutes && !i.due ? <span className="hint">{i.exam.minutes} min</span> : null}
                      <span className={'rp-status s-' + r.status}>
                        {learnerStatusText(i, r)}
                        {r.late ? ' · late' : ''}
                      </span>
                      {r.status === 'in-progress' && i.type !== 'exam' && <span className="hint"><TasksDone classId={classId} item={i} answers={answers} learnerId={learnerId ?? ''} /></span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {lists}
          </div>
          <aside className="lh-side">
            {user && profile?.role === 'learner' && <MyWords classId={classId} uid={user.uid} name={profile.displayName} learnerId={profile.learnerId} sets={visible.filter((i) => i.type === 'flashcards' && !lockedItem(i))} tagged={tagged} open={!!practising} onOpen={() => setPractising('cards')} onMistakes={() => setPractising('review')} />}
            <section className="lh-card lh-progress">
              <h2>My progress</h2>
              <div className="lh-bar" role="img" aria-label={`${lessonsDone} of ${lessons.length} lessons`}>
                <i style={{ width: lessons.length ? `${(lessonsDone / lessons.length) * 100}%` : 0 }} />
              </div>
              <span className="hint">
                You’ve started {lessonsDone} of {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
              </span>
              {past.length > 0 && <>
                <h3 className="lh-past-h">Work you’ve done</h3>
                <ul className="lh-past">
                  {(allPast ? past : past.slice(0, 4)).map(({ i, r }) => (
                    <li key={i.id}>
                      <Link to={`/learn/${i.id}`}>{i.title}</Link>
                      <span className="hint">{learnerStatusText(i, r)}</span>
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
                        {new Date(r.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        {r.comment ? tr(' · with a comment from your teacher') : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

            {talks && <section className="lh-card">
              <span className="row-between">
                <h2>Discussion</h2>
                <Link className="btn link small" to="/discuss">
                  Open{unreadThreads ? ` · ${unreadThreads} new` : ''}
                </Link>
              </span>
              {latestThreads.length ? (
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
              ) : (
                <span className="hint">Nothing here yet.</span>
              )}
            </section>}
          </aside>
          </div>
        </PageFrame>
      )}
    </div>
  );
}

// Words tagged “New word” on the notebook's pages, as cards beside the older notebook's.
function useTaggedWords(classId: string, uid: string): Entry[] {
  const [list, setList] = useState<Entry[]>([]);
  useEffect(() => {
    if (!classId || !uid) return setList([]);
    let on = true;
    void import('../notebook/words').then(async ({ newWords, wordKey }) => {
      const words = await newWords(classId, uid);
      if (on) setList(words.map((w) => ({ id: `nb-${wordKey(w.word)}`, type: 'vocab', status: 'published', addedBy: '', addedByName: '', data: { word: w.word, def: { meaning: w.meaning } } }) as Entry));
    }).catch((e) => console.error('new words', e));
    return () => { on = false; };
  }, [classId, uid]);
  return list;
}

type Who = { classId: string; uid: string; name: string; learnerId: string };

// My words: the class flashcard sets and the notebook words due today.
function MyWords({ classId, uid, name, learnerId, sets, tagged, open, onOpen, onMistakes }: Who & { tagged: Entry[]; sets: Item[]; open: boolean; onOpen: () => void; onMistakes: () => void }) {
  const entries = useNotebook(classId, { uid, name, learnerId, teacher: false });
  const mine = useMyNotes(classId, uid);
  const { map } = useFlash(classId, uid);
  const phone = usePhone();
  const { total, due } = dueWordCount([...entries, ...tagged], mine, map);
  const mistakes = useMistakes(classId, uid).filter((m) => !m.done).length;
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
        <span className="hint">No new words yet. In your class notebook, write a word and {phone ? 'press Flashcard' : 'tag it “New word”'}.</span>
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
                <span className="hint">{i.deck?.cards.length ?? 0} {(i.deck?.cards.length ?? 0) === 1 ? 'card' : 'cards'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PractiseWords({ classId, uid, name, learnerId, start, tagged, onClose }: Who & { tagged: Entry[]; start: 'cards' | 'review'; onClose: () => void }) {
  const entries = useNotebook(classId, { uid, name, learnerId, teacher: false });
  const mine = useMyNotes(classId, uid);
  // It opens at the top of the page, and the button that opened it may be far below.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'start' }); ref.current?.focus({ preventScroll: true }); }, [start]);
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
