import { VideoButton } from '../components/VideoCall';
import { SharedRecordings } from '../components/Recordings';
import { isNow, occurrences, useClassSessions, whenText as sessionWhen } from '../lib/sessions';
import { external, joinText, joinUrl, videoLabel } from '../lib/meetings';
import { tr, useClassTerms } from '../lib/terms';
import { AccountNudge } from './SettingsPage';
import { ThemeChoice } from '../lib/theme';
import { useEffect, useMemo, useState } from 'react';
import { useDismiss } from '../lib/useDismiss';
import { Link } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { AnnouncementBoard } from '../components/AnnouncementBoard';
import { useMyRecaps } from '../lib/recap';
import { MessagesButton } from '../components/MessagesButton';
import { LearnerNav } from './ColleaguesPage';
import { useUnread } from '../lib/chat';
import { AppSetupDialog } from '../components/AppSetup';
import { CoverArt } from '../components/Covers';
import { isProxyTab } from '../lib/proxy';
import { MySecretDialog } from '../components/MySecretDialog';
import { isUnread, readSeen, useThreads } from '../lib/discussion';
import type { ClassDoc, Item, Topic } from '../lib/classes';
import { theme } from '../lib/themes';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { useMyNotes, useNotebook } from '../lib/notebook';
import { Practise, dueWordCount, useFlash } from '../components/Practise';
import { usePresenceBeat } from '../lib/presence';
import { Wordmark } from '../components/Wordmark';
import { initials } from '../components/TopBar';
import { NoticeToasts } from '../components/NoticeToasts';
import { AnnouncementCards } from '../components/LiveExtras';
import { Avatar } from '../components/avatars';
import { LiveWho } from '../components/LiveWho';
import { AvatarPicker } from '../components/AvatarPicker';
import { ItemTile } from '../components/LessonModeSwitch';
import { GROUP_LABEL, groupOf, isSelfPractice, type Group } from '../lib/itemKind';
import { hasVideoRoom, learnersOpenIt, modeOfItem } from '../lib/lessonMode';
import { itemResult, STATUS_LABEL, useMyAnswersState } from '../lib/reports';

