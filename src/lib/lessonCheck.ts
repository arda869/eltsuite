import type { JSONContent } from '@tiptap/react';
import { questionIds, scoreQuestion, splitKey, type KeyEntry } from './questions';
import { configFromNode, validateActivity } from '../communicative/model';
import { miniNeeds } from '../minigames/needs';

// Tools → Check this lesson: only what a teacher would agree is wrong. Never style. Pure: test/lesson-check.test.mjs.
// The words for pictures (alt text) and headings belong to Check accessibility.

export type CheckTask = { id: string; title: string; instructions: string; content: JSONContent | null; section?: boolean; /** Learners’ answers are marked by the site in this task. */ marked: boolean; /** It has exam mode, with or without a time limit. */ exam?: { minutes: number | null } | null };
/** Where the element is: its own id, else the way to it from the top of the task. */
export type Place = { id?: string; path: number[] };
export type Found = { key: string; taskId: string; title: string; fix: string; text?: string; at?: Place };
export type Source = { taskId: string; what: 'sound' | 'video' | 'picture'; space: string; /** A saved sound or video, a picture kept with the class (“media:…”), or a web address. */ ref: string; at: Place; text?: string };

export const wordsIn = (n: JSONContent | null | undefined): string => !n ? '' : n.type === 'hardBreak' ? ' ' : (n.text ?? '') + (n.content ?? []).map(wordsIn).join(n.type === 'doc' ? ' ' : '');
const cut = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 60).trimEnd() + '…' : t; };
/** Nothing in it but empty lines. */
const nothingIn = (c: JSONContent | null | undefined) => !c || (c.content ?? []).every((n) => n.type === 'paragraph' && !wordsIn(n).trim() && (n.content ?? []).every((x) => x.type === 'text' || x.type === 'hardBreak'));

type Seen = { node: JSONContent; at: Place; line: string };
function everyNode(content: JSONContent | null | undefined, take: (s: Seen) => void) {
  const walk = (n: JSONContent, path: number[], line: string) => {
    const here = n.type === 'paragraph' || n.type === 'heading' ? wordsWithGaps(n) : line;
    if (path.length) take({ node: n, at: { ...(typeof n.attrs?.id === 'string' && n.attrs.id ? { id: n.attrs.id } : {}), path }, line: here });
    n.content?.forEach((c, i) => walk(c, [...path, i], here));
  };
  if (content) walk(content, [], '');
}
const GAPS = ['gap', 'dropgap', 'choice'];
const wordsWithGaps = (n: JSONContent): string => GAPS.includes(n.type ?? '') ? '___' : n.type === 'hardBreak' ? ' ' : (n.text ?? '') + (n.content ?? []).map(wordsWithGaps).join('');

const filled = (v: unknown) => typeof v === 'string' && !!v.trim();
const NO_ANSWER: Record<string, [string, string]> = {
  gap: ['A gap has no answer', 'Click the gap and type the answer.'],
  dropgap: ['A gap has no answer', 'Click the gap and type the answer.'],
  mcq: ['A question has no right answer', 'Mark the right option.'],
  choice: ['A question has no right answer', 'Mark the right option.'],
  order: ['A word order question has no sentence', 'Type the sentence in the right order.'],
  match: ['A matching question has no pairs', 'Type both sides of each pair.'],
  clock: ['A clock has no right time', 'Set the time learners should show.'],
};
// Marked by the teacher, or by a tool of its own.
const NOT_KEYED = new Set(['writing', 'reflect', 'upload', 'pronunciation', 'tt', 'miniGame']);

