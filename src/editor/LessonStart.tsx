import { useEffect, useRef, useState, type ReactNode } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import type { Editor, JSONContent } from '@tiptap/react';
import { auth, db } from '../lib/firebase';
import { AiMark } from '../components/AiMark';
import { everyday, realKinds } from './addCatalogue';
import { UiIcon } from '../components/UiIcon';
import { SuiteScriptMark } from '../components/SuiteScriptMark';
import { COMMANDS } from './TaskEditor';

// A blank lesson opens with task 1 ready to type in. Under it, and under every later empty task, a few ways to start.
// Every way is a tool the editor already has; the panel goes once the task has anything in it.

const textIn = (node: JSONContent | null | undefined): string => node ? (node.text ?? '') + (node.content ?? []).map(textIn).join('') : '';
const onlyEmptyParagraphs = (content: JSONContent | null | undefined) =>
  !content || (content.content ?? []).every(node => node.type === 'paragraph' && !textIn(node).trim() && !(node.content ?? []).some(child => child.type !== 'text'));

/** True while a task has nothing in it: no title of its own, no instruction, no text and no elements. */
export function isBlankTask(task: { title?: string; instructions?: string; instrDoc?: JSONContent | null; content?: JSONContent | null; identity?: unknown; kind?: string }) {
  if (task.kind === 'section' || task.identity) return false;
  // The names a new task is given (“New task”, or “Learner task” in the Resource Hub) still count as empty.
  if (!['', 'New task', 'Learner task'].includes((task.title ?? '').trim())) return false;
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

// Once a lesson has been started (an option chosen, or anything typed), its panel stays away.
const doneKey = (lesson: string) => 'll.lessonStart.done.' + lesson;
const isDone = (lesson: string) => { try { return localStorage.getItem(doneKey(lesson)) === '1'; } catch { return false; } };
const markDone = (lesson: string) => { try { localStorage.setItem(doneKey(lesson), '1'); } catch { /* fine */ } };

// The everyday things from the Add window (addCatalogue.ts), under the same names.
const PILLS: { key: string; label: string }[] = everyday('lesson').map((c) => ({ key: realKinds(c)[0]?.key ?? '', label: c.name })).filter((p) => p.key);

type Card = { key: string; title: string; detail: string; icon: ReactNode; run?: () => void };

export function LessonStart({ lesson, task, blank, onAi, onImport, onSuiteScript, onLesson, onHub }: {
  /** Where this lesson (or a later task of it) lives, so “started” is remembered for it alone. */
  lesson: string;
  /** A later task of the lesson, not its first. */
  task?: boolean;
  /** Whether the task is still empty. */
  blank: boolean;
  onAi?: () => void;
  onImport?: () => void;
  onSuiteScript?: () => void;
  onLesson?: () => void;
  onHub?: () => void;
}) {
  const hide = useLessonStartHidden();
  const [done, setDone] = useState(() => isDone(lesson));
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { setDone(isDone(lesson)); }, [lesson]);
  useEffect(() => { if (!blank && !done) { markDone(lesson); setDone(true); } }, [blank, done, lesson]);
  if (hide || done || !blank) return null;
  const finish = () => { markDone(lesson); setDone(true); };
  const choose = (run: () => void) => () => { finish(); run(); };
  const editor = (): Editor | null => {
    const host = root.current?.closest('.frame-inner, .lf-task, .rhe-task, .task-frame') ?? document;
    return ((host.querySelector('.frame-body .ProseMirror') ?? host.querySelector('.ProseMirror')) as (HTMLElement & { editor?: Editor }) | null)?.editor ?? null;
  };
  const add = (key: string) => {
    const e = editor(); const cmd = COMMANDS.find(c => c.key === key);
    if (!e || !cmd) return;
    e.commands.focus('end');
    cmd.run(e);
  };
  const cards: Card[] = ([
    { key: 'ai', title: 'Make a task with AI', detail: 'Describe it. We make it for you to check.', icon: <AiMark size={18} />, run: onAi },
    { key: 'import', title: 'Import a task', detail: 'From a file, a photo or text you paste.', icon: <UiIcon name="upload" size={18} />, run: onImport },
    { key: 'suite', title: 'Paste from an AI chat', detail: 'Paste the whole answer, or write the task in SuiteScript.', icon: <SuiteScriptMark size={18} />, run: onSuiteScript },
    { key: 'lesson', title: 'From another lesson', detail: 'Copy tasks you’ve already made.', icon: <UiIcon name="copyall" size={18} />, run: onLesson },
    { key: 'hub', title: 'From the Resource Hub', detail: 'Ready-made activities, chosen for this class.', icon: <UiIcon name="bank" size={18} />, run: onHub },
  ] as Card[]).filter(card => !!card.run);
  return (
    <div className="lesson-start" ref={root} role="group" aria-label={task ? 'Ways to start this task' : 'Ways to start this lesson'}>
      <div className="lesson-start__head">
        <span className="lesson-start__kicker">Or start with</span>
        <button type="button" className="lesson-start__hide" onClick={() => setLessonStartHidden(true)} title="You can bring them back in Settings, Teaching">Hide these</button>
      </div>
      {cards.length > 0 && <div className="lesson-start__cards">
        {cards.map(card => <button type="button" key={card.key} className={'lesson-start__card is-' + card.key} onClick={choose(card.run!)}>
          <span className="lesson-start__icon" aria-hidden="true">{card.icon}</span>
          <span><strong>{card.title}</strong><small>{card.detail}</small></span>
        </button>)}
      </div>}
      <div className="lesson-start__pills">
        <span>Or add one now:</span>
        {PILLS.filter(p => COMMANDS.some(c => c.key === p.key)).map(p => <button type="button" key={p.key} className="lesson-start__pill" onClick={() => add(p.key)}>{p.label}</button>)}
      </div>
      <p className="lesson-start__slash"><kbd>/</kbd> adds any question type or activity where the cursor is.</p>
    </div>
  );
}
