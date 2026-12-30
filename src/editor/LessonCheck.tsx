import { settingsWords } from '../lib/useMedia';
import { useEffect, useRef, useState } from 'react';
import { arrayUnion, doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { db } from '../lib/firebase';
import { lessonBase } from '../lib/tasks';
import { wholeContent } from '../lib/wholeLesson';
import { audioUrl, mediaDoc } from '../lib/media';
import { youTubeId } from '../lib/archive';
import { WinCloseIcon, showToast } from '../components/Window';
import { PhoneSheet, usePhone } from '../components/phone';
import { tapWords } from '../lib/tapWords';
import { brokenSource, checkTasks, inLessonOrder, sourceKey, sourcesIn, type CheckTask, type Found, type Place, type Source } from '../lib/lessonCheck';
import type { Spot } from '../lib/lessonFind';
import '../collab/document-windows.css';

// Tools → Check this lesson (lib/lessonCheck.ts): everything in the lesson that isn't ready, in the pane at the right,
// over the settings of the element it goes to. Nothing runs until it is opened, and it never stands in the way of teaching.

type Row = { id: string; title: string; instructions?: string; content?: JSONContent | null; kind?: string; exam?: { minutes: number | null } | null; afterCheck?: string };
export type CheckedLesson = {
  classId: string; itemId: string; /** Where its sounds and pictures are kept. */ home: string;
  tasks: Row[]; /** The task being written, as it is now. */ open: { id: string; title: string; instructions: string; content: JSONContent | null } | null;
  /** This kind of lesson marks answers. */ marks: boolean; exam: { minutes: number | null } | null;
  number: (id: string) => number; canEdit: boolean; goTo: (taskId: string, at?: Place) => void;
};
const dismissedRef = (classId: string, itemId: string) => doc(db, ...lessonBase(classId, itemId), 'private', 'check');

export function useLessonCheck(lesson: CheckedLesson) {
  const [open, setOpen] = useState(false);
  return { open: () => setOpen(true), close: () => setOpen(false), panel: open && <LessonCheckPanel lesson={lesson} onClose={() => setOpen(false)} /> };
}

// Whether a sound or a picture is there. A bad connection is not a fault in the lesson, so it counts as fine.
const tried = new Map<string, Promise<boolean>>();
function works(s: Source): Promise<boolean> {
  const key = sourceKey(s);
  if (!tried.has(key)) tried.set(key, trying(s).then((ok) => { if (!ok) window.setTimeout(() => tried.delete(key), 4000); return ok; }, () => { tried.delete(key); return true; }));
  return tried.get(key)!;
}
const loads = (tag: 'img' | 'audio' | 'video', url: string) => new Promise<boolean>((res) => {
  const done = (ok: boolean) => { window.clearTimeout(late); if (tag !== 'img') el.removeAttribute('src'); res(ok || !navigator.onLine); };
  const late = window.setTimeout(() => done(true), 15000); // slow isn't broken
  const el = document.createElement(tag);
  el.onerror = () => done(false);
  if (el instanceof HTMLMediaElement) { el.preload = 'metadata'; el.onloadedmetadata = () => done(true); } else el.onload = () => done(true);
  el.src = url;
});
async function trying(s: Source): Promise<boolean> {
  if (s.what === 'picture') return s.ref.startsWith('media:') ? !!(await audioUrl(s.space, s.ref.slice(6))) : loads('img', s.ref);
  const saved = await getDoc(mediaDoc(s.space, s.ref));
  if (!saved.exists()) return false;
  const m = saved.data() as { kind?: string; url?: string; coming?: number; video?: boolean };
  if (m.coming || m.kind !== 'link') return true;
  if (!m.url) return false;
  return youTubeId(m.url) ? true : loads(m.video ? 'video' : 'audio', m.url);
}

function LessonCheckPanel({ lesson, onClose }: { lesson: CheckedLesson; onClose: () => void }) {
  const { classId, itemId, home, tasks, open, marks, exam, number, canEdit, goTo } = lesson;
  const [found, setFound] = useState<Found[] | null>(null);
  const [part, setPart] = useState(false); // some of it couldn't be read
  const [dismissed, setDismissed] = useState<string[]>([]);
  const box = useRef<HTMLElement>(null), phone = usePhone();
  useEffect(() => { if (!phone) box.current?.querySelector<HTMLElement>('button')?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onSnapshot(dismissedRef(classId, itemId), (s) => setDismissed((s.data()?.dismissed as string[]) ?? []), () => {}), [classId, itemId]);
  // A moment after the last change, so typing isn't slowed.
  useEffect(() => {
    let gone = false;
    const run = async () => {
      let missed = false;
      const list = await Promise.all(tasks.map(async (t): Promise<CheckTask> => {
        const now = open?.id === t.id ? open : null, one = { id: t.id, title: now?.title ?? t.title, instructions: now?.instructions ?? t.instructions ?? '', section: t.kind === 'section', marked: marks && t.afterCheck !== 'none', exam: t.exam ?? null };
        if (now || one.section || !t.content) return { ...one, content: now ? now.content : one.section ? null : t.content === undefined ? null : t.content ?? null };
        try { return { ...one, content: await wholeContent(classId, itemId, { id: t.id, content: t.content }) }; } catch { missed = true; return { ...one, content: null, marked: false }; }
      }));
      if (gone) return;
      const seen = checkTasks(list, exam), { empty, try: sources } = sourcesIn(list, home);
      const show = (more: Found[]) => { if (!gone) setFound(inLessonOrder([...seen, ...empty, ...more], list)); };
      if (!sources.length) show([]);
      const broken = (await Promise.all(sources.map(async (s) => ((await works(s)) ? [] : [brokenSource(s)])))).flat();
      if (gone) return;
      show(broken); setPart(missed);
    };
    const t = window.setTimeout(() => void run().catch((e) => { console.error(e); if (!gone) setPart(true); }), found ? 500 : 0);
    return () => { gone = true; window.clearTimeout(t); };
  }, [tasks, open?.id, open?.content, open?.instructions, open?.title, marks, exam?.minutes, !!exam, classId, itemId, home]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (next: unknown) => void setDoc(dismissedRef(classId, itemId), { dismissed: next }, { merge: true }).catch(() => showToast('We couldn’t save that just now. Check your connection and try again.'));
  const left = (found ?? []).filter((f) => !dismissed.includes(f.key)), hidden = (found ?? []).length - left.length;
  const many = tasks.filter((t) => t.kind !== 'section').length > 1;
  const all = <>
    <p className="document-check-summary" role="status">{!found ? part ? 'We couldn’t check the lesson just now. Check your connection, then open this again.' : 'Checking…' : left.length ? `${left.length} ${left.length === 1 ? 'thing' : 'things'} to look at. You can still teach the lesson as it is.` : part ? 'Nothing to fix in the tasks we could read. Check your connection, then open this again.' : 'Nothing to fix.'}</p>
    {left.length > 0 && <ul className="document-check-list">
      {left.map((f) => (
        <li key={f.key} className="document-check-item">
          {many && <small>{`Task ${number(f.taskId) || ''}`.trim()}{(open?.id === f.taskId ? open.title : tasks.find((t) => t.id === f.taskId)?.title)?.trim() ? ` · ${(open?.id === f.taskId ? open.title : tasks.find((t) => t.id === f.taskId)?.title)?.trim()}` : ''}</small>}
          <strong>{f.title}</strong>
          <span>{settingsWords(tapWords(f.fix))}</span>
          {f.text && <q>{f.text}</q>}
          <span className="document-check-actions">
            <button type="button" onClick={() => { if (phone) onClose(); goTo(f.taskId, f.at); }}>Show me</button>
            {canEdit && <button type="button" onClick={() => { save(arrayUnion(f.key)); box.current?.querySelector<HTMLElement>('.win-x')?.focus(); }}>Dismiss</button>}
          </span>
        </li>
      ))}
    </ul>}
    {hidden > 0 && <p className="document-check-note">{hidden === 1 ? '1 message' : `${hidden} messages`} dismissed. {canEdit && <button type="button" onClick={() => save([])}>Show the {hidden === 1 ? 'message' : 'messages'} again</button>}</p>}
  </>;
  if (phone) return <PhoneSheet title="Check this lesson" clear className="doc-sheet is-document-check" onClose={onClose}><section ref={box} className="document-check lesson-check">{all}</section></PhoneSheet>;
  return <section ref={box} className="document-find document-check lesson-check" role="dialog" aria-label="Check this lesson" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
    <div className="document-find-heading"><strong>Check this lesson</strong><button type="button" className="win-x" aria-label="Close the lesson check" data-tip="Close" onClick={onClose}><WinCloseIcon /></button></div>
    {all}
  </section>;
}

/** Where an element of a task is in its editor: by its id, else by its place. Below 0 when it isn't there. */
export function placeInDoc(d: Editor['state']['doc'], at: Place): number {
  let pos = -1;
  if (at.id) d.descendants((n, p) => { if (pos < 0 && n.attrs.id === at.id) pos = p; return pos < 0; });
  if (pos >= 0 || !at.path.length) return pos;
  let node = d, p = 0;
  for (const [depth, i] of at.path.entries()) {
    if (i >= node.childCount) return -1;
    if (depth) p++;
    for (let k = 0; k < i; k++) p += node.child(k).nodeSize;
    node = node.child(i);
  }
  return p;
}
const middle = (el: Element | null | undefined) => el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
/** Selects an element of the open task and brings it to the middle. */
export function selectPlace(editor: Editor, at?: Place) {
  const { doc: d } = editor.state, pos = at ? placeInDoc(d, at) : -1, node = pos < 0 ? null : d.nodeAt(pos);
  if (!node) { editor.commands.focus(); return; }
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.isSelectable(node) ? NodeSelection.create(d, pos) : TextSelection.near(d.resolve(pos + 1))));
  editor.view.focus();
  const dom = editor.view.nodeDOM(pos);
  middle(dom instanceof Element ? dom : dom?.parentElement);
}
/** Where a match in a line is in its editor: a letter is one place, a gap or a picture as many as it takes. */
export function spanInDoc(d: Editor['state']['doc'], spot: Pick<Spot, 'path' | 'from' | 'to'>): { from: number; to: number } | null {
  const pos = placeInDoc(d, { path: spot.path }), line = pos < 0 ? null : d.nodeAt(pos);
  if (!line?.isTextblock) return null;
  const at: number[] = [];
  line.forEach((n, o) => { for (let i = 0; i < (n.isText ? n.nodeSize : 1); i++) at.push(pos + 1 + o + i); });
  return spot.from < at.length && spot.to - 1 < at.length ? { from: at[spot.from], to: at[spot.to - 1] + 1 } : null;
}
/** Marks a match on the page. The keyboard stays in the Find window. */
export function showSpot(editor: Editor | null, frame: HTMLElement | null, spot: Spot | null) {
  const marks = (globalThis.CSS as { highlights?: Map<string, unknown> } | undefined)?.highlights;
  marks?.delete('lesson-find');
  document.querySelector('.task-title.is-found')?.classList.remove('is-found');
  if (!spot) return;
  const mark = (range: Range | null, el: Element | null | undefined) => { if (range && marks && typeof Highlight !== 'undefined') marks.set('lesson-find', new Highlight(range)); middle(el); };
  if (spot.where === 'title') { const input = frame?.querySelector('.task-title'); input?.classList.add('is-found'); return middle(input); }
  const own = spot.where === 'instruction' ? (frame?.querySelector('.instr-editor') as (Element & { editor?: Editor }) | null)?.editor ?? null : editor;
  if (!own || own.isDestroyed) return;
  const d = own.state.doc;
  if (spot.where === 'field') {
    const pos = placeInDoc(d, { path: spot.path }), dom = pos < 0 ? null : own.view.nodeDOM(pos), el = dom instanceof Element ? dom : null;
    if (!el) return;
    const range = document.createRange(), words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    range.selectNodeContents(el);
    for (let n = words.nextNode(); n; n = words.nextNode()) { const i = (n.nodeValue ?? '').indexOf(spot.text); if (i >= 0) { range.setStart(n, i); range.setEnd(n, i + spot.text.length); break; } }
    return mark(range, el);
  }
  const span = spanInDoc(d, spot.path.length ? spot : { ...spot, path: [0] });
  if (!span) return;
  if (spot.where === 'text') own.view.dispatch(own.state.tr.setSelection(TextSelection.create(d, span.from, span.to)));
  const a = own.view.domAtPos(span.from, 1), b = own.view.domAtPos(span.to, -1), range = document.createRange();
  range.setStart(a.node, a.offset); range.setEnd(b.node, b.offset);
  mark(range, a.node instanceof Element ? a.node : a.node.parentElement);
}
