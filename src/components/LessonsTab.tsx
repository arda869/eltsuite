import { CoverCard, TaughtBefore } from './CoverCard';
import { learnersLinkRow } from '../lib/shareLink';
import { rowsWillMove } from '../lib/rowMotion';
import { byTouch, mayCarry } from '../lib/touch';
import { showUndo } from './UndoToast';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HOW_LEARNERS_JOIN } from '../lib/joining';
import { canPrint, canTeachLive, canTrack, hasReports, hasVideoRoom, modeOfItem } from '../lib/lessonMode';
import { examWord, feedbackOf, isAlone, isMaterial, isWork, kindLabel, kindLine, KIND_LABEL, kindOfItem, NEW_SELF_PRACTICE, toolOf } from '../lib/itemKind';
import { changeKind } from '../lib/lessonModeSwitch';
import type { LessonMode } from '../lib/lessonMode';
import { allTaught, dateOnRow, nextLesson, topicForNew } from '../lib/classList';
import { dayAndTime } from '../lib/days';
import { useAppOn } from '../lib/admin';
import { comingUp, FROM_LIST, NO_DATE, suggested, useNotWritten, WRITE_IT, useClassSessionsState, whenNext, type Session } from '../lib/sessions';
import { NextBanner } from './NextBanner';
import { ask, askText, tell } from '../lib/ask';
import { askDelete } from '../lib/askDelete';
import { mayClose } from '../lib/closingExam';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { onSnapshot } from 'firebase/firestore';
import { copyLesson } from '../lib/copy';
import { copying, NOT_COPIED } from '../lib/fileJobs';
import { markStep, sentLink } from '../start/steps';
import { deleteWithUndo } from '../lib/deletedLessons';
import { deleteTopic, isDemo, renameTopic, updateItem, updateTopic, type ClassDoc, type Item, type Topic } from '../lib/classes';
import type { Learner } from '../lib/learners';
import { tr } from '../lib/terms';
import { useAuth } from '../lib/auth';
import { itemProgress, useClassAnswers } from '../lib/reports';
import { isOnline, usePresence, type Presence } from '../lib/presence';
import { examsOf, useExamsSettled } from '../lib/examMarks';
import { classNeeds, heldCount, heldWord, itemNeeds, needsLabels, onlySay } from '../lib/needs';
import { piecesToMark, type Piece } from '../lib/markWork';
import { useWaitingInStep } from '../lib/waitingSync';
import type { AnswerDoc } from '../lib/tasks';
import { AddToClassWindow, openAddMenu, type Adding } from './AddToClass';
import { Chevron } from './Chevron';
import { openSecond, type MenuItem } from './ContextMenu';
import { canEdit, keepsClass } from '../lib/coteach';
import { useWaitingChecks, waitingWords, type Waiting } from '../feedback/checks';
import { CopyDialog } from './CopyDialog';
import { ItemDateWindow } from './ItemDate';
import { LastTime } from './LastTime';
import { lastTime } from '../lib/lastTime';
import { ItemTile, kindChoices } from './LessonModeSwitch';
import { RecapDialog } from './Recap';
import { ShareDialog } from './ShareDialog';
import { VideoButton } from './VideoCall';
import { MoreButton } from './MoreButton';
import { UiIcon } from './UiIcon';
import { onPhone } from '../lib/useMedia';
import { PhoneMain, RowSwipe, usePhone } from './phone';
import { carryRow, ordersAt } from './phone/carryRow';
import './class-page.css';
import { later } from './later';
import { ReadyLessons } from './ReadyLessons';
import { useResponses } from '../lib/survey';
import { hostOf } from '../editor/linkUrl';
import { NoteText, noteTitle } from '../beside/noteText';
import { giveNote } from '../beside/give';
import '../beside/beside.css';
const NoteBox = lazy(() => import('../beside/NoteBox'));
const ChangeLink = later(() => import('../beside/Change').then((m) => m.ChangeLink), true);
const ChangeAsk = later(() => import('../beside/Change').then((m) => m.ChangeAsk), true);
const WorksheetDialog = later(() => import('./WorksheetDialog').then((m) => m.WorksheetDialog));
export { MoreButton };

const MarkWork = lazy(() => import('./MarkWork').then((m) => ({ default: m.MarkWork })));

type RowData = { /** Looks after the class: may share and delete. */ keeps: boolean; edits: boolean; sessions: Session[]; onMark?: (item: Item) => boolean; answers: AnswerDoc[]; byLearner: Map<string, AnswerDoc[]>; learnerIds: string[]; online: Presence[]; talks?: Waiting[] };
const countOf = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
// What moves when a teacher moves, adds or deletes something here (src/lib/rowMotion.ts).
const LIST = '.cw-topic, .cw-row';
const failed = (what: string) => void tell(`We couldn’t ${what}. Check your connection and try again. Nothing has changed.`);

// A choice in a ⋯ that opens a second list in the same place.
const further = (button: HTMLElement, items: MenuItem[]) => () => { button.focus(); openSecond(button, items); };

