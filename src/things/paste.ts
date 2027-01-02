import { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import { showDone } from '../components/UndoToast';
import { showToast } from '../components/Window';
import type { AddHost } from '../editor/addCatalogue';
import { copying } from '../lib/fileJobs';
import { LEARN, MAIN } from '../lib/site';
import type { Place, Put, Lesson } from '../lessons/plainTasks';
import { cantGo, keyOf, takes, type Has, type Spot } from './places';
import { follow, linkAt, putElements } from './insert';
import { gameTaking } from './gamePaste';
import { takeWith } from './listen';
import { inSentence, isWhole, oneOf, readThing, thingInLink, type Thing } from './thing';

// Pasting something that was copied with “Copy to paste later”, or a link to it. It is heard before
// any editor sees it (listen.ts): a place says once what it is (usePasteThings), and what it takes is what its Add window offers.
// Everything else that is pasted goes on as it always did.

type Taker = { editor: Editor; host: AddHost; /** Where its pictures and sounds are kept. */ space: string; uid: string; /** The keys that go beside a box, never in it. */ topOnly?: (key: string) => boolean; /** Text shared with others: starts a new step in its own Undo. */ step?: () => void; /** The task it writes. */ task?: { classId: string; itemId: string } };
const editors = new Map<Element, () => Taker | null>();
type LessonTaker = { can: () => boolean; uid: string; lesson: () => Lesson; place: () => Promise<Place>; done: (put: Put) => void; /** The open task. */ open: () => string };
let lesson: LessonTaker | null = null;
let has: Has = () => false;
/** The commands there are for each place (editor/TaskEditor, collab/docKit), told once so that nothing here loads them. */
const known = new Map<AddHost, () => { key: string }[]>();
export const commandsFor = (host: AddHost, list: () => { key: string }[]) => { known.set(host, list); has = (h, k) => !!known.get(h === 'message' ? 'lesson' : h)?.().some((c) => c.key === k); };

export function usePasteThings(editor: Editor | null, get: () => Omit<Taker, 'editor'> | null) {
  const now = useRef(get); now.current = get;
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const el = editor.view.dom;
    editors.set(el, () => { const t = editor.isEditable ? now.current() : null; return t && { ...t, editor }; });
    return () => void editors.delete(el);
  }, [editor]);
}
/** The lesson that is open: it takes whole tasks, and anything pasted when nothing is being written. */
export function useLessonPaste(get: () => LessonTaker) {
  const now = useRef(get); now.current = get;
  useEffect(() => {
    const mine: LessonTaker = { can: () => now.current().can(), get uid() { return now.current().uid; }, lesson: () => now.current().lesson(), place: () => now.current().place(), done: (p) => now.current().done(p), open: () => now.current().open() };
    lesson = mine;
    return () => { if (lesson === mine) lesson = null; };
  }, []);
}

/** Nothing was pasted, and why. */
const refuse = (text: string) => showToast(text, true);
const cantOpen = (kind?: Thing['kind']) => (kind ? `We couldn’t open the ${inSentence(kind)}. The ${inSentence(kind)} may be deleted, or not shared with you.` : 'You don’t have access to this link, so only the link was pasted.');
const notNow = (kind: Thing['kind']) => `We couldn’t paste the ${inSentence(kind)}. Check your connection and try again.`;
/** Work that takes a moment shows in the panel at the bottom right, like other copies, and can be tried again there. */
async function shown(name: string, work: () => Promise<() => void>, sorry: string) {
  const first = work();
  let waiting: Promise<() => void> | null = first;
  const quick = await Promise.race([first.then((put) => ({ put }), (e: unknown) => ({ e })), new Promise<null>((r) => window.setTimeout(() => r(null), 700))]);
  if (quick && 'put' in quick) return quick.put();
  if (quick) { console.error(quick.e); return refuse(sorry); }
  let then = () => {};
  await copying(name, async () => { const p = waiting ?? work(); waiting = null; then = await p; return ''; }, () => then(), sorry);
}