/** What a question lacks, if anything: its own words for it. */
function lacks(node: JSONContent, key: KeyEntry | undefined): [string, string] | null {
  const a = node.attrs ?? {}, kind = node.type ?? '';
  if (a.noCorrectAnswer === true || key?.ungraded || NOT_KEYED.has(kind)) return null;
  if (kind === 'calendar' && a.pair) return null;
  let max = 0;
  try { max = scoreQuestion(key, undefined).max; } catch { return null; }
  if (max === 0) return NO_ANSWER[kind] ?? ['A question has no answer', 'Click the question and add the right answer.'];
  if (kind === 'match') {
    const pairs = (a.pairs ?? []) as { left?: string; right?: string }[];
    return pairs.some((p) => filled(p.left) !== filled(p.right)) ? ['A pair has only one side', 'Type the missing side, or delete the pair.'] : null;
  }
  if (kind !== 'pq' || key?.kind !== 'pack') return null;
  const k = key.k as { map?: number[]; range?: number[]; fixes?: string[]; unnamed?: unknown[] };
  if (a.kind === 'fix') return !k.range?.length ? ['The mistake to find isn’t in the sentence', 'Choose the wrong words in the sentence again.'] : !k.fixes?.length ? ['A mistake has no correction', 'Type the right words.'] : null;
  if (a.kind === 'label' && k.unnamed?.length) return ['A point on a picture has no label', 'Type the label, or delete the point.'];
  if (a.kind === 'gapped' && k.map?.some((m) => m < 0)) return ['A gap in a text has no answer', 'Type the answer for the gap.'];
  if (a.kind === 'matching' && k.map?.some((m) => !(m >= 0))) return ['A line has no right answer', 'Choose the right match for the line.'];
  if (a.kind === 'pairs' && k.map?.some((m) => m < 0)) return ['A pair has no right answer', 'One of the choices must be the word that is said.'];
  return null;
}

/** Everything that can be seen without asking for a sound or a picture. */
export function checkTasks(tasks: CheckTask[], exam?: { minutes: number | null; test?: boolean } | null): Found[] {
  const out: Found[] = [];
  const real = tasks.filter((t) => !t.section);
  if (exam && !exam.test && !exam.minutes && real.length) out.push({ key: 'exam', taskId: real[0].id, title: 'This exam has no time limit', fix: 'Set the time limit under Exam, in the settings on the right.' });
  for (const t of real) {
    const add = (key: string, title: string, fix: string, at?: Place, text?: string) => out.push({ key: `${t.id}:${key}`, taskId: t.id, title, fix, ...(text ? { text: cut(text) } : {}), ...(at ? { at } : {}) });
    if (!exam && t.exam && !t.exam.minutes) add('exam', 'This exam has no time limit', 'Set the time limit under Exam, in the settings on the right.');
    if (!t.content) continue; // still on its way
    if (nothingIn(t.content)) { if (!t.instructions.trim()) add('empty', 'This task is empty', 'Add something for learners to do, or delete the task.'); continue; }
    const questions = new Set(t.marked ? questionIds(t.content).map((q) => q.id) : []), key = t.marked ? splitKey(t.content, true).key : {};
    everyNode(t.content, ({ node, at, line }) => {
      const id = at.id, own = id ?? at.path.join('.');
      if (id && questions.has(id)) {
        const lack = lacks(node, key[id]);
        if (lack) add(own + ':answer', lack[0], lack[1], at, line || wordsOf(node));
      }
      if (node.type === 'communicativeActivity' && !node.attrs?.sealed) {
        const c = configFromNode(node), needs = validateActivity(c).filter((i) => i.field !== 'id');
        if (needs.length) add(own + ':ready', 'An activity isn’t ready to play', needs[0].message, at);
      }
      if (node.type === 'miniGame' && node.attrs?.mini) { const needs = miniNeeds(node.attrs.mini); if (needs) add(own + ':ready', 'A minigame isn’t ready to play', needs, at); }
      if (node.type === 'askSurvey' && !node.attrs?.survey) add(own + ':ready', 'No survey has been chosen', 'Choose one of your surveys in the settings, or delete the empty survey.', at);
      if (node.type === 'flashDeck' && !(node.attrs?.deck?.cards ?? []).length) add(own + ':ready', 'A flashcard set has no cards', 'Choose a set, or add cards.', at);
    });
  }
  return out;
}
const wordsOf = (n: JSONContent) => { const a = n.attrs ?? {}, d = a.data ?? {}; return [a.prompt, a.sentence, d.sentence, d.before, d.text, d.instruction, wordsIn(n)].find(filled) as string ?? ''; };