function ItemRow({ c, item, list, items, topics, onResults, data }: { c: ClassDoc; item: Item; list: Item[]; items: Item[]; topics: Topic[]; onResults?: (item: Item) => void; data: RowData }) {
  const { user } = useAuth();
  const [win, setWin] = useState<'' | 'date' | 'copy' | 'share' | 'recap' | 'print' | 'link' | 'ask' | 'note'>('');
  const [msg, setMsg] = useState('');
  const busy = useRef(false);
  const mode = modeOfItem(item), kind = kindOfItem(item), alone = isAlone(item), tool = toolOf(item), given = isMaterial(item);
  // A page of another website opens from the list itself, and nothing of the class goes with it.
  const away = tool === 'link' && !item.video ? item.link?.url : undefined, results = !given && item.type !== 'flashcards' && hasReports(modeOfItem(item));
  const at = list.findIndex((x) => x.id === item.id);
  const open = `/class/${c.id}/lesson/${item.id}`;
  const say = (text: string) => { setMsg(text); };
  useEffect(() => { if (!msg) return; const t = window.setTimeout(() => setMsg(''), 8000); return () => window.clearTimeout(t); }, [msg]);
  // Closing a lesson while learners are writing an exam in it says so first.
  const close = async (patch: { hidden?: boolean; locked?: boolean }) => {
    if ((patch.hidden || patch.locked) && !(await mayClose(c.id, [item], patch.locked ? 'Lock' : 'Hide'))) return;
    save(patch, 'change it');
  };
  // With a finger there is a way back: a row is easily touched.
  const hideOrShow = async () => {
    const hidden = !item.hidden;
    if (hidden && !(await mayClose(c.id, [item], 'Hide'))) return;
    await updateItem(c.id, item.id, { hidden }).then(() => showUndo(`“${item.title}” is ${hidden ? 'hidden from learners' : 'shown to learners'}`, () => updateItem(c.id, item.id, { hidden: !hidden })), () => failed('change it'));
  };
  const save = (patch: Partial<Omit<Item, 'id'>>, what: string) => void updateItem(c.id, item.id, patch).catch(() => failed(what));

  // Move up or down within its topic by swapping order with the neighbour.
  const move = (d: number) => {
    const other = list[at + d];
    if (!other) return;
    rowsWillMove(LIST);
    void Promise.all([updateItem(c.id, item.id, { order: other.order }), updateItem(c.id, other.id, { order: item.order === other.order ? item.order + d : item.order })]).catch(() => failed('move it'));
  };
  const toTopic = (id: string | null) => {
    const there = items.filter((i) => (i.topicId ?? null) === id);
    rowsWillMove(LIST);
    save({ topicId: id, order: there.length ? Math.max(...there.map((i) => i.order)) + 1 : 0 }, 'move it');
  };
  // Carried with a finger to another place, in this topic or another.
  const putAt = (place: HTMLElement, after: boolean) => {
    const head = place.dataset.topic, next = items.find((i) => 'item-' + i.id === place.id);
    if (next?.id === item.id || (head === undefined && !next)) return;
    const known = (id?: string | null) => (id && topics.some((t) => t.id === id) ? id : null), topicId = known(head ?? next!.topicId);
    const there = items.filter((i) => i.id !== item.id && known(i.topicId) === topicId).sort((a, b) => a.order - b.order);
    const { order, others } = ordersAt(there, head !== undefined ? 0 : there.findIndex((i) => i.id === next!.id) + (after ? 1 : 0));
    const was = [item, ...others.map((o) => items.find((i) => i.id === o.id)!)].map((i) => ({ id: i.id, patch: { order: i.order, ...(i.id === item.id ? { topicId: item.topicId ?? null } : {}) } }));
    rowsWillMove(LIST);
    void Promise.all([updateItem(c.id, item.id, { topicId, order }), ...others.map((o) => updateItem(c.id, o.id, { order: o.order }))])
      .then(() => showUndo(`“${item.title}” is in its new place.`, () => (rowsWillMove(LIST), Promise.all(was.map((w) => updateItem(c.id, w.id, w.patch))))), () => failed('move it'));
  };
  // An older exam's copy is self-practice; a test's is a test.
  const copyAs = async (to: LessonMode | 'self' | 'exam' | 'same', title: string, done: string) => {
    if (busy.current) return;
    busy.current = true;
    say('Copying…');
    const made = await copying(item.title, (at) => copyLesson(c.id, item.id, c.id, { title, at, ...(to === 'same' ? {} : to === 'self' || to === 'exam' ? { type: NEW_SELF_PRACTICE } : { type: 'lesson', mode: to }) }), () => say(`${done}. The copy is hidden until you show it.`), NOT_COPIED);
    if (!made) say(''); // the panel says why, with Try again
    busy.current = false;
  };
  const remove = () => void askDelete(c.id, item, user?.uid)
    .then((ok) => { if (ok) rowsWillMove(LIST), void deleteWithUndo(c.id, item).catch(() => failed('delete it')); });

  // A colleague who can only look at the class: its results, paper, and a copy for a class or colleague of their own.
  const lookMenu = (): MenuItem[] => [
    ...(results ? [{ label: 'Results', icon: 'answers', onClick: () => onResults?.(item) }] : []),
    ...(item.type === 'lesson' && canPrint(mode) ? [{ label: 'Print…', icon: 'print', onClick: () => setWin('print') }] : []),
    { label: 'Copy to another class…', icon: 'copyall', onClick: () => setWin('copy') },
  ];
  const menu = (b: HTMLElement): MenuItem[] => !data.edits ? lookMenu() : [
    ...(tool === 'note' ? [{ label: 'Change the note', icon: 'edit', onClick: () => setWin('note') }] : []),
    ...(away ? [{ label: 'Change the link…', icon: 'link', onClick: () => setWin('link') }] : []),
    ...(item.ask ? [{ label: 'Change the question…', icon: 'edit', onClick: () => setWin('ask') }, { label: item.ask.closed ? 'Open the question again' : 'Close the question', icon: item.ask.closed ? 'unlock' : 'done', hint: item.ask.closed ? undefined : 'No more answers, and none can change', onClick: () => save({ ask: { ...item.ask!, closed: !item.ask!.closed } }, 'change it') }] : []),
    ...(given ? [] : [{ label: item.type === 'lesson' ? (item.schedule?.at ? 'Change the date' : 'Set a date') : item.due ? 'Change the due date' : 'Set a due date', icon: 'calendar', onClick: () => setWin('date') }]),
    // An exam is shown from the ••• only: nobody is shown one by a slip.
    { label: item.hidden ? 'Show to learners' : 'Hide from learners', icon: item.hidden ? 'eye' : 'hide', swipe: item.type === 'exam' ? undefined : item.hidden ? 'Show' : 'Hide', onClick: () => void (byTouch() ? hideOrShow() : close({ hidden: !item.hidden })) },
    ...(tool === 'note' ? [] : [{ label: item.locked ? 'Unlock' : 'Lock', icon: item.locked ? 'unlock' : 'lock', hint: item.locked ? undefined : 'It can’t be opened', onClick: () => void close({ locked: !item.locked }) }]),
    'sep',
    ...(topics.length ? [{ label: 'Move to topic…', icon: 'folder', onClick: further(b, [...topics.map((t) => ({ label: t.name, checked: item.topicId === t.id, onClick: () => item.topicId !== t.id && toTopic(t.id) })), { label: 'Not in a topic', checked: !topics.some((t) => t.id === item.topicId), onClick: () => item.topicId && toTopic(null) }]) }] : []),
    { label: 'Move up', icon: 'moveUp', disabled: at <= 0, onClick: () => move(-1) },
    { label: 'Move down', icon: 'moveDown', disabled: at < 0 || at >= list.length - 1, onClick: () => move(1) },
    'sep',
    // What an app made has no lesson type.
    ...(!alone ? [{ label: 'Change type…', icon: 'sync', onClick: further(b, kindChoices(kind, (to) => void changeKind(c.id, item, to).catch(() => failed('change it')), true)) }] : []),
    ...(results ? [{ label: 'Results', icon: 'answers', onClick: () => onResults?.(item) }] : []),
    ...(item.type === 'lesson' && hasReports(mode) ? [{ label: 'Lesson recap…', icon: 'notebook', onClick: () => setWin('recap') }] : []),
    ...(item.type === 'lesson' && canPrint(mode) ? [{ label: 'Print…', icon: 'print', onClick: () => setWin('print') }] : []),
    'sep',
    // On a computer the name is changed in the open lesson, in its bar.
    ...(onPhone() && !['note', 'ask'].includes(tool ?? '') || (given && !['note', 'ask', 'link'].includes(tool ?? '')) ? [{ label: 'Rename', icon: 'rename', onClick: () => void askText(item.type === 'lesson' ? 'Name the lesson' : 'New name', item.title, { ok: 'Save' }).then((v) => { const title = v?.trim(); if (title && title !== item.title) save({ title }, 'rename it'); }) }] : []),
    { label: 'Copy…', icon: 'copyall', onClick: further(b, [
      { label: 'In this class', icon: 'duplicate', onClick: () => void copyAs(kind === 'exam' ? 'exam' : 'same', `${item.title} (copy)`, kind === 'exam' ? 'Copied as self-practice' : 'Copied') },
      { label: 'To another class…', icon: 'classes', onClick: () => setWin('copy') },
      ...(!alone ? kindChoices(null, (to) => void copyAs(to, item.title, `Copied as ${KIND_LABEL[to].toLowerCase()}`), true).flatMap((x) => (x === 'sep' || x.tone === kind ? [] : [x])).map((x, i) => (i ? x : { ...x, group: 'As another type' })) : []),
    ]) },
    // A material is a file of the teacher’s: it is shared from there. A cover teacher shares and deletes nothing.
    ...(given || tool === 'doc' || !data.keeps ? [] : [{ label: 'Share…', icon: 'person', swipe: 'Share', onClick: () => setWin('share') }]),
    ...(tool === 'note' ? [] : [learnersLinkRow(item, topics, () => sentLink(c))]),
    ...(data.keeps ? ['sep' as const, { label: 'Delete', icon: 'trash', danger: true, onClick: remove }] : []),
  ];

  // One short note, and only when it matters: who is in it now, what waits for you, then how
  // learners see it, then how far they are.
  const need = itemNeeds(data.answers, item);
  const here = canTrack(mode) ? data.online.filter((p) => p.itemId === item.id) : [];
  const progress = given || item.type === 'lesson' || item.type === 'flashcards' ? null : itemProgress(item, data.byLearner, data.learnerIds);
  const talk = kind === 'talk' ? data.talks?.find((t) => t.itemId === item.id) : undefined;
  const waits = `${open}${need.taskId ? `?task=${encodeURIComponent(need.taskId)}` : ''}`;
  const note: ReactNode = here.length ? <span className="cw-note" data-note="here"><span className="online-dot" aria-hidden="true" />{here.length} in it now<span className="sr-only">: {here.map((p) => p.name).join(', ')}</span></span>
    : talk ? <Link className="cw-note wait" data-note="wait" to={talk.link}>{waitingWords(talk.n)}</Link>
    : data.edits && (need.mark || need.corrections || heldCount(need)) ? <Link className="cw-note wait" data-note="wait" to={waits} onClick={(e) => { if (!data.onMark || e.ctrlKey || e.metaKey || e.shiftKey) return; if (data.onMark(item)) e.preventDefault(); }}>{feedbackOf(item) ? waitingWords(need.mark + need.corrections) : needsLabels(need)[0].text}</Link>
    : item.hidden ? <span className="cw-note" data-note="hidden">Hidden</span>
    : item.locked ? <span className="cw-note" data-note="locked">Locked</span>
    : item.ask ? <AskNote classId={c.id} item={item} of={data.learnerIds.length} />
    : progress && progress.of > 0 ? <span className="cw-note" data-note="done">{progress.done} of {progress.of} {kind === 'minigame' ? 'played' : 'done'}</span>
    : null;
  const date = dateOnRow(item);
  return (
    <li id={'item-' + item.id} className={'cw-row' + (item.hidden ? ' is-hidden' : '')} data-type={item.type} data-kind={kind} data-menu-row onPointerDown={data.edits ? (e) => carryRow(e, { name: item.title, onto: '.cw-row, .cw-topic-head', within: e.currentTarget.closest('.lessons'), drop: putAt }) : undefined}>
      <ItemTile item={item} label={!alone} />
      <span className="cw-what">
        {tool === 'note' ? win === 'note' ? <Suspense fallback={null}><NoteBox value={item.note} onClose={() => setWin('')} onSave={(n) => updateItem(c.id, item.id, { note: n, title: noteTitle(n) })} /></Suspense> : <NoteText note={item.note} />
          : away ? <span className="cw-named"><a href={away} target="_blank" rel="noopener noreferrer" className="title">{item.title}</a><small>{kindLine(item)} · {hostOf(away)}, leaves ELT Suite</small>{item.link?.about && <small>{item.link.about}</small>}</span>
          : alone ? <span className="cw-named"><Link to={open} className="title">{item.title}</Link><small>{kindLine(item)}</small></span> : <Link to={open} className="title">{item.title}</Link>}
        {note}
        {msg && <span className="cw-msg" role="status">{msg}</span>}
      </span>
      {date && <span className="cw-date" data-tip={item.type === 'lesson' ? dayAndTime(item.schedule!.at) : dayAndTime(item.due!)}>{date}</span>}
      <MoreButton label={`More for ${item.title}`} items={menu} />
      {win === 'date' && <ItemDateWindow c={c} item={item} items={items} sessions={data.sessions} onClose={() => setWin('')} />}
      {win === 'copy' && <CopyDialog kind="lesson" fromClass={c.id} itemId={item.id} title={item.title} onClose={() => setWin('')} onDone={say} />}
      {win === 'share' && <ShareDialog what={{ kind: 'lesson', title: item.title, src: { classId: c.id, itemId: item.id }, item: Object.fromEntries(Object.entries(item).filter(([k, v]) => v !== undefined && !['id', 'createdAt', 'updatedAt', 'teachingAt'].includes(k))) }} onClose={() => setWin('')} />}
      {win === 'recap' && <RecapDialog c={c} item={item} items={list} onClose={() => setWin('')} />}
      {win === 'link' && <ChangeLink classId={c.id} item={item} onClose={() => setWin('')} />}
      {win === 'ask' && <ChangeAsk classId={c.id} item={item} onClose={() => setWin('')} />}
      {win === 'print' && <WorksheetDialog classId={c.id} itemId={item.id} onClose={() => setWin('')} />}
    </li>
  );
}

