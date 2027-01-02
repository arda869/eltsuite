import { Selection } from '@tiptap/pm/state';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import type { Editor, JSONContent } from '@tiptap/react';
import { auth, db } from '../lib/firebase';
import { Link } from 'react-router-dom';
import { useSuper } from '../lib/admin';
import { AiMark } from '../components/AiMark';
import { everyday, realKinds } from './addCatalogue';
import { UiIcon } from '../components/UiIcon';
import { keyLabel } from '../lib/keys';
import { EmailLink, mail } from '../public/EmailLink';
import { usePhone } from '../lib/useMedia';
import { untouchedTitle } from '../lib/taskName';
import { COMMANDS } from './TaskEditor';
import './lesson-editor-shell.css';

// A blank lesson opens with task 1 ready to type in. Under it, and under every later empty task, a few ways to start.
// Every way is a tool the editor already has. The cards go once the task has anything in it; the row of things to add
// stays while the teacher types, until the task has its first item.

const textIn = (node: JSONContent | null | undefined): string => node ? (node.text ?? '') + (node.content ?? []).map(textIn).join('') : '';
const onlyEmptyParagraphs = (content: JSONContent | null | undefined) =>
  !content || (content.content ?? []).every(node => node.type === 'paragraph' && !textIn(node).trim() && !(node.content ?? []).some(child => child.type !== 'text'));

