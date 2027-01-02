import { setDoc } from 'firebase/firestore';
import { ShareOut } from '../components/ShareOut';
import { useBackCloses, usePageSwipe, byTouch } from '../lib/touch';
import { hasVideoRoom, modeOfItem } from '../lib/lessonMode';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { useTeacherClasses } from '../lib/coteach';
import { useClassDetails } from './TeacherHome';
import { theme } from '../lib/themes';
import { addSession, comingUp, useSuggested, cancelledIn, cancelTimes, changeFrom, dragFrom, endSessions, cutAt, forgetOff, giveLesson as giveTime, isNow, lessonHad, lessonOf, loneLessons, occurrences, partsOf, placeIn, putBack, removeSession, replaceOccurrence, saveMyZone, saveSession, setSessionZone, skipWeek, titleOf, useTeacherSessions, weeksFrom, whenText, type Occurrence, type Session, type SessionKind, useClassTopics } from '../lib/sessions';
import { fromFields, localZone } from '../lib/tz';
import { isSeries } from '../lib/repeat';
import { datedText, scopeWords } from '../lib/scopeWords';
import { timesOfClass } from './timetable/tellHost';
import { useGcalSetting, useGcalSync } from '../lib/gcal';
import { external, joinUrl, useVideoPrefs, videoLabel } from '../lib/meetings';
import { startSession, videoWay } from '../lib/startSession';
import { tell } from '../lib/ask';
import { typingIn } from '../lib/keys';
import { covered, hintOf, pressed, tipOf, useNewHere, useShortcutPlace } from '../lib/shortcuts';
import { openShortcuts } from '../components/Shortcuts';
import { IconBtn, UiIcon } from '../components/UiIcon';
import { PhoneMain, usePhone } from '../components/phone';
import { onPhone } from '../lib/useMedia';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { isTaught, nextLesson } from '../lib/classList';
import { AddToClassWindow } from '../components/AddToClass';
import { PickSheet } from '../components/phone/PickSheet';
import { PhoneMonth } from './timetable/PhoneMonth';
import type { StripHandle } from './timetable/strip';
import { makePassing, usePassing, type Passing } from './timetable/passing';
import { GoSheet, PhoneTop, ViewSheet } from './timetable/PhoneTop';
import { Hills } from './timetable/marks';
import { addDays, addMonths, clockRange, isToday, lengthText, longDay, MINS, mondayOf, monthDiff, monthStart, niceStart, shortDay, span, spanTitle, startOfDay, step, usualMinutes, VIEWS, type View } from './timetable/dates';
import { HOUR, hourFits, HOURS_FROM, HOURS_TO, TimeGrid, type GridEv } from './timetable/TimeGrid';
import { MonthGrid } from './timetable/MonthGrid';
import { EndlessSchedule, MiniMonth, Schedule } from './timetable/Schedule';
import { MoreList, QuickCreate } from './timetable/Cards';
import { useOpenLearning } from '../lib/learning';
import { learningPath } from '../lib/learningTab';
import { addHoliday, addHolidays, changeHoliday, countOf, inHolidays, holidaysOn, namesOn, removeHoliday, useHolidays, type Holiday } from '../lib/holidays';
import { OffDay, OffDays, OpenOff } from './timetable/OffDays';
import { PublicDays, usePublicDays } from './timetable/publicDays';
import { PublicHolidays } from './timetable/PublicHolidays';
import { LessonCount } from './timetable/LessonCount';
import { OffPop, SessionPop, sessionGo } from './timetable/SessionPop';
import { CallPerson } from './timetable/CallPerson';
import { CallHistoryPage } from './timetable/CallHistory';
import { useCalls } from './timetable/useCalls';
import { OnNow, useRooms, VideoRooms } from './timetable/VideoRooms';
import { useInVideo } from '../lib/presence';
import { hadInEach, liveRef, taughtInEach } from '../lib/live';
import { useGroupSets } from '../lib/groups';
import { GroupsDialog } from '../components/GroupsDialog';
import { strongAccent } from '../lib/lessonStyle';
import { clashLine } from './timetable/clash';
import { beforeChange, told, untold, type ClassNews, type ClassTime } from '../lib/classNews';
import { TellClass } from './timetable/TellClass';
import { SessionDialog, type Changing } from './timetable/SessionDialog';
import { Pop, ScopeAsk, ToastBar, type Anchor, type Scope, type ScopeReq, type Toast } from './timetable/Pop';
import './timetable.css';
import './timetable/phone-look.css';
import './timetable/off.css';

// Timetable: classes and meetings by day, week, month or as a list. Class sessions open the
// lesson and the class's video room; meetings get a call room when they start, and everyone
// invited is called. It works like a calendar: drag to add, drag to move, keys to get about.