/** How many have answered a quick question. */
function AskNote({ classId, item, of }: { classId: string; item: Item; of: number }) {
  const n = new Set(useResponses(classId, item.ask!.id).map((r) => r.uid)).size;
  return <span className="cw-note" data-note="done">{item.ask!.closed && 'Closed. '}{of ? `${n} of ${of} answered` : ''}</span>;
}

// What the teacher folded or opened is remembered. Until then, a topic whose lessons are all taught
// starts folded.
function useFolds(classId: string) {
  const read = (key: string) => { try { return new Set<string>(JSON.parse(localStorage.getItem(key + classId) ?? '[]')); } catch { return new Set<string>(); } };
  const [folds, setFolds] = useState(() => ({ folded: read('ll.folded.'), opened: read('ll.opened.') }));
  const set = (id: string, fold: boolean) => setFolds((cur) => {
    const next = { folded: new Set(cur.folded), opened: new Set(cur.opened) };
    next[fold ? 'folded' : 'opened'].add(id);
    next[fold ? 'opened' : 'folded'].delete(id);
    try {
      localStorage.setItem('ll.folded.' + classId, JSON.stringify([...next.folded]));
      localStorage.setItem('ll.opened.' + classId, JSON.stringify([...next.opened]));
    } catch { /* it is only for this visit */ }
    return next;
  });
  return { isFolded: (id: string, taught: boolean) => folds.folded.has(id) || (taught && !folds.opened.has(id)), set };
}

