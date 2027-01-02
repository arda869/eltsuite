import { useSaidWork } from '../lib/useSaidWork';
import { canEdit } from '../lib/coteach';
import { firstSaid } from '../lib/teacherName';
import { lessonLink } from '../lib/site';
import { NSelect } from './Select';
import { lazy, Suspense, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ClassDoc, Item, Topic } from '../lib/classes';
import type { Learner } from '../lib/learners';
import type { UploadAnswer } from '../editor/UploadNode';
import { tr } from '../lib/terms';
import { examScope } from '../lib/exam';
import { ReopenExam } from './ReopenExam';
import { ReleaseResults } from './ReleaseResults';
import { examsOf, useExamsSettled } from '../lib/examMarks';
import { EXAM_MARKER, heldCount, itemNeeds } from '../lib/needs';
import { addAttendance, averageOf, correctAttendance, FIRST_COUNTS, fromPieces, isIn, isMarking, itemAverage, itemResult, minutesOf, nowPct, removeAttendance, restoreAttendance, scoreSays, STATUS_LABEL, statusText, timeInClass, triesSay, useAttendance, useClassAnswers, useKeptShared, type Attendance, type ItemResult, type Status } from '../lib/reports';
import { mistakeName, useMistakes } from '../lib/mistakes';
import { discussionSettings, participation } from '../lib/discussion';
import { useEffect } from 'react';
import { UiIcon } from './UiIcon';
import { PhoneSheet, SheetRow } from './phone/PhoneSheet';
import { MARKING_AGAIN, markingAgain } from '../lib/markingAgain';
import { ReportDownload } from './ReportDownload';
import type { Report } from '../lib/reportFiles';
import { examWord, GROUP_LABEL, GROUP_ONE, groupOf, GROUPS, isWork, kindLabel, toolOf, type Group } from '../lib/itemKind';
import { hasReports, learnersOpenIt, modeOfItem } from '../lib/lessonMode';
import { monthNumbers } from '../lib/classList';
import { useWaitingInStep } from '../lib/waitingSync';
import { answersToRead, namesOf, pieceId, pieceName, piecesToMark, type Piece } from '../lib/markWork';
import { textOf } from '../lib/tasks';
import { useGameScores } from '../lib/gameScores';
import { dayName } from '../lib/days';
import { recordOf, timeOfRegister, useRegisters, type Register } from '../lib/register';
import { useClassSessionsState } from '../lib/sessions';
import { NotWrittenDown, useWho } from './WhoWasThere';
import { useSpokenWork, withSpokenWork } from '../lib/spokenWork';
import { useAuth } from '../lib/auth';
import { showUndo } from './UndoToast';
import { tell } from '../lib/ask';
import { theme } from '../lib/themes';
import { usePhone } from '../lib/useMedia';
import { useLearnerAvatars } from '../lib/avatars';
import { ReportSheet } from './ReportDownload';
import { PractiseAgain } from './PractiseAgain';
import { RemindLearners } from './RemindLearners';
import { aboutItem, reminderText } from '../lib/reminders';
import { whyShut } from '../lib/lessonOpen';
import { learnerCount } from '../lib/learnerCount';
import { serverNow } from '../lib/serverTime';
import { dayWord, PhoneLessons, PhoneMore, PhonePeople, PhoneResults, useInside, type Inside } from './PhoneClass';

// How minigames went, and what learners put in surveys and on boards, which have no marks (LearnersShared.tsx).
const LearnersShared = lazy(() => import('./LearnersShared').then((m) => ({ default: m.LearnersShared })));
const MarkWork = lazy(() => import('./MarkWork').then((m) => ({ default: m.MarkWork })));

// Reports for the teacher: the class across every item, one learner across everything,
// one item across the class, attendance, and the mistake areas. Scores are percentages so
// versions and tasks of different lengths compare.

