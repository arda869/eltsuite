// Chooses the Interaction of a task nobody has chosen one for (lib/interactionChoice.ts has the rules), and checks one the
// teacher chose. A short while after the writing stops, and when the teacher leaves a task they wrote in: first from its words, here in
// the browser; then, when they don't say, by asking our server (functions/ai/interaction.js), which is sent the task's words
// and nothing else. Nothing waits for it: a task opened in a lesson before there is an answer is done the way its kind
// starts with, and stays that way for the lesson.
import { useEffect, useRef } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/core';
import { app } from './firebase';
import { familyOf, isVariant, type GroupSet } from './groups';
import { activitiesIn, communicativeIn, interactionOf, interactionRule, type Interaction } from './interaction';
import { chooseByWords, enoughToChoose, isGame, isOpen, muchTheSame, saidIn, sketchOf, wordsIn, type InteractionNote } from './interactionChoice';
import { forPartners } from './taskPane';
import { setTaskFlags, type Task } from './tasks';
import { setTaskWay } from './teachCopies';

type Words = { title: string; instructions: string; content: JSONContent | null };
type Answer = { way: Interaction | null; alsoFine?: Interaction[]; sure?: boolean; reason?: string };
export const PAUSE = 4000;
const NOT_KINDS = new Set(['doc', 'text', 'paragraph', 'heading', 'hardBreak', 'bulletList', 'orderedList', 'listItem', 'tableRow', 'tableCell', 'tableHeader', 'blockquote', 'horizontalRule', 'communicativeActivity']);
/** The kinds of thing in a task, by their own names. */
export function kindsIn(content: JSONContent | null | undefined): string[] {
  const found = new Set<string>(activitiesIn(content).map((a) => a.kind));
  const walk = (n: JSONContent) => { if (n.type && !NOT_KINDS.has(n.type)) found.add(n.type); n.content?.forEach(walk); };
  if (content) walk(content);
  return [...found].slice(0, 12);
}
/** What is sent. A part that names a learner in the class is left out whole: the rest is enough to choose from. */
export function toSend(w: Words, names: string[]) {
  const people = names.map((n) => n.trim().toLowerCase().split(/\s+/)[0]).filter((n) => n.length > 1);
  const clear = (text: string) => { const said = new Set(text.toLowerCase().match(/[\p{L}\p{N}’'-]+/gu) ?? []); return people.some((p) => said.has(p) || said.has(`${p}’s`) || said.has(`${p}'s`)) ? '' : text; };
  return { title: clear(w.title.slice(0, 120)), instruction: clear(w.instructions.slice(0, 400)), kinds: kindsIn(w.content), text: clear(wordsIn(w.content).slice(0, 600)), ways: interactionRule(w.content).allowed };
}
const call = httpsCallable<ReturnType<typeof toSend>, Answer>(getFunctions(app, 'us-central1'), 'taskInteraction', { timeout: 15000 });
/** Everything written in it, to see whether it has changed. */
const allOf = (w: Words) => JSON.stringify([w.title, w.instructions, kindsIn(w.content), wordsIn(w.content)]);
// The same words are asked about once while the page is open; the server keeps its answers too.
const asked = new Map<string, Promise<Answer>>();
function ask(w: Words, names: string[]): Promise<Answer> {
  const sent = toSend(w, names), key = JSON.stringify(sent);
  if (!asked.has(key)) asked.set(key, call(sent).then((r) => r.data, () => ({ way: null })));
  return asked.get(key)!;
}

type Input = {
  classId: string; itemId: string; file: boolean;
  /** The teacher can change this lesson, it can be taught live and it isn't an exam. */ on: boolean;
  /** It is taught now, and whether on this screen. */ teaching: boolean; mine: boolean;
  tasks: Task[]; task: Task | undefined; /** What is on this screen for the open task. */ now: Words | null;
  names: string[]; sets: GroupSet[]; learners: string[]; here?: string[]; liveSet?: string | null;
};
export function useChooseInteraction(input: Input) {
  const last = useRef(input);
  last.current = input;
  // Tasks this live lesson has opened: their way is settled, whatever comes back later.
  const opened = useRef(new Set<string>());

  // Pairs for a group activity are made by our server as it starts, so none are made for it here.
  const save = (task: Task, to: Interaction, note: InteractionNote, live: boolean) => {
    const o = last.current;
    return setTaskWay(o.classId, o.itemId, familyOf(o.tasks, task), to, { file: o.file || !live || !!communicativeIn(task.content).length, sets: o.sets, learners: o.learners, here: o.here, liveSet: o.liveSet, chosen: { by: 'auto', note } }).catch(() => {});
  };
  /** The task as it is now, unless it has gone or is being taught. */
  const still = (id: string) => { const o = last.current; return opened.current.has(id) || !o.on ? undefined : o.tasks.find((t) => t.id === id); };
  const settle = async (id: string, w: Words) => {
    const main = still(id);
    if (!main || main.kind === 'section' || main.exam || !w.content || !enoughToChoose(w)) return;
    const of = sketchOf(w), note = main.interactionNote ?? {}, rule = interactionRule(w.content), auto = isOpen(main) || main.interactionBy === 'auto';
    if (auto) {
      const said = chooseByWords(w.content, w.instructions, main);
      if (!isOpen(main) && muchTheSame(note.of, of) && !(forPartners(main) && said && said.way !== main.interaction)) return;
      if (said) return void save(main, said.way, { why: said.why, of, ...(said.pairs ? { pairs: true } : {}) }, false);
      const answer = await ask(w, last.current.names), then = still(id);
      if (!answer.way || !then || !rule.allowed.includes(answer.way) || !(isOpen(then) || then.interactionBy === 'auto')) return;
      return void save(then, answer.way, { why: answer.reason ?? '', of }, false);
    }
    // The teacher's own choice is never changed. It is checked once for these words; what the words say is read by the pane itself.
    if (main.interactionBy !== 'teacher' || !main.interaction || rule.allowed.length < 2 || isGame(w.content) || forPartners(main) || saidIn(w.instructions) || muchTheSame(note.of, of) || muchTheSame(note.kept, of)) return;
    const chose = main.interaction, answer = await ask(w, last.current.names), then = still(id);
    if (!answer.way || then?.interactionBy !== 'teacher' || then.interaction !== chose) return;
    const better = answer.sure === true && answer.way !== chose && !answer.alsoFine?.includes(chose) && rule.allowed.includes(answer.way);
    await setTaskFlags(last.current.classId, last.current.itemId, id, { interactionNote: { of, ...(then.interactionNote?.kept ? { kept: then.interactionNote.kept } : {}), ...(better ? { to: answer.way, toWhy: answer.reason ?? '' } : {}) } }).catch(() => {});
  };

  // The task the teacher opened: after a pause, and at once when they wrote in it and go to another one or leave the lesson.
  // Passing through a task, or deleting another, changes nothing in it.
  const { task, now, on, teaching } = input, main = task ? familyOf(input.tasks, task)[0] ?? task : undefined, id = main?.id ?? '';
  const words = useRef<{ id: string; w: Words } | null>(null);
  words.current = now && id ? { id, w: now } : null;
  const waits = useRef<{ id: string; w: Words; wrote: boolean } | null>(null);
  // The task on this screen, and its words as it opened. One that came up because another was deleted was opened by nobody.
  const visit = useRef({ id: '', item: '', by: true, was: null as string | null });
  const at = visit.current, other = at.item !== input.itemId;
  if (task && (other || at.id !== task.id)) visit.current = { id: task.id, item: input.itemId, by: other || !at.id || input.tasks.some((t) => t.id === at.id), was: null };
  if (now && id) visit.current.was ??= allOf(now);
  useEffect(() => {
    if (!on || teaching || !words.current) return;
    const wrote = visit.current.was !== null && allOf(words.current.w) !== visit.current.was;
    if (!visit.current.by && !wrote) return;
    waits.current = { ...words.current, wrote };
    const t = window.setTimeout(() => { const x = waits.current; waits.current = null; if (x) void settle(x.id, x.w); }, PAUSE);
    return () => window.clearTimeout(t);
  }, [on, teaching, id, now?.title, now?.instructions, now?.content, main?.interactionBy, main?.interaction]); // eslint-disable-line react-hooks/exhaustive-deps
  const before = useRef(id);
  if (before.current !== id) {
    const left = waits.current;
    before.current = id;
    if (left && left.id !== id) { waits.current = null; if (left.wrote) queueMicrotask(() => void settle(left.id, left.w)); }
  }
  useEffect(() => () => { const x = waits.current; waits.current = null; if (x?.wrote) void settle(x.id, x.w); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The lesson starts: what the words say is chosen for every task that has nothing, and the rest are asked about now, so
  // most have an answer before they are opened. One screen does it: the one that teaches.
  const leads = on && teaching && input.mine;
  useEffect(() => {
    if (!teaching) return void opened.current.clear();
    if (!leads) return;
    const o = last.current;
    for (const t of o.tasks) if (t.id !== id && t.kind !== 'section' && !isVariant(t) && isOpen(t)) void settle(t.id, { title: t.title, instructions: t.instructions, content: t.content });
  }, [leads, teaching]); // eslint-disable-line react-hooks/exhaustive-deps
  // A task opened in the lesson with nothing chosen: what its words say, else the way its kind starts with, at once.
  const undecided = leads && !!main && main.kind !== 'section' && !main.exam && isOpen(main);
  useEffect(() => {
    if (!leads || !id) return;
    const first = !opened.current.has(id);
    opened.current.add(id);
    if (!first || !undecided || !main) return;
    const w = words.current?.id === id ? words.current.w : { title: main.title, instructions: main.instructions, content: main.content }, content = w.content ?? main.content;
    const said = chooseByWords(content, w.instructions, main);
    void save(main, said?.way ?? interactionOf({ interaction: null, content }), { why: said?.why ?? 'The lesson had started, so this is the usual way for this kind of task.', of: sketchOf({ ...w, content }), ...(said?.pairs ? { pairs: true } : {}) }, true);
  }, [leads, id, undecided]); // eslint-disable-line react-hooks/exhaustive-deps
}