function TopicHead({ onCarry, c, t, list, folded, onFold, menu, taught }: { /** Put before or after another topic. */ onCarry?: (place: HTMLElement, after: boolean) => void; c: ClassDoc; t: Topic; list: Item[]; folded: boolean; onFold: () => void; menu?: (b: HTMLElement, rename: () => void) => MenuItem[]; taught: number }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(t.name);
  const done = useRef(false);
  const start = () => { done.current = false; setName(t.name); setEditing(true); };
  const save = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    if (keep && name.trim() && name.trim() !== t.name) void renameTopic(c.id, t.id, name.trim()).catch(() => failed('rename the topic'));
  };
  const note = [t.hidden ? 'Hidden' : '', t.locked ? 'Locked' : ''].filter(Boolean).join(', ');
  return (
    <div className="cw-topic-head" data-menu-row data-called={t.name} data-topic={t.id} onPointerDown={onCarry && !editing ? (e) => carryRow(e, { name: t.name, onto: '.cw-topic[data-of]', within: e.currentTarget.closest('.lessons'), drop: onCarry }) : undefined}>
      {editing ? (
        <input className="topic-input" autoFocus aria-label="Topic name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save(true)} onKeyDown={(e) => { if (e.key === 'Enter') save(true); if (e.key === 'Escape') { e.stopPropagation(); save(false); } }} />
      ) : (
        <button type="button" className="cw-fold" aria-expanded={!folded} onClick={onFold}>
          <Chevron side open={!folded} size={16} />
          <span className="topic-name">{t.name}</span>
          {note && <span className="cw-note">{note}</span>}
          <span className="cw-date">{folded ? (taught ? `${countOf(taught, 'lesson')}, all taught` : list.length ? countOf(list.length, 'item') : 'Empty') : ''}</span>
        </button>
      )}
      {menu && <MoreButton label={`More for the topic ${t.name}`} items={(b) => menu(b, start)} />}
    </div>
  );
}