function dueText(ms: number) {
  const d = new Date(ms);
  const days = Math.round((d.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const time = new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (days === 0) return `Due today ${time}`;
  if (days === 1) return `Due tomorrow ${time}`;
  if (days < 0) return `Was due ${new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  return `Due ${new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

function whenText(at: number) {
  const d = new Date(at);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (at < Date.now()) return `Started at ${time}`;
  if (same(d, today)) return `Today at ${time}`;
  if (same(d, tomorrow)) return `Tomorrow at ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })} at ${time}`;
}

export function LearnerHome({ classId, name }: { classId: string; name: string }) {
  const { signOutNow, user, profile } = useAuth();
  useClassTerms(classId);
  usePresenceBeat(classId, user?.uid, { name, learnerId: profile?.role === 'learner' ? profile.learnerId : '', itemId: '', taskId: '', avatar: profile?.avatar });
  const [c, setC] = useState<ClassDoc | null | undefined>(undefined);
  const [topicsData, setTopics] = useState<Topic[] | null>(null);
  const [itemsData, setItems] = useState<Item[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const topics = topicsData ?? [];
  const items = itemsData ?? [];
  const [menu, setMenu] = useState(false);
  const menuRef = useDismiss<HTMLDivElement>(menu, () => setMenu(false));
  const [picking, setPicking] = useState(false);
  const [appOpen, setAppOpen] = useState(false);
  const unreadMsgs = useUnread(profile?.role === 'learner' ? profile.learnerId : undefined);
  const [secretOpen, setSecretOpen] = useState(false);
  // First visit: invite the learner to choose a picture.
  const [askPicture, setAskPicture] = useState(() => {
    if (isProxyTab()) return false; // a teacher viewing as the learner is not asked to choose their picture
    try { return sessionStorage.getItem(`ll.pictureLater:${user?.uid ?? ''}`) !== '1'; }
    catch { return true; }
  });
  const closePicture = () => {
    try { sessionStorage.setItem(`ll.pictureLater:${user?.uid ?? ''}`, '1'); } catch { /* keep the choice for this screen */ }
    setPicking(false);
    setAskPicture(false);
  };
  const [live, setLiveState] = useState<LiveState | null>(null);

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
    unsubs.push(onSnapshot(liveRef(classId), (s) => setLiveState(s.exists() ? (s.data() as LiveState) : null), () => {}));
    return () => unsubs.forEach((u) => u());
  }, [classId]);

  const t = theme(c?.themeColor);
  const visible = items.filter((i) => !i.hidden && (!i.topicId || topics.some((tp) => tp.id === i.topicId)));
  // A lesson with printouts is done on paper in class: it shows its name and date, and doesn't open. A
  // learner who answered it on screen before can still open their answers.
  const onPaper = (i: Item) => !learnersOpenIt(modeOfItem(i)) && !answers.some((a) => a.itemId === i.id) && !(isLive(live) && live!.itemId === i.id);
  const lockedItem = (i: Item) => i.locked || !!topics.find((tp) => tp.id === i.topicId)?.locked;
  const [section, setSection] = useState<Group>('lesson');
  const [practising, setPractising] = useState(false);
  const { list: answers, loaded: answersLoaded, error: answersError } = useMyAnswersState(classId, user?.uid);
  const recaps = useMyRecaps(classId, user?.uid);
  const threads = useThreads(classId, user && profile?.role === 'learner' ? { uid: user.uid, name: profile.displayName, learnerId: profile.learnerId, teacher: false } : null);
  const unreadThreads = useMemo(() => {
    const seen = readSeen(classId);
    return threads.filter((t) => t.approved && !t.hidden && t.by !== user?.uid && isUnread(t, seen)).length;
  }, [threads, classId, user?.uid]);
  const inSection = visible.filter((i) => groupOf(i.type) === section);
  const groups = [
    ...[...topics].filter((tp) => !tp.hidden).sort((a, b) => a.order - b.order).map((tp) => ({ tp, list: inSection.filter((i) => i.topicId === tp.id).sort((a, b) => a.order - b.order) })),
    { tp: { id: '_none', name: 'Other', order: 9999 } as Topic, list: inSection.filter((i) => !i.topicId || !topics.some((tp) => tp.id === i.topicId)).sort((a, b) => a.order - b.order) },
  ].filter((g) => g.list.length > 0);
  // Self-practice with a date (older homework without one too) and exams that still need doing,
  // soonest first; done ones stay for a week, and practice and flashcards leave a week after their date.
  const todo = visible
    .filter((i) => i.type === 'homework' || i.type === 'exam' || (isSelfPractice(i.type) && !!i.due && i.due > Date.now() - 7 * 86400000))
    .map((i) => ({ i, r: itemResult(i, answers) }))
    .filter(({ i, r }) => r.status !== 'marked' && !(r.status === 'submitted' && (!i.due || Date.now() - i.due > 7 * 86400000) && i.type !== 'exam'))
    .sort((a, b) => (a.i.due ?? Infinity) - (b.i.due ?? Infinity));
  const firstName = name.split(' ')[0];
  // Progress: lessons worked on and where to carry on. Scores stay in teacher reports.
  const lessons = visible.filter((i) => i.type === 'lesson' && !onPaper(i));
  const lessonsDone = lessons.filter((i) => answers.some((a) => a.itemId === i.id && (a.checked || a.examSubmittedMs || Object.keys(a.responses ?? {}).length))).length;
  const lastAnswer = [...answers].filter((a) => visible.some((i) => i.id === a.itemId)).sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))[0];
  const carryOn = lastAnswer ? visible.find((i) => i.id === lastAnswer.itemId && !lockedItem(i)) : undefined;
  const latestThreads = threads.filter((x) => x.approved && !x.hidden).slice(0, 3);
  const liveNow = isLive(live) ? items.find((i) => i.id === live!.itemId) : undefined;
  // The next scheduled lesson (within the last hour counts as now). Times are shown in the learner's own time zone.
  const nextLesson = useMemo(() => {
    const now = Date.now();
    return items
      .filter((i) => i.type === 'lesson' && i.schedule?.at && i.schedule.at > now - 3600000 && (!i.hidden || visible.some((v) => v.id === i.id)))
      .sort((a, b) => a.schedule!.at - b.schedule!.at)[0];
  }, [items, visible]);
  const soon = !!nextLesson && nextLesson.schedule!.at - Date.now() < 15 * 60000;
  // The next class in the timetable, with its video room when it is online.
  const sessions = useClassSessions(classId);
  const nextSession = occurrences(sessions, Date.now() - 3 * 3600e3, Date.now() + 21 * 864e5).find((o) => o.end > Date.now());
  const showCall = !!c?.meeting?.url && (c.meeting.visibility === 'always' || !!liveNow || (c.meeting.visibility === 'before15' && soon));
  const nextLink = nextLesson?.schedule?.url || (c?.meeting?.url && (c.meeting.visibility === 'always' || soon) ? c.meeting.url : '');

  if (loadError || answersError || c === null) {
    return <main className="shell" role="alert" style={{ padding: '40px' }}>We couldn’t load your class. Check your connection and refresh this page.</main>;
  }
  if (c === undefined || topicsData === null || itemsData === null || !answersLoaded) {
    return <main className="shell" role="status" style={{ padding: '40px' }}>Loading your class…</main>;
  }

  return (
    <div className="shell" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      <AnnouncementCards classId={classId} learnerId={profile?.role === 'learner' ? profile.learnerId : ''} />
      <NoticeToasts classId={classId} to={profile?.role === 'learner' ? profile.learnerId : ''} link={(i, tk) => (i === 'disc' ? `/discuss/${tk}` : `/learn/${i}?task=${tk}`)} />
      <header className="topbar learner-bar">
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Wordmark />
        </Link>
        <span className="sub">{c?.name ?? ''}</span>
        <LearnerNav on="home" unreadMsgs={unreadMsgs} unreadThreads={unreadThreads} />
        <span className="icon-row">
          <MessagesButton />
        </span>
        <div className="right" ref={menuRef}>
          <button className="avatar" style={{ background: 'var(--tint)', color: 'var(--accent-text)' }} aria-label="Account" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {profile?.avatar ? <Avatar k={profile.avatar} size={32} /> : initials(name)}
          </button>
          {menu && (
            <div className="menu" role="menu">
              <div className="who">
                <strong>{name}</strong>
                <span className="hint">{c?.name}</span>
              </div>
              <button role="menuitem" onClick={() => (setPicking(true), setMenu(false))}>
                Choose a profile picture
              </button>
              <button role="menuitem" onClick={() => (setAppOpen(true), setMenu(false))}>
                App and notifications
              </button>
              {!isProxyTab() && (
                <button role="menuitem" onClick={() => (setSecretOpen(true), setMenu(false))}>
                  Change my PIN or password
                </button>
              )}
              <ThemeChoice />
              <button role="menuitem" onClick={signOutNow}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      {secretOpen && c && profile?.role === 'learner' && <MySecretDialog classId={classId} classCode={c.classCode} learnerId={profile.learnerId} onClose={() => setSecretOpen(false)} />}
      {appOpen && <AppSetupDialog onClose={() => setAppOpen(false)} />}
      {(picking || (profile && !profile.avatar && askPicture)) && <AvatarPicker classIds={[classId]} onClose={closePicture} />}

      {c === null || c?.status === 'deleted' ? (
        <p className="placeholder">{tr('You’re no longer in this class. Ask your teacher if this is a mistake.')}</p>
      ) : (
        <main className="lh">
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
              {hasVideoRoom(modeOfItem(liveNow)) && c?.video?.url && <VideoButton c={c} name={name} />}
              <Link className="btn primary" to={`/learn/${liveNow.id}`}>
                Join lesson
              </Link>
            </section>
          )}

          {nextSession && !liveNow && (!nextLesson || nextSession.start <= nextLesson.schedule!.at || nextSession.s.itemId === nextLesson.id) ? (
            <section className={'live-card next-card' + (isNow(nextSession, 15) ? ' soon' : '')}>
              {isNow(nextSession, 0) && <span className="live-dot" aria-hidden="true" />}
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span className="eyebrow accent">{isNow(nextSession, 0) ? 'Class now' : 'Next class'}</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{nextSession.s.title}</span>
                <span className="hint">
                  {sessionWhen(nextSession.start)} · {nextSession.s.online ? (external(nextSession.s) ? `Online, ${videoLabel(nextSession.s.video?.kind)}` : 'Online') : nextSession.s.place || 'In person'}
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
                  {whenText(nextLesson.schedule!.at)} · {Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}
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
            <PractiseWords classId={classId} uid={user.uid} name={profile.displayName} learnerId={profile.learnerId} onClose={() => setPractising(false)} />
          )}

          {carryOn && !liveNow && (
            <Link className="lh-carry" to={`/learn/${carryOn.id}`}>
              <span className="eyebrow">Carry on</span>
              <span className="lh-carry-title">{carryOn.title}</span>
              <span className="hint">
                {(() => {
                  const r = itemResult(carryOn, answers);
                  return r.status === 'submitted' || r.status === 'marked' ? STATUS_LABEL[r.status] : r.tasksTotal > 1 ? `${r.tasksDone} of ${r.tasksTotal} tasks checked` : STATUS_LABEL[r.status];
                })()}
              </span>
              <span className="lh-carry-go" aria-hidden="true">→</span>
            </Link>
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
                      {i.due && <span className={'todo-due' + (i.due < Date.now() && r.status !== 'submitted' && r.status !== 'marked' ? ' over' : '')}>{dueText(i.due)}</span>}
                      {i.type === 'exam' && i.exam?.minutes && !i.due ? <span className="hint">{i.exam.minutes} min</span> : null}
                      <span className={'rp-status s-' + r.status}>
                        {i.type === 'exam' && i.examReleased && (r.status === 'submitted' || r.status === 'marked') ? 'Results ready' : STATUS_LABEL[r.status]}
                        {r.late ? ' · late' : ''}
                      </span>
                      {r.status === 'in-progress' && r.tasksTotal > 1 && <span className="hint">{r.tasksDone} of {r.tasksTotal} tasks</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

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
                {section === 'lesson' ? tr('Your teacher hasn’t shared any lessons yet. They will appear here.') : `No ${GROUP_LABEL[section].toLowerCase()} yet.`}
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
                      const r = itemResult(i, answers);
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
                            {i.type === 'practice' && r.pct !== null ? `Last: ${r.pct}%` : r.status !== 'not-started' ? STATUS_LABEL[r.status] : ''}
                            {i.due ? ` · ${dueText(i.due)}` : ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </section>
          </div>
          <aside className="lh-side">
            {user && profile?.role === 'learner' && <MyWords classId={classId} uid={user.uid} name={profile.displayName} learnerId={profile.learnerId} sets={visible.filter((i) => i.type === 'flashcards' && !lockedItem(i))} open={practising} onOpen={() => setPractising(true)} />}
            <section className="lh-card lh-progress">
              <h2>My progress</h2>
              <div className="lh-bar" role="img" aria-label={`${lessonsDone} of ${lessons.length} lessons`}>
                <i style={{ width: lessons.length ? `${(lessonsDone / lessons.length) * 100}%` : 0 }} />
              </div>
              <span className="hint">
                {lessonsDone} of {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'} worked on
              </span>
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
                        {new Date(r.date).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                        {r.comment ? tr(' · with a comment from your teacher') : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

            <section className="lh-card">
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
            </section>
          </aside>
          </div>
        </main>
      )}
    </div>
  );
}

type Who = { classId: string; uid: string; name: string; learnerId: string };

// My words: the class flashcard sets and the notebook words due today.
function MyWords({ classId, uid, name, learnerId, sets, open, onOpen }: Who & { sets: Item[]; open: boolean; onOpen: () => void }) {
  const entries = useNotebook(classId, { uid, name, learnerId, teacher: false });
  const mine = useMyNotes(classId, uid);
  const { map } = useFlash(classId, uid);
  const { total, due } = dueWordCount(entries, mine, map);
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
        <span className="hint">Words from the class notebook and your own notebook will be here.</span>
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

function PractiseWords({ classId, uid, name, learnerId, onClose }: Who & { onClose: () => void }) {
  const entries = useNotebook(classId, { uid, name, learnerId, teacher: false });
  const mine = useMyNotes(classId, uid);
  return (
    <section className="lh-card lh-practise" aria-label="Practise my words">
      <span className="row-between">
        <h2>Practise my words</h2>
        <button type="button" className="btn small-btn" onClick={onClose}>
          Close
        </button>
      </span>
      <Practise classId={classId} uid={uid} entries={entries} mine={mine} />
    </section>
  );
}