// Words, headings and lists are only text. Anything else in a task is an item (a gap, a matching task, a picture).
const TEXT_NODES = new Set(['doc', 'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'hardBreak', 'text']);
/** Whether a task has an item in it yet, not only text. */
export const hasItemIn = (node: JSONContent | null | undefined): boolean => !!node && (!TEXT_NODES.has(node.type ?? 'text') || (node.content ?? []).some(hasItemIn));

/** True while a task has nothing in it: no title of its own, no instruction, no text and no elements. */
export function isBlankTask(task: { title?: string; instructions?: string; instrDoc?: JSONContent | null; content?: JSONContent | null; identity?: unknown; kind?: string }) {
  if (task.kind === 'section' || task.identity) return false;
  // The names a new task is given (“New task”, or “Learner task” in the Resource Hub) still count as empty.
  if (!untouchedTitle(task.title)) return false;
  if ((task.instructions ?? '').trim() || textIn(task.instrDoc).trim()) return false;
  return onlyEmptyParagraphs(task.content);
}

// “Hide these” is the teacher's own choice, kept with their profile so it follows them.
const HIDE_KEY = 'll.lessonStart.hidden';
let hidden: boolean | null = null;
let loadedFor = '';
const listeners = new Set<(v: boolean) => void>();
function currentHidden() {
  if (hidden === null) { try { hidden = localStorage.getItem(HIDE_KEY) === '1'; } catch { hidden = false; } }
  const uid = auth.currentUser?.uid ?? '';
  if (uid && loadedFor !== uid) {
    loadedFor = uid;
    getDoc(doc(db, 'users', uid)).then(snap => {
      const saved = snap.data()?.lessonStartHidden;
      if (typeof saved === 'boolean' && saved !== hidden) { hidden = saved; try { localStorage.setItem(HIDE_KEY, saved ? '1' : '0'); } catch { /* fine */ } listeners.forEach(f => f(saved)); }
    }).catch(() => {});
  }
  return hidden;
}
export function setLessonStartHidden(value: boolean) {
  hidden = value;
  try { localStorage.setItem(HIDE_KEY, value ? '1' : '0'); } catch { /* fine */ }
  listeners.forEach(f => f(value));
  const uid = auth.currentUser?.uid;
  if (uid) void setDoc(doc(db, 'users', uid), { lessonStartHidden: value }, { merge: true }).catch(() => {});
}
export function useLessonStartHidden() {
  const [value, setValue] = useState(currentHidden);
  useEffect(() => { listeners.add(setValue); return () => { listeners.delete(setValue); }; }, []);
  return value;
}

// Once a lesson has been started (there is something in its task), its panel stays away. Choosing a way to start isn’t
// enough: a window that is closed again leaves the task as empty as it was.
const doneKey = (lesson: string) => 'll.lessonStart.done.' + lesson;
const isDone = (lesson: string) => { try { return localStorage.getItem(doneKey(lesson)) === '1'; } catch { return false; } };
const markDone = (lesson: string) => { try { localStorage.setItem(doneKey(lesson), '1'); } catch { /* fine */ } };

// The everyday things from the Add window (addCatalogue.ts), under the same names.
const PILLS: { key: string; label: string }[] = everyday('lesson').map((c) => ({ key: realKinds(c)[0]?.key ?? '', label: c.name })).filter((p) => p.key);

/** Why a lesson's first empty task offers no AI, and who can turn it on. */
export const AiOffLine = () => <p className="lesson-start__ai"><AiMark size={16} /><span>AI isn’t on for your account yet, so you can’t make or import a task with AI here. {useSuper() ? <><Link to={`/admin?tab=teachers&t=${auth.currentUser?.uid ?? ''}`}>Turn it on in Super Admin</Link>.</> : <>The ELT Suite team can turn AI on for you. <EmailLink href={mail('Please turn on AI for my account')} title="Ask us to turn on AI" hint="Write from the email address you sign in with.">Ask the ELT Suite team</EmailLink></>}</span></p>;

type Card = { key: string; title: string; detail: string; icon: ReactNode; run?: () => void };

export function LessonStart({ lesson, task, blank, hasItem = !blank, draft, aiOff, ideas, inClass = false, onAi, onImport, onOwnAi, onLesson, onHub }: {
  /** Where this lesson (or a later task of it) lives, so “started” is remembered for it alone. */
  lesson: string;
  /** A later task of the lesson, not its first. */
  task?: boolean;
  /** Whether the task is still empty. */
  blank: boolean;
  /** Whether it has its first item: the row of things to add stays until then. */
  hasItem?: boolean;
  /** A task from AI on its way to this place (ai/DraftLine). */
  draft?: ReactNode;
  /** AI isn’t on for this teacher: said once, on a lesson’s first task, with who can turn it on. */
  aiOff?: boolean;
  /** What this task could be (lessons/TaskIdeas.tsx), while it is empty. Hidden with the rest. */
  ideas?: ReactNode;
  /** Whether the lesson is in a class. A lesson in My Files has none. */
  inClass?: boolean;
  onAi?: () => void;
  onImport?: () => void;
  onOwnAi?: () => void;
  onLesson?: () => void;
  onHub?: () => void;
}) {
  const hide = useLessonStartHidden(), phone = usePhone();
  const [done, setDone] = useState(() => isDone(lesson));
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { setDone(isDone(lesson)); }, [lesson]);
  useEffect(() => { if (!blank && !done) { markDone(lesson); setDone(true); } }, [blank, done, lesson]);
  // Seen empty since it was opened: only then does the row of things to add outlive the first words typed.
  const [fresh, setFresh] = useState('');
  useEffect(() => { if (blank) setFresh(lesson); }, [blank, lesson]);
  const ways = !done && blank;
  if (hide || (!ways && (hasItem || fresh !== lesson))) return null;
  const editor = (): Editor | null => {
    const host = root.current?.closest('.frame-inner, .lf-task, .rhe-task, .task-frame') ?? document;
    return ((host.querySelector('.frame-body .ProseMirror') ?? host.querySelector('.ProseMirror')) as (HTMLElement & { editor?: Editor }) | null)?.editor ?? null;
  };
  const add = (key: string) => {
    const e = editor(); const cmd = COMMANDS.find(c => c.key === key);
    if (!e || !cmd) return;
    // Where the cursor is, if the teacher has put it somewhere, else at the end.
    e.commands.focus(e.isFocused || !e.state.selection.eq(Selection.atStart(e.state.doc)) ? undefined : 'end');
    cmd.run(e);
  };
  const cards: Card[] = ([
    { key: 'ai', title: 'Make a task with AI', detail: 'Describe a task. AI makes it for you to check.', icon: <AiMark size={18} />, run: onAi },
    { key: 'import', title: 'Import a task', detail: 'From a file, a photo or text you paste.', icon: <UiIcon name="upload" size={18} />, run: onImport },
    { key: 'own', title: 'Use your own AI', detail: `Paste text from an AI chat or anywhere else${phone ? '' : `. Press ${keyLabel('Mod+V')}`}, or copy our instructions for your AI here.`, icon: <UiIcon name="paste" size={18} />, run: onOwnAi },
    { key: 'lesson', title: 'From another lesson', detail: 'Copy tasks you’ve already made.', icon: <UiIcon name="copyall" size={18} />, run: onLesson },
    { key: 'hub', title: 'From the Resource Hub', detail: inClass ? 'Ready-made activities, chosen for this class.' : 'Ready-made activities.', icon: <UiIcon name="bank" size={18} />, run: onHub },
  ] as Card[]).filter(card => !!card.run);
  return (
    <div className={'lesson-start' + (ways ? '' : ' is-pills')} ref={root} role="group" aria-label={!ways ? 'Add to this task' : task ? 'Ways to start this task' : 'Ways to start this lesson'}>
      {draft}
      <p className="lesson-start__slash">{phone ? <>Tap <b>+</b> below</> : <>Type <kbd>/</kbd></>} to add a question or activity at your cursor.</p>
      {ways && ideas}
      {ways && <div className="lesson-start__head">
        <span className="lesson-start__kicker">Or start with</span>
        <button type="button" className="lesson-start__hide" onClick={() => setLessonStartHidden(true)} title="You can show these ideas again in Settings, under Teaching">Hide these</button>
      </div>}
      {ways && cards.length > 0 && <div className="lesson-start__cards">
        {cards.map(card => <button type="button" key={card.key} className={'lesson-start__card is-' + card.key} onClick={card.run}>
          <span className="lesson-start__icon" aria-hidden="true">{card.icon}</span>
          <span><strong>{card.title}</strong><small>{card.detail}</small></span>
        </button>)}
      </div>}
      {ways && aiOff && <AiOffLine />}
      <div className="lesson-start__pills">
        <span>{ways ? 'Or add one now:' : 'Add one now:'}</span>
        {PILLS.filter(p => COMMANDS.some(c => c.key === p.key)).map(p => <button type="button" key={p.key} className="lesson-start__pill" onMouseDown={ev => ev.preventDefault()} onClick={() => add(p.key)}>{p.label}</button>)}
      </div>
    </div>
  );
}