export function LessonsTab({ c, topics, items, learners, onTab, onResults }: { c: ClassDoc; topics: Topic[]; items: Item[]; learners?: Learner[]; onTab?: (tab: 'learners' | 'reports' | 'discussion', add?: boolean) => void; onResults?: (item: Item) => void }) {
  const navigate = useNavigate();
  const sortedTopics = [...topics].sort((a, b) => a.order - b.order);
  const folds = useFolds(c.id), phone = usePhone();
  const [adding, setAdding] = useState<Adding | null>(null);
  // The class's times: none, for a teacher without Calendar.
  const times = useClassSessionsState(c.id), withCalendar = useAppOn()('timetable');
  const sessions = useMemo(() => (withCalendar ? times : []), [times, withCalendar]);
  const byTopic = (id: string) => items.filter((i) => i.topicId === id).sort((a, b) => a.order - b.order);
  const loose = items.filter((i) => !i.topicId || !topics.some((t) => t.id === i.topicId)).sort((a, b) => a.order - b.order);
  const folded = (t: Topic) => folds.isFolded(t.id, allTaught(byTopic(t.id)) > 0);
  const moveTopic = (t: Topic, d: number) => {
    const other = sortedTopics[sortedTopics.findIndex((x) => x.id === t.id) + d];
    if (other) rowsWillMove(LIST), void Promise.all([updateTopic(c.id, t.id, { order: other.order }), updateTopic(c.id, other.id, { order: t.order === other.order ? t.order + d : t.order })]).catch(() => failed('move the topic'));
  };
  const putTopic = (t: Topic) => (place: HTMLElement, after: boolean) => {
    if (place.dataset.of === t.id) return;
    const rest = sortedTopics.filter((x) => x.id !== t.id), { order, others } = ordersAt(rest, rest.findIndex((x) => x.id === place.dataset.of) + (after ? 1 : 0));
    const was = [t, ...others.map((o) => topics.find((x) => x.id === o.id)!)].map((x) => ({ id: x.id, order: x.order }));
    rowsWillMove(LIST);
    void Promise.all([{ id: t.id, order }, ...others].map((x) => updateTopic(c.id, x.id, { order: x.order })))
      .then(() => showUndo(`“${t.name}” is in its new place.`, () => (rowsWillMove(LIST), Promise.all(was.map((x) => updateTopic(c.id, x.id, { order: x.order }))))), () => failed('move the topic'));
  };
  // The lesson being taught, and once it is over, the last one that was.
  const [live, setLive] = useState<LiveState | null>(null);
  useEffect(() => onSnapshot(liveRef(c.id), (s) => setLive((s.data() as LiveState | undefined) ?? null), () => setLive(null)), [c.id]);
  // Learners' answers and who is here now, for each row and the line that says what waits.
  const { user } = useAuth();
  const answers = useClassAnswers(c.id);
  const presence = usePresence(c.id);
  const teaches = canEdit(c, user?.uid), keeps = keepsClass(c, user?.uid);
  const talks = useWaitingChecks(teaches ? [c.id] : [])[c.id];
  useWaitingInStep(c.id, answers, items, teaches);
  useExamsSettled(c.id, examsOf(items), teaches);
  const work = useMemo(() => {
    const byLearner = new Map<string, AnswerDoc[]>();
    for (const a of answers) byLearner.set(a.learnerId, [...(byLearner.get(a.learnerId) ?? []), a]);
    return { answers, byLearner, learnerIds: (learners ?? []).map((l) => l.id) };
  }, [answers, learners]);
  // Who is online is worked out on every render: usePresence redraws every 20 seconds, so a
  // learner who has gone (no heartbeat, no new snapshot) drops off without a reload.
  // An answer has come in: the last step of Get started, and so the learners have their link. The demo class’s answers aren’t the teacher’s learners’.
  const answered = teaches && !isDemo(c) && answers.length > 0;
  useEffect(() => { if (answered) { markStep('link'); markStep('answer'); } }, [answered]);
  const online = presence.filter(isOnline);
  const onlineKey = online.map((p) => `${p.id}:${p.itemId}`).join(',');
  // Work to mark opens in a window of its own, for the teachers who can mark in this class.
  const pieces = useMemo(() => (teaches ? piecesToMark(answers, items, learners ?? []) : []), [teaches, answers, items, learners]);
  const [marking, setMarking] = useState<Piece | null>(null);
  const data = useMemo<RowData>(() => ({ ...work, edits: teaches, keeps, sessions: sessions ?? [], online, talks, onMark: (item) => { const p = pieces.find((x) => x.item.id === item.id); if (p) setMarking(p); return !!p; } }), [work, onlineKey, pieces, teaches, keeps, sessions, talks]); // eslint-disable-line react-hooks/exhaustive-deps

  const noLesson = !items.some((i) => i.type === 'lesson'), topicNow = () => topicForNew(sortedTopics, folded, nextLesson(items)?.topicId, (t) => !byTopic(t.id).length);
  const add = (b: HTMLElement, topicId?: string) => openAddMenu(b, c, topicId ?? topicNow(), setAdding, navigate, topicId !== undefined, noLesson);
  // A new lesson, or self-practice made of tasks, opens straight away, ready to write in. A topic and a
  // flashcard set stay in the list.
  const added = (id: string, topicId: string | null, opens: boolean) => {
    setAdding(null);
    if (opens) return navigate(`/class/${c.id}/lesson/${id}`);
    rowsWillMove(LIST);
    if (topicId) folds.set(topicId, false);
    // Once it is in the list, bring it into view.
    window.setTimeout(() => document.getElementById('item-' + id)?.scrollIntoView({ block: 'nearest' }), 400);
  };
  const topicMenu = (t: Topic, list: Item[]) => (b: HTMLElement, rename: () => void): MenuItem[] => {
    const n = sortedTopics.findIndex((x) => x.id === t.id);
    const save = (patch: Partial<Omit<Topic, 'id'>>) => void updateTopic(c.id, t.id, patch).catch(() => failed('change the topic'));
    const close = async (patch: { hidden?: boolean; locked?: boolean }) => { if (!(patch.hidden || patch.locked) || (await mayClose(c.id, list, patch.locked ? 'Lock' : 'Hide'))) save(patch); };
    return [
      { label: 'Add to this topic…', icon: 'plus', onClick: () => { b.focus(); add(b, t.id); } },
      { label: 'Rename', icon: 'rename', onClick: () => window.setTimeout(rename, 0) },
      'sep',
      { label: t.hidden ? 'Show to learners' : 'Hide from learners', icon: t.hidden ? 'eye' : 'hide', onClick: () => void close({ hidden: !t.hidden }) },
      { label: t.locked ? 'Unlock' : 'Lock', icon: t.locked ? 'unlock' : 'lock', hint: t.locked ? undefined : 'Everything in this topic', onClick: () => void close({ locked: !t.locked }) },
      'sep',
      { label: 'Move up', icon: 'moveUp', disabled: n <= 0, onClick: () => moveTopic(t, -1) },
      { label: 'Move down', icon: 'moveDown', disabled: n >= sortedTopics.length - 1, onClick: () => moveTopic(t, 1) },
      // Only an empty topic can go: learners can't see lessons whose topic is gone.
      ...(!keeps ? [] : ['sep' as const, { label: 'Delete topic', icon: 'trash', danger: true, disabled: list.length > 0, hint: list.length ? 'Move what’s in it first' : undefined, onClick: () => void ask(`Delete the topic “${t.name}”? You can’t undo this.`, { ok: 'Delete topic' }).then((ok) => { if (ok) void deleteTopic(c.id, t.id).catch(() => failed('delete the topic')); }) }]),
    ];
  };
  const rows = (list: Item[]) => list.map((i) => <ItemRow key={i.id} c={c} item={i} list={list} items={items} topics={sortedTopics} onResults={onResults} data={data} />);
  // A note is written where it will stand: at the end of its topic, or of what is in no topic.
  const writing = adding?.what === 'note' ? adding : null, noteIn = writing && topics.some((t) => t.id === writing.topicId) ? writing.topicId : null;
  const draft = writing && <li className="cw-row" data-kind="note"><span className="cw-what"><Suspense fallback={null}><NoteBox onClose={() => setAdding(null)} onSave={(n) => giveNote(n, { classId: c.id, className: c.name, topicId: noteIn }).then((id) => added(id, noteIn, false))} /></Suspense></span></li>;
  const nothing = !items.length && !topics.length && !writing, ready = !items.some(isWork) && !writing;
  // What waits to be marked is said once: under the last lesson when there is one.
  const last = lastTime(live, isLive(live), items, user?.uid), needs = teaches && <NeedsLine classId={c.id} answers={answers} items={items} onMark={pieces.length ? () => setMarking(pieces.find((p) => !onlySay(p.answer)) ?? pieces[0]) : null} />;
  return (
    <div className="lessons" ref={mayCarry}>
      {!keeps && nothing && <p className="cw-topic cw-empty">No lessons yet. They’ll appear here when the teacher adds them.</p>}
      {keeps && (ready || !learners?.length) && <FirstSteps c={c} learners={learners?.length ?? 0} ready={ready} topicNow={topicNow} onLearners={() => onTab?.('learners', true)} onAdd={(b) => add(b)} />}
      {user && <CoverCard c={c} uid={user.uid} />}
      <NextLesson c={c} live={live} items={items} topics={topics} sessions={sessions} edits={teaches} />
      {teaches && user && last ? <LastTime classId={c.id} uid={user.uid} last={last}>{needs}</LastTime> : needs}
      {user && <TaughtBefore c={c} uid={user.uid} items={items} last={last?.item.id} />}
      {!!talks?.length && <TalksLine talks={talks} />}
      {marking && <Suspense fallback={null}><MarkWork c={c} pieces={pieces} answers={answers} start={marking} onClose={() => setMarking(null)} /></Suspense>}
      {!nothing && (
        <>
          <div className="cw-head">
            <h2>Lessons</h2>
            {teaches && (phone ? <PhoneMain label="Add" onClick={(e) => add(e.currentTarget)} /> : <AddButton onOpen={add} />)}
          </div>
          {sortedTopics.map((t) => {
            const list = byTopic(t.id), here = noteIn === t.id, shut = folded(t) && !here;
            return (
              <section key={t.id} className={'cw-topic' + (shut ? ' folded' : '')} aria-label={t.name} data-of={t.id}>
                {teaches && byTouch() && <RowSwipe />}
                <TopicHead c={c} t={t} list={list} folded={shut} taught={allTaught(list)} onFold={() => (rowsWillMove(LIST, true), folds.set(t.id, !shut))} onCarry={teaches ? putTopic(t) : undefined} menu={teaches ? topicMenu(t, list) : undefined} />
                {!shut && (list.length || here ? <ul className="cw-items">{rows(list)}{here && draft}</ul> : <p className="cw-empty">Nothing in this topic yet.{teaches && <> <button type="button" className="btn link" aria-haspopup="menu" onClick={(e) => add(e.currentTarget, t.id)}>Add to this topic</button></>}</p>)}
              </section>
            );
          })}
          {(loose.length > 0 || (writing && !noteIn)) && (
            <section className="cw-topic" aria-label={sortedTopics.length ? 'Not in a topic' : 'Lessons'}>
              {teaches && byTouch() && <RowSwipe />}
              {sortedTopics.length > 0 && <div className="cw-topic-head" data-topic=""><span className="topic-name">Not in a topic</span></div>}
              <ul className="cw-items">{rows(loose)}{!noteIn && draft}</ul>
            </section>
          )}
        </>
      )}
      {adding && !writing && <AddToClassWindow c={c} adding={adding} topics={sortedTopics} items={items} onClose={() => setAdding(null)} onAdded={added} />}
    </div>
  );
}

