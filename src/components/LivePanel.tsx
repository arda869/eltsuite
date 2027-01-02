import { VisitedSpace } from '../lib/followWay';
import { PlaysGiven } from './PlaysGiven';
import { KeepPlays } from '../media/HearAlike';
import { MarkedBy } from '../media/CaughtUi';
import { ReplayedMost } from '../media/ReplayedMost';
import { usePullDown, PageSwipe, byTouch } from '../lib/touch';
import { PaneTabs, type PaneTab } from './PaneTabs';
import { Window, WinCloseIcon } from './Window';
import { ActivitySideSlot } from '../communicative/sideSlot';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WinPopOutIcon } from './Window';
import { AcceptAnswer } from './AcceptAnswer';
import { keyForWork, keyWithSame, shownAnswers, shownContent, shownKey } from '../lib/keptPlaces';
import { calAttrs, calendarResponseText } from '../lib/calendar';
import { clockResponseText } from '../lib/clock';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from '../lib/firebase';
import { learnersCol, type Learner } from '../lib/learners';
import type { Signal } from '../lib/session';
import { Icon } from '../editor/Icons';
import { UiIcon } from './UiIcon';
import { TaskRenderer } from './TaskRenderer';
import { SayReview } from '../pronunciation/SayReview';
import { UploadBox, type UploadAnswer, type UploadAttrs } from '../editor/UploadNode';
import { isDone, isMarkedByHand } from '../lib/questions';
import { isMarked } from '../lib/needs';
import { trainerForms } from '../training/whoFills';
import { useTrainingClass } from '../training/Training';
import { isMarkedForm, seesWhat } from '../lib/formMarks';
import { tell } from '../lib/ask';
import { useWithGiven } from '../lib/examMarks';
import type { ExamScope } from '../lib/exam';
import { ReopenExam } from './ReopenExam';
import { giveMark } from '../lib/giveMarks';
import { keepDrafts, readDrafts } from '../lib/markDrafts';
import { giveNotes } from '../lib/giveNotes';
import { NO_NOTES, asNote, forgetNotes, hasNotes, joinNotes, notIn, notesKept, settled, type NoteDraft, type NotesDraft } from '../lib/noteKeeping';
import { marksKept } from '../lib/markKeeping';
import { auth } from '../lib/firebase';
import { setCorrection, type Correction, type Mark } from '../lib/tasks';
import { useAuth } from '../lib/auth';
import { removeMark, replyTo, DEFAULT_CODES, type Annotation, type Code, type Reply } from '../lib/annotations';
import { AnswerMarkup } from './AnswerMarkup';
import { CodesHere, MarkBlock } from './CodesPanel';
import { showUndo, undone } from './UndoToast';
import { usePhone } from '../lib/useMedia';
import { packLabel } from '../lib/pack';
import { Link } from 'react-router-dom';
import { criteriaOf, markFrom, markShown, outOf } from '../lib/rubric';
import { useClassAvatars } from '../lib/avatars';
import { Avatar } from './avatars';
import './live-panel.css';
import { isOnline, type Presence } from '../lib/presence';
import { answersNow, type TeachCopies } from '../lib/teachCopies';
import { answerKeyOf, isLearnerCopy, readAnswers, type Copy } from '../lib/copies';
import { Faces } from './Copies';
import { MiniAnswers, MiniDots, miniProgress } from '../minigames/MiniAnswers';
import { miniOf } from '../minigames/MiniTask';
import { playFrom, rowsOf } from '../minigames/rules';
import { questionNames } from '../lib/questionNames';
import { isAnswered, isCorrect, questionIds, scoreQuestion, countWords, textOf, type AnswerDoc, type AnswerKey, type Response } from '../lib/tasks';
import { namesOf, type Group } from '../lib/markWork';
import { shortName } from '../lib/shortNames';
import { notesNow, versionOf, versionsOf } from '../lib/versions';
import { EarlierVersions } from './EarlierVersions';
import { BarIcon } from './barIcons';
import { CopyPages, MarkTools, useMarking, type Copy as PdfCopy } from '../pdf/given/Learners';
import './class-tools.css';

type Props = {
  classId: string;
  taskId: string;
  content: JSONContent | null; // public content (as learners see it)
  answerKey: AnswerKey;
  presence: Presence[];
  /** In an exam: who has handed it in, and whether they can see the results. */
  /** `reopen`: the exam a teacher can open again for one learner. Not for those who may only look. */
  exam?: { released: boolean; handedIn: string[]; reopen?: { scope: ExamScope; itemId: string } };
  showMarker?: boolean;
  onShowMarker?: (v: boolean) => void;
  seeLearners: boolean;
  onSeeLearners?: (v: boolean) => void;
  revealedIds?: string[];
  onRevealQuestion?: (qid: string) => void;
  tab?: 'answers' | 'notes';
  onTab?: (t: 'answers' | 'notes') => void;
  notes?: string;
  notesEditor?: React.ReactNode;
  people?: React.ReactNode;
  /** Settings for what the task holds that are changed while teaching (how a pack of cards is played). */
  tools?: React.ReactNode;
  /** In a window of its own: what learners didn’t catch in the task’s recordings. */ missed?: React.ReactNode;
  /** The class isn't at a task (the notebook is open): this stands where the task's answers were. */
  instead?: React.ReactNode;
  onNotes?: (v: string) => void;
  signals?: Record<string, Signal>;
  onSpotlight?: (qid: string, text: string) => void;
  /** A learner whose work to open now (Learners who need you, on a phone). */
  show?: { id: string } | null;
  onShown?: () => void;
  codes?: Code[];
  annotations?: Annotation[];
  /** Taught live: the copies of this task, and the one the teacher has open. */
  copies?: TeachCopies;
  rooms?: { id: string; name: string; members: string[] }[]; // breakout rooms in use
  only?: string[] | null; // learners who have this version (null = everyone)
  /** The task's name and what it asks for, for the window where a learner's writing is marked. */
  name?: string;
  asks?: string;
  tagOf?: (learnerId: string) => string; // their role, level or version
  top?: React.ReactNode; // the class's tools: with them the pane has tabs
  /** `only`: in their own window, where the class's tools stay with the lesson. */
  pane?: { only?: PaneTab[]; tab: PaneTab; onTab: (t: PaneTab) => void; hand: boolean; note?: React.ReactNode; video?: React.ReactNode; /** An online lesson's class chat. */ chat?: { node: React.ReactNode; count: number }; task?: string; onClose?: () => void };
  onPopOut?: () => void;
  popoutBlocked?: boolean;
};

// Find every question node by id, so answers can be shown as words rather than option numbers.
export function nodesById(content: JSONContent | null) {
  const out: Record<string, JSONContent> = {};
  const walk = (n: JSONContent) => {
    if (n.attrs?.id) out[n.attrs.id] = n;
    n.content?.forEach(walk);
  };
  if (content) walk(content);
  return out;
}

function ungradedQuestion(id: string, answerKey: AnswerKey, nodes: Record<string, JSONContent>): boolean {
  return answerKey[id]?.ungraded === true || nodes[id]?.attrs?.noCorrectAnswer === true;
}

export function answerLabel(node: JSONContent | undefined, r: Response): string {
  if (!isAnswered(r)) return '';
  const a = node?.attrs ?? {};
  switch (node?.type) {
    case 'calendar':
      return calendarResponseText(calAttrs(a), r);
    case 'clock':
      return clockResponseText(r);
    case 'choice':
    case 'mcq': {
      const opts: string[] = a.options ?? [];
      return Array.isArray(r) ? r.map((i) => opts[i as number] ?? '?').join(', ') : opts[Number(r)] ?? '?';
    }
    case 'match': {
      const arr = Array.isArray(r) ? r : [];
      return `${arr.filter((x) => x !== null && x !== -1).length}/${(a.left ?? []).length} matched`;
    }
    case 'reflect': {
      const v = r as unknown as { peerName?: string };
      return v.peerName ? `for ${v.peerName.split(' ')[0]}` : 'done';
    }
    case 'miniGame':
      return miniProgress(miniOf(a), playFrom(r));
    case 'pq':
      return packLabel(a.kind, a.data ?? {}, r);
    case 'writing': {
      const words = textOf(r).split(/\s+/).filter(Boolean).length;
      return `${words} ${words === 1 ? 'word' : 'words'}`;
    }
    default:
      return textOf(r);
  }
}

// Where the teacher was in the live answers, kept while the page is open, so docking the
// separate window back (or opening it) never loses the room, the question, the filter, the
// response being read or how far down the list they were.
type Status = 'all' | 'answered' | 'working' | 'waiting';
type Place = { room: string; focus: string | null; status: Status; open: { learnerId: string; qid: string } | null; scroll: number };
const PLACES = new Map<string, Place>();
const blankPlace = (): Place => ({ room: 'all', focus: null, status: 'all', open: null, scroll: 0 });