/** The sounds, videos and pictures to try, and the ones where nothing has been chosen yet. */
export function sourcesIn(tasks: CheckTask[], home: string): { empty: Found[]; try: Source[] } {
  const empty: Found[] = [], out: Source[] = [];
  for (const t of tasks) if (!t.section && t.content) everyNode(t.content, ({ node, at }) => {
    const a = node.attrs ?? {}, own = at.id ?? at.path.join('.');
    const picture = (src: unknown, text?: string) => { if (typeof src === 'string' && /^(media:|https?:)/.test(src)) out.push({ taskId: t.id, what: 'picture', space: home, ref: src, at, ...(text ? { text } : {}) }); };
    if (node.type === 'media' || node.type === 'inlineMedia') {
      const what = a.kind === 'video' ? 'video' : 'sound';
      if (a.media) out.push({ taskId: t.id, what, space: a.space || home, ref: a.media, at, ...(filled(a.title) ? { text: a.title } : {}) });
      else empty.push({ key: `${t.id}:${own}:source`, taskId: t.id, title: what === 'video' ? 'No video has been chosen' : 'No sound has been chosen', fix: `Choose a ${what}, or delete the empty player.`, at });
    }
    if (['picture', 'image'].includes(node.type ?? '')) { if (a.src) picture(a.src, a.alt); else if (!a.generatedBrief) empty.push({ key: `${t.id}:${own}:source`, taskId: t.id, title: 'No picture has been chosen', fix: 'Choose a picture, or delete the empty picture box.', at }); }
    if (node.type === 'textBox' || node.type === 'textBoxPart') picture(a.src);
    if (node.type === 'pq' && a.kind === 'label') picture(a.data?.image);
    for (const p of [a.picture, a.matchPicture]) if (p && typeof p === 'object') picture(p.src, p.alt);
    if (node.type === 'miniGame') for (const i of a.mini?.items ?? []) for (const p of [...(i?.p ?? []), ...(i?.cp ?? [])]) picture(p, i.w);
  });
  return { empty, try: out };
}
export const sourceKey = (s: Pick<Source, 'space' | 'ref'>) => `${s.space}/${s.ref}`;
const GONE: Record<Source['what'], string> = {
  sound: 'The recording may have been deleted. Add the recording again, or delete the player from the task.',
  video: 'The video may have been deleted. Add the video again, or delete the player from the task.',
  picture: 'The picture may have been deleted. Add the picture again, or delete the picture from the task.',
};
export const brokenSource = (s: Source): Found => ({ key: `${s.taskId}:${s.at.id ?? s.at.path.join('.')}:${s.ref.slice(-40)}`, taskId: s.taskId, title: s.what === 'sound' ? 'A sound won’t open' : s.what === 'video' ? 'A video won’t open' : 'A picture won’t open', fix: GONE[s.what], at: s.at, ...(s.text ? { text: cut(s.text) } : {}) });

/** In the lesson's order, each thing once. */
export function inLessonOrder(found: Found[], tasks: CheckTask[]): Found[] {
  const n = new Map(tasks.map((t, i) => [t.id, i])), seen = new Set<string>();
  const place = (a: Found, b: Found) => { const p = a.at?.path ?? [-1], q = b.at?.path ?? [-1]; for (let i = 0; i < Math.max(p.length, q.length); i++) { const d = (p[i] ?? -1) - (q[i] ?? -1); if (d) return d; } return 0; };
  return found.filter((f) => !seen.has(f.key) && !!seen.add(f.key)).sort((a, b) => (n.get(a.taskId) ?? 0) - (n.get(b.taskId) ?? 0) || place(a, b));
}