function AddButton({ onOpen, primary, label = 'Add' }: { onOpen: (b: HTMLElement) => void; primary?: boolean; label?: string }) {
  return <button type="button" className={'btn cw-add' + (primary ? ' primary' : '')} aria-haspopup="menu" onClick={(e) => onOpen(e.currentTarget)}><UiIcon name="plus" size={16} /> {label}</button>;
}

// A new class: what to do first. Each step goes once it is done.
function FirstSteps({ c, learners, ready, topicNow, onLearners, onAdd }: { c: ClassDoc; learners: number; ready: boolean; topicNow: () => string | null; onLearners: () => void; onAdd: (b: HTMLElement) => void }) {
  return (
    <section className="cw-first" aria-label="First steps">
      {!learners && (
        <div className="cw-step">
          <UiIcon name="groups" size={24} />
          <span><h2>{tr('Add your learners’ names')}</h2><p>{tr(HOW_LEARNERS_JOIN)}</p></span>
          <button type="button" className="btn primary" onClick={onLearners}>{tr('Add learners')}</button>
        </div>
      )}
      {ready && <ReadyLessons c={c} topicNow={topicNow} own={(label) => <AddButton onOpen={onAdd} primary={!!learners && label !== 'Empty lesson'} label={label} />} />}
    </section>
  );
}

