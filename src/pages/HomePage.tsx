import { CoversOnHome } from '../components/CoverCard';
import { coverUntil } from '../lib/cover';
import { AddYourName } from '../components/AddYourName';
import { useMyNameOnClasses } from '../lib/myNameOnClasses';
import { lineOf } from '../lib/chatLast';
import { isLate } from '../../functions/learning/late.js';
import { dayAndTime, dayDiff, dayName, daysAgo, time } from '../lib/days';
import { PageFrame } from '../components/PageFrame';
import { FileLink } from '../lib/openFile';
import { openDocPicture } from '../lib/pictures';
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { NewClassDialog } from '../components/NewClassDialog';
import { comingUp, FROM_LIST, isNow, NO_DATE, saveMyZone, titleOf, useNextToTeach, useSuggested, useNotWritten, useTeacherSessionsState, whenNext, WRITE_IT, type Coming as Next, type Occurrence } from '../lib/sessions';
import { ON_COMPUTER, startSession, VIDEO_EARLY, videoWay } from '../lib/startSession';
import { kindLabel } from '../lib/itemKind';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { isTrainerIn, useAppOn, useMyOrg } from '../lib/admin';
import { useSurveyNews } from '../surveys/store';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { PhoneMain, RowSwipe, usePhone } from '../components/phone';
import { MoreButton } from '../components/MoreButton';
import { useHomeRows } from './HomeRows';
import { UiIcon } from '../components/UiIcon';
import { AppLogo } from '../components/AppGrid';
import { openMenuAt } from '../components/ContextMenu';
import { CoverArt } from '../components/Covers';
import { useClassCardMenu } from '../components/ClassCardMenu';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { canEdit, useTeacherClasses } from '../lib/coteach';
import { useSavedWorkFlagged } from '../lib/waitingSync';
import { useClassDetails, useClassWaiting } from './TeacherHome';
import { theme } from '../lib/themes';
import { classDates, classPhase, isDemo, type ClassDoc, type Item } from '../lib/classes';
import { isTaught } from '../lib/classList';
import { lastTime as lastTaught } from '../lib/lastTime';
import { canPrint, canTeachLive, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { newFileRows } from '../lib/newFileMenu';
import { useWaitingChecks, waitingWords } from '../feedback/checks';
import { classNeeds, needsLabels, answerNeeds, filesWaiting, groupKey, sayPage } from '../lib/needs';
import { isLive, hadInEach, taughtInEach } from '../lib/live';
import { teacherSaid } from '../lib/teacherName';
import { makingFile, useMakeFile } from '../lib/useMaking';
import { readNamesAhead } from '../lib/fileNames';
import { fetchClassPage, fetchFilePage, fetchNextPage } from '../lib/fetchAhead';
import { useWithSomething } from '../lib/tidyFile';
import { useMyDocs, newSharedDoc, KIND_LABEL, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { chatTitle, useChats, unreadIn } from '../lib/chat';
import { useHandIns } from '../lib/classFiles';
import { GetStarted } from '../start/GetStarted';
import { LessonPagesPic } from './LessonPagesPic';
import { LookRound } from './FirstHome';
import { useDemoClass } from '../lib/useDemoClass';
import { OverPage } from '../components/AppError';
import './home.css';
import { useOpenReports } from './admin/openReports';
import '../components/needs-line.css';

const LearningOnHome = lazy(() => import('./LearningOnHome').then((m) => ({ default: m.LearningOnHome })));

const ReadyToTeach = lazy(() => import('./ReadyToTeach').then((m) => ({ default: m.ReadyToTeach })));

// The first screen of ELT Suite, a teacher's desk: the next lesson with its own printed pages, the files they
// were working on, what waits for them (only when something does), and their classes. Making something new is
// one button. Nothing else is here, so the next lesson is never hard to find.

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const dayOf = (ms: number) => dayDiff(Date.now(), ms);
const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return daysAgo(ms);
};

/** The names of these tasks, as they arrive. '' for one that has none, or can't be read. */
function useTaskNames(paths: string[]) {
  const [names, setNames] = useState<Record<string, string>>({}), key = [...new Set(paths)].sort().join(' ');
  useEffect(() => {
    let on = true;
    for (const p of key.split(' ').filter(Boolean)) void getDoc(doc(db, p)).then((s) => String(s.data()?.title ?? ''), () => '').then((t) => { if (on) setNames((m) => ({ ...m, [p]: t })); });
    return () => { on = false; };
  }, [key]);
  return names;
}

type Coming = Next & { title: string; c?: ClassDoc };
const colours = (c?: ClassDoc) => (c ? { ['--cc' as string]: theme(c.themeColor).accent, ['--accent' as string]: theme(c.themeColor).accent } : {}) as CSSProperties;
const madeAt = (i: Item) => (i as Item & { createdAt?: { toMillis?: () => number } }).createdAt?.toMillis?.() ?? 0;
/** When a class's lesson was last worked on, or made. */
const workedAt = (i: Item) => Math.max(madeAt(i), i.worked?.at ?? 0);
const lessonAt = (c: ClassDoc, i: Item) => `/class/${c.id}/lesson/${i.id}`;

export function HomePage() {
  const { user, profile } = useAuth();
  const uid = user?.uid ?? '';
  // The teacher's time zone, so colleagues see meeting times on their clock too.
  useEffect(() => void (uid && saveMyZone(uid)), [uid]);
  useEffect(() => fetchNextPage(fetchClassPage), []);
  const name = (profile?.displayName || user?.displayName || '').split(' ')[0];
  const { classes, error: classesError, retry: retryClasses } = useTeacherClasses(uid);
  // An app that is off for this teacher leaves its cards and links out too (components/AppGate).
  const appOn = useAppOn();
  const withClasses = appOn('classes'), withCalendar = appOn('timetable'), withChats = appOn('messages');
  const every = useMemo(() => (classes ?? []).filter((c) => c.status === 'active'), [classes]);
  const ids = every.map((c) => c.id);
  const { items, live } = useClassDetails(ids);
  // With Classes off, only a class being taught right now is left, with the way back into its lesson.
  const active = useMemo(() => (withClasses ? every : every.filter((c) => isLive(live[c.id] ?? null))), [every, withClasses, live]);
  useMyNameOnClasses(classes);
  const cardMenu = useClassCardMenu(active);
  // Their own class before one a colleague shares with them.
  const mine = active.filter((c) => c.teacherId === uid);
  const own = mine.filter((c) => !isDemo(c)), addTo = own.find((c) => !c.learnerCount) ?? own[0];
  const waiting = useClassWaiting(ids), checks = useWaitingChecks(ids);
  useSavedWorkFlagged(every.filter((c) => canEdit(c, uid)).map((c) => c.id), items);
  const docs = useMyDocs(uid);
  const chats = useChats(withChats ? uid : undefined);
  const hand = useHandIns(uid);
  const navigate = useNavigate(), phone = usePhone();
  const [newClass, setNewClass] = useState(false);
  const [demoError, setDemoError] = useState('');
  const demo = useDemoClass(setDemoError);
  // Some organisations make the classes for their teachers.
  const myOrg = useMyOrg(), canMake = myOrg?.policy?.createClasses !== false || isTrainerIn(myOrg, uid);

  // What comes next: times in the calendar and lessons with a time of their own, soonest first.
  const { sessions: planned, loaded: plannedIn } = useTeacherSessionsState(uid, ids);
  const sessions = useMemo(() => (withCalendar ? planned.filter((x) => withClasses || !x.classId) : []), [planned, withCalendar, withClasses]);
  const coming = useMemo(() => {
    const mine = Object.fromEntries(active.map((c) => [c.id, items[c.id] ?? []]));
    return comingUp(sessions, mine, undefined, undefined, hadInEach(live)).map((x): Coming => {
      const c = active.find((k) => k.id === x.classId);
      return { ...x, c, title: x.item?.title ?? (x.o ? titleOf(x.o, mine[x.classId ?? ''], c?.name) : '') };
    });
  }, [active, items, sessions, live]);
  const next = coming[0] as Coming | undefined;
  // A time without a lesson, or no time at all, offers the next one in the class's list. It is only offered: nothing is saved.
  const { c: teachIn, item: offered, loaded: offeredIn } = useNextToTeach(active, items, next, taughtInEach(live));
  const onDeskNow = next ? next.item ?? offered : offered, blank = useNotWritten(next?.c?.id ?? teachIn?.id, onDeskNow);
  const later = coming.slice(1).filter((x) => dayOf(x.at) === 0).slice(0, 4);
  // Nothing here is a teacher's own yet: not one class, and nothing in the calendar. Never before their classes are in,
  // and gone with the first one (a demo class being made keeps it until its own page opens).
  const first = withClasses && classes !== null && ((!classes.length && !coming.length && (!withCalendar || plannedIn)) || !!demo.step);
  // The calendar too: the desk never shows one lesson and then another.
  const [drawn, setDrawn] = useState(false);
  // What is on now, and the way into its video, come by themselves.
  const [, tick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => tick((n) => n + 1), 30000); return () => window.clearInterval(t); }, []);
  const ready = classes !== null && every.every((c) => items[c.id]) && (!withCalendar || plannedIn) && offeredIn;
  // The classes they learn in are read once Home is on the screen and the browser has nothing else to do.
  useEffect(() => {
    if (!ready || drawn) return;
    const idle = 'requestIdleCallback' in window, t = idle ? window.requestIdleCallback(() => setDrawn(true), { timeout: 2000 }) : setTimeout(() => setDrawn(true), 300);
    return () => (idle ? window.cancelIdleCallback(t as number) : clearTimeout(t));
  }, [ready, drawn]);
  const liveNow = active.find((c) => isLive(live[c.id] ?? null));
  const lastTime = (c?: ClassDoc) => c && (items[c.id] ?? []).filter((i) => isTaught(i)).sort((a, b) => b.schedule!.at - a.schedule!.at)[0];

  // “Ready to teach” stays until a teacher's first lesson has been taught. The demo class doesn't count, and a teacher with
  // an archived class, or only colleagues' classes, isn't new.
  const untaught = ready && withClasses && mine.length > 0 && classes.length === every.length && every.every((c) => live[c.id] !== undefined)
    && every.every((c) => isDemo(c) || !(isLive(live[c.id]) || lastTaught(live[c.id], false, items[c.id] ?? []) || items[c.id]?.some((i) => isTaught(i))));
  const starters = appOn('resourcehub') && <OverPage><Suspense fallback={null}><ReadyToTeach /></Suspense></OverPage>;

  const newest = useMemo(() => [...(docs.mine ?? []), ...(docs.withMe ?? [])].sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)), [docs.mine, docs.withMe]);
  // An empty file is in My Files, and isn't something to carry on with.
  const { list: recent, looking } = useWithSomething(newest, uid ?? '', 4);
  // A lesson file that a class has its lesson from: the class's lesson is the one to carry on with, never both. Lessons added
  // before the file was noted on them are known by their name.
  const inClassOf = (d: SharedDoc) => d.kind !== 'lesson' || d.owner !== uid ? undefined : active.flatMap((c) => (items[c.id] ?? []).filter((i) => i.type !== 'material' && (i.fromFile ? i.fromFile === d.id : !/^(untitled.*)?$/i.test(d.title.trim()) && i.title.trim() === d.title.trim())).map((i) => ({ c, i, at: madeAt(i) }))).sort((a, b) => b.at - a.at)[0];
  // The lessons in their classes that they worked on go among the files, by the time of that work.
  const onward = useMemo(() => {
    const files = recent.map((d) => { const own = inClassOf(d); return { d: d as SharedDoc | null, own, at: Math.max(d.updatedAt?.toMillis?.() ?? 0, own?.i.worked?.at ?? 0) }; });
    const inClasses = active.flatMap((c) => (items[c.id] ?? []).filter((i) => i.type !== 'material' && i.worked?.by === uid).map((i) => ({ d: null as SharedDoc | null, own: { c, i, at: madeAt(i) }, at: i.worked!.at })));
    return [...files, ...inClasses].sort((a, b) => b.at - a.at).filter((x, k, all) => !x.own || all.findIndex((y) => y.own?.i.id === x.own!.i.id) === k).slice(0, 4);
  }, [recent, active, items, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // A teacher with no files of their own carries on with the lessons in their classes, newest first.
  const lessons = useMemo(() => active.flatMap((c) => (items[c.id] ?? []).filter((i) => i.type === 'lesson').map((i) => ({ c, i, at: workedAt(i) }))).sort((a, b) => b.at - a.at).slice(0, 4), [active, items]);
  const rows = useHomeRows(uid, teacherSaid(user));
  const makeFile = useMakeFile(), nearMake = () => { if (uid) { readNamesAhead({ owner: uid }); fetchFilePage(); } };
  const make = (k: DocKind, mode?: LessonMode) => {
    if (!user) return;
    void makeFile(makingFile(k, mode), () => newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, k, '', '', { ...(mode ? { mode } : {}), toOpen: true }));
  };

  // Files and recordings that wait, one for each piece of work: a group's is one. A file is handed in when its task is, and
  // waits until it is marked: the same as To mark.
  const sent = useMemo(() => {
    const seen = new Set<string>();
    return (withClasses ? active : []).flatMap((c) => (waiting[c.id] ?? []).flatMap((a) => {
      const item = (items[c.id] ?? []).find((i) => i.id === a.itemId), need = answerNeeds(a, item), group = groupKey(a);
      if (!item || (!need.mark && !need.corrections) || (group && seen.has(group))) return [];
      if (group) seen.add(group);
      return filesWaiting(a).map((w) => ({ c, item, a, w }));
    }));
  }, [active, waiting, items, withClasses]);
  const taskNames = useTaskNames(sent.map(({ c, a }) => `classes/${c.id}/items/${a.itemId}/tasks/${a.taskId}`));
  // New answers to a survey, until its Answers page is opened.
  const asked = useSurveyNews(appOn('surveys') ? uid : undefined);
  const reports = useOpenReports(undefined, uid ?? null);
  // What waits for the teacher: reports about their learners, unread chats, work handed in, new answers to a survey, self-practice due soon. Answers to mark are on each class.
  const needs = useMemo(() => {
    const now = Date.now(), handed = new Map((hand ?? []).map((h) => [h.id, h]));
    const work = sent.flatMap(({ c, item, a, w }) => {
      const h = handed.get(w.files.at(-1)!.id), named = taskNames[`classes/${c.id}/items/${a.itemId}/tasks/${a.taskId}`];
      // Its name, once we have it: the task’s, or the lesson’s for a task without one.
      if (!h || (w.say && named === undefined)) return [];
      const what = w.say ? `“${named || item.title}”` : w.files.length > 1 ? `${w.files.length} files` : h.name;
      return [{ at: h.at, key: 'h' + c.id + h.id, icon: w.say ? 'mic' : 'upload', title: `${h.learner} ${w.say ? 'recorded' : 'handed in'} ${what}${w.again ? ' again' : ''}`, sub: `${c.name} · ${ago(h.at)}`, to: w.say ? sayPage(c.id, a, w.qid) : `/class/${c.id}?tab=reports&view=mark&piece=${encodeURIComponent(`${a.taskId}_${a.learnerUid ?? ''}`)}` }];
    });
    return [
      ...(reports ? [{ key: 'reports', icon: 'flag', title: reports === 1 ? 'A report to read' : `${reports} reports to read`, sub: reports === 1 ? 'About a learner in your class' : 'About learners in your classes', to: '/people?reports' }] : []),
      ...(chats ?? []).filter((c) => unreadIn(c, uid)).slice(0, 4).map((c) => ({ key: 'c' + c.id, icon: 'message', title: chatTitle(c, uid), sub: c.last ? `${c.last.name.split(' ')[0]}: ${lineOf(c.last)}` : 'New message', to: `/people?c=${c.id}` })),
      ...work.sort((a, b) => b.at - a.at).slice(0, 4),
      ...asked.slice(0, 2).map((s) => ({ key: 's' + s.id, icon: 'poll', title: s.said === 'Closed' ? `“${s.title}” has closed` : `${s.said} ${s.said === 'New results' ? 'from' : 'to'} “${s.title}”`, sub: 'Surveys', to: `/doc/${s.id}?tab=answers` })),
      ...active.flatMap((c) => (items[c.id] ?? []).filter((i) => i.due && i.due > now - 864e5 && i.due < now + 2 * 864e5 && !i.hidden).map((i) => ({ key: 'd' + c.id + i.id, icon: 'timer', title: `${i.title} ${isLate(now, i.due) ? 'was' : 'is'} due ${dayName(i.due!).replace(/^T(?=oday|omorrow)|^Y/, (x) => x.toLowerCase())}`, sub: `${c.name} · ${kindLabel(i).toLowerCase()}`, to: lessonAt(c, i) }))),
    ].slice(0, 4);
  }, [chats, hand, sent, taskNames, active, items, uid, asked, reports]);

  const head = (id: string, title: string, to: string, all: string, link = true) => <header className="hm-h"><h2 id={id}>{title}</h2>{link && <Link to={to}>{all}</Link>}</header>;
  const said = (kick: ReactNode, title: string, sub: ReactNode, acts: ReactNode) => (
    <div className="hm-said">
      <span className="hm-kick">{kick}</span>
      <h2 id="hm-next">{title}</h2>
      {sub && <p>{sub}</p>}
      <div className="hm-acts">{acts}</div>
      {later.length > 0 && next && (
        <ul className="hm-later" aria-label="Later today">
          {later.map((x) => <li key={x.key}><Link to={x.c ? (x.item ? lessonAt(x.c, x.item) : `/class/${x.c.id}`) : '/timetable'}>{phone
            ? <><b>{time(x.at)}</b><span className="hm-two"><b>{x.title}</b>{x.c && x.title !== x.c.name && <small>{x.c.name}</small>}</span><UiIcon name="next" size={16} /></>
            : <><b>{time(x.at)}</b> {x.c ? x.c.name : x.title}</>}</Link></li>)}
        </ul>
      )}
    </div>
  );
  // at: when it is next, for a lesson with a time. While an online one is on, its video is beside it, as on its card in the Calendar. Teaching it live comes first, and opens the video too.
  const lessonActs = (c: ClassDoc, i: Item, at?: Coming) => {
    const mode = modeOfItem(i), empty = blank && i.id === onDeskNow?.id, teach = canTeachLive(mode) && !phone && !empty, o = at?.o;
    const on = at && { start: at.at, end: at.end, s: o?.s ?? { kind: 'class' as const, online: true } }, video = on && videoWay(on, i, c);
    return <>
      {teach && <button type="button" className="btn primary" onClick={() => (o ? void startSession(o, i, c, { uid, name: teacherSaid(user) }, navigate) : navigate(lessonAt(c, i) + '?teach=1'))}><UiIcon name="present" size={16} /> Teach live</button>}
      {video && <button type="button" className={'btn' + (teach ? '' : ' primary')} onClick={video}><UiIcon name="video" size={16} /> Open the video</button>}
      <Link className={'btn' + (teach || video ? '' : ' primary')} to={lessonAt(c, i)}>{empty ? WRITE_IT : 'Open the lesson'}</Link>
      {canPrint(mode) && !phone && !empty && <Link className="btn" to={lessonAt(c, i) + '?print=1'}><UiIcon name="print" size={16} /> Print</Link>}
      {phone && on && canTeachLive(mode) && isNow(on as Occurrence, VIDEO_EARLY) && <p className="hint">{ON_COMPUTER}</p>}
    </>;
  };
  const beside = (c: ClassDoc | undefined, i?: Item) => c && (i ? <LessonPagesPic key={i.id} uid={uid} c={c} item={i} to={lessonAt(c, i)} /> : <CoverArt cover={c.cover} classId={c.id} className="hm-art" />);

  // Beside “Make your first class” is the demo class, unless they have files to carry on with: then it is a button here.
  const lessonRow = (c: ClassDoc, i: Item, at: number) => (
    <li key={c.id + i.id} data-menu-row={phone || undefined}>
      <Link to={lessonAt(c, i)}>
        <FileIcon kind="lesson" size={36} />
        <span className="hm-two"><b>{i.title}</b><small>{c.name}{at ? ` · ${ago(at)}` : ''}</small></span>
      </Link>
      {phone && <MoreButton label={`More for ${i.title}`} items={() => rows.lesson(c, i)} />}
    </li>
  );
  const look = first && canMake && !!docs.mine && !!docs.withMe && !recent.length && !looking;
  const start = (): { text: ReactNode; pic: ReactNode } => ({
    text: !canMake ? said('Welcome', 'Your classes are on their way', `${myOrg?.name} makes the classes for its teachers. Yours will be here when they’re ready.`, null)
      : said('Start here', 'Make your first class', 'Give it a name and a level, then add your learners’ names. Each one gets a PIN to sign in with.', <>
        <button type="button" className="btn primary" onClick={() => setNewClass(true)}>Make a class</button>
        {first && recent.length > 0 && <button type="button" className="btn" disabled={!!demo.step} onClick={() => void demo.make()}>{demo.step ? demo.step + '…' : 'Try a demo class'}</button>}
        {demoError && !look && <p className="error" role="alert">{demoError}</p>}
      </>),
    pic: <CoverArt cover={null} classId="" className="hm-art" />,
  });
  const desk = (): { c?: ClassDoc; text: ReactNode; pic?: ReactNode } | null => {
    if (first) return start();
    if (liveNow) {
      const item = (items[liveNow.id] ?? []).find((i) => i.id === live[liveNow.id]?.itemId);
      return { c: liveNow, text: said(<><i className="hm-dot" aria-hidden="true" /> Live now</>, item?.title ?? liveNow.name, item && item.title !== liveNow.name ? `${liveNow.name} · Your learners are in the lesson.` : 'Your learners are in the lesson.', <Link className="btn primary" to={item ? lessonAt(liveNow, item) : `/class/${liveNow.id}`}>Go to the lesson</Link>), pic: beside(liveNow, item) };
    }
    if (next) {
      const now = next.o ? isNow(next.o) : next.at <= Date.now();
      const last = lastTime(next.c);
      const kick = whenNext(next);
      if (next.c && next.item) return { c: next.c, text: said(kick, next.title, `${next.c.name}${last && last.id !== next.item.id ? ` · Last time: ${last.title}` : ''}`, lessonActs(next.c, next.item, next)), pic: beside(next.c, next.item) };
      if (next.c && offered) return { c: next.c, text: said(kick, offered.title, `${next.c.name} · ${FROM_LIST}`, lessonActs(next.c, offered, next)), pic: beside(next.c, offered) };
      const start = next.o && <button type="button" className={'btn' + (now ? ' primary' : '')} onClick={() => void startSession(next.o!, undefined, next.c, { uid, name: teacherSaid(user) }, navigate)}>{now ? 'Start' : 'Open'}</button>;
      if (next.c) return { c: next.c, text: said(kick, next.title, [next.title !== next.c.name && next.c.name, next.o?.s.online && 'Online', last && `Last time: ${last.title}`].filter(Boolean).join(' · '), <>{now && next.o?.s.online && start}<Link className={'btn' + (now && next.o?.s.online ? '' : ' primary')} to={`/class/${next.c.id}`}>Open the class</Link></>), pic: beside(next.c) };
      return { text: said(kick, next.title, 'Meeting', <>{next.o?.s.online && start}<Link className="btn" to="/timetable">Calendar</Link></>) };
    }
    if (teachIn && offered) return { c: teachIn, text: said(NO_DATE, offered.title, `${teachIn.name} · ${FROM_LIST}`, lessonActs(teachIn, offered)), pic: beside(teachIn, offered) };
    if (active.length) return { c: active[0], text: said((items[active[0].id] ?? []).some((i) => i.type === 'lesson') ? 'No lesson planned' : 'No lessons yet', 'Plan your next lesson', 'Make the lesson in a class and set a time, and it’ll be ready for you here.', <Link className="btn primary" to={`/class/${active[0].id}`}>Open {active[0].name}</Link>), pic: beside(active[0]) };
    if (!withClasses) return null; // nothing to put on the desk: their files take the row
    return start();
  };
  const onDesk: ReturnType<typeof desk> = classesError && classes === null
    ? { text: <div className="hm-said" role="alert"><h2 id="hm-next">We couldn’t load your classes</h2><p>{classesError}</p><div className="hm-acts"><button type="button" className="btn primary" onClick={retryClasses}>Try again</button></div></div> }
    : ready ? desk() : null;

  const cards = active.map((c) => ({ c, session: coming.find((x) => x.c?.id === c.id), last: lastTime(c) }))
    .sort((a, b) => (a.session?.at ?? Infinity) - (b.session?.at ?? Infinity));
  // A time without a lesson, and a class with no times, have the next one in the class's list here too, as the large card does.
  const fromList = useSuggested(cards.slice(0, 8).filter((x) => (x.session ? !x.session.item : !x.last)).map((x) => x.c.id), items, taughtInEach(live));
  const pill = (c: ClassDoc) => {
    if (isLive(live[c.id] ?? null)) return <span className="hm-pill live">Live now</span>;
    const waits = needsLabels(classNeeds(waiting[c.id] ?? [], items[c.id] ?? []));
    const toCheck = (checks[c.id] ?? []).reduce((n, w) => n + w.n, 0);
    return waits.length ? <span className="hm-pill">{waits[0].text}</span> : toCheck ? <span className="hm-pill">{waitingWords(toCheck)}</span> : null;
  };

  const making = (e: MouseEvent<HTMLButtonElement>) => openMenuAt(e.currentTarget, [...(withClasses ? [{ label: 'Class', drawn: <AppLogo k="classes" size={22} />, onClick: () => setNewClass(true) }, 'sep' as const] : []), ...newFileRows((k, mode) => void make(k, mode), { on: appOn, own: { /* There its game is chosen by its picture, as New minigame asks. */ minigame: phone ? undefined : () => navigate('/minigames'), recording: () => navigate('/media/recording/new'), video: () => navigate('/media/video/new'), pdf: () => navigate('/pdf') } })]);
  return (
    <div className="shell hm-shell">
      <TopBar>
        <MainNav on="home" />
      </TopBar>
      <PageFrame kind="plain" className="hm">
        <div className="hm-hello">
          <div>
            <h1>{greeting()}{name ? `, ${name}` : ''}</h1>
            <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
          {phone ? <PhoneMain label="Make" onClick={making} /> : <button type="button" className="btn hm-make" aria-haspopup="menu" onPointerEnter={nearMake} onFocus={nearMake} onClick={making}><UiIcon name="plus" size={16} /> Make</button>}
        </div>

        {profile?.role === 'teacher' && !name && <AddYourName />}

        {/* The first Home already says the first step: the rest of them follow the first class. The demo class ticks nothing. */}
        {ready && !first && withClasses && <GetStarted classAt={addTo && `/class/${addTo.id}`} auto={{
          class: !!classes?.some((c) => !isDemo(c)),
          // Learners are learners, in the demo class too: nobody is asked for one when there are some.
          learners: active.some((c) => (c.learnerCount ?? 0) > 0),
          lesson: active.some((c) => !isDemo(c) && !!items[c.id]?.some((i) => i.type === 'lesson')),
        }} />}

        {/* On a phone the class cards are far down: what waits to be marked is said first, and opens the writing itself. */}
        {phone && cards.map(({ c }) => ({ c, n: classNeeds(waiting[c.id] ?? [], items[c.id] ?? []).mark })).filter((x) => x.n).slice(0, 3).map(({ c, n }) => (
          <Link key={c.id} className="cw-needs" to={`/class/${c.id}?mark`}><b>{n}</b>{' '}<span>{n === 1 ? 'answer' : 'answers'} to mark in {c.name}</span><span className="cw-needs-go">{n === 1 ? 'Mark the answer' : 'Mark them'}</span></Link>
        ))}

        {withClasses && uid && <CoversOnHome classes={active} uid={uid} />}
        <div className={'hm-cols' + (ready && !onDesk ? ' is-one' : '') + (first ? ' is-first' : '')}>
          {!(ready && !onDesk) && <section className={'hm-desk' + (onDesk && !(classesError && classes === null) ? '' : ' plain')} style={colours(onDesk?.c)} aria-labelledby={onDesk ? 'hm-next' : undefined} aria-busy={!onDesk || undefined}>
            {onDesk ? <>{onDesk.text}{onDesk.pic}</> : <p className="hm-said" role="status">One moment…</p>}
          </section>}
          {look ? <LookRound step={demo.step} error={demoError} onTry={() => void demo.make()} /> : <section className="hm-sheet" aria-labelledby="hm-files">
            {head('hm-files', 'Carry on with', '/my-files', 'My Files', appOn('files'))}
            {docs.mine === null || docs.withMe === null || (looking && !recent.length) ? <p className="hm-none" role="status">One moment…</p> : recent.length ? (
              <div className="hm-rows">{phone && <RowSwipe />}<ul>{onward.map(({ d, own, at }) => own ? lessonRow(own.c, own.i, at || own.at) : d && (
                <li key={d.id} data-menu-row={phone || undefined}>
                  <FileLink to={`/doc/${d.id}`} onClick={(e) => openDocPicture(d, recent, e) && e.preventDefault()}>
                    <FileIcon kind={d.kind as FileKind} sub={d.ltype} size={36} />
                    <span className="hm-two"><b>{d.title}</b><small>{KIND_LABEL[d.kind] ?? 'File'}{d.updatedAt?.toMillis ? ` · ${ago(d.updatedAt.toMillis())}` : ''}{d.owner !== uid ? ` · ${d.ownerName}` : ''}</small></span>
                  </FileLink>
                  {phone && <MoreButton label={`More for ${d.title}`} items={() => rows.file(d)} />}
                </li>
              ))}</ul></div>
            ) : lessons.length ? (
              <div className="hm-rows">{phone && <RowSwipe />}<ul>{lessons.map(({ c, i, at }) => lessonRow(c, i, at))}</ul></div>
            ) : <p className="hm-none">No recent work yet. The documents, lessons, flashcards and recordings you make or open will be here.</p>}
          </section>}
        </div>

        {rows.windows}

        {first && starters}

        {needs.length > 0 && (
          <section aria-labelledby="hm-needs">
            <header className="hm-h"><h2 id="hm-needs">Waiting for you</h2></header>
            <ul className="hm-needs">{needs.map((x) => (
              <li key={x.key}><Link to={x.to}><span className="hm-ic" aria-hidden="true"><UiIcon name={x.icon} size={16} /></span><span className="hm-two"><b>{x.title}</b><small>{x.sub}</small></span></Link></li>
            ))}</ul>
          </section>
        )}

        {withClasses && active.length > 0 && (
          <section aria-labelledby="hm-classes">
            {head('hm-classes', 'Your classes', '/classes', active.length > 8 ? `All ${active.length} classes` : 'All classes')}
            <ul className="hm-cards">{cards.slice(0, 8).map(({ c, session, last }) => {
              const soon = session ? { at: session.at, title: session.item || session.title !== c.name ? session.title : fromList[c.id]?.title ?? 'No lesson yet' } : undefined;
              return (
                <li key={c.id} {...cardMenu.card(c)} style={colours(c)}>
                  <Link to={`/class/${c.id}`}>
                    <CoverArt cover={c.cover} classId={c.id} className="hm-cardart" />
                    {pill(c)}
                    <span className="hm-cardin">
                      <span className="hm-cn"><b>{c.name}</b><small>{c.level}</small></span>
                      {coverUntil(c, uid) && <small>{coverUntil(c, uid)}</small>}
                      <em>{soon?.title ?? last?.title ?? fromList[c.id]?.title ?? 'Nothing planned yet'}</em>
                      <small>{soon ? dayAndTime(soon.at) : last ? 'Last time' : classPhase(c) === 'soon' ? `Starts soon · ${classDates(c)}` : `${c.learnerCount ?? 0} ${(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}`}</small>
                    </span>
                  </Link>
                </li>
              );
            })}</ul>
            {cardMenu.window}
          </section>
        )}

        {drawn && !first && untaught && starters}

        {drawn && withClasses && uid && <OverPage><Suspense fallback={null}><LearningOnHome uid={uid} /></Suspense></OverPage>}
      </PageFrame>
      {newClass && uid && <NewClassDialog teacherId={uid} onClose={() => setNewClass(false)} onCreated={(id) => navigate(`/class/${id}`)} />}
    </div>
  );
}