/** New tasks in the open lesson. */
async function intoLesson(t: Thing, l: LessonTaker) {
  const { findThing, tasksInto } = await import('./bring');
  const f = await findThing(t.from, l.uid, t).catch(() => undefined);
  if (f === undefined) return refuse(notNow(t.kind));
  if (!f || f === 'closed') return refuse(cantOpen(t.kind));
  await shown(f.thing.name, async () => { const put = await tasksInto(f, l.uid, l.lesson(), await l.place()); return () => l.done(put); }, notNow(t.kind));
}
/** The elements where the cursor is. */
async function intoText(t: Thing, to: Taker) {
  const { editor } = to, { from, to: end } = editor.state.selection, spot = follow(editor, from, end), task = lesson?.open();
  try {
    const { elementsOf, findThing, noteUse } = await import('./bring');
    const f = await findThing(t.from, to.uid, t).catch(() => undefined);
    if (f === undefined) return refuse(notNow(t.kind));
    if (!f || f === 'closed') return refuse(cantOpen(t.kind));
    await shown(f.thing.name, async () => {
      const made = await elementsOf(f, to.uid, to.space);
      return () => {
        if (editor.isDestroyed || !editor.isEditable) return refuse(`The ${inSentence(t.kind)} wasn’t pasted, because the task was closed. Open the task, then paste again.`);
        const last = editor.state.doc.content.size; // tried again later, the text may be shorter
        if (!putElements(editor, Math.min(spot.at.from, last), Math.min(spot.at.to, last), made.content, !!to.topOnly?.(keyOf(t.kind)), to.step)) return refuse(cantGo(t.kind, 'field', has));
        editor.view.focus();
        if (to.task && task) void noteUse(f, { ...to.task, taskId: task, nodeId: made.nodeId });
        if (t.kind === 'talk' && to.host === 'lesson') showToast('AI conversation pasted. Choose “Let learners start” when you’re ready.');
      };
    }, notNow(t.kind));
  } finally { spot.stop(); }
}

/** The link was pasted as a link. When it leads to something this place takes, that takes the link's place; Undo brings the link back. */
async function fromLink(link: string, from: NonNullable<ReturnType<typeof thingInLink>>, to: Taker, near: number) {
  const { editor } = to, { elementsOf, findThing, noteUse } = await import('./bring'), task = lesson?.open();
  const f = await findThing(from, to.uid).catch(() => undefined);
  // Not something to paste, or no connection: a link is what was asked for.
  if (!f) return;
  if (f === 'closed') return refuse(cantOpen());
  const kind = f.thing.kind;
  if (isWhole(kind) ? to.host !== 'lesson' : !takes(to.host, kind, has)) return;
  await shown(f.thing.name, async () => {
    const made = await elementsOf(f, to.uid, to.space);
    return () => {
      const at = editor.isDestroyed || !editor.isEditable ? null : linkAt(editor.state.doc, link, near);
      if (!at || !made.content.length) return;
      const put = putElements(editor, at.from, at.to, made.content, !!to.topOnly?.(keyOf(kind)), to.step);
      if (!put) return;
      const kept = follow(editor, put.from, put.to);
      if (to.task && task) void noteUse(f, { ...to.task, taskId: task, nodeId: made.nodeId });
      showDone(`${oneOf(kind)} pasted from the link.`, 'Keep the link', () => {
        kept.stop();
        if (editor.isDestroyed || kept.at.gone) return;
        const mark = editor.schema.marks.link?.create({ href: link });
        putElements(editor, kept.at.from, kept.at.to, [{ type: 'paragraph', content: [{ type: 'text', text: link, ...(mark ? { marks: [mark.toJSON()] } : {}) }] }], false, to.step);
      });
    };
  }, notNow(kind));
}

/** Something else is open over the page. */
const covered = (at: Element | null) => !!at?.closest('[role="dialog"], [role="menu"]') || !!document.querySelector('[role="dialog"][aria-modal="true"]');
const WRITES = 'input, textarea, select, .ProseMirror, [contenteditable="true"]';
/** Takes a paste that is one of ours. False: it is anything else, and goes on as usual. */
export function pasteThing(at: Element | null, html: string, text: string, plain = false): boolean {
  const field = at?.closest(WRITES) ?? null, taker = field ? editors.get(field)?.() ?? null : null, copied = readThing(html);
  if (!copied) {
    const from = plain ? null : thingInLink(text, [...new Set([location.origin, MAIN, LEARN])]);
    if (!from) return false;
    if (field) {
      // Words that are chosen become the link, as always.
      if (!taker || !taker.editor.state.selection.empty) return false;
      const near = taker.editor.state.selection.from;
      window.setTimeout(() => void fromLink(text.trim(), from, taker, near), 0);
      return false;
    }
    if (!lesson?.can() || covered(at)) return false;
    const l = lesson;
    void import('./bring').then(({ findThing }) => findThing(from, l.uid)).then((f) => (f === 'closed' ? refuse('You don’t have access to this link, so nothing was pasted.') : f ? intoLesson(f.thing, l) : undefined), () => {});
    return true;
  }
  // A game's words: a flashcard set becomes its lines.
  const game = field && gameTaking(field);
  if (game) { game(copied); return true; }
  const kind = copied.kind, inLesson = !field ? !covered(at) : taker?.host === 'lesson' || !!field.closest('.instr-editor');
  if (lesson && inLesson && (isWhole(kind) || !field)) {
    if (lesson.can()) void intoLesson(copied, lesson); else refuse('This lesson can’t be changed here, so nothing was pasted.');
    return true;
  }
  if (taker && takes(taker.host, kind, has)) { void intoText(copied, taker); return true; }
  const spot: Spot = !field ? 'nowhere' : taker ? taker.host : field.closest('.instr-editor') ? 'instruction' : 'field';
  refuse(cantGo(kind, spot, has));
  return true;
}
takeWith(pasteThing);