// Kept on this device: the view, the side panel, which calendars are hidden, the last class.
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem('ll.ttb.' + k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem('ll.ttb.' + k, v);
    } catch {
      /* private window */
    }
  },
};
const HOUR_MS = 3600e3, HOUR_PHONE = 56;
const NARROW = '(max-width: 700px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)'; // a phone on its side too
const narrowNow = () => window.matchMedia(NARROW).matches;
function useNarrow() {
  const [n, setN] = useState(narrowNow);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const on = () => setN(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return n;
}
const lines = (...l: (string | undefined | false | 0)[]) => l.filter(Boolean).join(' ') || undefined;
// One time of a session on its own, with the lesson and the name it has now.
const copyOf = (s: Session, own: Pick<Session, 'itemId' | 'title'>): Omit<Session, 'id'> => {
  const { id: _id, at: _at, gcal: _g, ...rest } = s;
  return { ...rest, ...own, live: null, skip: [], off: undefined, repeat: null, weeks: 1 };
};

export function TimetablePage() {
  // The week; or, from Call a person, the call history (?history) or one call in it (?call=…).
  const [params] = useSearchParams();
  const callId = params.get('call');
  return callId || params.has('history') ? <CallHistoryPage callId={callId} /> : <Week />;
}

function Week() {
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const me = useMemo(() => ({ uid, name: user?.displayName || 'Teacher' }), [uid, user?.displayName]);
  const navigate = useNavigate();
  const { classes } = useTeacherClasses(uid);
  const active = useMemo(() => (classes ?? []).filter((c) => c.status === 'active'), [classes]);
  const sessions = useTeacherSessions(uid, active.map((c) => c.id));
  const { items, live } = useClassDetails(active.map((c) => c.id));
  const learning = useOpenLearning(uid); // classes where this teacher is a learner: only shown, never changed here
  const holidays = useHolidays(uid);
  const calls = useCalls();
  const dirx = calls.dir;
  const colleagues = dirx?.groups.find((g) => g.id === 'colleagues')?.people ?? [];

  // eltsuite.com/timetable?day=2026-10-29 (the link in Google Calendar) opens that day.
  const [params] = useSearchParams();
  const linked = /^\d{4}-\d{2}-\d{2}$/.test(params.get('day') ?? '') ? startOfDay(fromFields(params.get('day')!, '12:00', localZone())) : null;
  const [view, setViewNow] = useState<View>(() => {
    if (linked) return 'day';
    const saved = VIEWS.find((v) => v.k === store.get('view'))?.k;
    // A phone starts with what is coming up; an empty day says nothing. After that, the view chosen last.
    return saved ?? (narrowNow() ? 'schedule' : 'week');
  });
  const [anchor, setAnchor] = useState(() => linked ?? startOfDay(Date.now()));
  const [dir, setDir] = useState(0);
  // On a touch screen days and months are a strip that a finger leaves anywhere (timetable/strip.ts): `left` is the day at its
  // left edge, when that isn't where the view itself would start. The heading goes along with it, without drawing the page again.
  const touch = byTouch(), strip = useRef<StripHandle | null>(null), head = useRef(makePassing()).current;
  const [left, setLeft] = useState<number | null>(null);
  const nowSeen = useRef(makePassing()).current, [dating, setDating] = useState(false), [again, setAgain] = useState(0); // a phone: the sheet of months; and the Schedule from its start again
  const [hour, setHourNow] = useState(() => hourFits(Number(store.get('hour')) || (onPhone() ? HOUR_PHONE : HOUR)));
  const setHour = (px: number) => (setHourNow(px), store.set('hour', String(px)));
  const [side, setSide] = useState(() => store.get('side') !== '0');
  const [drawer, setDrawer] = useState(false);
  const [hidden, setHidden] = useState<string[]>(() => (store.get('hidden') ?? '').split(',').filter(Boolean));
  const [lastClass, setLastClass] = useState(() => store.get('class'));
  const [pending, setPending] = useState<{ start: number; end: number; at: Anchor; title?: string; /** The time typed in its card since. */ at2?: { start: number; end: number } } | null>(null);
  const [reveal, setReveal] = useState<number | null>(null);
  const [hold, setHold] = useState<{ key: string; start: number; mins: number } | null>(null);
  const [picked, setPicked] = useState<{ ev: GridEv; at: Anchor } | null>(null);
  const [making, setMaking] = useState<{ ev: GridEv; at: Anchor; c: ClassDoc } | null>(null);
  const [phoning, setPhoning] = useState<Anchor | null>(null);
  const [grouping, setGrouping] = useState<{ classId: string; back: { ev: GridEv; at: Anchor } | null } | null>(null);
  const [more, setMore] = useState<{ day: number; list: GridEv[]; at: Anchor } | null>(null);
  const [editing, setEditing] = useState<Partial<Session> | null>(null);
  const [isNew, setIsNew] = useState(false); // from New: no day or time was chosen for it
  const [of, setOf] = useState<Changing | null>(null); // the repeating session being changed
  const [scope, setScope] = useState<ScopeReq | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [telling, setTelling] = useState<{ c: string; news: ClassNews; again: boolean; toast?: Toast } | null>(null);
  const narrow = useNarrow(), phone = usePhone();
  useBackCloses(drawer && !phone, () => setDrawer(false)); // a phone's sheet has its own
  // Phones show a day, three days or the schedule; weeks and months need a bigger screen.
  useEffect(() => {
    if (narrow && !phone && (view === 'week' || view === 'month')) setViewNow('day');
  }, [narrow, view]);
  // The teacher's time zone; and sessions from before time zones were kept get theirs, once.
  useEffect(() => void (uid && saveMyZone(uid)), [uid]);
  const zoned = useRef(new Set<string>());
  useEffect(() => {
    for (const s of sessions) if (s.owner === uid && !s.tz && !zoned.current.has(s.id)) (zoned.current.add(s.id), void setSessionZone(s, localZone()).catch(() => {}));
  }, [sessions, uid]);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  const cls = (id?: string | null) => active.find((c) => c.id === id);
  // Google Calendar: everything in this timetable, kept up to date while it is open.
  const gset = useGcalSetting(uid);
  const vprefs = useVideoPrefs(uid);
  const itemOf = (o: Pick<Occurrence, 's' | 'start'>) => (o.s.id.startsWith('i:') ? named(o.s) : lessonOf(o, items[o.s.classId ?? '']));
  const named = (s: Session) => (s.itemId ? (items[s.classId ?? ''] ?? []).find((i) => i.id === s.itemId) : undefined);
  const nameOf = (o: Occurrence) => titleOf(o, items[o.s.classId ?? ''], cls(o.s.classId)?.name);
  const sync = useGcalSync(
    uid,
    sessions.map((s) => {
      const c = cls(s.classId);
      const link = joinUrl(s);
      const meet = s.online && s.video?.kind === 'meet' && s.video.by === uid && !s.video.url;
      return {
        s,
        extras: {
          className: c?.name,
          // One event there is every time of a series, and each time has its own lesson.
          lessonTitle: isSeries(s) ? undefined : itemOf({ s, start: s.start })?.title,
          video: link ? { url: link, label: videoLabel(s.video?.kind) } : s.kind === 'class' && s.online && !external(s) && c?.video?.url ? { url: c.video.url, label: 'Class video room' } : null,
          conference: meet ? { createRequest: { requestId: `elt-${s.id}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } } : null,
        },
      };
    }),
    gset,
  );
  const mine = (o: Occurrence) => o.s.owner === uid || !!cls(o.s.classId);
  const colorOf = (o: Occurrence) => (o.s.kind === 'class' ? theme(cls(o.s.classId)?.themeColor).accent : 'var(--ink)');
  // The class, or, when the session is named after its class, its lesson.
  const lessonLine = (o: Occurrence) => itemOf(o)?.title ?? (o.end > Date.now() ? 'No lesson yet' : '');
  const subOf = (o: Occurrence) => (o.s.kind === 'class' ? (cls(o.s.classId)?.name === nameOf(o) ? lessonLine(o) : [cls(o.s.classId)?.name, itemOf(o)?.title !== nameOf(o) && itemOf(o)?.title].filter(Boolean).join(' · ')) : (o.s.attendees ?? []).length ? `Meeting with ${[o.s.owner !== uid ? o.s.ownerName : '', ...(o.s.attendees ?? []).filter((a) => a !== uid).map((a) => o.s.names?.[a] ?? 'a colleague')].filter(Boolean).join(', ')}` : 'Meeting');
  const shown = (o: Occurrence) => !hidden.includes(o.s.kind === 'meeting' ? 'meetings' : o.s.classId ?? '');

  const gridded = view === 'day' || view === 'three-days' || view === 'week', strips = gridded ? touch : view === 'month' && phone, endless = touch && view === 'schedule';
  const { from, to, days } = left !== null && view === 'week' ? span(view, left, true) : span(view, anchor);
  // Lessons with a time but no session yet show too, lightly.
  const loneIn = (a: number, b: number): Occurrence[] =>
    active.flatMap((c) =>
      loneLessons(sessions, items[c.id], c.id, a, b)
        .map((i) => ({ s: { id: 'i:' + i.id, owner: uid, ownerName: '', kind: 'class' as SessionKind, title: i.title, classId: c.id, itemId: i.id, start: i.schedule!.at, mins: 60, online: hasVideoRoom(modeOfItem(i)) } as Session, start: i.schedule!.at, end: i.schedule!.at + 3600e3, week: 0 })),
    );
  // What is cancelled is only shown: nothing else here looks at it.
  const everything = [...occurrences(sessions, from, to), ...cancelledIn(sessions, from, to), ...loneIn(from, to)];
  const all = everything.filter(shown);
  // What is next in every class and meeting, and who is waiting in the rooms about to be used.
  const coming = occurrences(sessions, Date.now() - 3 * 3600e3, Date.now() + 14 * 864e5).filter((o) => o.end > Date.now());
  const teachesOnline = (o: Occurrence) => o.s.online && (o.s.kind === 'meeting' || !itemOf(o) || hasVideoRoom(modeOfItem(itemOf(o))));
  const ownRoom = (o: Occurrence) => o.s.kind === 'class' && teachesOnline(o) && !external(o.s);
  const inVideo = useInVideo([...new Set([...coming.filter((o) => ownRoom(o) && o.start < Date.now() + 3600e3).map((o) => o.s.classId!), ...(picked && ownRoom(picked.ev.o) ? [picked.ev.o.s.classId!] : [])])]);
  // Where a class usually meets: as in its last session, or as its next lesson is taught.
  const meetsOnline = (id: string) => {
    const last = sessions.filter((s) => s.kind === 'class' && s.classId === id).sort((a, b) => b.start - a.start)[0];
    if (last) return !!last.online && (!named(last) || hasVideoRoom(modeOfItem(named(last))));
    const next = nextLesson(items[id] ?? []);
    return !next || hasVideoRoom(modeOfItem(next));
  };
  // What else is in the calendar at that time, in words for the forms. What is being changed doesn't count.
  const clash = (at: Pick<Session, 'start' | 'mins' | 'repeat' | 'tz'>, changed?: Partial<Session>, of?: Changing | null) => {
    const own = of?.s.id ?? changed?.id, others = sessions.flatMap((s) => (s.id !== own ? [s] : of?.which === 'one' ? [{ ...s, skip: [...(s.skip ?? []), of.week] }] : of?.cut ? [of.cut.before] : []));
    return clashLine(at, others, classes ?? []);
  };
  // The next time of a class, when no lesson was chosen for it: the next lesson in its list, as on Home and the class's own page.
  const firsts = useMemo(() => new Map(comingUp(sessions.filter((s) => s.kind === 'class'), Object.fromEntries(active.map((c) => [c.id, items[c.id] ?? []])), undefined, undefined, hadInEach(live)).reverse().map((x) => [x.classId!, x])), [sessions, items, active, live, Math.floor(Date.now() / 60000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextInList = useSuggested([...firsts].filter(([, x]) => !x.item).map(([id]) => id), items, taughtInEach(live));
  const fromList = (o: Occurrence) => { const id = o.s.classId ?? '', x = firsts.get(id); return !itemOf(o) && !o.off && x?.o?.s.id === o.s.id && x.at === o.start ? nextInList[id] : undefined; };
  const start = (o: Occurrence) => void startSession(o, itemOf(o) ?? fromList(o), cls(o.s.classId), me, navigate, !teachesOnline(o));
  const rooms = useRooms({ classes: active, coming, waiting: inVideo, calls, teachesOnline, onStart: start });
  // The time and place under a session's name: online, the room it is in, or who is waiting.
  // On a phone only what is on now, or comes next, stands out, and says when.
  const nextUp = phone ? [...coming, ...loneIn(startOfDay(Date.now()), Date.now() + 14 * 864e5)].filter((o) => o.end > Date.now() && shown(o)).sort((a, b) => a.start - b.start)[0] : undefined;
  const soonIn = (o: Occurrence) => { const m = Math.ceil((o.start - Date.now()) / 60000); return m <= 0 ? 'On now' : m < 60 ? `In ${m} ${m === 1 ? 'minute' : 'minutes'}` : 'Next'; };
  const draw = (o: Occurrence): GridEv => {
    if (o.off) return { o, title: nameOf(o) || 'Untitled', color: colorOf(o), sub: o.off.name ?? '', where: 'Cancelled', online: false, off: true, edit: false, key: o.s.id + ':' + o.week };
    const next = !!nextUp && nextUp.s.id === o.s.id && nextUp.week === o.week, meeting = o.s.kind === 'meeting';
    const color = colorOf(o);
    const waits = ownRoom(o) && isNow(o, 60) ? (inVideo[o.s.classId!] ?? []).length : 0;
    return { o, title: nameOf(o) || 'Untitled', lesson: !waits && itemOf(o)?.title !== nameOf(o) ? itemOf(o)?.title : undefined, color, sub: subOf(o), where: waits ? `${waits} waiting` : teachesOnline(o) ? 'Online' : o.s.place?.trim() || 'In person', online: teachesOnline(o), soon: next ? soonIn(o) : undefined, bare: phone && !meeting && o.end > Date.now() && !itemOf(o), deep: phone ? (next ? (meeting ? '#4f4a43' : theme(cls(o.s.classId)?.themeColor).text) : undefined) : (waits > 0 || isNow(o)) && o.s.kind === 'class' ? strongAccent(theme(cls(o.s.classId)?.themeColor).accent) : undefined, edit: mine(o), key: o.s.id + ':' + o.week };
  };
  const evs: GridEv[] = all.map(draw);
  const after = Math.max(to, Date.now()), nextAfter = everything.length ? undefined : [...occurrences(sessions, after, after + 180 * 864e5), ...loneIn(after, after + 180 * 864e5)].filter((o) => o.start >= after).sort((a, b) => a.start - b.start)[0];
  // Their lessons as a learner, marked “Learning”. A click opens the class as its learner.
  const learningIn = (a: number, b: number): GridEv[] => learning.filter((c) => !hidden.includes(c.id)).flatMap((c) => {
    const its = c.items as unknown as Item[], lone = loneLessons(c.sessions, its, c.id, a, b)
      .map((i): Occurrence => ({ s: { id: 'i:' + i.id, owner: '', ownerName: '', kind: 'class', title: i.title, classId: c.id, itemId: i.id, start: i.schedule!.at, mins: 60, online: false }, start: i.schedule!.at, end: i.schedule!.at + HOUR_MS, week: 0 }));
    return [...occurrences(c.sessions, a, b), ...cancelledIn(c.sessions, a, b), ...lone].map((o) => ({ o, title: (!o.off && lessonOf(o, its)?.title) || c.name, color: theme(c.themeColor).accent, sub: ['Learning', c.name].join(' · '), where: o.off ? 'Cancelled' : 'Learning', off: !!o.off, online: false, edit: false, key: `learn:${c.id}:${o.s.id}:${o.week}` }));
  });
  evs.push(...learningIn(from, to));
  // The sessions of any other days, for what a finger brings: worked out once, until something they say changes.
  const minute = Math.floor(Date.now() / 60000), waiting = JSON.stringify(Object.entries(inVideo).map(([c, l]) => [c, l.length]));
  const known = useRef(new Map<string, GridEv>()), latest = useRef({ draw, learningIn, loneIn, shown });
  latest.current = { draw, learningIn, loneIn, shown };
  const evsIn = useMemo(() => {
    const had = new Map<string, GridEv[]>();
    known.current.clear();
    return (a: number, b: number) => {
      const key = `${a}:${b}`, was = had.get(key);
      if (was) return was;
      const now = latest.current, list = [...[...occurrences(sessions, a, b), ...cancelledIn(sessions, a, b), ...now.loneIn(a, b)].filter(now.shown).map(now.draw), ...now.learningIn(a, b)];
      for (const [i, e] of list.entries()) { const same = known.current.get(e.key); if (same) list[i] = same; else known.current.set(e.key, e); }
      had.set(key, list);
      return list;
    };
  }, [sessions, items, active, learning, hidden, waiting, minute, phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickedKey = picked?.ev.key ?? null;
  // Dots in the small month: which days have something on.
  const busyDays = useMemo(() => {
    const a = addMonths(monthStart(anchor), -2);
    return new Set([...occurrences(sessions, a, addMonths(a, 5)), ...learning.flatMap((c) => occurrences(c.sessions, a, addMonths(a, 5)))].map((o) => startOfDay(o.start)));
  }, [sessions, learning, anchor]);

  const [long, setLong] = useState<GridEv | null>(null); // whose length is being chosen, on a phone
  const closeAll = () => (setPending(null), setPicked(null), setMore(null), setPhoning(null));
  const go = (d: number) => {
    closeAll();
    if (strips && strip.current) return strip.current.step(view === 'week' ? 7 * d : view === 'three-days' ? 3 * d : d);
    if (endless && phone) return jump(addDays(mondayOf(head.now() ?? anchor), 7 * d)); // a week begins on its Monday
    setDir(d); setAnchor((a) => step(view, endless ? head.now() ?? a : a, d)); head.set(null);
  };
  const page = useRef<HTMLDivElement>(null);
  usePageSwipe(page, !strips, { can: () => true, go, arrives: true }, `${view} ${strips}`);
  const chosen = useRef(0); // the day the teacher chose, by a press and not by going past it
  const jump = (d: number) => {
    chosen.current = startOfDay(d); closeAll(); setDir(d === anchor ? 0 : d > anchor ? 1 : -1); setAnchor(startOfDay(d)); setLeft(null); head.set(endless ? startOfDay(d) : null); setAgain((n) => n + 1);
    if (narrowNow()) setDrawer(false);
    if (strips) { strip.current?.to(view === 'week' ? mondayOf(d) : startOfDay(d)); if (isToday(d)) strip.current?.start?.(); } // today is now
  };
  const setView = (v: View) => (closeAll(), setDir(0), setLeft(null), head.set(null), setViewNow(v), store.set('view', v));
  const restsAt = (day: number) => {
    head.set(day);
    // The chosen day stays the chosen one for as long as it is there.
    const now = startOfDay(Date.now());
    setAnchor((a) => (view !== 'week' ? day : a >= day && a < addDays(day, 7) ? a : now >= day && now < addDays(day, 7) ? now : day));
    if (view === 'week') setLeft(day);
  };
  const restsAtMonth = (month: number) => { head.set(month); setAnchor((a) => (monthStart(a) === month ? a : monthStart(Date.now()) === month ? startOfDay(Date.now()) : addMonths(a, monthDiff(a, month)))); };
  const grab = () => { if (pending || picked || more || phoning) closeAll(); };
  const toggleSide = () => (narrowNow() ? setDrawer((x) => !x) : setSide((x) => (store.set('side', x ? '0' : '1'), !x)));
  const toggleHidden = (k: string) => setHidden((h) => {
    const n = h.includes(k) ? h.filter((x) => x !== k) : [...h, k];
    store.set('hidden', n.join(','));
    return n;
  });
  const say = (text: string, undo?: Toast['undo'], id?: string, more?: string[]) => setToast({ id: Date.now(), text, tell: id, more, undo: undo && (async () => {
    sync.wake();
    try { await undo(); } catch (e) { console.error(e); return void tell('We couldn’t undo the change. Check your connection and try again.'); }
    // The class may have had a message about it: the next one puts that right.
    if (id) setToast({ id: Date.now(), text: 'Undone. Your message to the class is wrong now.', tell: id, more, again: true });
  }) });
  // A class's times, as its learners have them, for “Tell the class” (lib/classNews.ts).
  const timesFor = (id: string): ClassTime[] => timesOfClass(sessions, items[id], id);
  const learnersIn = (id: string) => cls(id)?.learnerCount ?? rosterOf(id).length;
  // On the card of a session that changed, or the class's next one when some are gone, until the class is told (a day at most).
  const untoldFor = (o: Occurrence) => {
    const id = o.s.kind === 'class' ? o.s.classId : null, u = id && cls(id) && learnersIn(id) ? untold(uid, id, () => timesFor(id)) : null;
    return u && ([...u.news.came, ...u.news.other, ...(o.off ? u.news.gone : [])].some((t) => t.start === o.start) || (u.news.gone.length > u.news.came.length && u.news.now[0]?.start === o.start)) ? { c: id!, ...u } : undefined;
  };
  // Before a change to a class's times. Gives the class to offer “Tell the class” for; none for a time that is over.
  const noteFor = (o: Occurrence, which: Scope = 'one'): string | undefined => {
    const id = o.s.kind === 'class' ? o.s.classId : null;
    if (!id || !cls(id) || (o.end <= Date.now() && which === 'one') || !learnersIn(id)) return undefined;
    beforeChange(uid, id, timesFor(id));
    return id;
  };
  // The time offered for a new session on a day, from when its class usually meets.
  const offered = (day: number, classId?: string | null) => {
    const starts = classId ? [...occurrences(sessions, day - 90 * 864e5, day + 90 * 864e5), ...loneIn(day - 90 * 864e5, day + 90 * 864e5)].filter((o) => o.s.classId === classId).map((o) => o.start) : [];
    return niceStart(day, (d) => usualMinutes(starts, d));
  };
  const newFor = () => (lastClass && cls(lastClass) ? lastClass : active[0]?.id) ?? null;
  const lookedAt = () => (endless ? head.now() ?? anchor : anchor); // the day a new one is for
  /** Where a new one starts: never on a day that is over, unless the teacher chose that day. */
  const newDay = () => { const d = startOfDay(lookedAt()), now = startOfDay(Date.now()); return d >= now || d === chosen.current ? d : now; };
  const fresh = (): Partial<Session> => {
    const classId = newFor();
    return { kind: active.length ? 'class' : 'meeting', start: offered(newDay(), classId), mins: 60, weeks: 1, online: !classId || meetsOnline(classId), classId };
  };
  const addNew = () => (closeAll(), setIsNew(true), setEditing(fresh()));
  // Just added: Undo takes it out again. A lesson it was made for goes back to the date it had.
  const added = (title: string, s: Session, tell?: string) => {
    const had = named(s)?.schedule ?? null;
    say(`Added “${title}”`, async () => {
      await removeSession(s);
      if (s.classId && s.itemId && had) await updateItem(s.classId, s.itemId, { schedule: had });
    }, tell);
  };
  const askScope = (verb: ScopeReq['verb'], ev: GridEv, to?: { start: number; mins: number }) => new Promise<Scope | null>((resolve) => {
    const { first, last } = placeIn(ev.o), day = shortDay(ev.o.start);
    setScope({ verb, title: ev.title, day, long: longDay(ev.o.start), ends: verb === 'Cancel' ? last : first || last, says: scopeWords(verb, ev.o, day, sessions, to), resolve });
  });
  const cut = (o: Occurrence) => cutAt(o.s, o.week, named(o.s), cls(o.s.classId)?.name);
  const asIs = (ev: GridEv) => ({ itemId: itemOf(ev.o)?.id ?? null, title: nameOf(ev.o) });
  // A repeating one asks first, as when it is dragged: this one, this one and the ones after, or every time?
  const changed = useRef<string>(); // the class whose session is in the form
  const edit = async (ev: GridEv) => {
    closeAll();
    const s = ev.o.s;
    if (isSeries(s)) {
      const which = await askScope('Change', ev);
      if (!which) return;
      const { start } = ev.o;
      const from = which === 'later' ? cut(ev.o) : undefined;
      changed.current = noteFor(ev.o, which);
      setOf({ s, week: ev.o.week, start, which, cut: from });
      return setEditing(from ? from.after : which === 'one' ? { ...copyOf(s, asIs(ev)), start } : { ...s, start });
    }
    changed.current = noteFor(ev.o);
    setEditing(s.id.startsWith('i:') ? { kind: 'class', classId: s.classId, itemId: s.itemId, title: s.title, start: ev.o.start, mins: 60, weeks: 1, online: s.online } : { ...s, itemId: itemOf(ev.o)?.id ?? null });
  };

  // Moving a session, or making it longer or shorter. A repeating one asks which.
  const change = async (ev: GridEv, start: number, mins: number) => {
    sync.wake();
    closeAll();
    const o = ev.o;
    const s = o.s;
    const moved = start !== o.start;
    const done = moved ? `Moved to ${whenText(start)}` : `Now ${mins} minutes`;
    try {
      if (s.id.startsWith('i:')) {
        const had = named(s)?.schedule;
        // Dropped on a time its class has: it is that time's lesson now.
        const there = occurrences(sessions.filter((x) => x.kind === 'class' && x.classId === s.classId), start, start).find((x) => x.start === start);
        const id0 = noteFor(o);
        if (there && moved && !itemOf(there)) return say(done, await giveTime(there, { id: s.itemId! }), id0);
        const id = await addSession({ owner: uid, ownerName: me.name, kind: 'class', title: s.title, classId: s.classId, itemId: s.itemId, start, mins, weeks: 1, online: s.online, live: null });
        return say(done, async () => {
          await removeSession({ id, classId: s.classId, itemId: s.itemId, start } as Session);
          if (s.classId && s.itemId) await updateItem(s.classId, s.itemId, { schedule: had ?? { at: s.start } });
        }, id0);
      }
      let which: Scope = 'all';
      if (isSeries(s)) {
        setHold({ key: ev.key, start, mins });
        const r = await askScope(moved ? 'Move' : 'Change', ev, { start, mins });
        if (!r) return setHold(null);
        which = r;
      }
      const id = noteFor(o, isSeries(s) ? which : 'one');
      if (which === 'all') {
        const undo = isSeries(s) ? await dragFrom(s, o.start, start, mins, undefined, named(s), cls(s.classId)?.name) : await saveSession({ ...s, start, mins });
        say(isSeries(s) ? `${done}, every time.${datedText(undo)}` : done, undo, id);
      } else if (which === 'later') {
        const undo = await dragFrom(s, o.start, start, mins, cut(o), named(s), cls(s.classId)?.name);
        say(`${done}, and the ones after.${datedText(undo)}`, undo, id);
      } else {
        const replacement = { ...copyOf(s, asIs(ev)), start, mins, weeks: 1 };
        const { undo } = await replaceOccurrence(s, o.week, replacement);
        say(done + ', this time only', undo, id);
      }
    } catch (e) {
      console.error(e);
      void tell('We couldn’t change it. Try again.');
    } finally {
      setHold(null);
    }
  };
  // Choosing the lesson on a session's card: for that date only, whatever repeats, and the card stays.
  const giveLesson = async (ev: GridEv, at: Anchor, item: { id: string; title: string }) => {
    const { s, start } = ev.o;
    sync.wake();
    try {
      const now: Session = isSeries(s) ? s : { ...s, itemId: item.id };
      const undo = isSeries(s) ? await giveTime(ev.o, item) : await saveSession(now, true);
      setPicked((p) => (p?.ev.key === ev.key ? { at, ev: { ...ev, o: { ...ev.o, s: now } } } : p));
      if (item.title) say(`Lesson for ${shortDay(start)}: “${item.title}”`, async () => (setPicked(null), await undo()));
    } catch (e) {
      console.error(e);
      void tell('We couldn’t save your changes. Check your connection and try again.');
    }
  };
  const chooseLesson = (el: HTMLElement, ev: GridEv, at: Anchor) => {
    const lessons = (items[ev.o.s.classId ?? ''] ?? []).filter((i) => i.type === 'lesson');
    // Those still to teach come first. A new one can be made here, for this time.
    const rows = (group: string, list: Item[]): MenuItem[] => list.map((i, n) => ({ label: i.title, icon: 'task', ...(n ? {} : { group }), onClick: () => void giveLesson(ev, at, i) }));
    const over = (i: Item) => isTaught(i), c = cls(ev.o.s.classId);
    openMenuAt(el, [...(c ? [{ label: 'Make a new lesson…', icon: 'plus', onClick: () => (setPicked(null), setMaking({ ev, at, c })) } as MenuItem] : []),
      ...rows('To teach', lessons.filter((i) => !over(i))), ...rows('Taught', lessons.filter(over))]);
  };
  // Taking a session out: at once, with Undo. A weekly one asks which.
  const takeOut = async (ev: GridEv) => {
    const s = ev.o.s;
    if (!ev.edit || s.id.startsWith('i:')) return;
    sync.wake();
    closeAll();
    try {
      if (isSeries(s)) {
        const r = await askScope('Remove', ev);
        if (!r) return;
        if (r === 'one') {
          const id = noteFor(ev.o), undo = await skipWeek(s, ev.o.week);
          return say(`Removed ${shortDay(ev.o.start)}.${datedText(undo)}`, undo, id);
        }
        if (r === 'later') {
          const id = noteFor(ev.o, r), { undo } = await changeFrom(s, cut(ev.o), null);
          return say(`Removed ${shortDay(ev.o.start)} and the ones after.${datedText(undo)}`, undo, id);
        }
        // Every one still to come, in the parts split off it too. With none to come, the ones that are over go.
        const parts = partsOf(s, sessions), coming = occurrences(parts, Date.now(), Date.now() + 9e14).filter((x) => x.start > Date.now());
        if (coming.length) {
          const id = noteFor({ ...ev.o, end: Infinity }, r), undo = await endSessions(parts, named, cls(s.classId)?.name);
          return say(`Removed “${cls(s.classId)?.name ?? s.title}” from ${shortDay(coming[0].start)} on.${datedText(undo)}`, undo, id);
        }
      }
      const id = noteFor(ev.o, isSeries(s) ? 'all' : 'one'), undo = await removeSession(s);
      say(`Removed “${s.title}”.${datedText(undo)}`, undo, id);
    } catch (e) {
      console.error(e);
      void tell('We couldn’t remove the session. Try again.');
    }
  };

  // Cancelling a lesson: it stays in the calendar, as cancelled, and can be put back or made up.
  const cancel = async (ev: GridEv) => {
    const { s, week, start } = ev.o;
    sync.wake();
    closeAll();
    try {
      const which = isSeries(s) && !placeIn(ev.o).last ? await askScope('Cancel', ev) : 'one';
      if (!which) return;
      const id = noteFor(ev.o, which), undo = await cancelTimes([{ s, weeks: which === 'one' ? [week] : weeksFrom(s, week) }]);
      say(`Cancelled ${shortDay(start)}${which === 'one' ? '' : ' and the ones after'}.${datedText(undo)}`, undo, id);
    } catch (e) {
      console.error(e);
      void tell('We couldn’t cancel the lesson. Check your connection and try again.');
    }
  };
  const back = async (o: Occurrence, how: 'back' | 'remove') => {
    sync.wake();
    closeAll();
    try {
      const id = how === 'back' ? noteFor(o) : undefined, undo = how === 'back' ? await putBack([{ s: o.s, weeks: [o.week] }]) : await forgetOff(o.s, o.week);
      say(how === 'back' ? `${shortDay(o.start)} is on again` : `Removed ${shortDay(o.start)}`, undo, id);
    } catch (e) {
      console.error(e);
      void tell('We couldn’t save your change. Check your connection and try again.');
    }
  };
  /** When a cancelled lesson is made up, if it is. */
  const madeUp = (o: Occurrence) => sessions.find((x) => x.kind === 'class' && x.classId === o.s.classId && x.makesUp === o.start && !x.off?.length)?.start;
  const makeUp = (o: Occurrence) => {
    const { s } = o, had = (items[s.classId ?? ''] ?? []).find((i) => i.id === lessonHad(s, o.week)?.id);
    closeAll(); setIsNew(true);
    changed.current = noteFor({ ...o, end: Infinity });
    setEditing({ kind: 'class', classId: s.classId, itemId: had && !had.schedule?.at ? had.id : null, start: offered(addDays(Math.max(today, startOfDay(o.start)), 1), s.classId), mins: s.mins, weeks: 1, online: s.online, video: s.video, place: s.place, makesUp: o.start });
  };
  const [offDays, setOffDays] = useState<boolean | Holiday>(false), [counting, setCounting] = useState(false), pub = usePublicDays(uid, closeAll);
  const lessons = (n: number) => `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
  // Days without lessons, in and out again. Each class that loses or gets back a lesson can be told, one after another.
  const setDays = async <R extends Awaited<ReturnType<typeof addHoliday>>>(run: () => Promise<R>, text: (n: number, done: R) => string) => {
    sync.wake();
    const before = new Map(active.filter((c) => learnersIn(c.id)).map((c) => [c.id, timesFor(c.id)]));
    try {
      const done = await run(), { undo, times } = done, ids = [...new Set(times.map((t) => t.s.classId!))].filter((id) => before.has(id));
      for (const id of ids) beforeChange(uid, id, before.get(id)!);
      setOffDays(false); pub.close();
      say(text(countOf(times), done), undo, ids[0], ids.slice(1));
      return true;
    } catch (e) {
      console.error(e);
      void tell('We couldn’t save the days. Check your connection and try again.');
      return false;
    }
  };

  // Its keys (lib/shortcutTable.ts), while nobody writes and no window is open.
  useShortcutPlace(['calendar', 'start']);
  useNewHere([{ label: 'Class or meeting', letter: 'C', icon: 'calendar', run: addNew }]);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || typingIn(e.target) || editing || scope || grouping || offDays || pub.at !== null || counting || covered() || document.querySelector('.sel-list, .pick-over, [role="menu"]')) return;
    const t = e.target as HTMLElement;
    const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-occ]')?.dataset.occ;
    const target = picked?.ev ?? evs.find((x) => x.key === focused);
    const inCard = !!t.closest?.('.ttb-pop, .ttb-pop-sheet'), view = VIEWS.find((v) => v.key && pressed(e, v.key));
    const act = pressed(e, 'today') ? () => jump(startOfDay(Date.now()))
      : view ? () => setView(view.k)
      : !inCard && !t.closest?.('[role="radiogroup"], [role="tablist"], [role="grid"]') && pressed(e, 'before') ? () => go(-1)
      : !inCard && !t.closest?.('[role="radiogroup"], [role="tablist"], [role="grid"]') && pressed(e, 'after') ? () => go(1)
      : target && pressed(e, 'remove') ? () => void (target.off ? mine(target.o) && back(target.o, 'remove') : takeOut(target))
      // Inside a card, the card handles Escape itself (an open drop-down closes first).
      : e.key === 'Escape' && (pending || picked || more || phoning) && !inCard ? closeAll : null;
    if (!act) return;
    e.preventDefault();
    act();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // The second click of a double click on Add or Save lands on the hours behind, once the box has gone: it does nothing.
  const savedAt = useRef(0);
  const doubled = () => Date.now() - savedAt.current < 500;
  const onCreate = (start: number, end: number, at: Anchor) => void (doubled() || (setPicked(null), setMore(null), setPending({ start, end, at })));
  const asLearner = (ev: GridEv) => (ev.key.startsWith('learn:') ? learningPath(ev.o.s.classId!) : '');
  const onPick = (ev: GridEv, at: Anchor) => void (asLearner(ev) ? navigate(asLearner(ev)) : doubled() || (setPending(null), setMore(null), setPicked(picked?.ev.key === ev.key ? null : { ev, at })));
  // Right-click, or a long press: a session's menu does what its card does, an empty time what a click there does.
  const mayCancel = (ev: GridEv) => ev.edit && ev.o.s.kind === 'class' && !ev.o.s.id.startsWith('i:');
  const sessionMenu = (ev: GridEv): MenuItem[] => {
    if (asLearner(ev)) return [{ label: 'Open the class', icon: 'classes', onClick: () => navigate(asLearner(ev)) }];
    if (ev.off) return !mine(ev.o) ? [] : [
      ...(madeUp(ev.o) ? [] : [{ label: 'Choose another day', icon: 'plus', onClick: () => makeUp(ev.o) }]),
      { label: 'Put it back', icon: 'history', onClick: () => void back(ev.o, 'back') },
      'sep',
      { label: 'Remove', icon: 'trash', hint: hintOf('remove'), danger: true, onClick: () => void back(ev.o, 'remove') },
    ];
    const go = sessionGo(ev.o.s, itemOf(ev.o) ?? fromList(ev.o)), video = videoWay(ev.o, itemOf(ev.o), cls(ev.o.s.classId));
    return [
      ...(video ? [{ label: 'Open the video', icon: 'video', onClick: () => (closeAll(), video()) }] : []),
      ...(go && !(video && go.icon === 'classes') ? [{ ...go, onClick: () => (closeAll(), start(ev.o)) }] : []),
      ...(ev.edit ? [{ label: 'Edit', icon: 'edit', onClick: () => edit(ev) }] : []),
      ...(phone && ev.edit ? [{ label: 'How long…', icon: 'timer', onClick: () => { closeAll(); setLong(ev); } }] : []),
      'sep',
      ...(mayCancel(ev) ? [{ label: 'Cancel this lesson', icon: 'close', onClick: () => void cancel(ev) }] : []),
      ...(ev.edit && !ev.o.s.id.startsWith('i:') ? [{ label: 'Remove', icon: 'trash', hint: hintOf('remove'), danger: true, onClick: () => void takeOut(ev) }] : []),
    ];
  };
  const onMenu = (e: React.MouseEvent) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-occ]')?.dataset.occ, ev = evs.find((x) => x.key === key) ?? known.current.get(key ?? '');
    if (ev) openMenu(e, sessionMenu(ev));
  };
  const onEmptyMenu = (e: React.MouseEvent, from: number, till: number, at: Anchor) => openMenu(e, [{ label: 'New session here', icon: 'plus', onClick: () => onCreate(from, till, at) }]);
  const rosterOf = (classId?: string | null) => (dirx?.groups.find((g) => g.id === classId)?.people ?? []).filter((p) => p.role === 'learner').map((p) => ({ id: p.key, name: p.name }));
  // In the order of the video rooms above.
  const place = (id: string) => { const i = rooms.findIndex((r) => r.key === 'c:' + id); return i < 0 ? rooms.length : i; };
  const inShow = [...active].sort((a, b) => place(a.id) - place(b.id));
  const today = startOfDay(Date.now());
  const blank = phone && !!classes && !sessions.length && !loneIn(today - 365 * 864e5, today + 365 * 864e5).length && !learning.some((c) => c.sessions.length); // a first look: nothing was ever put in
  const tellPicked = picked ? untoldFor(picked.ev.o) : undefined;
  const ps = picked?.ev.o.s, news = toast?.tell ? untold(uid, toast.tell, () => timesFor(toast.tell!)) : null;
  // What is at the side on a computer, and in a sheet on a phone.
  const sideParts = (
    <>
      {!phone && <MiniMonth anchor={anchor} from={view === "day" || view === "three-days" || view === "week" ? from : 0} to={view === "day" || view === "three-days" || view === "week" ? to : 0} busy={(d) => busyDays.has(d)} onPick={(d) => jump(d)} />}
      <VideoRooms rooms={rooms} hasClasses={!classes || active.length > 0} />
      <section className="ttb-sec" aria-labelledby="ttb-call-h">
        <h2 className="ttb-side-h" id="ttb-call-h">
          Call a person
        </h2>
        <button type="button" className="ttb-callbox" aria-haspopup="dialog" aria-expanded={!!phoning} aria-label="Call a colleague or learner" onClick={(e) => { const at = e.currentTarget.getBoundingClientRect(); closeAll(); if (phone) setDrawer(false); setPhoning(phoning ? null : at); }}>
          <UiIcon name="phone" size={15} />
          Colleague or learner
        </button>
        {calls.link && (
          <div className="ttb-calllink" role="status">
            <b>Your call’s link</b>
            <span className="hint">Anyone with the link can join for the next few hours.</span>
            <code>{calls.link.replace(/^https?:\/\//, '')}</code>
            <span className="ttb-calllink-acts">
              <button type="button" className="btn small-btn" onClick={calls.copy}>
                {calls.copied ? 'Copied' : 'Copy'}
              </button>
              <ShareOut link={calls.link} title="Join my call" className="btn small-btn" />
              <button type="button" className="btn small-btn" onClick={() => calls.setLink('')}>
                Hide
              </button>
            </span>
          </div>
        )}
      </section>
      <div className="ttb-cals" role="group" aria-labelledby="ttb-show-h">
        <h2 className="ttb-side-h" id="ttb-show-h">
          Show
        </h2>
        {inShow.map((c) => (
          <label key={c.id} className="ttb-cal" style={{ ['--ev' as string]: theme(c.themeColor).accent } as CSSProperties}>
            <input type="checkbox" checked={!hidden.includes(c.id)} onChange={() => toggleHidden(c.id)} />
            <i aria-hidden="true" />
            <span>{c.name}</span>
          </label>
        ))}
        {learning.map((c) => (
          <label key={c.id} className="ttb-cal" style={{ ['--ev' as string]: theme(c.themeColor).accent } as CSSProperties}>
            <input type="checkbox" checked={!hidden.includes(c.id)} onChange={() => toggleHidden(c.id)} />
            <i aria-hidden="true" />
            <span>{c.name} <small>Learning</small></span>
          </label>
        ))}
        <label className="ttb-cal" style={{ ['--ev' as string]: 'var(--ink)' } as CSSProperties}>
          <input type="checkbox" checked={!hidden.includes('meetings')} onChange={() => toggleHidden('meetings')} />
          <i aria-hidden="true" />
          <span>Meetings</span>
        </label>
        {pub.country && <label className="ttb-cal" style={{ ['--ev' as string]: 'var(--muted)' } as CSSProperties}>
          <input type="checkbox" checked={pub.show} onChange={() => void pub.save({ show: !pub.show })} />
          <i aria-hidden="true" />
          <span>Public holidays</span>
        </label>}
      </div>
      <section className="ttb-sec" aria-labelledby="ttb-les-h">
        <h2 className="ttb-side-h" id="ttb-les-h">Lessons</h2>
        {([['Days without lessons', 'calendar', setOffDays], ['Lessons given', 'check', setCounting]] as const).map(([label, icon, open]) => (
          <button key={label} type="button" className="ttb-callbox" aria-haspopup="dialog" onClick={() => { closeAll(); setDrawer(false); open(true); }}><UiIcon name={icon} size={15} />{label}</button>
        ))}
      </section>
      {/* What two fingers on the hours do. */}
      {byTouch() && view !== 'month' && view !== 'schedule' && (
        <div className="ttb-hourset" role="group" aria-label="How tall the hours are">
          <button type="button" className="btn small-btn" disabled={hour <= HOURS_FROM} onClick={() => setHour(hourFits(hour - 16))}>Shorter hours</button>
          <button type="button" className="btn small-btn" disabled={hour >= HOURS_TO} onClick={() => setHour(hourFits(hour + 16))}>Taller hours</button>
        </div>
      )}
      <GcalStatus sync={sync} />
    </>
  );
  const offDay = useCallback((d: number) => namesOn(holidays, d), [holidays]), openOff = useCallback((d: number) => setOffDays(holidaysOn(holidays, d)[0] ?? true), [holidays]);
  return (
    <PublicDays.Provider value={pub.names}><OffDay.Provider value={offDay}><OpenOff.Provider value={openOff}>
    <div className={'shell ttb-shell' + (side ? '' : ' no-side')} onContextMenu={onMenu}>
      <TopBar>
        <MainNav on="home" />
      </TopBar>
      <h1 className="ttb-sr">Calendar</h1>
      <main className={'ttb' + (drawer ? ' drawer' : '') + (phone ? ' is-phone' : '')}>
        {!phone && <aside className="ttb-side" aria-label="Days and calendars">
          <button type="button" className="ttb-new" onClick={() => (setDrawer(false), addNew())}>
            <UiIcon name="plus" size={20} />
            New
          </button>
          {sideParts}
        </aside>}
        {drawer && phone && <ViewSheet view={view} onView={(v) => { setDrawer(false); if (v !== view) setView(v); }} onClose={() => setDrawer(false)}>{sideParts}</ViewSheet>}
        {dating && phone && <GoSheet day={lookedAt()} evsIn={evsIn} onDay={(d) => { setDating(false); jump(d); }} onClose={() => setDating(false)} />}
        {drawer && !phone && <div className="ttb-drawer-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />}
        <section className="ttb-main" aria-label="Calendar">
          {narrow && rooms.find((r) => r.hot) && <OnNow room={rooms.find((r) => r.hot)!} />}
          {phone ? <><Heading view={view} day={left ?? anchor} passing={head} narrow={narrow} free={strips} month={endless} /><PhoneTop view={view} day={left ?? anchor} passing={head} nowSeen={nowSeen} evsIn={evsIn} open={dating ? 'month' : drawer ? 'views' : null} onMonth={() => (closeAll(), setDating(true))} onViews={() => (closeAll(), setDrawer(true))} onToday={() => jump(today)} onDay={jump} /></> : <header className="ttb-bar">
            <IconBtn icon="calendar" label={narrow ? 'Days and calendars' : side ? 'Hide the side panel' : 'Show the side panel'} onClick={toggleSide} className="ttb-sidebtn" aria-expanded={narrow ? drawer : side} />
            <button type="button" className={'btn small-btn ttb-today' + (anchor === today && view !== 'month' ? ' on' : '')} onClick={() => jump(today)} data-tip={`${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} (t)`}>
              Today
            </button>
            <span className="ttb-arrows">
              <button type="button" className="ttb-arrow" aria-label={`The ${view === 'schedule' ? 'weeks' : view === 'three-days' ? '3 days' : view} before`} data-tip={`The ${view === 'schedule' ? 'weeks' : view === 'three-days' ? '3 days' : view} before (k)`} onClick={() => go(-1)}>
                <UiIcon name="prev" size={16} />
              </button>
              <button type="button" className="ttb-arrow" aria-label={`The ${view === 'schedule' ? 'weeks' : view === 'three-days' ? '3 days' : view} after`} data-tip={`The ${view === 'schedule' ? 'weeks' : view === 'three-days' ? '3 days' : view} after (j)`} onClick={() => go(1)}>
                <UiIcon name="next" size={16} />
              </button>
            </span>
            <Heading view={view} day={left ?? anchor} passing={head} narrow={narrow} free={strips} month={endless} />
            <span className="ttb-bar-r">
              <span className="seg ttb-views" role="radiogroup" aria-label="View">
                {VIEWS.filter((v) => !narrow || phone || v.k === 'day' || v.k === 'three-days' || v.k === 'schedule').map((v) => (
                  <button key={v.k} type="button" role="radio" aria-checked={view === v.k} className={view === v.k ? 'on' : ''} onClick={() => setView(v.k)} data-tip={v.key ? tipOf(v.label, v.key) : v.label}>
                    {v.label}
                  </button>
                ))}
              </span>
              <IconBtn icon="keyboard" label={tipOf('Keyboard shortcuts', 'shortcuts')} onClick={() => openShortcuts()} className="ttb-keysbtn" />
            </span>
          </header>}
          {phone && !endless && view !== 'month' && blank && <p className="ttb-none is-first"><b>Nothing here yet</b><span>Choose a time to add a class or a meeting.</span><Hills /></p>}
          <div ref={page} className="ttb-view" data-hold data-swiped="" key={view}>
            {classes && !phone && !pending && !everything.length && !evs.length && view !== 'schedule' && <p className="ttb-nothing">{nextAfter ? `No lessons ${view === 'day' ? 'on this day' : view === 'three-days' ? 'on these days' : view === 'month' ? 'this month' : 'this week'}. The next one is on ${longDay(nextAfter.start)}.` : 'Nothing here yet.'} Choose a time, or drag across the hours, to add a class or a meeting.</p>}
            {view === 'day' || view === 'three-days' || view === 'week' ? (
              <TimeGrid strip={strips ? { evsIn, handle: strip, frame: page, starts: grab, passes: head.set, rests: restsAt, look: phone, nowSeen: (y) => nowSeen.set(y ? 1 : 0) } : undefined} days={days} evs={evs} reveal={reveal} hour={hour} onHour={setHour} pending={pending?.at2 ? { ...pending, ...pending.at2 } : pending} hold={hold} picked={pickedKey} dir={dir} onCreate={onCreate} onEmptyMenu={onEmptyMenu} onPick={onPick} onChange={(ev, s, m) => void change(ev, s, m)} onDay={(d) => (jump(d), setView('day'))} />
            ) : view === 'month' && phone ? (
              <PhoneMonth day={anchor} evsIn={evsIn} picked={pickedKey} handle={strip} frame={page} starts={grab} passes={head.set} rests={restsAtMonth} onSelect={(d) => (closeAll(), (chosen.current = startOfDay(d)), setAnchor(d))} onPick={onPick} onMove={(ev, st) => void change(ev, st, Math.round((ev.o.end - ev.o.start) / 60000))} />
            ) : view === 'month' ? (
              <MonthGrid days={days} month={monthStart(anchor)} evs={evs} hold={hold} picked={pickedKey} dir={dir} onDay={(d) => (jump(d), setView('day'))} onCreate={(d, at) => { const st = offered(d, newFor()); onCreate(st, st + 3600e3, at); }} onEmptyMenu={(e, d, at) => { const st = offered(d, newFor()); onEmptyMenu(e, st, st + 3600e3, at); }} onPick={onPick} onMore={(day, list, at) => (setPicked(null), setPending(null), setMore({ day, list, at }))} onMove={(ev, st) => void change(ev, st, Math.round((ev.o.end - ev.o.start) / 60000))} />
            ) : endless ? (
              <EndlessSchedule key={`${from} ${phone ? again : 0}`} empty={phone ? <p className="ttb-none"><b>Nothing in the calendar yet</b><span>Add a class or a meeting with + Add.</span><Hills /></p> : undefined} from={from} evsIn={evsIn} picked={pickedKey} passes={head.set} onPick={onPick} onDay={(d) => (jump(d), setView('day'))} />
            ) : (
              <Schedule from={from} to={to} evs={evs} picked={pickedKey} dir={dir} onPick={onPick} onDay={(d) => (jump(d), setView('day'))} />
            )}
          </div>
        </section>
        {phone ? <PhoneMain label="Add" onClick={addNew} /> : <button type="button" className="ttb-fab" aria-label="New" onClick={addNew}>
          <UiIcon name="plus" size={24} />
        </button>}
      </main>
      {pending && (
        <Pop key={pending.start + ':' + pending.end} at={pending.at} label="Add to the calendar" onClose={() => setPending(null)} width={340} className="ttb-pop-quick">
          <QuickCreate
            start={pending.start}
            end={pending.end}
            classes={active}
            colleagues={colleagues}
            lastClass={lastClass}
            me={me}
            prefs={vprefs}
            onlineFor={meetsOnline}
            clash={(start, mins, classId) => lines(clash({ start, mins }), inHolidays(holidays, classId, { start, mins }))}
            onDone={(t, s) => {
              sync.wake();
              savedAt.current = Date.now();
              setPending(null);
              if (s.classId) (setLastClass(s.classId), store.set('class', s.classId));
              added(t, s);
            }}
            onMore={(init) => {
              setPending(null);
              setEditing(init);
            }}
            onTitle={(title) => setPending((p) => (p ? { ...p, title } : p))}
            onTime={(start, end) => setPending((p) => (p ? { ...p, at2: { start, end } } : p))}
          />
        </Pop>
      )}
      {picked?.ev.off && ps && (
        <Pop key={picked.ev.key} at={picked.at} label={nameOf(picked.ev.o) || 'Session'} onClose={() => setPicked(null)} width={380}>
          <OffPop o={picked.ev.o} name={cls(ps.classId)?.name ?? nameOf(picked.ev.o)} madeUp={madeUp(picked.ev.o)} mine={mine(picked.ev.o)} onClose={() => setPicked(null)} onBack={() => void back(picked.ev.o, 'back')} onMake={() => makeUp(picked.ev.o)} onRemove={() => void back(picked.ev.o, 'remove')}
            onTell={tellPicked && (() => (setPicked(null), setTelling(tellPicked)))} />
        </Pop>
      )}
      {picked && ps && !picked.ev.off && (
        <Pop key={picked.ev.key} at={picked.at} label={(phone && ps.kind === 'class' && cls(ps.classId)?.name) || nameOf(picked.ev.o) || 'Session'} onClose={() => setPicked(null)} width={380}>
          <SessionPop
            o={picked.ev.o}
            c={cls(ps.classId)}
            uid={uid}
            name={nameOf(picked.ev.o)}
            item={itemOf(picked.ev.o) ?? fromList(picked.ev.o)}
            fromList={!!fromList(picked.ev.o)}
            online={teachesOnline(picked.ev.o)}
            waiting={isNow(picked.ev.o, 30) ? inVideo[ps.classId ?? ''] ?? [] : []}
            groupSetId={live[ps.classId ?? '']?.groupSetId ?? null}
            learners={rosterOf(ps.classId)}
            mine={picked.ev.edit}
            onClose={() => setPicked(null)}
            onStart={() => (setPicked(null), start(picked.ev.o))}
            onOpenLesson={() => navigate(`/class/${ps.classId}/lesson/${(itemOf(picked.ev.o) ?? fromList(picked.ev.o))?.id}`)}
            onGroups={() => (setPicked(null), setGrouping({ classId: ps.classId!, back: picked }))}
            onLesson={(el) => chooseLesson(el, picked.ev, picked.at)}
            onEdit={() => edit(picked.ev)}
            onDelete={() => void takeOut(picked.ev)}
            onCancel={mayCancel(picked.ev) ? () => void cancel(picked.ev) : undefined}
            onTell={tellPicked && (() => (setPicked(null), setTelling(tellPicked)))}
          />
        </Pop>
      )}
      {making && <NewLesson {...making} items={items[making.c.id] ?? []} onClose={() => setMaking(null)} onMade={(id) => { navigate(`/class/${making.c.id}/lesson/${id}`); void giveLesson(making.ev, making.at, { id, title: '' }); }} />}
      {phoning && (
        <Pop at={phoning} label="Call a person" onClose={() => setPhoning(null)} width={380}>
          <CallPerson calls={calls} onClose={() => (setPhoning(null), setDrawer(false))} />
        </Pop>
      )}
      {grouping && <SessionGroups classId={grouping.classId} roster={rosterOf(grouping.classId)} activeId={live[grouping.classId]?.groupSetId ?? null} onClose={() => (setGrouping(null), window.setTimeout(() => setPicked(grouping.back)))} />}
      {more && (
        <Pop at={more.at} label={phone ? longDay(more.day) : `Sessions on ${shortDay(more.day)}`} onClose={() => setMore(null)} width={280}>
          <MoreList day={more.day} list={more.list} onPick={(ev, at) => (setMore(null), setPicked({ ev, at }))} />
        </Pop>
      )}
      {long && (() => { const now = Math.round((long.o.end - long.o.start) / 60000); return <PickSheet title="How long" options={[...new Set([...MINS, now])].sort((a, b) => a - b).map((m) => ({ v: String(m), label: lengthText(m), hint: clockRange(long.o.start, long.o.start + m * 60000) }))} chosen={[String(now)]} onClose={() => setLong(null)} onPick={(v) => { const ev = long; setLong(null); if (Number(v) !== now) void change(ev, ev.o.start, Number(v)); }} />; })()}
      {editing && (
        <SessionDialog
          init={editing}
          classes={active}
          items={items}
          me={me}
          of={of ?? undefined}
          onlineFor={editing.id || of ? undefined : meetsOnline}
          clash={(s, classId) => lines(editing.makesUp && `This is instead of the lesson on ${longDay(editing.makesUp)}.`, clash(s, editing, of), !editing.id && !of && inHolidays(holidays, classId, s))}
          startFor={isNew ? (classId) => offered(newDay(), classId) : undefined}
          onClose={() => (setEditing(null), setOf(null), setIsNew(false), (changed.current = undefined))}
          onSaved={(t, st, s, undo) => {
            sync.wake();
            savedAt.current = Date.now();
            if (st < from || st >= to) jump(startOfDay(st));
            setReveal(st);
            if (editing.classId) (setLastClass(editing.classId), store.set('class', editing.classId));
            if (undo) say(`Changed “${t}”` + (of ? { one: ', this time only', later: ', this one and the ones after', all: ', every time' }[of.which] : '') + (of && of.which !== 'one' && undo.dated?.length ? `.${datedText(undo)}` : ''), undo, changed.current);
            else added(t, s, changed.current);
          }}
        />
      )}
      {offDays && <OffDays start={offDays === true ? undefined : offDays} day={Math.max(today, lookedAt())} list={holidays} classes={active} sessions={sessions.filter((s) => cls(s.classId))} onClose={() => setOffDays(false)} onPublic={() => (setOffDays(false), pub.names.open(Math.max(today, lookedAt())))}
        onAdd={(h) => setDays(() => addHoliday(uid, h, sessions.filter((s) => cls(s.classId))), (n) => (n ? `${h.name}: ${lessons(n)} cancelled` : `${h.name} is in your calendar`))}
        onEdit={(h, next) => setDays(() => changeHoliday(uid, h, next, sessions.filter((s) => cls(s.classId)), holidays), (_n, { back, off }) => [`Changed ${next.name}`, [countOf(back) && `${lessons(countOf(back))} back`, countOf(off) && `${lessons(countOf(off))} cancelled`].filter(Boolean).join(', ')].filter(Boolean).join(': '))}
        onRemove={(h) => setDays(() => removeHoliday(uid, h, sessions.filter((s) => cls(s.classId)), holidays), (n) => `Removed ${h.name}${n ? `. ${lessons(n)} back in your calendar` : ''}`)} />}
      {pub.at !== null && <PublicHolidays pub={pub} list={holidays} sessions={sessions.filter((s) => cls(s.classId))} onBack={() => (pub.close(), setOffDays(true))}
        onAdd={(days) => setDays(() => addHolidays(uid, days, sessions.filter((s) => cls(s.classId))), (n) => { const what = days.length === 1 ? days[0].name : `${days.length} public holidays`; return n ? `${what}: ${lessons(n)} cancelled` : `Added ${what} as ${days.length === 1 && days[0].from === days[0].to ? 'a day' : 'days'} without lessons`; })} />}
      {counting && <LessonCount month={lookedAt()} classes={active} timesIn={(a, b) => [...occurrences(sessions, a, b), ...cancelledIn(sessions, a, b), ...loneIn(a, b)].filter((o) => o.s.kind === 'class').sort((x, y) => x.start - y.start)} madeUp={madeUp} onClose={() => setCounting(false)} />}
      {scope && <ScopeAsk req={scope} onDone={() => setScope(null)} />}
      {toast && !telling && (!toast.again || news?.again) && <ToastBar toast={toast} onTell={news ? () => setTelling({ c: toast.tell!, ...news, toast }) : undefined} onDone={() => setToast(null)} />}
      {telling && cls(telling.c) && <TellClass key={telling.c} c={cls(telling.c)!} learners={learnersIn(telling.c)} me={me} news={telling.news} again={telling.again} onClose={() => setTelling(null)}
        onSent={() => {
          told(uid, telling.c, timesFor(telling.c), telling.news);
          // The next class, when days without lessons changed more than one.
          const [c, ...more] = (telling.toast?.more ?? []).filter((id) => cls(id)), u = c ? untold(uid, c, () => timesFor(c)) : null, toast = { ...(telling.toast?.undo ? telling.toast : { text: '' }), sent: cls(telling.c)!.name, again: false, id: Date.now(), tell: c ?? telling.toast?.tell, more };
          setToast(toast); setTelling(u ? { c: c!, ...u, toast } : null);
        }} />}
    </div>
    </OpenOff.Provider></OffDay.Provider></PublicDays.Provider>
  );
}

function Heading({ view, day, passing, narrow, free, month }: { view: View; day: number; passing: Passing; narrow: boolean; free: boolean; month: boolean }) {
  const passes = usePassing(passing);
  return <h2 className="ttb-title" aria-live="polite">{spanTitle(month ? 'month' : view, passes ?? day, narrow, free && passes !== null)}</h2>;
}

// The class's groups, from a session's card. The set in use is written on its own: the class's live
// record also says when the teacher last checked in, and choosing groups must not start a lesson.
function SessionGroups({ classId, roster, activeId, onClose }: { classId: string; roster: { id: string; name: string }[]; activeId: string | null; onClose: () => void }) {
  const sets = useGroupSets(classId);
  return <GroupsDialog classId={classId} roster={roster} sets={sets} activeId={activeId} onActivate={(id) => void setDoc(liveRef(classId), { groupSetId: id }, { merge: true }).catch(() => tell('We couldn’t save your changes. Check your connection and try again.'))} onClose={onClose} />;
}

// Where Google Calendar stands, at the foot of the side.
function GcalStatus({ sync }: { sync: ReturnType<typeof useGcalSync> }) {
  if (sync.state === 'unset') return null;
  if (sync.state === 'off')
    return (
      <Link to="/settings#set-calendar" className="ttb-gcal off">
        <UiIcon name="calendar" size={15} /> Add to Google Calendar
      </Link>
    );
  const text = sync.state === 'busy' ? 'Updating Google Calendar…' : sync.state === 'waiting' ? `${sync.waiting} ${sync.waiting === 1 ? 'change' : 'changes'} for Google Calendar` : sync.state === 'error' ? sync.error || 'We couldn’t update Google Calendar.' : 'Google Calendar is up to date';
  return (
    <div className={'ttb-gcal ' + sync.state} role="status">
      <i aria-hidden="true" />
      <span>
        {text}
        {sync.email && sync.state === 'idle' && <span className="hint">{sync.email}</span>}
      </span>
      {(sync.state === 'waiting' || sync.state === 'error') && (
        <button type="button" className="btn small-btn" onClick={sync.wake}>
          {sync.state === 'error' ? 'Try again' : 'Send now'}
        </button>
      )}
    </div>
  );
}

/** Make a new lesson from a session's card: the same window as in the class, for this session's day. */
function NewLesson({ ev, c, items, onClose, onMade }: { ev: GridEv; c: ClassDoc; items: Item[]; onClose: () => void; onMade: (id: string) => void }) {
  const topics = useClassTopics(c.id) ?? [];
  // Face to face, the class’s newest lesson says with devices or on paper.
  const inRoom = items.filter((i) => i.type === 'lesson').map(modeOfItem).filter((m) => m === 'devices' || m === 'printouts'), what = ev.online ? 'online' : inRoom[inRoom.length - 1] ?? 'devices';
  return <AddToClassWindow c={c} adding={{ what, topicId: null, day: shortDay(ev.o.start) }} topics={topics} items={items} onClose={onClose} onAdded={onMade} />;
}