// The next lesson on the class's cover: what it is and the way straight into it. A time without a lesson, or a list with no
// dates, offers the next one in the list. While a lesson is being taught, the way back to that one.
function NextLesson({ c, live, items, topics, sessions, edits }: { live: LiveState | null; c: ClassDoc; items: Item[]; topics: Topic[]; sessions: Session[] | null; edits: boolean }) {
  const [printing, setPrinting] = useState(false), phone = usePhone();
  const coming = sessions ? comingUp(sessions, { [c.id]: items })[0] : undefined, next = coming?.item ?? suggested(items, topics), blank = useNotWritten(c.id, next);
  const now = isLive(live) ? items.find((i) => i.id === live!.itemId) : undefined;
  if (now) return <NextBanner c={c} live when="Teaching now" title={now.title} what={<><ItemTile item={now} size="sm" /><span>{kindLabel(now)}</span></>}
    acts={<Link className="btn primary" to={`/class/${c.id}/lesson/${now.id}${edits ? '?teach=1' : ''}`}>{edits ? 'Back to the lesson' : 'Open the lesson'}</Link>} />;
  if (!items.some((i) => i.type === 'lesson')) return null;
  // Its place is kept while the class's times come in.
  if (!sessions) return <div className="ch-next is-coming" aria-hidden="true" />;
  if (!next) return null;
  const mode = modeOfItem(next), acts = edits && !blank && !(phone && canTeachLive(mode)), to = `/class/${c.id}/lesson/${next.id}`, tasks = blank ? 0 : next.taskCount ?? 0;
  const link = next.schedule?.url || (c.video?.url ? '' : c.meeting?.url);
  return <>
    <NextBanner c={c} when={coming ? whenNext(coming, 'Next lesson') : NO_DATE} title={next.title}
      what={<><ItemTile item={next} size="sm" /><span>{kindLabel(next)} · {tasks ? countOf(tasks, 'task') : 'no tasks yet'}{coming?.item ? '' : ` · ${FROM_LIST}`}{next.hidden ? ' · hidden from learners' : ''}</span></>}
      acts={<>
        {!acts ? null : canTeachLive(mode) ? <Link className="btn primary" to={`${to}?teach=1`}>Teach live</Link> : <button type="button" className="btn primary" onClick={() => setPrinting(true)}>Print</button>}
        <Link className={'btn' + (acts ? '' : ' primary')} to={to}>{blank && edits ? WRITE_IT : 'Open the lesson'}</Link>
        {hasVideoRoom(mode) && (link ? <a className="btn" href={link} target="_blank" rel="noopener noreferrer"><UiIcon name="video" size={16} /> Open the meeting link</a> : c.video?.url ? <VideoButton c={c} teacher /> : null)}
      </>} />
    {printing && <WorksheetDialog classId={c.id} itemId={next.id} onClose={() => setPrinting(false)} />}
  </>;
}