// Set work with a date that learners do on screen. Flashcards and a PDF given to the class have their own page with this on it;
// an exam whose results are out is over.
const canRemind = (i: Item) => !!i.due && i.type !== 'flashcards' && !i.givenPdf && !i.examReleased && learnersOpenIt(modeOfItem(i));
const typeName = (i: Item) => (toolOf(i) ? kindLabel(i) : GROUP_ONE[groupOf(i)]);
const when = (ms?: number) => (ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
// Work still in progress has a last answer, never a day it was handed in.
const handedIn = (r: ItemResult) => (isIn(r.status) && when(r.submittedAt)) || '–';

function StatusTag({ r, item }: { r: ItemResult; item: Item }) {
  const { status: s, late } = r;
  return (
    <span className={'rp-status s-' + s}>
      {statusText(r, item)}
      {late ? ' · late' : ''}
    </span>
  );
}
function Pct({ v }: { v: number | null }) {
  return v === null ? <span className="hint">–</span> : <span className={'rp-pct' + (v >= 80 ? ' good' : v < 50 ? ' low' : '')}>{v}%</span>;
}

/** In place of a number that is an old one. */
const Again = () => <span className="hint">{MARKING_AGAIN}</span>;

/** A score in words, or the first and the latest when a learner did the work again. */
const Score = ({ r }: { r: ItemResult }) => (r.marking ? <Again /> : r.first ? <>{triesSay(r)}</> : <>{r.score} / {r.total} · <Pct v={r.pct} /></>);

/** A column of Attendance: a lesson taught live, or one written down for a time in the calendar (`reg`). */
type Taught = { id: string; title: string; reg?: Register };

/** A learner's average, and what it is from. */
const Avg = ({ pct, n, marking }: { pct: number | null; n: number; marking: boolean }) => marking ? <Again /> : <><Pct v={pct} />{pct !== null && <small className="rp-from">{fromPieces(n)}</small>}</>;

// A result as a tinted cell: the number says it, the tint only helps the eye along a row.
function Cell({ v, now, late, status, toMark, game, marking, other }: { /** It was set for other learners. */ other?: boolean; marking?: boolean; /** What a minigame's score says, where there is no mark. */ game?: string; v: number | null; /** The latest try, when it is another score. */ now?: number | null; late?: boolean; status: Status; toMark?: number }) {
  if (v === null) return <span className={'rp-cell none s-' + status}>{status === 'not-started' ? <><span aria-hidden="true">–</span><span className="sr-only">{other ? tr('For other learners') : 'Not started'}</span></> : toMark ? `${toMark} to mark` : isIn(status) && game ? game : STATUS_LABEL[status]}</span>;
  if (marking) return <span className="rp-cell none">{MARKING_AGAIN}</span>;
  return <span className={'rp-cell' + (v >= 80 ? ' good' : v < 50 ? ' low' : '')}>{v}%{now != null && <small>now {now}%</small>}{late && <small>late</small>}</span>;
}

export function Reports({ c, items: given, learners, moved = [], topics = [], initialItem, start, piece = '', onLearner, onInside }: { /** One piece of it, opened at once (from Home): `pieceId`. */ piece?: string; /** On a phone: what is open over the class's tabs. */ onInside?: (x: Inside | null) => void; /** Opens on the work to mark (from the Classes page). */ start?: 'mark'; c: ClassDoc; items: Item[]; /** Set work in a hidden or locked topic is closed too. */ topics?: Topic[]; learners: Learner[]; /** Moved to another class since: their work is still here, outside the averages. */ moved?: Learner[]; initialItem?: Item | null; /** Opens a learner's own page; without it, their results open here. */ onLearner?: (id: string) => void }) {
  const { user } = useAuth();
  const kept = useClassAnswers(c.id);
  const attendance = useAttendance(c.id);
  // What the teacher wrote down for lessons that weren't taught live, and the calendar they were in.
  const registers = useRegisters(c.id, !c.session), sessions = useClassSessionsState(c.session ? undefined : c.id), who = useWho(c.id, learners);
  // Speaking leaves no answer to read or mark: it counts in the results only.
  const all = useSaidWork(c.id, given, kept, canEdit(c, user?.uid));
  const spoken = useSpokenWork(c.id, all, attendance), answers = useMemo(() => withSpokenWork(kept, spoken), [kept, spoken]);
  const gameScore = useGameScores(c.id, kept);
  const mistakes = useMistakes(c.id, undefined, true);
  const [view, setView] = useState<'class' | 'mark' | 'learner' | 'item' | 'attendance' | 'mistakes' | 'discussion'>(initialItem ? 'item' : start ?? 'class');
  const [learnerId, setLearnerId] = useState('');
  const [itemId, setItemId] = useState(initialItem?.id ?? '');
  const [type, setType] = useState<'' | Group>('');
  const [every, setEvery] = useState(false);
  const [by, setBy] = useState<'learners' | 'lessons'>('learners'), [came, setCame] = useState('');
  // A lesson with printouts has nothing to report, unless it was taught on screen before. Who was there is under Attendance.
  const items = useMemo(() => all.filter((i) => isWork(i) && (hasReports(modeOfItem(i)) || answers.some((a) => a.itemId === i.id) || attendance.some((a) => a.itemId === i.id && a.minutes > 0))), [all, answers, attendance]);
  const list = useMemo(() => items.filter((i) => !type || groupOf(i) === type).sort((a, b) => a.order - b.order), [items, type]);
  // Taught on paper, so there is nothing to put in the table: said, or the lesson looks lost.
  const onPaper = all.filter((i) => isWork(i) && !i.hidden && !items.includes(i) && !hasReports(modeOfItem(i))).length, paper_ = onPaper ? ` ${onPaper === 1 ? '1 lesson on paper isn’t' : `${onPaper} lessons on paper aren’t`} in this table.` : '';
  const roster = [...learners].sort((a, b) => a.displayName.localeCompare(b.displayName));
  const everyone = useMemo(() => [...learners, ...moved], [learners, moved]);
  const byLearner = (uid: string) => answers.filter((a) => a.learnerUid === uid);
  const gone = moved.filter((l) => byLearner(l.authUid).length > 0).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const mean = (uid: string) => averageOf(list.map((i) => itemResult(i, byLearner(uid)))), avg = (uid: string) => mean(uid).pct;
  // Writing that waits to be read, for the teachers who can mark in this class.
  const canMark = !!user && canEdit(c, user.uid);
  useKeptShared(c.id, canMark);
  useExamsSettled(c.id, useMemo(() => examsOf(all), [all]), canMark && !c.session);
  useWaitingInStep(c.id, kept, all, canMark);
  const pieces = useMemo(() => (canMark ? piecesToMark(kept, all, everyone) : []), [canMark, kept, all, everyone]);
  const [marking, setMarking] = useState<Piece | null>(null);
  // It opens once. Marked meanwhile, it isn't in the list any more, and the list is what there is to see.
  const asked = useRef(start ? piece : '');
  useEffect(() => {
    const p = asked.current && (pieces.find((x) => pieceId(x) === asked.current) ?? pieces.find((x) => x.group && asked.current.startsWith(x.taskId + '_')));
    if (p) { asked.current = ''; setMarking(p); }
  }, [pieces]);
  // Tests that are handed in and all marked: their results can go to the learners from here.
  const ready = useMemo(() => (canMark ? all.filter((i) => i.type === 'exam' && !i.examReleased && !pieces.some((p) => p.item.id === i.id) && heldCount(itemNeeds(kept, i)) > 0) : []), [canMark, all, kept, pieces]);
  const release = (i: Item, main: boolean) => <ReleaseResults classId={c.id} item={i} main={main} again={kept.filter((a) => a.itemId === i.id && a.taskId === EXAM_MARKER && a.examSubmittedMs && a.examHeld).length} />;
  // Every name and result leads to what it is about: a learner, a lesson, or the answers themselves.
  const openLearner = (uid: string) => { const l = everyone.find((x) => x.authUid === uid); if (onLearner && l) onLearner(l.id); else { setLearnerId(uid); setView('learner'); } };
  const openItem = (id: string) => (setItemId(id), setView('item'));
  const [reading, setReading] = useState<Piece[] | null>(null);
  const answersIn = (item: Item, learner: Learner): Piece[] => (canMark ? answersToRead(kept, item, learner) : []);
  const result = (item: Item, learner: Learner, r: ItemResult, words: ReactNode, game = '') => {
    const pieces = answersIn(item, learner);
    return pieces.length ? <button type="button" className="rp-open" aria-label={`${learner.displayName}’s answers in “${item.title}”: ${r.pct === null ? [statusText(r, item), isIn(r.status) && !r.toMark && game].filter(Boolean).join(', ') : r.marking ? MARKING_AGAIN : `${r.pct}%`}`} onClick={() => setReading(pieces)}>{words}</button> : words;
  };
  const firstNote = (of: Item[], uid = '') => of.some((i) => roster.some((l) => (!uid || l.authUid === uid) && itemResult(i, byLearner(l.authUid), l.id).first)) && <p className="hint rp-first">{FIRST_COUNTS}</p>;
  const inClass = (uid: string) => timeInClass(attendance, uid);
  // A column each: a lesson taught live, or one the teacher wrote down (`reg`), which may have no lesson of its own.
  const liveItems = useMemo((): Taught[] => {
    const regs = registers ?? [], keys = new Set(attendance.map((a) => a.itemId));
    const lessons = all.filter((i) => isWork(i) && (keys.has(i.id) || regs.some((r) => r.key === i.id))).sort((a, b) => a.order - b.order);
    return [...lessons.map((i): Taught => ({ id: i.id, title: i.title, reg: attendance.some((a) => a.itemId === i.id && a.minutes > 0) ? undefined : regs.find((r) => r.key === i.id) })),
      ...regs.filter((r) => !lessons.some((i) => i.id === r.key)).sort((a, b) => a.start - b.start).map((r): Taught => ({ id: r.key, title: all.find((i) => i.id === r.itemId)?.title ?? (r.title && r.title !== c.name ? r.title : 'No lesson chosen'), reg: r }))];
  }, [all, attendance, registers, c.name]);
  // What was written down opens as it was; the names of a lesson taught live lead to its results.
  const openTaught = ({ id, reg }: Taught) => { if (!reg) return openItem(id); const o = timeOfRegister(c.id, reg), item = all.find((i) => i.id === reg.itemId); who.open({ o, item, kept: recordOf(o, item, registers ?? [], attendance) }); };
  // Lessons taught and deleted since: their minutes still count, together in a column of their own.
  const liveIds = liveItems.map((i) => i.id), goneLive = new Set(attendance.filter((a) => !liveIds.includes(a.itemId)).map((a) => a.itemId)).size;

  const classAvg = () => {
    const v = roster.map((l) => avg(l.authUid)).filter((x): x is number => x !== null);
    return v.length ? `${Math.round(v.reduce((x, y) => x + y, 0) / v.length)}%` : '–';
  };
  const classReport = (): Report => ({
    title: type ? `${GROUP_ONE[type]} report` : 'Class report',
    context: c.name,
    summary: [
      [tr('learners'), String(roster.length)],
      ['items', String(list.length)],
      ['class average', classAvg()],
    ],
    columns: [tr('Learner'), 'Average', ...list.map((i) => `${i.title} (${typeName(i)})`), 'Live lessons', 'Minutes'],
    rows: roster.map((l) => {
      const rs = list.map((i) => itemResult(i, byLearner(l.authUid), l.id));
      const att = inClass(l.authUid);
      const a = avg(l.authUid);
      return [l.displayName, a === null ? '' : `${a}%`, ...rs.map((r, n) => (r.pct === null ? statusText(r, list[n]) : `${r.pct}%${r.first ? `, now ${nowPct(r)}%` : ''}${r.late ? ' late' : ''}`)), att.lessons, att.minutes];
    }),
    note: 'Scores are percentages, so you can compare tasks of different lengths.' + (list.some((i) => roster.some((l) => itemResult(i, byLearner(l.authUid), l.id).first)) ? ` ${FIRST_COUNTS}` : ''),
  });
  const learnerReport = (uid: string): Report => {
    const l = roster.find((x) => x.authUid === uid);
    const a = avg(uid);
    const att = inClass(uid);
    return {
      title: l?.displayName ?? tr('Learner'),
      context: `${c.name} · ${tr('learner')} report`,
      summary: [
        ['average', a === null ? '–' : `${a}%`],
        ['lessons attended', String(att.lessons)],
        ['minutes in lessons', String(att.minutes)],
        ['mistakes to practise again', String(mistakes.filter((m) => m.learnerUid === uid && !m.done).length)],
      ],
      columns: ['Item', 'Type', 'Status', 'Score', 'Percent', 'Handed in'],
      rows: list.map((i) => {
        const r = itemResult(i, byLearner(uid));
        return [i.title, typeName(i), statusText(r, i) + (r.late ? ', late' : ''), scoreSays(r), r.pct === null ? '' : `${r.pct}%`, handedIn(r)];
      }),
      ...(list.some((i) => itemResult(i, byLearner(uid)).first) ? { note: FIRST_COUNTS } : {}),
    };
  };
  const itemReport = (item: Item): Report => {
    const rs = roster.map((l) => ({ l, r: itemResult(item, byLearner(l.authUid), l.id) })).filter((x) => !x.r.other);
    const mean = itemAverage(rs.map((x) => x.r));
    return {
      title: item.title,
      context: `${c.name} · ${typeName(item)}`,
      summary: [
        ['submitted', `${rs.filter((x) => x.r.status === 'submitted' || x.r.status === 'marked').length} of ${rs.length}`],
        ['class average', mean === null ? '–' : `${mean}%`],
        ...(item.due ? ([['late', String(rs.filter((x) => x.r.late).length)]] as [string, string][]) : []),
      ],
      columns: [tr('Learner'), 'Status', 'Tasks done', 'Score', 'Percent', 'Handed in'],
      rows: rs.map(({ l, r }) => [l.displayName, statusText(r, item) + (r.late ? ', late' : ''), `${r.tasksDone} of ${r.tasksTotal}`, scoreSays(r), r.pct === null ? '' : `${r.pct}%`, handedIn(r)]),
      ...(rs.some((x) => x.r.first) ? { note: FIRST_COUNTS } : {}),
    };
  };
  const attendanceReport = (): Report => ({
    title: 'Attendance',
    context: c.name,
    summary: [
      ['lessons', String(liveItems.length + goneLive)],
      [tr('learners'), String(roster.length)],
    ],
    columns: [tr('Learner'), ...liveItems.map((i) => (i.reg ? `${i.title}, ${dayName(i.reg.start)}` : i.title)), ...(goneLive ? ['Deleted lessons'] : []), 'Total minutes'],
    rows: roster.map((l) => {
      const mine = inClass(l.authUid), mins = liveItems.map((i) => { const a = mine.in(i.id); return a ? Math.round(minutesOf(a)) : 0; });
      return [l.displayName, ...mins, ...(goneLive ? [mine.outside(liveIds)] : []), mine.minutes];
    }),
    note: tr('Minutes each learner spent in lessons.'),
  });
  const mistakesReport = (): Report => {
    const open = mistakes.filter((m) => !m.done);
    const name = (id: string) => items.find((i) => i.id === id)?.title ?? 'a lesson';
    return {
      title: 'Common mistakes',
      context: c.name,
      summary: [['mistakes to practise again', String(open.length)]],
      columns: [tr('Learner'), 'Mistakes to practise again', 'Most often from'],
      rows: roster.map((l) => {
        const mine = open.filter((m) => m.learnerUid === l.authUid);
        const bi = new Map<string, number>();
        mine.forEach((m) => bi.set(m.itemId, (bi.get(m.itemId) ?? 0) + m.wrongCount));
        const first = [...bi.entries()].sort((x, y) => y[1] - x[1])[0];
        return [l.displayName, mine.length, first ? name(first[0]) : ''];
      }),
    };
  };

  // The class in one sentence, to read out or pass on.
  const done = roster.map((l) => list.map((i) => itemResult(i, byLearner(l.authUid), l.id).status));
  const of = (n: number) => (n === roster.length ? (n === 1 ? tr('Your one learner has') : tr(`All ${n} learners have`)) : n ? tr(`${n} of ${roster.length} learners ${n === 1 ? 'has' : 'have'}`) : 'Nobody has');
  const started = done.filter((x) => x.some((s) => s !== 'not-started')).length, handed = done.filter((x) => x.some((s) => s === 'submitted' || s === 'marked')).length;
  // One task handed in is not yet the whole lesson.
  const whole = `finished a whole ${type === 'exam' || type === 'test' ? type : 'lesson'}`;
  const classLine = started ? (handed === started ? `${of(handed)} ${whole}.` : `${of(started)} started. ${of(handed)} ${whole}${handed ? '' : ' yet'}.`) : 'Nobody has started yet.';

  const month = monthNumbers(all), month_ = !c.session && (month.taught || month.set) ? ` This month: ${[month.taught ? `${month.taught} ${month.taught === 1 ? 'lesson' : 'lessons'} taught` : '', month.set ? `${month.set} self-practice due` : ''].filter(Boolean).join(' and ')}.` : '';
  // Lessons nobody has started are only counted: a page of “Not started” hides the results there are.
  const begun = list.filter((i) => roster.some((l) => itemResult(i, byLearner(l.authUid), l.id).status !== 'not-started'));
  const quiet = begun.length ? list.length - begun.length : 0;
  const shown = every || !begun.length ? list : begun;
  // An exam's answers count for the class once the whole exam is marked, as its result does.
  const markedFor = useCallback((uid: string) => { const it = all.find((i) => i.id === itemId); if (it?.type !== 'exam') return true; const r = itemResult(it, kept.filter((x) => x.learnerUid === uid)); return isIn(r.status) && !r.toMark && !r.again; }, [all, itemId, kept]);
  const oneItem = items.find((i) => i.id === itemId) ?? all.find((i) => i.id === itemId);
  const download = view === 'class' ? (roster.length && list.length ? classReport : null) : view === 'item' ? (oneItem ? () => itemReport(oneItem) : null) : view === 'learner' ? (learnerId ? () => learnerReport(learnerId) : null) : view === 'attendance' ? (liveItems.length ? attendanceReport : null) : view === 'mistakes' && mistakes.some((m) => !m.done) ? mistakesReport : null;
  // A file would keep the old scores for good, so it waits for the new ones.
  const old = (view === 'class' || view === 'learner' ? list : view === 'item' && oneItem ? [oneItem] : []).some((i) => markingAgain(i));
  // On a phone: everybody in a list, and the other parts under it. What opens from it has the bar's arrow.
  const phone = usePhone(), over = phone && !!onInside, [saving, setSaving] = useState(false);
  const { byLearner: faces } = useLearnerAvatars(phone ? c.id : '');
  useInside(onInside, over && !['class', 'mark', 'attendance'].includes(view) ? { title: view === 'item' ? oneItem?.title ?? 'A lesson' : view === 'mistakes' ? 'Common mistakes' : view === 'discussion' ? 'Discussion' : everyone.find((l) => l.authUid === learnerId)?.displayName ?? '', under: 'Reports', close: () => setView('class') } : null);
  const lastOf = (l: Learner) => {
    const mark = pieces.filter((p) => list.includes(p.item) && (p.learner.id === l.id || p.group?.people.some((x) => x.id === l.id)));
    if (mark.length) return `${mark[0].item.title} · ${mark.filter((p) => p.item === mark[0].item).length} to mark`;
    const at = (a: (typeof answers)[number]) => Math.max(a.submittedAt ?? 0, (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0);
    const last = byLearner(l.authUid).filter((a) => list.some((i) => i.id === a.itemId)).sort((a, b) => at(b) - at(a))[0];
    return last ? `${list.find((i) => i.id === last.itemId)!.title}${at(last) ? ` · ${dayWord(at(last))}` : ''}` : 'Hasn’t started yet';
  };
  const types = view === 'class' && items.length > 1 && (
    <NSelect value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Type">
      <option value="">Everything</option>
      {GROUPS.filter((t) => items.some((i) => groupOf(i) === t)).map((t) => (
        <option key={t} value={t}>
          {GROUP_LABEL[t]}
        </option>
      ))}
    </NSelect>
  );
  return (
    <div className="rp">
      {phone ? <h2 className="sr-only">Reports</h2> : <div className="cw-head">
        <h2>Reports</h2>
        <span className="lr-tools">
          {types}
          {download && <ReportDownload make={download} marking={old} />}
        </span>
      </div>}
      {!(over && !['class', 'mark', 'attendance'].includes(view)) && <span className="seg rp-views" role="tablist" aria-label="Reports">
        {(
          [
            ['class', 'Results'],
            ...(canMark ? [['mark', 'To mark'] as const] : []),
            ['attendance', 'Attendance'],
            ...(c.session || phone ? [] : [['mistakes', 'Common mistakes'] as const]),
            ...(!c.session && !phone && discussionSettings(c).track ? [['discussion', 'Discussion'] as const] : []),
          ] as const
        ).map(([k, label]) => {
          const on = view === k || (k === 'class' && (view === 'learner' || view === 'item'));
          return (
            <button key={k} type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => setView(k)}>
              {label}{k === 'mark' && pieces.length > 0 && <b className="rp-n">{pieces.length}</b>}
            </button>
          );
        })}
      </span>}

      {phone && view === 'class' && roster.length > 0 && list.length > 0 && (
        <>
          <p className="rp-sum">{classLine}{month_}{paper_}</p>
          <div className="pc-line"><span className="seg pc-by" role="radiogroup" aria-label="Show">{([['learners', tr('Learners')], ['lessons', 'Lessons']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={by === k} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{l}</button>)}</span>{types}</div>
          {by === 'lessons' ? <PhoneLessons onOpen={openItem} rows={list.map((i) => { const rs = roster.map((l) => itemResult(i, byLearner(l.authUid), l.id)), n = rs.filter((r) => isIn(r.status)).length, on = rs.filter((r) => r.status !== 'not-started').length;
            return { id: i.id, title: i.title, type: typeName(i), line: on ? `${n} of ${rs.filter((r) => !r.other).length} ${toolOf(i) === 'minigame' ? 'played' : 'handed in'}` : 'Nobody has started yet', avg: itemAverage(rs), marking: isMarking(rs), toMark: pieces.filter((p) => p.item.id === i.id).length }; })} />
          : <PhoneResults rows={[...roster, ...gone].map((l) => ({ learner: l, moved: gone.includes(l), avg: mean(l.authUid).pct, marking: mean(l.authUid).marking, from: mean(l.authUid).n, last: lastOf(l) }))} faces={faces} onOpen={(l) => openLearner(l.authUid)} />}
          {firstNote(list)}
        </>
      )}
      {!(phone && roster.length && list.length) && view === 'class' && (roster.length && list.length ? (
        <>
          <p className="rp-sum">{classLine}{month_}{paper_}</p>
          <div className="cw-topic rp-card">
            <div className="rp-scroll">
              <table className="rp-table rp-results">
                <thead>
                  <tr>
                    <th>{tr('Learner')}</th>
                    <th>Average</th>
                    {shown.map((i) => (
                      <th key={i.id} className="rp-col">
                        <button type="button" className="rp-th" onClick={() => openItem(i.id)}>
                          <span className="rp-type">{typeName(i)}</span>
                          <span className="rp-title">{i.title}</span>
                        </button>
                      </th>
                    ))}
                    <th className="rp-rest" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody>
                  {[...roster, ...gone].map((l) => (
                    <tr key={l.id}>
                      <td>
                        <button type="button" className="rp-name" onClick={() => openLearner(l.authUid)}>{l.displayName}</button>{gone.includes(l) && <span className="hint"> · moved</span>}
                      </td>
                      <td><Avg {...mean(l.authUid)} /></td>
                      {shown.map((i) => {
                        const r = itemResult(i, byLearner(l.authUid), l.id);
                        return <td key={i.id} className="rp-col">{result(i, l, r, <Cell marking={r.marking} v={r.pct} now={r.first && nowPct(r)} late={r.late} status={r.status} other={r.other} toMark={r.toMark} game={gameScore(i.id, l.authUid)} />, gameScore(i.id, l.authUid))}</td>;
                      })}
                      <td className="rp-rest" aria-hidden="true" />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {quiet > 0 && (
              <button type="button" className="rp-more" onClick={() => setEvery((x) => !x)}>
                {every ? tr('Show only what learners have started') : `${quiet} ${quiet === 1 ? 'lesson nobody has' : 'lessons nobody has'} started yet. Show ${quiet === 1 ? 'it' : 'them'}`}
              </button>
            )}
          </div>
          {firstNote(shown)}
        </>
      ) : <p className="cw-topic rp-empty">{roster.length ? tr('No results yet. Scores appear here when learners do a lesson or self-practice.') : tr('No learners yet. Add them in Learners to see their results here.')}</p>)}

      {reading && <Suspense fallback={null}><MarkWork c={c} pieces={reading} answers={kept} reading onClose={() => setReading(null)} /></Suspense>}
      {marking && <Suspense fallback={null}><MarkWork c={c} pieces={pieces} answers={kept} start={marking} onClose={() => setMarking(null)} /></Suspense>}
      {view === 'mark' && ready.length > 0 && <ul className="cw-topic rp-ready" aria-label="Ready to release">
        {ready.map((i) => <li key={i.id}><span><b>{i.title}</b> is all marked. {tr('Learners can’t see the results yet.')}</span>{release(i, true)}</li>)}
      </ul>}
      {view === 'mark' && (pieces.length ? (
        <ul className="cw-topic rp-marks">
          {pieces.map((p) => {
            const words = Object.values(p.answer.responses ?? {}).map((r) => (r as unknown as UploadAnswer | null)?.files?.map((f) => f.name).join(', ') || textOf(r)).sort((x, y) => y.length - x.length)[0] ?? '';
            return (
              <li key={pieceId(p)}>
                <button type="button" onClick={() => setMarking(p)}>
                  <b>{pieceName(p)}</b>
                  <span className="rp-marks-what"><span>{p.item.title}{p.group && ` · ${namesOf(p.group)}`}</span><span className="hint">{words}</span></span>
                  <span className="hint">{p.again ? 'Corrected and sent back' : when(p.answer.submittedAt ?? (p.answer.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.())}</span>
                  <span className="rp-marks-go">{p.again ? 'Look at it' : 'Mark'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="cw-topic rp-empty">{tr('Nothing to mark. When a learner hands in writing or files, you’ll find them here.')}</p>)}

      {view === 'learner' && (
        <>
          <Back onClick={() => setView('class')} title={everyone.find((l) => l.authUid === learnerId)?.displayName ?? ''} />
          {learnerId && (
            <>
              <span className="rp-summary">
                <span>
                  <strong>
                    <Avg {...mean(learnerId)} />
                  </strong>{' '}
                  average
                </span>
                <span>
                  <strong>{inClass(learnerId).lessons}</strong> {inClass(learnerId).lessons === 1 ? 'lesson' : 'lessons'} attended · <strong>{inClass(learnerId).minutes}</strong> min
                </span>
                <span>
                  <strong>{mistakes.filter((m) => m.learnerUid === learnerId && !m.done).length}</strong> {mistakes.filter((m) => m.learnerUid === learnerId && !m.done).length === 1 ? 'mistake' : 'mistakes'} to practise again
                </span>
              </span>
              <table className="rp-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Handed in</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((i) => {
                    const r = itemResult(i, byLearner(learnerId));
                    return (
                      <tr key={i.id}>
                        <td>
                          <span className="rp-type">{typeName(i)}</span> <button type="button" className="rp-name" onClick={() => openItem(i.id)}>{i.title}</button>
                        </td>
                        <td>
                          {result(i, everyone.find((l) => l.authUid === learnerId)!, r, <StatusTag r={r} item={i} />)}
                        </td>
                        <td>{r.pct === null ? <span className="hint">–</span> : result(i, everyone.find((l) => l.authUid === learnerId)!, r, <Score r={r} />)}</td>
                        <td className="hint">{handedIn(r)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {firstNote(list, learnerId)}
            </>
          )}
        </>
      )}

      {view === 'item' && (
        <>
          {!over && <Back onClick={() => setView('class')} title={oneItem?.title ?? ''} type={oneItem ? typeName(oneItem) : ''} />}
          {itemId &&
            (() => {
              const item = items.find((i) => i.id === itemId) ?? all.find((i) => i.id === itemId)!;
              const rs = roster.map((l) => ({ l, r: itemResult(item, byLearner(l.authUid), l.id) })).filter((x) => !x.r.other);
              const done = rs.filter((x) => x.r.status === 'submitted' || x.r.status === 'marked').length;
              const withPct = rs.filter((x) => x.r.pct !== null);
              const mean = withPct.length ? Math.round(withPct.reduce((s, x) => s + (x.r.pct ?? 0), 0) / withPct.length) : null;
              return (
                <>
                  <span className="rp-summary">
                    <span>
                      <strong>{done}</strong> of {rs.length} {toolOf(item) === 'minigame' ? 'played' : `handed in ${item.type === 'exam' ? `the ${examWord(item)}` : 'every task'}`}
                    </span>
                    {item.due && (
                      <span>
                        Due <strong>{new Date(item.due).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</strong> · {rs.filter((x) => x.r.late).length} late
                      </span>
                    )}
                    {toolOf(item) !== 'minigame' && <span>
                      Class average <strong role="status">{isMarking(rs.map((x) => x.r)) ? MARKING_AGAIN : mean === null ? '–' : `${mean}%`}</strong>
                    </span>}
                    {canMark && item.type === 'exam' && release(item, ready.includes(item))}
                    {canMark && !c.session && canRemind(item) && <RemindLearners key={item.id} classId={c.id} about={aboutItem(item.id)} closed={whyShut(item, topics)}
                      people={rs.filter(({ l, r }) => r.status === 'not-started' && learnerCount(item, answers, l.id)?.of !== 0).map(({ l }) => ({ id: l.id, name: l.displayName }))}
                      text={reminderText(item.title, item.due, serverNow())} link={lessonLink(item.id)} />}
                  </span>
                  {canMark && !c.session && toolOf(item) !== 'minigame' && <PractiseAgain key={item.id} c={c} item={item} learners={roster} answers={kept} early={mistakes} ready={markedFor} />}
                  {/* A game's own table, with the scores, is under this one. */}
                  {toolOf(item) === 'minigame' && canMark ? null : phone ? <PhonePeople label={tr('Learners')} rows={[...rs, ...gone.map((l) => ({ l, r: itemResult(item, byLearner(l.authUid), l.id) })).filter((x) => x.r.tasksDone > 0 || isIn(x.r.status))].map(({ l, r }) => {
                    const work = answersIn(item, l);
                    return { id: l.id, name: l.displayName, face: faces[l.id], line: [statusText(r, item) + (r.late ? ', late' : ''), r.status !== 'not-started' && `${r.tasksDone} of ${r.tasksTotal} tasks`, !r.marking && triesSay(r), handedIn(r) !== '–' && handedIn(r), gone.includes(l) && 'moved'].filter(Boolean).join(' · '),
                      end: r.pct === null ? (r.toMark ? <span className="pc-chip is-mark">{r.toMark} to mark</span> : null) : r.marking ? <Again /> : <><b>{r.pct}%</b><small>{r.first ? 'first try' : `${r.score} of ${r.total}`}</small></>, onOpen: () => (work.length ? setReading(work) : openLearner(l.authUid)),
                      under: item.type === 'exam' && canMark && isIn(r.status) && l.authUid ? <div className="pc-under"><ReopenExam small classId={c.id} scope={examScope(item, undefined)!} itemId={item.id} uid={l.authUid} name={l.displayName.split(' ')[0]} /></div> : undefined };
                  })} /> : <table className="rp-table">
                    <thead>
                      <tr>
                        <th>{tr('Learner')}</th>
                        <th>Status</th>
                        <th>Tasks</th>
                        <th>Score</th>
                        <th>Handed in</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...rs, ...gone.map((l) => ({ l, r: itemResult(item, byLearner(l.authUid), l.id) })).filter((x) => x.r.tasksDone > 0 || isIn(x.r.status))].map(({ l, r }) => (
                        <tr key={l.id}>
                          <td><button type="button" className="rp-name" onClick={() => openLearner(l.authUid)}>{l.displayName}</button>{gone.includes(l) && <span className="hint"> · moved</span>}</td>
                          <td>
                            {result(item, l, r, <StatusTag r={r} item={item} />)}
                          </td>
                          <td className="hint">
                            {r.tasksDone} of {r.tasksTotal}
                          </td>
                          <td>{r.pct === null ? <span className="hint">–</span> : result(item, l, r, <Score r={r} />)}</td>
                          <td className="hint">{handedIn(r)}{item.type === 'exam' && canMark && isIn(r.status) && l.authUid && <> <ReopenExam small classId={c.id} scope={examScope(item, undefined)!} itemId={item.id} uid={l.authUid} name={l.displayName.split(' ')[0]} /></>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>}
                  {firstNote([item])}
                </>
              );
            })()}
          {oneItem && canMark && user && <Suspense fallback={null}><LearnersShared c={c} item={oneItem} learners={roster} answers={kept} me={{ uid: user.uid, name: firstSaid(user.displayName) }} /></Suspense>}
        </>
      )}

      {view === 'attendance' && (
        <>
          {!liveItems.length && !goneLive ? (
            <p className="cw-topic rp-empty">No attendance yet. It’s recorded for you while you teach live. For any other lesson in your calendar, tick the names when it’s over.</p>
          ) : phone ? (
            <ul className="cw-topic pc-list" aria-label="Lessons taught">
              {[...liveItems].map((i) => ({ i, at: i.reg?.start ?? Math.max(...attendance.filter((a) => a.itemId === i.id).map((a) => a.firstAt || 0)), n: roster.filter((l) => { const a = inClass(l.authUid).in(i.id); return a && minutesOf(a) > 0; }).length })).sort((a, b) => b.at - a.at).map(({ i, at, n }) => (
                <li key={i.id}><button type="button" className="pc-row" onClick={() => (i.reg && canMark ? openTaught(i) : setCame(i.id))}><span className="pc-what"><b>{i.title}</b><small>{[at ? when(at) : '', `${n} of ${roster.length} came`].filter(Boolean).join(' · ')}</small></span><UiIcon name="next" size={16} /></button></li>
              ))}
              {goneLive > 0 && <li><button type="button" className="pc-row" onClick={() => setCame('gone')}><span className="pc-what"><b>Deleted lessons</b><small>{goneLive} {goneLive === 1 ? 'lesson' : 'lessons'}</small></span><UiIcon name="next" size={16} /></button></li>}
            </ul>
          ) : (
            <div className="rp-scroll">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th>{tr('Learner')}</th>
                    {liveItems.map((i) => (
                      <th key={i.id} title={[i.title, i.reg?.did].filter(Boolean).join('. ')}>{i.reg && !canMark ? <span className="rp-th"><span className="rp-th-name">{i.title}</span><small>{dayName(i.reg.start)}</small></span>
                        : <button type="button" className="rp-th" aria-haspopup={i.reg ? 'dialog' : undefined} onClick={() => openTaught(i)}><span className="rp-th-name">{i.title}</span>{i.reg && <small>{dayName(i.reg.start)}</small>}</button>}</th>
                    ))}
                    {goneLive > 0 && <th title={`Minutes in ${goneLive === 1 ? 'a lesson' : `${goneLive} lessons`} you’ve since deleted`}>Deleted lessons</th>}
                  </tr>
                </thead>
                <tbody>
                  {roster.map((l) => (
                    <tr key={l.id}>
                      <td><button type="button" className="rp-name" onClick={() => openLearner(l.authUid)}>{l.displayName}</button></td>
                      {liveItems.map((i) => {
                        const a = inClass(l.authUid).in(i.id);
                        return (
                          <td key={i.id}>
                            {!canMark ? (a ? `${Math.round(minutesOf(a))} min` : '–') : <AttendanceCell classId={c.id} a={a} itemId={i.id} learner={l} length={Math.round(Math.max(0, ...attendance.filter((x) => x.itemId === i.id).map(minutesOf))) || 60} />}
                          </td>
                        );
                      })}
                      {goneLive > 0 && <td>{inClass(l.authUid).outside(liveIds) || '–'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {canMark && registers && sessions && <NotWrittenDown classId={c.id} learners={learners} sessions={sessions} items={all} registers={registers} attendance={attendance} onOpen={who.open} />}
          {phone && came && <Came classId={c.id} title={came === 'gone' ? 'Deleted lessons' : liveItems.find((i) => i.id === came)?.title ?? ''} itemId={came} learners={roster} attendance={attendance} canMark={canMark && came !== 'gone'} minutes={(l) => { const mine = inClass(l.authUid), a = mine.in(came); return came === 'gone' ? mine.outside(liveIds) || null : a ? Math.round(minutesOf(a)) : null; }} onClose={() => setCame('')} />}
          {!phone && (liveItems.length > 0 || goneLive > 0) && <span className="rp-foot">
            <span className="hint">{tr(`Minutes each learner spent in the lesson.${canMark ? ' Choose a number or a dash to change it.' : ''}`)}</span>
          </span>}
        </>
      )}

      {view === 'mistakes' && (
        <>
          <MistakeAreas faces={faces} learners={roster} items={items} mistakes={mistakes} onLearner={openLearner} onItem={openItem} />
          {mistakes.some((m) => !m.done) && <span className="rp-foot">
            <span className="hint">{tr('Self-practice questions each learner got wrong and still has to practise. A question leaves the list when the learner gets it right on two days.')}</span>
          </span>}
        </>
      )}
      {view === 'discussion' && <Participation faces={faces} c={c} learners={roster.map((l) => ({ id: l.id, uid: l.authUid, name: l.displayName }))} onLearner={openLearner} />}
      {who.window}
      {phone && (view === 'class' || download) && <PhoneMore rows={[
        ...(view === 'class' && !c.session ? [{ label: 'Common mistakes', onClick: () => setView('mistakes') }, ...(discussionSettings(c).track ? [{ label: 'Discussion', onClick: () => setView('discussion') }] : [])] : []),
        ...(download && !old ? [{ label: 'Download the report', onClick: () => setSaving(true) }] : []),
      ]} />}
      {phone && saving && download && <ReportSheet make={download} accent={theme(c.themeColor).accent} onClose={() => setSaving(false)} />}
    </div>
  );
}

// One lesson's or one learner's results, with the way back to everyone's.
function Back({ title, type, onClick }: { title: string; type?: string; onClick: () => void }) {
  return (
    <div className="rp-back">
      <button type="button" className="btn link ld-back" onClick={onClick}><UiIcon name="prev" size={14} /> All results</button>
      <h3>{title}</h3>
      {type && <span className="rp-type">{type}</span>}
    </div>
  );
}

// Who came to one lesson, on a phone: a learner is pressed to change the minutes.
function Came({ classId, itemId, title, learners, attendance, canMark, minutes, onClose }: { classId: string; itemId: string; title: string; learners: Learner[]; attendance: Attendance[]; canMark: boolean; minutes: (l: Learner) => number | null; onClose: () => void }) {
  const [who, setWho] = useState<Learner | null>(null), [v, setV] = useState('');
  const all = attendance.filter((x) => x.itemId === itemId), length = Math.round(Math.max(0, ...all.map(minutesOf))) || 60, a = who && all.find((x) => x.uid === who.authUid);
  const failed = () => void tell('We couldn’t change the attendance. Check your connection and try again.');
  const open = (l: Learner) => { setV(String(minutes(l) ?? '')); setWho(l); };
  const set = (n: number | null) => { if (who) changeMinutes(classId, itemId, who, a ?? undefined, n, failed); setWho(null); };
  return (
    <PhoneSheet title={who ? who.displayName : title} sub={who ? title : tr('Minutes each learner spent in the lesson.')} back={who ? () => setWho(null) : undefined} onClose={onClose}>
      {who ? (
        <form className="pc-came" onSubmit={(e) => { e.preventDefault(); set(v === '' ? null : Number(v)); }}>
          <label>Minutes in the lesson<input autoFocus inputMode="numeric" maxLength={4} value={v} placeholder={String(length)} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} /></label>
          {a?.note && <p>{a.note[0].toUpperCase() + a.note.slice(1)}.</p>}
          <div>{!a && <button type="button" className="btn" onClick={() => set(length)}>All of it, {length} min</button>}{a && !a.minutes && <button type="button" className="btn" onClick={() => set(null)}>Wasn’t there</button>}{a && !!a.minutes && a.corrected != null && <button type="button" className="btn" onClick={() => set(null)}>Back to {Math.round(a.minutes)} min</button>}
            <button type="submit" className="btn primary" disabled={v === ''}>Save</button></div>
        </form>
      ) : learners.map((l) => { const m = minutes(l), end = m === null ? <span className="pc-min none">Not there</span> : <span className="pc-min">{m} min</span>; return canMark ? <SheetRow key={l.id} label={l.displayName} end={end} onClick={() => open(l)} /> : <div key={l.id} className="pho-row"><span>{l.displayName}</span>{end}</div>; })}
    </PhoneSheet>
  );
}

// `minutes`: null is not recorded, and goes back to what was counted while the learner was in the lesson.
function changeMinutes(classId: string, itemId: string, learner: Learner, a: Attendance | undefined, minutes: number | null, failed: () => void) {
  const id = `${itemId}_${learner.authUid}`;
  if (!a) {
    if (minutes !== null) addAttendance(classId, itemId, { id: learner.id, uid: learner.authUid, name: learner.displayName }, minutes).then(() => showUndo(`${learner.displayName} marked present.`, () => removeAttendance(classId, id)), failed);
  } else if (minutes === null && !a.minutes) removeAttendance(classId, a.id).then(() => showUndo(`${learner.displayName} is no longer marked present.`, () => restoreAttendance(classId, a)), failed);
  else if (minutes !== Math.round(minutesOf(a))) correctAttendance(classId, a, minutes, minutes === null ? '' : 'corrected by the teacher').catch(failed);
}

function AttendanceCell({ classId, itemId, learner, a, length }: { classId: string; itemId: string; learner: Learner; a?: Attendance; length: number }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState('');
  const left = useRef(false), take = useRef(false); // Escape leaves it as it was; Enter in an empty box takes the minutes shown in grey
  const failed = () => void tell('We couldn’t change the attendance. Check your connection and try again.');
  const open = (n: string) => { left.current = take.current = false; setV(n); setEditing(true); };
  // Nothing is written until there is a number. An empty box means not recorded, but minutes counted while
  // the learner was in the lesson are kept: emptying the box goes back to them.
  function done() {
    setEditing(false);
    if (left.current) return;
    changeMinutes(classId, itemId, learner, a, v !== '' ? Number(v) : take.current && !a ? length : null, failed);
  }
  if (editing)
    return (
      <input
        className="rp-min"
        autoFocus
        inputMode="numeric"
        maxLength={4}
        aria-label={`Minutes ${learner.displayName} spent in the lesson`}
        placeholder={a ? undefined : String(length)}
        value={v}
        onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { take.current = true; e.currentTarget.blur(); }
          if (e.key === 'Escape') { left.current = true; setEditing(false); }
        }}
      />
    );
  if (!a)
    return (
      <button type="button" className="rp-absent" aria-label={`${learner.displayName}: not recorded`} title="Not recorded. Add the minutes" onClick={() => open('')}>
        –
      </button>
    );
  const m = Math.round(minutesOf(a));
  return (
    <button type="button" className={'rp-min-btn' + (a.corrected != null ? ' corrected' : '')} title={(a.note ? a.note[0].toUpperCase() + a.note.slice(1) + '. ' : '') + 'Change it'} onClick={() => open(String(m))}>
      {m} min
    </button>
  );
}

function MistakeAreas({ faces, learners, items, mistakes, onLearner, onItem }: { faces: Record<string, string | undefined>; onLearner: (uid: string) => void; onItem: (id: string) => void; learners: Learner[]; items: Item[]; mistakes: { learnerUid: string; itemId: string; type: string; done?: boolean; wrongCount: number }[] }) {
  const phone = usePhone(), open = mistakes.filter((m) => !m.done);
  const byItem = new Map<string, number>();
  const byType = new Map<string, number>();
  for (const m of open) {
    byItem.set(m.itemId, (byItem.get(m.itemId) ?? 0) + m.wrongCount);
    byType.set(m.type, (byType.get(m.type) ?? 0) + m.wrongCount);
  }
  const top = (map: Map<string, number>) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const lesson = (id: string) => { const i = items.find((x) => x.id === id); return i ? <button type="button" className="rp-name" onClick={() => onItem(id)}>{i.title}</button> : <span>A deleted lesson</span>; };
  return (
    <div className="rp-mist">
      {open.length === 0 && <p className="cw-topic rp-empty">{tr('No mistakes yet. If a learner gets a question wrong in self-practice, it stays here until they get it right.')}</p>}
      {open.length > 0 && (
        <div className="rp-mist-cols">
          {([['Lessons with the most mistakes', top(byItem).map(([id, n]) => [id, lesson(id), n] as const)], ['Kinds of question', top(byType).map(([t, n]) => [t, <span key={t}>{mistakeName(t)}</span>, n] as const)]] as const).map(([head, rows]) => {
            const most = Math.max(...rows.map((x) => x[2]), 1);
            return (
              <section key={head} className="cw-topic rp-bars">
                <h3>{head}</h3>
                {rows.map(([key, what, n]) => (
                  <span key={key} className="rp-mist-row">
                    {what}
                    <i style={{ width: `${Math.round((n / most) * 100)}%` }} aria-hidden="true" />
                    <strong>{n}</strong>
                  </span>
                ))}
              </section>
            );
          })}
        </div>
      )}
      {phone && open.length > 0 && <PhonePeople label={tr('Learners')} rows={learners.map((l) => {
        const mine = open.filter((m) => m.learnerUid === l.authUid), bi = new Map<string, number>();
        mine.forEach((m) => bi.set(m.itemId, (bi.get(m.itemId) ?? 0) + m.wrongCount));
        const from = top(bi)[0];
        return { id: l.id, name: l.displayName, face: faces[l.id], line: from ? `Most often from ${items.find((x) => x.id === from[0])?.title ?? 'a deleted lesson'}` : 'None to practise again', end: <b className={mine.length ? '' : 'none'}>{mine.length}</b>, onOpen: () => onLearner(l.authUid) };
      })} />}
      {!phone && open.length > 0 && <table className="rp-table">
        <thead>
          <tr>
            <th>{tr('Learner')}</th>
            <th>Mistakes to practise again</th>
            <th>Most often from</th>
          </tr>
        </thead>
        <tbody>
          {learners.map((l) => {
            const mine = open.filter((m) => m.learnerUid === l.authUid);
            const bi = new Map<string, number>();
            mine.forEach((m) => bi.set(m.itemId, (bi.get(m.itemId) ?? 0) + m.wrongCount));
            const first = top(bi)[0];
            return (
              <tr key={l.id}>
                <td><button type="button" className="rp-name" onClick={() => onLearner(l.authUid)}>{l.displayName}</button></td>
                <td>{mine.length}</td>
                <td>{first ? lesson(first[0]) : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>}
    </div>
  );
}


// Posts and replies per learner on the discussion board.
function Participation({ c, faces, learners, onLearner }: { c: ClassDoc; faces: Record<string, string | undefined>; learners: { id: string; uid: string; name: string }[]; onLearner: (uid: string) => void }) {
  const phone = usePhone(), [counts, setCounts] = useState<Record<string, { threads: number; replies: number; name: string }> | null>(null);
  useEffect(() => {
    participation(c.id).then(setCounts, () => setCounts({}));
  }, [c.id]);
  if (!counts) return <p className="hint">Counting…</p>;
  const rows = learners.map((l) => ({ uid: l.uid, name: l.name, threads: counts[l.id]?.threads ?? 0, replies: counts[l.id]?.replies ?? 0 })).sort((a, b) => b.threads + b.replies - (a.threads + a.replies));
  return (
    <div className="rp-section">
      <div className="row-between">
        <span className="hint">{tr('Discussions started and replies written by each learner.')}</span>
        <ReportDownload make={() => ({ title: 'Discussion', context: c.name, summary: [['posts and replies', String(rows.reduce((x, r) => x + r.threads + r.replies, 0))]], columns: [tr('Learner'), 'Discussions', 'Replies', 'Total'], rows: rows.map((r) => [r.name, r.threads, r.replies, r.threads + r.replies]) })} />
      </div>
      {phone ? <PhonePeople label={tr('Learners')} rows={rows.map((r) => ({ id: r.uid, name: r.name, face: faces[learners.find((l) => l.uid === r.uid)?.id ?? ''], line: r.threads + r.replies ? `${r.threads} ${r.threads === 1 ? 'discussion' : 'discussions'} started · ${r.replies} ${r.replies === 1 ? 'reply' : 'replies'}` : 'Nothing written yet', end: <b className={r.threads + r.replies ? '' : 'none'}>{r.threads + r.replies}</b>, onOpen: () => onLearner(r.uid) }))} /> : <table className="rp-table">
        <thead>
          <tr>
            <th>{tr('Learner')}</th>
            <th>Discussions</th>
            <th>Replies</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.uid}>
              <td><button type="button" className="rp-name" onClick={() => onLearner(r.uid)}>{r.name}</button></td>
              <td>{r.threads}</td>
              <td>{r.replies}</td>
              <td>{r.threads + r.replies}</td>
            </tr>
          ))}
        </tbody>
      </table>}
    </div>
  );
}