export function LivePanel({ show, onShown, classId, taskId, content: saved, answerKey: savedKey, presence, exam, revealedIds = [], onRevealQuestion, tab = 'answers', onTab, notes = '', notesEditor, people, top, pane, instead, tools, missed, signals = {}, onSpotlight, codes = DEFAULT_CODES, annotations = [], rooms, only, name: taskName, asks, tagOf, onPopOut, popoutBlocked = false, copies }: Props) {
  // The task as it is shown, and below every answer in the places shown (lib/keptPlaces.ts).
  const content = useMemo(() => shownContent(saved, { surveys: false }), [saved]), answerKey = useMemo(() => shownKey(keyWithSame(saved, savedKey)), [saved, savedKey]);
  const placeKey = `${classId}:${taskId}`;
  const [place, setPlaceState] = useState<Place>(() => PLACES.get(placeKey) ?? blankPlace());
  const setPlace = (patch: Partial<Place>) => setPlaceState((current) => { const next = { ...(PLACES.get(placeKey) ?? current), ...patch }; PLACES.set(placeKey, next); return next; });
  const room = place.room, setRoom = (value: string) => setPlace({ room: value });
  const [detail, setDetail] = useState<Learner | null>(null);
  const panel = useRef<HTMLElement>(null);
  const restoredPlace = useRef('');
  // A window that is closing scrolls back to the top as it goes: that is not the teacher's place.
  const closing = useRef(false);
  useEffect(() => {
    const view = panel.current?.ownerDocument.defaultView;
    if (!view) return;
    const off = () => { closing.current = true; };
    view.addEventListener('pagehide', off);
    view.addEventListener('beforeunload', off);
    return () => { view.removeEventListener('pagehide', off); view.removeEventListener('beforeunload', off); };
  }, []);
  const [allRoster, setRoster] = useState<Learner[]>([]);
  // In groups, a row is a group's shared copy; a learner in no group keeps a row of their own.
  const way = copies?.copies?.way;
  const groupRows = useMemo(() => (way === 'groups' ? (copies?.copies?.list ?? []).filter((x) => !isLearnerCopy(x.id) && x.versions.includes(taskId)) : []), [way, copies?.copies, taskId]);
  const roomNow = way === 'groups' ? undefined : rooms?.find((r) => r.id === room);
  const grouped = new Set(groupRows.flatMap((g) => g.people.map((p) => p.id)));
  const roster: Learner[] = [
    ...groupRows.map((g) => ({ id: g.id, displayName: g.name, authUid: '' })),
    ...allRoster.filter((l) => !grouped.has(l.id) && (!only || only.includes(l.id)) && (!roomNow || roomNow.members.includes(l.id))),
  ];
  const groupOf = (id: string): Copy | undefined => groupRows.find((g) => g.id === id);
  const [savedAnswers, setAnswers] = useState<AnswerDoc[] | null>(null), allAnswers = useWithGiven(classId, savedAnswers, !!exam);
  useLayoutEffect(() => {
    const element = panel.current;
    const view = element?.ownerDocument.defaultView;
    if (!element || !view || !allRoster.length || allAnswers === null || restoredPlace.current === placeKey) return;
    // Docking into a taller pane can temporarily remove its scroll range. Keep
    // the requested place until the smaller window and its fonts are ready.
    const restore = () => {
      if (!element.isConnected || restoredPlace.current === placeKey) return;
      const wanted = PLACES.get(placeKey)?.scroll ?? 0;
      const available = Math.max(0, element.scrollHeight - element.clientHeight);
      element.scrollTop = Math.min(wanted, available);
      if (available >= wanted && Math.abs(element.scrollTop - wanted) < 1) restoredPlace.current = placeKey;
    };
    restore();
    const resize = new view.ResizeObserver(restore);
    resize.observe(element);
    Array.from(element.children).forEach(child => resize.observe(child));
    const changes = new view.MutationObserver(restore);
    changes.observe(element, { childList: true, subtree: true });
    void element.ownerDocument.fonts.ready.then(restore);
    // If the old place can't be reached (fewer answers now), stop waiting and save new scrolling.
    const giveUp = view.setTimeout(() => { if (element.isConnected) restoredPlace.current = placeKey; }, 1500);
    return () => { resize.disconnect(); changes.disconnect(); view.clearTimeout(giveUp); };
  }, [placeKey, allRoster, allAnswers]);
  const focus = place.focus, setFocus = (value: string | null) => setPlace({ focus: value });
  const avatars = useClassAvatars();

  useEffect(() => onSnapshot(learnersCol(classId), (s) => setRoster(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Learner, 'id'>) })).sort((a, b) => a.displayName.localeCompare(b.displayName))), () => {}), [classId]);
  useEffect(() => {
    setAnswers(null);
    setPlaceState(PLACES.get(placeKey) ?? blankPlace());
    setDetail(null);
    return onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', taskId)), (s) => setAnswers(s.docs.map((d) => d.data() as AnswerDoc)), () => {});
  }, [classId, taskId]);

  const ids = new Set(roster.map((l) => l.id));
  useEffect(() => { const l = show && allRoster.find((x) => x.id === show.id); if (l) { setDetail(l); onShown?.(); } }, [show, allRoster.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const uidOf = Object.fromEntries(allRoster.map((l) => [l.id, l.authUid]));
  // What learners have written so far is in their copy; what is saved with them is a moment behind it.
  const written = useMemo(() => {
    const own = (allAnswers ?? []).filter((a) => ids.has(a.learnerId));
    if (!copies) return own;
    const mine = roster.filter((l) => !groupOf(l.id)).flatMap((l) => {
      const saved = own.find((a) => a.learnerId === l.id);
      const responses = answersNow(copies.data, { id: l.id, uid: uidOf[l.id] ?? '', name: l.displayName }, taskId, saved);
      return saved || Object.keys(responses).length ? [{ ...(saved ?? { learnerUid: uidOf[l.id] ?? '', learnerId: l.id, itemId: '', taskId }), responses } as AnswerDoc] : [];
    });
    return [...groupRows.map((g) => ({ learnerUid: '', learnerId: g.id, itemId: '', taskId, responses: readAnswers(copies.data[g.id]?.r?.[taskId]), checked: !!copies.data[g.id]?.done?.[taskId] }) as AnswerDoc), ...mine];
  }, [allAnswers, copies?.data, groupRows, allRoster, taskId, only, room]); // eslint-disable-line react-hooks/exhaustive-deps
  const answers = useMemo(() => written.map((a) => ({ ...a, responses: shownAnswers(saved, a.responses ?? {}) })), [written, saved]);
  const qs = useMemo(() => questionIds(content), [content]);
  const nodes = useMemo(() => nodesById(content), [content]);
  const names = useMemo(() => questionNames(content), [content]);
  const training = useTrainingClass(classId), forms = useMemo(() => (training ? trainerForms(content) : []), [training, content]);
  const byLearner = useMemo(() => Object.fromEntries(answers.map((a) => [a.learnerId, a])), [answers]);
  const onlineIds = new Set(presence.filter(isOnline).map((p) => p.learnerId));
  const here = new Set(presence.filter((p) => isOnline(p) && p.taskId === taskId).map((p) => p.learnerId));

  const pct = (qid: string) => {
    const got = answers.filter((a) => isAnswered(a.responses?.[qid]));
    if (ungradedQuestion(qid, answerKey, nodes) || !got.length || !answerKey[qid] || answerKey[qid]?.kind === 'writing') return null;
    return Math.round((got.filter((a) => isCorrect(answerKey[qid], a.responses[qid])).length / got.length) * 100);
  };

  // Most common wrong answers for the question in focus.
  const wrongs = useMemo(() => {
    if (!focus || ungradedQuestion(focus, answerKey, nodes)) return [];
    const count: Record<string, number> = {};
    // A minigame: the words that weren't right first time.
    if (nodes[focus]?.type === 'miniGame') for (const a of answers) for (const w of rowsOf(miniOf(nodes[focus].attrs), playFrom(a.responses?.[focus]))) if (!w.theirs && (w.said.length || w.state === 'wrong')) count[w.word] = (count[w.word] ?? 0) + 1;
    if (nodes[focus]?.type !== 'miniGame') for (const a of answers) {
      const r = a.responses?.[focus];
      if (!isAnswered(r) || isCorrect(answerKey[focus], r)) continue;
      const l = answerLabel(nodes[focus], r);
      count[l] = (count[l] ?? 0) + 1;
    }
    return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [focus, answers, answerKey, nodes]);

  const tabs: PaneTab[] | undefined = pane?.only ?? (pane && top ? ['people', ...(pane.chat ? ['chat' as const] : []), 'task', 'tools'] : undefined);
  const everyone = allRoster.map((l) => l.displayName);
  const nameOf = (uid: string) => shortName(allRoster.find((l) => l.authUid === uid)?.displayName ?? '', everyone);
  // Who has handed in, who is still working, who hasn't started: easy to scan, and a filter.
  // A game is finished when it has been played to the end: there is nothing to hand in.
  const onlyGames = !exam && qs.length > 0 && qs.every((q) => nodes[q.id]?.type === 'miniGame');
  const statusOf = (learnerId: string): Exclude<Status, 'all'> => { const a = byLearner[learnerId]; return a?.checked || exam?.handedIn.includes(learnerId) || (onlyGames && a && qs.every((q) => isDone(a.responses?.[q.id]))) ? 'answered' : a && Object.values(a.responses ?? {}).some(isAnswered) ? 'working' : 'waiting'; };
  // Someone who isn't in the lesson hasn't “not started”: only those here are counted, and listed under it.
  const isHere = (id: string) => { const g = groupOf(id); return g ? g.people.some((p) => onlineIds.has(p.id)) : onlineIds.has(id); };
  const countsAs = (id: string, as: Status) => as === 'all' || (statusOf(id) === as && (as !== 'waiting' || isHere(id)));
  const counts = roster.reduce((c, l) => { const s = statusOf(l.id); if (countsAs(l.id, s)) c[s]++; return c; }, { answered: 0, working: 0, waiting: 0 } as Record<Exclude<Status, 'all'>, number>);
  // One line written at a recording's pause point (media/PausePoints): not a question of the task, and never marked.
  const wrote = (l: Learner) => Object.entries(byLearner[l.id]?.responses ?? {}).some(([id, r]) => id.startsWith('pause_') && isAnswered(r));
  const shown = roster.filter((l) => countsAs(l.id, place.status));
  const open = place.open && roster.some((l) => l.id === place.open!.learnerId) && qs.some((q) => q.id === place.open!.qid) ? place.open : null;
  const openLearner = open ? roster.find((l) => l.id === open.learnerId)! : null;
  const openAnswer = open ? byLearner[open.learnerId] : undefined;
  const openIndex = open ? qs.findIndex((q) => q.id === open.qid) : -1;
  const openResponse = open ? openAnswer?.responses?.[open.qid] : undefined;
  const openText = open ? (qs[openIndex]?.type === 'writing' ? textOf(openResponse) : answerLabel(nodes[open.qid], openResponse)) : '';
  const openScore = open && isAnswered(openResponse) && !ungradedQuestion(open.qid, answerKey, nodes) && answerKey[open.qid] && answerKey[open.qid].kind !== 'writing' ? scoreQuestion(keyForWork(answerKey, openAnswer)[open.qid], openResponse) : null;
  useEffect(() => {
    if (!open) return;
    const view = panel.current?.ownerDocument.defaultView ?? window;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlace({ open: null }); };
    view.addEventListener('keydown', key);
    return () => view.removeEventListener('keydown', key);
  }, [open?.learnerId, open?.qid]); // eslint-disable-line react-hooks/exhaustive-deps

  const phone = usePhone();
  usePullDown(panel, () => pane?.onClose?.(), !!pane?.onClose);

  return (
    <aside ref={panel} className="task-side live-panel" aria-label="Live answers" data-tab={tabs ? pane?.tab : undefined} onScroll={(e) => { const element = e.currentTarget, top = element.scrollTop, saved = PLACES.get(placeKey) ?? place; if (restoredPlace.current !== placeKey || element.ownerDocument.visibilityState === 'hidden' || closing.current) return; const available = Math.max(0, element.scrollHeight - element.clientHeight); if (saved.scroll > available && Math.abs(top - available) < 2) return; PLACES.set(placeKey, { ...saved, scroll: top }); }}>
      {pane?.onClose && !tabs && <div className="lp-over">{phone && <span className="pho-grab" aria-hidden="true" />}<b>Your class</b><button type="button" className="pop" aria-label="Back to the task" data-tip="Back to the task" onClick={pane.onClose}><WinCloseIcon /></button></div>}
      <ActivitySideSlot />

      {pane && tabs && <PaneTabs tabs={tabs} tab={pane.tab} onTab={pane.onTab} names={pane.task ? { task: pane.task } : undefined} hand={pane.hand} count={pane.chat?.count} note={pane.note} onClose={pane.onClose} onPopOut={pane.onClose ? undefined : onPopOut} popLabel="Open in a separate window" />}
      {pane && top && pane.video && <div className="lp-video">{pane.video}</div>}
      {tabs && pane?.tab === 'chat' && pane.chat?.node}
      {top}
      {onPopOut && (!pane || popoutBlocked) && <div className="lp-popout-control"><button type="button" className="btn small-btn lp-popout-btn" onClick={onPopOut}><WinPopOutIcon />Open in a separate window</button>{popoutBlocked && <span className="hint" role="alert">Your browser blocked the separate window. Allow pop-ups for ELT Suite, then try again. Your controls are still here.</span>}</div>}
      {detail && <AnswerWindow classId={classId} taskId={taskId} learner={detail} answer={byLearner[detail.id]} content={content} answerKey={answerKey} onClose={() => setDetail(null)} onSpotlight={onSpotlight} codes={codes} annotations={annotations}
        about={taskName || 'This task'} task={writingOnly(content) ? asks : undefined} actions={(send) => <>
          {copies?.copies?.list.some((x) => x.id === `l-${detail.authUid}`) && <button type="button" className="btn" onClick={() => { setDetail(null); copies.open(`l-${detail.authUid}`); }}>Open {shortName(detail.displayName, everyone)}’s copy</button>}
          {exam?.reopen && exam.handedIn.includes(detail.id) && detail.authUid && <ReopenExam classId={classId} {...exam.reopen} uid={detail.authUid} name={shortName(detail.displayName, everyone)} onOpened={() => setDetail(null)} />}
          <button type="button" className="btn primary" onClick={() => { send(); setDetail(null); }}>Done</button>
        </>}
        note={() => (qs.some(isMarkedByHand) || forms.length > 0) && byLearner[detail.id] ? `${shortName(detail.displayName, everyone)} sees ${seesWhat(qs.some(isMarkedByHand), forms.length > 0)} when you ${exam && !exam.released ? 'release the results' : 'press Done'}.` : undefined} />}
      {people}
      {instead ?? <>
      {tools}
      {notesEditor !== undefined && (
        <div className="seg lp-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'answers'} className={tab === 'answers' ? 'on' : ''} onClick={() => onTab?.('answers')}>
            Live answers
          </button>
          <button type="button" role="tab" aria-selected={tab === 'notes'} className={tab === 'notes' ? 'on' : ''} onClick={() => onTab?.('notes')} title="Shortcut: N">
            Teacher’s notes{notes.trim() ? ' •' : ''}
          </button>
        </div>
      )}
      {tab === 'notes' && notesEditor !== undefined ? (
        notesEditor
      ) : (
      <>
      {rooms && rooms.length > 0 && way !== 'groups' && way !== 'class' && (
        <div className="lp-rooms" role="tablist" aria-label="Rooms">
          <button type="button" role="tab" aria-selected={room === 'all'} className={room === 'all' ? 'on' : ''} onClick={() => setRoom('all')}>
            All
          </button>
          {rooms.map((r) => (
            <button key={r.id} type="button" role="tab" aria-selected={room === r.id} className={room === r.id ? 'on' : ''} onClick={() => setRoom(r.id)}>
              {r.name}
            </button>
          ))}
        </div>
      )}
      {missed}
      {!exam && <ReplayedMost classId={classId} taskId={taskId} content={saved} />}
      {/* A task with nothing to answer (a timer, a text) has no one to count. */}
      {qs.length > 0 && way !== 'class' && <>
      <div className="lp-status" role="group" aria-label={way === 'groups' ? 'Show groups' : 'Show learners'}>
        {([['answered', onlyGames ? 'Finished' : 'Handed in'], ['working', onlyGames ? 'Playing' : 'Working'], ['waiting', 'Not started']] as const).map(([k, l]) => (
          <button key={k} type="button" className={'lp-stat s-' + k + (place.status === k ? ' on' : '')} aria-pressed={place.status === k} onClick={() => setPlace({ status: place.status === k ? 'all' : k })}>
            <b>{counts[k]}</b><span><i aria-hidden="true" />{l}</span>
          </button>
        ))}
      </div>
      {(only || place.status !== 'all') && <span className="hint lp-status-note">
        {only ? 'Learners with this version' : ''}{only && place.status !== 'all' ? ' · ' : ''}{place.status !== 'all' && <button type="button" className="btn link small" onClick={() => setPlace({ status: 'all' })}>Show everyone</button>}
      </span>}
      </>}

      {qs.length === 0 && roster.some(wrote) ? (
        <div className="lp-wrote">
          <span className="hint">Learners who wrote an answer at a pause point</span>
          {roster.filter(wrote).map((l) => <button key={l.id} type="button" className="btn small-btn" onClick={() => setDetail(l)}>{l.displayName}</button>)}
        </div>
      ) : qs.length === 0 ? (
        <p className="hint" style={{ margin: 0 }}>
          This task has no questions.
        </p>
      ) : way === 'class' ? (
        <>
          <span className="hint">The whole class shares one copy.</span>
          <ul className="lp-class">
            {qs.map((q) => {
              const saved = copies?.data.class?.r?.[taskId]?.[answerKeyOf(q.id)];
              const r = readAnswers(saved ? { [answerKeyOf(q.id)]: saved } : null)[q.id], k = answerKey[q.id];
              const s = !ungradedQuestion(q.id, answerKey, nodes) && isAnswered(r) && k && k.kind !== 'writing' ? scoreQuestion(k, r) : null;
              const by = saved && isAnswered(r) ? allRoster.find((l) => l.authUid === saved.b) : undefined;
              return (
                <li key={q.id}>
                  <span className="n">{names[q.id].short}</span>
                  <span className={'v' + (!isAnswered(r) ? ' is-empty' : s ? (s.got === s.max ? ' right' : ' wrong') : '')}>{!isAnswered(r) ? 'No answer yet' : q.type === 'miniGame' ? <MiniDots game={miniOf(nodes[q.id].attrs)} play={playFrom(r)} /> : q.type === 'writing' ? textOf(r) : answerLabel(nodes[q.id], r) || 'Answered'}</span>
                  {saved && isAnswered(r) && <Faces size={20} label="Written by" people={[by ? { id: by.id, name: by.displayName, avatar: avatars.byLearner[by.id] } : { id: 'teacher', name: Object.values(copies?.data.class?.p ?? {}).find((x) => x.teacher)?.n ?? 'Teacher', avatar: avatars.teacher, you: true }]} />}
                  {nodes[q.id]?.type === 'miniGame' && isAnswered(r) && <MiniAnswers game={miniOf(nodes[q.id].attrs)} play={playFrom(r)} who={nameOf} space={classId} />}
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <div className={'lgrid' + (way ? ' has-counts' : '')} style={{ ['--cols' as string]: qs.length }}>
          <span className="lg-name lg-head" />
          {qs.map((q) => {
            const p = pct(q.id);
            return (
              <button key={q.id} type="button" className={'lg-head lg-q' + (focus === q.id ? ' on' : '')} onClick={() => setFocus(focus === q.id ? null : q.id)} title={nodes[q.id]?.attrs?.getsBack ? 'You read this' : ungradedQuestion(q.id, answerKey, nodes) ? 'No correct answer' : p === null ? 'No answers yet' : `${p}% correct`}>
                <span className="lg-n">{names[q.id].short}</span>
                {p !== null && <span className="lg-bar" aria-hidden="true"><i style={{ width: `${p}%` }} /></span>}
              </button>
            );
          })}
          {shown.map((l) => {
            const a = byLearner[l.id], g = groupOf(l.id);
            const visited = !!copies?.visited && copies.visited.id === (g ? g.id : `l-${l.authUid}`);
            const openAll = () => (g ? copies?.open(g.id) : setDetail(l));
            return (
              <div key={l.id} className={'lg-row st-' + statusOf(l.id) + (visited ? ' is-visited' : '')} {...(phone ? { role: 'button', tabIndex: 0, onClick: openAll, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAll(); } }, 'aria-label': `${l.displayName}: ${qs.filter((q) => isAnswered(a?.responses?.[q.id])).length} of ${qs.length} answered${statusOf(l.id) === 'answered' ? ', handed in' : ''}. Open all their answers` } : { role: 'group', 'aria-label': l.displayName })}>
                <span {...(phone ? {} : { role: 'button', tabIndex: 0, onClick: openAll, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') openAll(); } })} className={'lg-name clickable' + (g || onlineIds.has(l.id) ? ' online' : '')} title={g ? `${g.people.map((p) => p.name).join(', ')} · open their copy` : (onlineIds.has(l.id) ? (here.has(l.id) ? 'On this task' : 'Online') : 'Offline') + ' · see all their answers'}>
                  {g ? <Faces size={20} max={3} people={g.people.map((p) => ({ id: p.id, name: p.name, avatar: avatars.byLearner[p.id] }))} /> : <><span className="lg-dot" aria-hidden="true" /><Avatar k={avatars.byLearner[l.id]} name={l.displayName} size={20} /></>}
                  <span className="lg-first">{g ? l.displayName : shortName(l.displayName, everyone)}</span>
                  {!g && tagOf?.(l.id) && <span className="lg-tag">{tagOf(l.id)}</span>}
                  {signals[l.authUid]?.hand && <span className="lg-sig" title="Hand up"><Icon name="wave" size="13" /></span>}
                  {signals[l.authUid]?.stuck && <span className="lg-sig stuck" title="Stuck"><UiIcon name="stuck" size={13} /></span>}
                  {!g && (qs.some((q) => isMarkedByHand(q) && (nodes[q.id]?.attrs?.getsBack || !ungradedQuestion(q.id, answerKey, nodes)) && isAnswered(a?.responses?.[q.id]) && !isMarked(a?.marks?.[q.id])) || (a?.checked && forms.some((id) => !isMarked(a.marks?.[id])))) && <span className="lg-tomark">{a?.checked || a?.handedIn || exam?.handedIn.includes(l.id) ? 'To mark' : 'Writing'}</span>}
                  {(a?.checked || exam?.handedIn.includes(l.id)) && <span className="lg-done" title="Handed in"><Tick /></span>}
                </span>
                {qs.map((q) => {
                  const r = a?.responses?.[q.id];
                  const text = answerLabel(nodes[q.id], r);
                  const k = keyForWork(answerKey, a)[q.id];
                  const s = !ungradedQuestion(q.id, answerKey, nodes) && isAnswered(r) && k && k.kind !== 'writing' ? scoreQuestion(k, r) : null;
                  const state = !isAnswered(r) ? 'empty' : !s ? 'neutral' : s.got === s.max ? 'right' : 'wrong';
                  const cell = 'lg-cell ' + state + (q.type === 'miniGame' && isAnswered(r) ? ' is-mini' : '') + (focus === q.id ? ' focus' : '') + (open?.learnerId === l.id && open?.qid === q.id ? ' open' : ''), inside = q.type === 'miniGame' && isAnswered(r) ? <><MiniDots game={miniOf(nodes[q.id].attrs)} play={playFrom(r)} /><small>{text}</small></> : <><i className="lg-m" aria-hidden="true">{state === 'right' ? <Tick /> : state === 'wrong' ? <Cross /> : q.type === 'writing' && isAnswered(r) ? <UiIcon name="edit" size={13} /> : null}</i><span className="lg-t">{text || (isAnswered(r) ? 'Answered' : '')}</span></>;
                  // On a phone the whole row is one button: its boxes only show how it goes.
                  return phone ? <span key={q.id} className={cell} aria-hidden="true">{inside}</span> : (
                    <button key={q.id} type="button" className={cell} title={text || (isAnswered(r) ? 'Answered' : 'No answer yet')} aria-label={`${l.displayName}, ${names[q.id].long.toLowerCase()}: ${text || (isAnswered(r) ? 'answered' : 'no answer yet')}${state === 'right' ? ', correct' : state === 'wrong' ? ', not correct yet' : ''}. ${byTouch() ? 'Open all their answers' : 'Open the response'}`} onClick={() => byTouch() ? openAll() : setPlace({ open: open?.learnerId === l.id && open?.qid === q.id ? null : { learnerId: l.id, qid: q.id } })}>
                      {inside}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {qs.length > 0 && way !== 'class' && shown.length === 0 && <p className="hint lp-none">No learners here yet. {place.status === 'answered' ? onlyGames ? 'Learners appear when they finish the game.' : 'Answers appear when learners hand in.' : place.status === 'working' ? 'Learners appear when they start.' : 'Everyone has started.'}</p>}
      {way !== 'class' && open && openLearner && (
        <section className="lp-response" aria-label={`${openLearner.displayName}, ${names[open.qid].long.toLowerCase()}`}>
          <header>
            {groupOf(openLearner.id) ? <Faces size={28} max={3} people={groupOf(openLearner.id)!.people.map((p) => ({ id: p.id, name: p.name, avatar: avatars.byLearner[p.id] }))} /> : <Avatar k={avatars.byLearner[openLearner.id]} name={openLearner.displayName} size={28} />}
            <span><b>{openLearner.displayName}</b><small>{names[open.qid].long}</small></span>
            <button type="button" className="win-x lp-response-x" aria-label="Close the response" onClick={() => setPlace({ open: null })}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </header>
          {isAnswered(openResponse) && qs[openIndex]?.type === 'miniGame' ? <MiniAnswers game={miniOf(nodes[open.qid].attrs)} play={playFrom(openResponse)} who={groupOf(openLearner.id) ? nameOf : undefined} space={classId} /> : isAnswered(openResponse) ? <p className={'lp-response-text' + (openScore ? (openScore.got === openScore.max ? ' right' : ' wrong') : '')}>{openText || 'Answered'}</p> : <p className="hint">No answer yet. It will appear here as they write.</p>}
          {openScore && <span className={'lp-response-mark ' + (openScore.got === openScore.max ? 'right' : 'wrong')}>{openScore.got === openScore.max ? 'Correct' : openScore.max > 1 ? `${openScore.got} of ${openScore.max} correct` : 'Not correct yet'}</span>}
          <div className="lp-response-acts">
            {onSpotlight && isAnswered(openResponse) && !ungradedQuestion(open.qid, answerKey, nodes) && openText && <button type="button" className="btn small-btn" onClick={() => onSpotlight(open.qid, `${names[open.qid].short}. ${openText}`)}>Show to the class (name hidden)</button>}
            <button type="button" className="btn small-btn" onClick={() => (groupOf(openLearner.id) ? copies?.open(openLearner.id) : setDetail(openLearner))}>{groupOf(openLearner.id) ? 'Open their copy' : 'All their answers'}</button>
            <span className="lp-response-nav">
              <button type="button" className="btn small-btn" disabled={openIndex <= 0} aria-label="Previous question" onClick={() => setPlace({ open: { learnerId: openLearner.id, qid: qs[openIndex - 1].id } })}><UiIcon name="prev" size={14} /></button>
              <button type="button" className="btn small-btn" disabled={openIndex >= qs.length - 1} aria-label="Next question" onClick={() => setPlace({ open: { learnerId: openLearner.id, qid: qs[openIndex + 1].id } })}><UiIcon name="next" size={14} /></button>
            </span>
          </div>
        </section>
      )}
      {focus && ungradedQuestion(focus, answerKey, nodes) && <div className="lg-open"><span className="eyebrow">{names[focus]?.long}{!nodes[focus]?.attrs?.getsBack && ' · No correct answer'}</span><p className="hint">{nodes[focus]?.attrs?.getsBack ? 'You read these, and learners get your feedback.' : 'These answers aren’t marked.'}</p></div>}
      {focus && !ungradedQuestion(focus, answerKey, nodes) && (
        <div className="lg-wrongs">
          <span className="lg-focus"><b>{names[focus]?.long}</b>{pct(focus) !== null && <span className="hint">{pct(focus)}% right</span>}</span>
          {wrongs.length === 0 ? (
            <span className="hint">{pct(focus) === null ? 'No answers yet.' : 'No wrong answers so far.'}</span>
          ) : (<>
            <span className="hint">{nodes[focus]?.type === 'miniGame' ? 'Words they didn’t get right the first time' : 'Not right yet'}</span>
            {wrongs.map(([w, n]) => (
              <span key={w} className="lg-wrong">
                <span>{w}</span>
                <span className="hint">{n} {n === 1 ? 'learner' : 'learners'}</span>
              </span>
            ))}
          </>)}
          {onRevealQuestion && answerKey[focus] && answerKey[focus].kind !== 'writing' && (
            <button type="button" className="btn small-btn" style={{ alignSelf: 'flex-start' }} onClick={() => onRevealQuestion(focus)}>
              {revealedIds.includes(focus) ? 'Hide this answer from the class' : 'Show this answer to the class'}
            </button>
          )}
        </div>
      )}

      </>
      )}
      </>}
    </aside>
  );
}

const Tick = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.4 6.4 5 9l4.6-5.6" /></svg>;
const Cross = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m3 3 6 6M9 3 3 9" /></svg>;
const isTimer = (n: JSONContent) => n.type === 'communicativeActivity' && n.attrs?.kind === 'speaking';
/** Nothing in the task but writing or files to mark (a timer beside them has nothing to show), so its page would only show them a second time. */
const writingOnly = (content: JSONContent | null) => !!content?.content?.every((n) => isMarkedByHand({ type: n.type ?? '' }) || (n.type === 'paragraph' && !n.content?.length) || isTimer(n));

/** The window opens with the piece to mark at its top. Pictures and forms above it may still be loading, so it is held
 * there until the teacher does anything: from then on the page is theirs and nothing moves it. */
function useOpensAt(find: () => HTMLElement | null | undefined, on: boolean) {
  useLayoutEffect(() => {
    const first = on ? find() : null, body = first?.closest<HTMLElement>('.wn-body');
    if (!first || !body) return;
    const put = () => { const by = Math.round(first.getBoundingClientRect().top - body.getBoundingClientRect().top - 16); if (Math.abs(by) > 1) body.scrollTop += by; };
    put();
    const size = new ResizeObserver(put), theirs = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const, doc = body.ownerDocument;
    for (const el of body.children) size.observe(el);
    const stop = () => { size.disconnect(); window.clearTimeout(later); for (const what of theirs) doc.removeEventListener(what, stop, true); };
    const later = window.setTimeout(stop, 5000);
    for (const what of theirs) doc.addEventListener(what, stop, { capture: true, passive: true });
    return stop;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

// The mark keeps the words being typed, so “3.” can become 3.5.
function MarkInput({ out, score, readOnly, onChange }: { out: number; score: number | null; readOnly: boolean; onChange: (score: number | null) => void }) {
  const [typed, setTyped] = useState('');
  return <input inputMode="decimal" aria-label={`Mark, out of ${out}`} value={markShown(typed, score, out)} placeholder="–" readOnly={readOnly} onBlur={() => setTyped('')} onChange={(e) => { const v = e.target.value.replace(/[^0-9.,]/g, ''); setTyped(v); onChange(markFrom(v, out)); }} />;
}

const Copied = ({ c, m, children }: { c: PdfCopy | null; m: ReturnType<typeof useMarking>; children: React.ReactNode }) => (c ? <CopyPages c={c} m={m} drawing={m.on && m.out}>{children}</CopyPages> : <>{children}</>);

// One learner's answers for the task, with marking for long answers: while teaching, and from what waits to be marked (MarkWork.tsx).
export function AnswerWindow({ classId, taskId, learner, group, answer: savedAnswer, content: saved, answerKey: savedKey, onClose, onSpotlight, codes, annotations, about, task, note, actions, pages, pdf }: { /** A PDF given to the class: what is drawn on it shows, and the red pen is here. */ pdf?: boolean; /** Work before and after this one, a swipe away. */ pages?: { can: (to: 1 | -1) => boolean; go: (to: 1 | -1) => void }; about?: string; task?: string; /** `unmarked`: there is work to mark here, and nothing has been written about it yet. */ note?: (unmarked: boolean, /** Some of it has no mark yet, with a comment or not. */ open: boolean) => React.ReactNode; /** `send` gives the learner the marks written here: for Done and Next. */ actions?: (send: () => void, unmarked: boolean) => React.ReactNode; classId: string; taskId: string; learner: Learner; /** The work of a whole group: marks, comments and codes go to each of them. */ group?: Group; answer?: AnswerDoc; content: JSONContent | null; answerKey: AnswerKey; onClose: () => void; onSpotlight?: (qid: string, text: string) => void; codes: Code[]; annotations: Annotation[] }) {
  // Answers accepted from this window: right at once, before the key is read again.
  const [accepted, setAccepted] = useState<Record<string, string>>({});
  const keyNow = useMemo(() => Object.fromEntries(Object.entries(savedKey).map(([id, e]) => [id, e?.kind === 'gap' && accepted[id] ? { ...e, answers: [...e.answers, accepted[id]] } : e])) as AnswerKey, [savedKey, accepted]);
  const content = useMemo(() => shownContent(saved, { surveys: false }), [saved]), answerKey = useMemo(() => shownKey(keyForWork(keyWithSame(saved, keyNow), savedAnswer)), [saved, keyNow, savedAnswer?.checked, savedAnswer?.bothForms]);
  const answer = useMemo(() => savedAnswer && { ...savedAnswer, responses: shownAnswers(saved, savedAnswer.responses ?? {}) }, [savedAnswer, saved]);
  // While a learner changes writing or files, what they handed in is the version to mark.
  const changing = !!answer && !answer.checked && !!answer.handedIn && !answer.takenIn, handedIn = (qid: string) => (changing ? answer.handedIn!.responses : answer?.responses)?.[qid];
  const questions = questionIds(content);
  const writing = questions.filter(isMarkedByHand);
  // Training forms this teacher fills in too. What they write is kept, sent and changed as a mark is.
  const training = useTrainingClass(classId), forms = useMemo(() => (training ? trainerForms(content) : []), [training, content]);
  const uids = group ? group.people.map((l) => l.authUid!) : answer ? [answer.learnerUid] : [], who = group ? namesOf(group) : learner.displayName.split(' ')[0];
  const nodes = nodesById(content), names = questionNames(content), phone = usePhone();
  // Only what this teacher is changing, or gave without a connection. The rest is what is saved, so a colleague's marks show as they come.
  const [draft, setDraft] = useState<Record<string, Mark>>(() => Object.fromEntries(marksKept(localStorage, auth.currentUser?.uid ?? '').filter((g) => g.classId === classId && g.taskId === taskId && g.learnerUid === uids[0]).map((g) => [g.qid, g.mark])));
  const was = useRef<Record<string, Mark | null>>({}), read = useRef<Record<string, number>>({});
  const allOpen = questions.length > 0 && questions.every(q => ungradedQuestion(q.id, answerKey, nodes));
  const result = answer ? questions.reduce((acc, q) => {
    if (ungradedQuestion(q.id, answerKey, nodes)) return acc;
    const s = scoreQuestion(answerKey[q.id], answer.responses?.[q.id]);
    return { got: acc.got + s.got, max: acc.max + s.max };
  }, { got: 0, max: 0 }) : { got: 0, max: 0 };
  const wrongGaps = questions.filter((q) => { const e = answerKey[q.id], r = answer?.responses?.[q.id]; return e?.kind === 'gap' && !ungradedQuestion(q.id, answerKey, nodes) && isAnswered(r) && !scoreQuestion(e, r).got; });
  // What is still being written is this teacher's alone (markDrafts.ts) until they press Done: it stays when they close the window.
  const unsaved = useRef(new Set<string>()), lead = [...uids].sort()[0] ?? '', timer = useRef(0), kept = useRef(false);
  const keepNow = useRef(() => {});
  // Notes, codes and requests to correct wait for Done in the same way (noteKeeping.ts).
  const me = auth.currentUser?.uid ?? '', notes = useRef<NotesDraft>(NO_NOTES), [, drawn] = useState(0);
  const readNow = (qid: string) => ({ text: answer?.corrections?.[qid]?.before ?? textOf(handedIn(qid)), version: versionOf(answer, qid) });
  const putNotes = (next: NotesDraft) => { notes.current = next; drawn((n) => n + 1); };
  const changeNotes = (next: (d: NotesDraft) => NotesDraft) => { putNotes(next(notes.current)); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => keepNow.current(), 50); };
  keepNow.current = () => {
    window.clearTimeout(timer.current); timer.current = 0;
    if (!answer || !lead) return;
    const now = Object.fromEntries([...unsaved.current].map((qid) => [qid, { mark: draft[qid], was: was.current[qid] ?? null, version: read.current[qid] ?? 0 }]));
    const any = Object.keys(now).length > 0 || hasNotes(notes.current);
    if (!kept.current && !any) return;
    kept.current = any;
    void keepDrafts({ classId, taskId, learnerUid: lead, learnerId: answer.learnerId, itemId: answer.itemId }, now, notes.current).catch((e) => { console.error(e); void tell('We couldn’t save what you were writing on this work. Check your connection, then open the work and write it again.'); });
  };
  useEffect(() => () => { if (timer.current) keepNow.current(); }, []);
  // What the task asked can fill the screen, so marking starts at the first piece to mark. The task is above it.
  const markBox = useRef<HTMLDivElement>(null), formBox = useRef<HTMLDivElement>(null);
  const [startAt] = useState(() => (writing.find((q) => !isMarked(answer?.marks?.[q.id])) ?? writing[0])?.id);
  useOpensAt(() => markBox.current?.querySelector('[data-mark-first]') ?? formBox.current?.querySelector(`[data-form="${forms[0]}"]`), !!about);
  useEffect(() => {
    if (!lead) return;
    let on = true;
    void readDrafts({ classId, taskId, learnerUid: lead }).then(({ marks: found, notes: had }) => {
      if (!on) return;
      const waiting = notesKept(localStorage, me).filter((g) => g.classId === classId && g.taskId === taskId && g.seen === answer?.learnerUid);
      const all = settled([had, ...waiting].reduce(joinNotes, notes.current), readNow);
      if (hasNotes(all)) { kept.current = true; putNotes({ ...all, notes: notIn(all.notes, annotations) }); }
      const mine = Object.entries(found).filter(([qid]) => !unsaved.current.has(qid));
      kept.current ||= mine.length > 0;
      // A newer version was handed in since: the words stay for the teacher to look at, and the points don't.
      const next = Object.fromEntries(mine.map(([qid, d]) => [qid, d.version === versionOf(answer, qid) ? d.mark : { score: null, comment: d.mark.comment, ...(d.mark.fields ? { fields: d.mark.fields, given: d.mark.given } : {}) }]));
      for (const [qid, d] of mine) { unsaved.current.add(qid); read.current[qid] = versionOf(answer, qid); was.current[qid] = d.version === read.current[qid] ? d.was : answer?.marks?.[qid] ?? null; }
      if (mine.length) setDraft((d) => ({ ...d, ...next }));
    }, (e) => console.error(e));
    return () => { on = false; };
  }, [classId, taskId, lead]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (next: (d: Record<string, Mark>) => Record<string, Mark>, qid: string) => {
    if (!unsaved.current.has(qid)) { was.current[qid] = answer?.marks?.[qid] ?? null; read.current[qid] = versionOf(answer, qid); }
    unsaved.current.add(qid); setDraft(next);
    window.clearTimeout(timer.current); timer.current = window.setTimeout(() => keepNow.current(), 600);
  };
  // A newer version came in, or a note is in already: the drafts follow.
  const versionsNow = writing.map((q) => readNow(q.id).version).join();
  useEffect(() => {
    const next = settled(notes.current, readNow), left = notIn(next.notes, annotations);
    if (left.length !== next.notes.length || next.notes.some((n, i) => n !== notes.current.notes[i])) changeNotes(() => ({ ...next, notes: left }));
  }, [versionsNow, annotations]); // eslint-disable-line react-hooks/exhaustive-deps
  // A learner's copy of a PDF: the same pages and the same pen as in the PDF's own Learners tab.
  const copy = useMemo<PdfCopy | null>(() => (pdf && !group && savedAnswer ? { id: learner.id, name: learner.displayName, uid: savedAnswer.learnerUid, answer: savedAnswer } : null), [pdf, group, learner.id, learner.displayName, savedAnswer]);
  const pen = useMarking({ open: copy, given: copy ? { id: taskId, classId, itemId: copy.answer!.itemId, taskId } : null }, me), drawn2 = pen.on && pen.ready && !pen.same && (pen.lines.length > 0 || pen.given);
  // Done, or Next: now the learner gets it. The draft goes once the mark is in, or is kept on this device to be sent.
  const send = () => {
    window.clearTimeout(timer.current); timer.current = 0;
    // A form handed in again keeps the trainer's answers: Done says they still stand.
    const again = forms.filter((id) => !unsaved.current.has(id) && answer?.marks?.[id]?.fields && !isMarked(answer.marks[id]));
    for (const id of again) was.current[id] = answer!.marks![id];
    const given = [...[...unsaved.current, ...again].map(save), ...sendNotes()];
    // A copy goes back whole: the marks and comments first, then what is drawn on the pages.
    if (pen.on && (given.length || drawn2)) void Promise.all(given).then(() => pen.give(true), () => {});
    if (given.length) void Promise.all(given).then(() => keepNow.current(), (e) => { console.error(e); void tell('We couldn’t save that mark. Check your connection, then open the work and mark it again.'); });
  };
  // Notes on words that have gone stay with the teacher. The rest go together.
  function sendNotes(): Promise<void>[] {
    const all = notes.current, going = all.notes.filter((n) => n.version === readNow(n.qid).version), mine = { notes: going, asks: Object.fromEntries(Object.entries(all.asks).map(([qid, c]) => [qid, { ...c, before: textOf(handedIn(qid)) }])) };
    if (!answer || !hasNotes(mine)) return [];
    notes.current = { notes: all.notes.filter((n) => !going.includes(n)), asks: {} };
    return [giveNotes({ ...mine, classId, itemId: answer.itemId, taskId, uids, seen: answer.learnerUid, learnerId: answer.learnerId, about: who }).then((back) => { if (hasNotes(back)) putNotes(joinNotes(notes.current, back)); })];
  }
  const noted = {
    add: (n: NoteDraft) => changeNotes((d) => ({ ...d, notes: [...d.notes, n] })),
    change: (n: NoteDraft) => changeNotes((d) => ({ ...d, notes: d.notes.map((x) => (x.id === n.id ? n : x)) })),
    remove: (id: string) => { if (answer) forgetNotes(localStorage, me, { classId, taskId, seen: answer.learnerUid }, { notes: [id], asks: [] }); changeNotes((d) => ({ ...d, notes: d.notes.filter((x) => x.id !== id) })); },
    ask: (qid: string, c: Correction | null) => { if (answer && !c) forgetNotes(localStorage, me, { classId, taskId, seen: answer.learnerUid }, { notes: [], asks: [qid] }); changeNotes((d) => { const { [qid]: _, ...rest } = d.asks; return { ...d, asks: c ? { ...rest, [qid]: c } : rest }; }); },
  };
  async function save(qid: string) {
    if (!answer) return;
    unsaved.current.delete(qid);
    const node = nodes[qid], fields = forms.includes(qid) ? (draft[qid] ?? answer.marks?.[qid])?.fields ?? {} : null;
    const max = criteriaOf(node?.attrs)?.reduce((sum, criterion) => sum + criterion.max, 0) ?? (Number(node?.attrs?.points) || 5);
    const mark: Mark = fields ? { score: null, comment: '', ...(isMarkedForm(fields) ? { given: true as const } : {}), fields } : ungradedQuestion(qid, answerKey, nodes) ? { score: null, comment: draft[qid]?.comment ?? '' } : { ...(draft[qid] ?? { score: null, comment: '' }), max };
    await giveMark(uids.map((learnerUid) => ({ classId, itemId: answer.itemId, taskId, learnerUid, qid, mark, was: was.current[qid] ?? null, about: who, version: read.current[qid] ?? versionOf(answer, qid) })));
  }
  const toMark = [...writing.map((q) => q.id), ...forms];
  const unmarked = !!answer && toMark.length > 0 && !drawn2 && !hasNotes(notes.current) && !toMark.some((id) => { const m = draft[id] ?? answer.marks?.[id]; return isMarked(m) || !!m?.comment.trim(); }) && !annotations.some((n) => n.target === 'answer' && uids.includes(n.learnerUid ?? '') && toMark.includes(n.qid ?? ''));
  return (
    <Window steady title={group?.name ?? learner.displayName} label={group?.name ?? learner.displayName} size="lg" className="detail-dialog" initial={startAt && answer ? '[data-mark-first]' : byTouch() ? 'window' : undefined} onClose={onClose} contained note={note?.(unmarked, !!answer && !drawn2 && toMark.some((id) => !isMarked(draft[id] ?? answer.marks?.[id])))} actions={actions?.(send, unmarked)}
      sub={about && !result.max ? (group ? `${who} · ${about}` : about) : <>{group && `${who} · `}{about && `${about} · `}{!answer ? 'No answers yet' : allOpen ? `No correct answer · ${answer.checked ? 'submitted' : 'in progress'}` : `${result.max ? `${result.got} of ${result.max} right` : 'No automatic score'}${answer.checked ? answer.takenIn ? ' · sent when the lesson ended' : '' : ' · not checked yet'}`}</>}>
      {/* Away from a live lesson the writing shows once, in the box to mark, under what the task asked for. */}
      {pages && <PageSwipe within=".wn-body" id="" {...pages} />}
      {!group && <PlaysGiven classId={classId} taskId={taskId} uid={learner.authUid ?? answer?.learnerUid ?? ''} content={saved} />}
      {!group && <MarkedBy classId={classId} taskId={taskId} uid={learner.authUid ?? answer?.learnerUid ?? ''} content={saved} />}
      {task && <p className="mark-task">{task}</p>}
      {!(about && writingOnly(content)) && <div ref={formBox} className={'detail-body' + (about ? ' is-marking' : '')}>
          {copy && pen.on && <div className={'gv-markbar' + (pen.out ? ' on' : '')} role="toolbar" aria-label="Marks on the page"><button type="button" className={'btn' + (pen.out ? ' gv-stamp on' : '')} aria-pressed={pen.out} onClick={() => pen.take(!pen.out)}><BarIcon icon="draw" size={16} /> Red pen</button>{pen.out ? <MarkTools m={pen} row /> : <span className="hint">Write on {who}’s page, or add ticks and crosses.</span>}</div>}
          <KeepPlays.Provider value={null}><VisitedSpace.Provider value={learner.id}><Copied c={copy} m={pen}><TaskRenderer content={content} responses={answer?.responses ?? {}} results={answerKey} disabled work teacherMarks={{ ...answer?.marks, ...Object.fromEntries(forms.filter((id) => draft[id]).map((id) => [id, draft[id]])) }} classId={classId}
            versions={forms.length && answer ? Object.fromEntries(forms.map((id) => [id, versionsOf({ ...answer, handedIn: undefined }, id, [])])) : undefined}
            trainerSet={forms.length && answer ? (id, fields) => change((d) => ({ ...d, [id]: { score: null, comment: '', given: true, fields } }), id) : undefined} /></Copied></VisitedSpace.Provider></KeepPlays.Provider>
        </div>}
        {answer?.checked && wrongGaps.length > 0 && (
          <div className="spot-pick is-accept">
            <span>Is one of these right too? Everyone who wrote it gets the point.</span>
            <ul>{wrongGaps.map((q) => <li key={q.id}><span>{names[q.id].short}. <b>{String(answer.responses?.[q.id])}</b></span><AcceptAnswer classId={classId} itemId={answer.itemId} places={[{ taskId, qid: q.id }]} text={String(answer.responses?.[q.id]).trim()} onDone={(on) => setAccepted(({ [q.id]: _, ...rest }) => (on ? { ...rest, [q.id]: String(answer.responses?.[q.id]).trim() } : rest))} /></li>)}</ul>
          </div>
        )}
        {onSpotlight && answer && questions.some(q => !isMarkedByHand(q) && !ungradedQuestion(q.id, answerKey, nodes) && isAnswered(answer.responses?.[q.id])) && (
          <div className="spot-pick">
            <span>Show an answer to the class, without the name</span>
            <span className="spot-btns">
              {questionIds(content).filter((q) => !isMarkedByHand(q)).map((q) => {
                const full = answerLabel(nodes[q.id], answer.responses?.[q.id]);
                return full && !ungradedQuestion(q.id, answerKey, nodes) ? (
                  <button key={q.id} type="button" className="btn small-btn" onClick={() => (onSpotlight(q.id, `${names[q.id].short}. ${full}`), onClose())}>
                    {names[q.id].long}
                  </button>
                ) : null;
              })}
            </span>
          </div>
        )}
        {writing.length > 0 && answer && (
          <div className="mark-box" ref={markBox}>
            {writing.map((q) => {
              const m = draft[q.id] ?? answer.marks?.[q.id] ?? { score: null, comment: '' };
              const open = ungradedQuestion(q.id, answerKey, nodes);
              const count = countWords(textOf(handedIn(q.id))), min = Number(nodes[q.id]?.attrs?.minWords) || 0, max = Number(nodes[q.id]?.attrs?.maxWords) || 0;
              if (q.type === 'pronunciation') return <div key={q.id} className="mark-block is-say" {...(q.id === startAt ? { 'data-mark-first': '', tabIndex: -1, role: 'group', 'aria-label': `${who}’s recording` } : {})}>{!onSpotlight && answer.checked && !group && <p><Link className="btn small-btn" to={`/language-feedback/recordings/${classId}/${answer.itemId}/${taskId}/${q.id}`}>See everyone’s recordings</Link></p>}<SayReview classId={classId} itemId={answer.itemId} taskId={taskId} nodeId={q.id} attrs={nodes[q.id]?.attrs ?? {}} answer={answer} uids={uids} who={who} /></div>;
              const out = outOf(nodes[q.id]?.attrs), files = q.type === 'upload';
              return (
                <MarkBlock key={q.id} on={!phone} short={!!criteriaOf(nodes[q.id]?.attrs)}>
                <div className="mark-paper" {...(q.id === startAt ? { 'data-mark-first': '', tabIndex: -1, role: 'group', 'aria-label': `${who}’s ${files ? 'files' : 'writing'}` } : {})}>
                  {typeof nodes[q.id]?.attrs?.prompt === 'string' && nodes[q.id].attrs!.prompt !== task && <p className="mk-asks">{writing.length > 1 && <b>{names[q.id].short}</b>}{nodes[q.id].attrs!.prompt as string}</p>}
                  {files ? <UploadBox classId={classId} a={nodes[q.id].attrs as UploadAttrs} value={handedIn(q.id) as unknown as UploadAnswer | undefined} disabled /> : open || nodes[q.id]?.attrs?.getsBack ? <div className="wr-teacher"><div className="am-text">{textOf(handedIn(q.id))}</div></div> : <WritingReview who={who} classId={classId} taskId={taskId} learnerUid={answer.learnerUid} uids={uids} qid={q.id} text={textOf(handedIn(q.id))} corr={answer.corrections?.[q.id]} codes={codes} all={notesNow(annotations, answer, q.id)} drafts={notIn(notes.current.notes, annotations).filter((n) => n.qid === q.id)} asked={notes.current.asks[q.id]} noted={noted} version={versionOf(answer, q.id)} />}
                  {(changing || answer.changing) && <p className="hint">{answer.takenIn ? `${who} has changed this since the lesson. You can see what was there when the lesson ended.` : `${who} is changing their answers. You can see the version they handed in.`}</p>}
                  {!files && <div className="mk-foot">
                    <span className="hint">{count} {count === 1 ? 'word' : 'words'}{min && max ? ` · the task asks for ${min}–${max}` : min ? ` · the task asks for ${min} or more` : max ? ` · the task asks for up to ${max}` : ''}</span>
                    {onSpotlight && isAnswered(handedIn(q.id)) && !open && <button type="button" className="btn small-btn" data-tip="Without the name" onClick={() => (onSpotlight(q.id, `${names[q.id].short}. ${textOf(handedIn(q.id))}`), onClose())}>Show to the class</button>}
                  </div>}
                  <EarlierVersions of={answer.learnerUid + q.id} versions={versionsOf({ ...answer, handedIn: undefined }, q.id, annotations.filter((n) => n.qid === q.id && n.learnerUid === answer.learnerUid))} codes={codes} classId={classId} files={files ? nodes[q.id].attrs as UploadAttrs : undefined} mark={(x) => x.comment.trim() ? <div className="t-mark"><span className="eyebrow">Comment</span><p>{x.comment}</p></div> : null} />
                </div>
                <div className="mk-side">
                {nodes[q.id]?.attrs?.getsBack ? <ReadIt done={isMarked(answer.marks?.[q.id])} to={`/language-feedback/texts/${classId}/${answer.itemId}/${taskId}/${q.id}${answer.checked || changing ? `?of=${answer.learnerUid}` : ''}`} live={!!onSpotlight} handedIn={answer.checked || changing} /> : <>
                {!open && criteriaOf(nodes[q.id]?.attrs) && (
                  <div className="rubric-mark">
                    {criteriaOf(nodes[q.id]?.attrs)!.map((c) => {
                      const v = m.crit?.[c.name] ?? null;
                      return (
                        <span key={c.name} className="rubric-row">
                          <span className="rubric-name">{c.name}</span>
                          <span className="rubric-scale" role="radiogroup" aria-label={c.name}>
                            {Array.from({ length: c.max + 1 }, (_, n) => (
                              <button
                                key={n}
                                type="button"
                                role="radio"
                                aria-checked={v === n}
                                className={v === n ? 'on' : ''}
                                onClick={() =>
                                  change((d) => {
                                    const cr = { ...(m.crit ?? {}), [c.name]: v === n ? null : n };
                                    const all = criteriaOf(nodes[q.id]?.attrs)!;
                                    const filled = all.filter((x) => typeof cr[x.name] === 'number');
                                    return { ...d, [q.id]: { ...m, crit: cr, score: filled.length ? filled.reduce((sum, x) => sum + (cr[x.name] as number), 0) : null } };
                                  }, q.id)
                                }
                              >
                                {n}
                              </button>
                            ))}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}
                  {!open && <span className="mk-label"><b>Mark</b><span className="mark-score">
                    <MarkInput out={out} score={m.score} readOnly={!!criteriaOf(nodes[q.id]?.attrs)} onChange={(score) => change((d) => ({ ...d, [q.id]: { ...m, score } }), q.id)} />
                    <span className="hint">out of {out}</span>
                  </span></span>}
                  <label className="mk-label"><b>Comment</b>
                    <textarea aria-label="A comment for the learner" value={m.comment} placeholder="What went well, and what to try next" onChange={(e) => change((d) => ({ ...d, [q.id]: { ...m, comment: e.target.value } }), q.id)} />
                  </label>
                </>}
                <CodesHere />
                </div>
                </MarkBlock>
              );
            })}
          </div>
        )}
    </Window>
  );
}

// Writing whose learners get feedback is read on a page of its own, with the marks and the words together. While teaching it
// opens beside the lesson.
const ReadIt = ({ to, live, handedIn, done }: { to: string; live: boolean; handedIn: boolean; done: boolean }) => <div className="mk-label"><p className="hint">{!handedIn ? 'You can read the work after it’s handed in.' : done ? 'You have sent your feedback.' : 'Learners see your feedback when you send it.'}</p>{handedIn && (live ? <a className="btn" href={to} target="_blank" rel="noreferrer">Read this text</a> : <Link className={'btn' + (done ? '' : ' primary')} to={to}>Read this text</Link>)}</div>;

// Teacher: codes and comments on a long answer, asking for corrections and approving them.
type Noted = { add: (n: NoteDraft) => void; change: (n: NoteDraft) => void; remove: (id: string) => void; ask: (qid: string, c: Correction | null) => void };
function WritingReview({ drafts, asked, noted, version, who, classId, taskId, learnerUid, uids, qid, text, corr, codes, all }: { who: string; classId: string; taskId: string; learnerUid: string; /** Everyone whose work this is. */ uids: string[]; qid: string; text: string; corr?: Correction; codes: Code[]; all: Annotation[]; /** This teacher's own, until Done. */ drafts: NoteDraft[]; asked?: Correction; noted: Noted; version: number }) {
  const { user } = useAuth();
  const mine = all.filter((a) => a.target === 'answer' && a.qid === qid), anns = [...mine.filter((a) => a.learnerUid === learnerUid), ...drafts.map((n) => asNote(n, taskId, learnerUid))];
  const draftOf = (id: string) => drafts.find((n) => n.id === id);
  // A group has one set of codes, kept for each learner.
  const twins = (id: string) => { const one = anns.find((a) => a.id === id); return one ? mine.filter((a) => uids.includes(a.learnerUid ?? '') && a.start === one.start && a.end === one.end && a.kind === one.kind && a.code === one.code && a.replies[0]?.text === one.replies[0]?.text) : []; };
  const correct = (c: Correction) => void Promise.all(uids.map((uid) => setCorrection(classId, taskId, uid, qid, c)));
  // The offer to undo goes with the window: by then the note is sent, or waits in the draft.
  const offer = useRef(() => {});
  useEffect(() => () => undone(offer.current), []);
  const base = corr?.before ?? text, said1 = (words: string): Reply => ({ by: 'teacher', name: 'Teacher', text: words, at: Date.now(), teacher: true });
  const add = (a: { start: number; end: number; quote: string; kind: Annotation['kind']; code?: string; comment?: string }) => {
    const id = crypto.randomUUID();
    noted.add({ id, qid, version, start: a.start, end: a.end, quote: a.quote, kind: a.kind, ...(a.code ? { code: a.code } : {}), ...(a.kind === 'highlight' ? { color: 'yellow' as const } : {}), replies: a.comment ? [said1(a.comment)] : [] });
    const said = a.quote.length > 40 ? `${a.quote.slice(0, 40).trim()}…` : a.quote;
    if (a.kind !== 'comment') showUndo(a.kind === 'highlight' ? `Highlighted “${said}”.` : `Put ${a.code} on “${said}”.`, offer.current = () => noted.remove(id));
  };
  return (
    <div className="wr-teacher">
      {corr?.status === 'resubmitted' && <span className="mk-k">Before</span>}
      <AnswerMarkup of={learnerUid + qid} talking={{ me: { id: user?.uid ?? 'teacher', name: user?.displayName || 'Teacher' }, reply: async (id, t) => { const n = draftOf(id); if (n) noted.change({ ...n, replies: [...n.replies, said1(t)] }); else await Promise.all(twins(id).map((a) => replyTo(classId, a.id, said1(t)))); } }} text={base} anns={anns} codes={codes} editable={!corr || corr.status === 'open'} onAdd={add} onRemove={(id) => { const n = draftOf(id); if (n) { noted.remove(id); showUndo(`Deleted the ${n.kind === 'comment' ? 'comment' : n.kind === 'code' ? 'mark' : 'highlight'}.`, offer.current = () => noted.add(n)); return; } const all = twins(id); if (all.length) removeMark(classId, all[0], all.map((a) => a.id)); }} />
      {corr?.status === 'resubmitted' && (
        <>
          <span className="mk-k">After</span>
          <div className="am-text after">{text}</div>
        </>
      )}
      <span className="wr-actions">
        {!corr && !anns.length && <span className="hint">Select words to add a code or a comment.</span>}
        {!corr && asked && <><span className="hint">We’ll ask {who} to correct it when you send your notes.</span><button type="button" className="btn link" onClick={() => noted.ask(qid, null)}>Don’t ask</button></>}
        {!corr && !asked && anns.length > 0 && (
          <button type="button" className="btn small-btn" onClick={() => noted.ask(qid, { status: 'open', before: text, at: Date.now() })}>
            Ask {who} to correct it
          </button>
        )}
        {corr?.status === 'open' && <span className="hint">Waiting for {who}’s corrections.</span>}
        {corr?.status === 'resubmitted' && (
          <>
            <button type="button" className="btn small-btn primary" onClick={() => correct({ ...corr, status: 'approved', at: Date.now() })}>
              Approve
            </button>
            <button type="button" className="btn small-btn" onClick={() => correct({ ...corr, status: 'open', at: Date.now() })}>
              Ask again
            </button>
          </>
        )}
        {corr?.status === 'approved' && <span className="hint">Approved.</span>}
      </span>
    </div>
  );
}
