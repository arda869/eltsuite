import { useEffect, useState } from 'react';
import { OnPage } from './OnPage';
import { fileTalk, type FileTalk } from './fileNotes';
import { joinLines, keepUnsent, scrollerOf, unsentIn, type Box, type Note, type Place } from './model';

// The comments of a lesson file on the words of its tasks. A comment keeps its task, its words and which of the same
// words in the task it is about, so it finds them again as the task is edited. For flashcards and minigames, which have
// no words of their own on the page to comment on, it only draws the conversation opened from the list.

export type LessonTaskNow = { id: string; title: string };
let now: LessonTaskNow | null = null;
const TASK = 'll:comment-task';
/** Opens a task of the lesson, from a comment on it. */
export const OPEN_TASK = 'll:comment-open-task';
/** The task on the screen, told by the lesson editor. */
export function setLessonTask(t: LessonTaskNow | null) { if (now?.id === t?.id && now?.title === t?.title) return; now = t; window.dispatchEvent(new Event(TASK)); }
export const currentLessonTask = () => now;

const BODY = '.frame-inner .frame-body', OURS = 'button, select, input, textarea, [role=menu], [role=toolbar], .cx-layer, .q-num, .reveal-ans, .ProseMirror-gapcursor';
const textsIn = (root: HTMLElement) => { const out: Text[] = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(OURS) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n as Text); return out; };
// The task's words as one line, with every run of spaces as one, and where each letter is.
function wordsOf(root: HTMLElement) {
  let all = ''; const at: [Text, number][] = []; let block: Element | null = null;
  for (const t of textsIn(root)) {
    const b = t.parentElement!.closest('p, li, td, th, h1, h2, h3, h4, h5, h6, div');
    if (block && b !== block && !all.endsWith(' ')) { all += ' '; at.push([t, 0]); }
    block = b;
    for (let i = 0; i < t.data.length; i++) { const c = /\s/.test(t.data[i]) ? ' ' : t.data[i]; if (c === ' ' && (!all || all.endsWith(' '))) continue; all += c; at.push([t, i]); }
  }
  return { all, at };
}
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
function rangeOf(root: HTMLElement, quote: string, nth = 0): Range | null {
  const { all, at } = wordsOf(root); let i = -1;
  for (let n = 0, from = 0; n <= nth; n++) { const j = all.indexOf(quote, from); if (j < 0) break; i = j; from = j + 1; } // fewer of them now: the last one
  if (i < 0) return null;
  const r = document.createRange(), a = at[i], z = at[i + quote.length - 1];
  r.setStart(a[0], a[1]); r.setEnd(z[0], z[1] + 1); return r;
}
/** Which of the same words in the task the chosen ones are. */
function nthOf(root: HTMLElement, quote: string, chosen: Range) {
  const { all, at } = wordsOf(root); let n = 0;
  for (let j = all.indexOf(quote); j >= 0; j = all.indexOf(quote, j + 1), n++) if (chosen.comparePoint(at[j][0], Math.min(at[j][1] + 1, at[j][0].length)) >= 0) return n;
  return 0;
}

export function LessonNotes({ talk, notes, lesson, open, setOpen }: { talk: FileTalk; notes: Note[]; lesson: boolean; open: string | null; setOpen: (id: string | null) => void }) {
  const [task, setTask] = useState(now), [frame, setFrame] = useState<HTMLElement | null>(null), key = 'file:' + talk.d.id;
  const [draft, setDraft] = useState<{ n: number; quote: string; nth: number; task: LessonTaskNow } | null>(null), [text, setNow] = useState(() => unsentIn({ key }, 'draft')), [chosen, setChosen] = useState<{ quote: string; nth: number; line: Box } | null>(null);
  const setText = (t: string) => { keepUnsent({ key }, 'draft', t); setNow(t); };
  useEffect(() => { const f = () => setTask(now); f(); window.addEventListener(TASK, f); return () => window.removeEventListener(TASK, f); }, []);
  useEffect(() => { if (!lesson) return; const f = () => setFrame(document.querySelector<HTMLElement>('.frame-inner')); f(); const t = window.setInterval(f, 500); return () => window.clearInterval(t); }, [lesson]);
  // The editor has the task twice, to write in and to look at: the one on the screen.
  const body = () => document.querySelector<HTMLElement>(`${BODY} .lesson-task-surface.is-editing > .lesson-task-surface__editor, ${BODY} .lesson-task-surface:not(.is-editing) > .lesson-task-surface__preview`) ?? document.querySelector<HTMLElement>(BODY);
  useEffect(() => {
    if (!frame || !talk.canWrite) return;
    const f = () => {
      if (document.activeElement?.closest?.('.cx-layer')) return;
      const s = window.getSelection(), root = body(), quote = flat(s?.toString() ?? '').slice(0, 160);
      if (!s?.rangeCount || s.isCollapsed || !quote || !root?.contains(s.getRangeAt(0).commonAncestorContainer) || s.anchorNode?.parentElement?.closest(OURS)) return setChosen(null);
      const nth = nthOf(root, quote, s.getRangeAt(0)), r = rangeOf(root, quote, nth), line = r && joinLines(r.getClientRects())[0];
      setChosen(line ? { quote, nth, line } : null);
    };
    document.addEventListener('selectionchange', f);
    return () => document.removeEventListener('selectionchange', f);
  }, [frame, talk.canWrite]);
  const begin = () => { if (chosen && task) { setDraft({ n: Date.now(), quote: chosen.quote, nth: chosen.nth, task }); setOpen(null); } };
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === 'KeyM' && chosen) { e.preventDefault(); begin(); } }; document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); });
  const { people, post, acts } = fileTalk(talk, () => undefined), by = new Map(talk.list.map((c) => [c.id, c]));
  const words = (quote?: string, nth?: number): Box[] => { const root = quote && frame ? body() : null, r = root ? rangeOf(root, quote!, nth) : null; return r ? joinLines(r.getClientRects()) : []; };
  const place: Place = {
    key, me: { id: talk.me.uid, name: talk.me.name }, people, light: true, notes, ...acts,
    draft, text, setText, cancel: () => { setDraft(null); setText(''); },
    send: (t) => { const d = draft!; setDraft(null); setText(''); setChosen(null); void post(t, { task: { id: d.task.id, title: d.task.title.slice(0, 120) }, quote: d.quote, nth: d.nth }).then((ok) => { if (!ok) { setDraft(d); setText(t); } }); },
    chosen: !draft && chosen && task ? chosen.line : null, begin, open, setOpen,
    linesOf: (id) => { if (!lesson) return []; const c = id === 'draft' ? draft : by.get(id); return c?.task && c.task.id === task?.id ? words(c.quote, c.nth) : []; },
    ground: () => {
      const root = frame ?? document.body, sheet = root.getBoundingClientRect(), words = body(), text = (words?.querySelector('.ProseMirror, .task-body') ?? words ?? root).getBoundingClientRect(), panel = document.querySelector('.fcm')?.getBoundingClientRect(), side = document.querySelector('.lesson-layout > .task-side, .sh-right')?.getBoundingClientRect();
      const right = Math.min(panel?.left ?? 1e5, side?.width && side.left > text.left + 200 ? side.left : 1e5, document.documentElement.clientWidth);
      return { sheet, text, limit: Math.min(right, document.documentElement.clientWidth), view: { right: right - 8 } };
    },
    typing: {}, setTyping: () => {}, back: () => {},
  };
  return <OnPage place={place} host={frame ?? document.body} scroller={scrollerOf(frame)} />;
}