// AI conversations whose feedback waits to be checked, on a line of their own: they open on their own page.
function TalksLine({ talks }: { talks: Waiting[] }) {
  const n = talks.reduce((sum, t) => sum + t.n, 0);
  return <Link className="cw-needs" to={talks[0].link}><b>{n}</b>{' '}<span>{n === 1 ? 'conversation to check' : 'conversations to check'} {talks.length === 1 ? `in “${talks[0].title}”` : `in ${talks.length} places`}</span><span className="cw-needs-go">Check them</span></Link>;
}

// The one line for what waits for the teacher: answers to mark, corrections to look at, or both. It
// opens the first piece of work, ready to mark; a handed-in exam opens its lesson. No line when nothing waits.
function NeedsLine({ classId, answers, items, onMark }: { classId: string; answers: AnswerDoc[]; items: Item[]; onMark: (() => void) | null }) {
  const all = classNeeds(answers, items);
  const held = heldCount(all);
  if (!all.mark && !all.corrections && !held) return null;
  const waiting = [...items].sort((a, b) => a.order - b.order).map((i) => ({ i, n: itemNeeds(answers, i) })).filter(({ n }) => n.mark || n.corrections || heldCount(n));
  const first = waiting[0];
  const where = waiting.length === 1 ? `in “${first.i.title}”` : `in ${waiting.length} places`;
  const mark = all.mark === 1 ? 'answer to mark' : 'answers to mark', fix = all.corrections === 1 ? 'correction waiting' : 'corrections waiting';
  // Nothing left to mark by hand: handed-in exams that wait for their results to be released.
  const exams = !all.mark && !all.corrections;
  const words = exams ? <>
    <b>{held}</b>{' '}
    <span>{heldWord(all)} handed in {where}. {held === 1 ? 'Its' : 'Their'} results aren’t released yet</span>
    <span className="cw-needs-go">Open the {examWord(first.i)}</span>
  </> : <>
    <b>{all.mark || all.corrections}</b>{' '}
    <span>{all.mark ? mark : fix}{all.mark && all.corrections ? ` and ${all.corrections} ${fix}` : ''}{held ? ` and ${held} ${heldWord(all)} to release` : ''} {where}</span>
    <span className="cw-needs-go">{all.mark ? 'Mark them' : 'Look at them'}</span>
  </>;
  return onMark && !exams
    ? <button type="button" className="cw-needs" onClick={onMark}>{words}</button>
    : <Link className="cw-needs" to={`/class/${classId}/lesson/${first.i.id}${first.n.taskId ? `?task=${encodeURIComponent(first.n.taskId)}` : ''}`}>{words}</Link>;
}
