import { hasForms, sameForms, type Around } from './shortForms';
import { plainI } from './plainI';
import { mergePack, sameWords, scorePack, splitPack, unheard, type PackKey, type PackKind } from './pack';
// Question types: what is public, what goes into the answer key, and how answers are scored.
import type { JSONContent } from '@tiptap/react';
import { calAnswered, calAttrs, calKeyOf, scoreCalendar, type CalKey, type CalSlot } from './calendar';
import { hasFinished, hasPlayed } from '../minigames/saved';
import { normaliseTime, scoreClock, type ClockKey } from './clock';
import { splitRichWords } from './richWordsKey';
import { heardOf, type HeardAt } from './recordingPart';
import { givesMark } from '../../functions/ai/feedback-choice.js';
import { asksTrainee } from '../training/whoFills';
import { keepPlaces, shownByEntry, shownContent, shownEntry, shownKey, type Kept } from './keptPlaces';

export type KeyEntry = (
  | { kind: 'gap'; answers: string[]; /** Those of the answers that were accepted in learners’ work: they get the mark, and the answer key doesn’t show them. */ also?: string[]; cs?: boolean; /** Only the form the teacher wrote is right, short or long: the teacher is testing that. */ exact?: true; /** Short and long forms count the same here: the words round the gap, worked out from the task (keyWithSame). Never saved. */ around?: Around | null }
  | { kind: 'mcq'; correct: number; optFb?: string[] }
  | { kind: 'multi'; correct: number[]; optFb?: string[] }
  | { kind: 'match'; map: number[]; same?: number[] } // for each left item, the index of the matching right item (as shown); same: options in the same words (pack.ts)
  | { kind: 'drop'; answer: string }
  | { kind: 'order'; answer: string }
  | { kind: 'writing'; model: string }
  | { kind: 'activity'; node: JSONContent } // teacher-only, hydrated from private/activities
  | { kind: 'brief'; brief: Record<string, unknown> } // an asset still to be made: its brief stays teacher-only
  | PackKey
  | CalKey
  | ClockKey
) & { feedback?: string; hint?: string; ungraded?: boolean; /** Read by the teacher, who gives feedback with no mark. */ practise?: boolean; richWords?: Record<string, JSONContent>; kept?: Kept; /** Where its answer is said in a recording of the task. */ heard?: HeardAt }; // richWords: the key's fields with their marks (src/editor/richWords.ts); kept: where its parts are saved (keptPlaces.ts)
export type AnswerKey = Record<string, KeyEntry>;
/** A gap's answers as the answer key says them: without the ones accepted in learners' work, which may be misspelt. */
export const keyAnswers = (g: { answers?: string[] | null; also?: string[] | null }): string[] => { const all = g.answers ?? [], own = all.filter((x) => !g.also?.includes(x)); return own.length ? own : all; };
export type Response = string | number | number[] | JSONContent | null | undefined;
export type Responses = Record<string, Response>;

export const QUESTION_TYPES = ['gap', 'mcq', 'choice', 'match', 'dropgap', 'order', 'writing', 'reflect', 'upload', 'pronunciation', 'pq', 'tt', 'calendar', 'clock', 'miniGame'] as const;
export const isQuestion = (n: JSONContent) => !!n.attrs?.id && !n.attrs?.example && (QUESTION_TYPES as readonly string[]).includes(n.type ?? '') && !(n.type === 'pq' && n.attrs?.kind === 'speaking') && !(n.type === 'tt' && (n.attrs?.mode !== 'complete' || !asksTrainee(n.attrs))) && !(n.type === 'calendar' && (n.attrs?.mode ?? 'read') === 'read') && !(n.type === 'clock' && n.attrs?.mode === 'show') && !(n.type === 'miniGame' && !(n.attrs?.mini?.items ?? []).some((i: { w?: string } | null) => i?.w?.trim())); // a game with no words yet asks nothing
export function questionAcceptsTypedAnswer(type: string): boolean {
 return ['gap','writing','tt','pq:fix','pq:transform','pq:dictation','pq:crossword'].includes(type);
}
export function questionSpellingOverride(content:JSONContent,id:string):boolean {
 if(content.attrs?.id===id)return content.attrs.spellingOverride===true;
 return content.content?.some(n=>questionSpellingOverride(n,id))??false;
}
export function withQuestionSpellingOverride(content:JSONContent,id:string,enabled:boolean):JSONContent {
 return {...content,...(content.attrs?.id===id?{attrs:{...content.attrs,spellingOverride:enabled}}:{}),...(content.content?{content:content.content.map(n=>withQuestionSpellingOverride(n,id,enabled))}:{})};
}

/** The task tests short or long forms themselves (“Write the short form”): only the form in the answer is right. */
export const testsForms = (content: JSONContent): boolean => content.attrs?.exactForms === true || !!content.content?.some(testsForms);
export const withTestsForms = (n: JSONContent, on: boolean): JSONContent => ({ ...n, ...(n.type === 'gap' ? { attrs: { ...n.attrs, exactForms: on } } : {}), ...(n.content ? { content: n.content.map((x) => withTestsForms(x, on)) } : {}) });
/** Whether a gap of the task has an answer with another form at all. */
export const hasShortForms = (n: JSONContent): boolean => (n.type === 'gap' && !n.attrs?.example && hasForms(n.attrs?.answers ?? [])) || !!n.content?.some(hasShortForms);

// Seeded shuffle so a question always appears in the same shuffled order.
export function shuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The same, but never in the order it was given, when there is another one: the words of a sentence to put in order. */
export function mixed<T>(list: T[], seed: string): T[] {
  const a = shuffle(list, seed);
  if (a.length > 1 && a.every((x, i) => x === list[i])) a.push(a.shift()!);
  return a;
}

/** A matching set's options as learners see them, and so as paper letters them: mixed, and never one straight across from its
 *  pair when there is another place for it. `rights`: each row's, in the order the rows are shown. */
export const matchOptions = (rights: string[], extras: string[], id: string): string[] => {
  const a = shuffle([...rights.filter((r) => r.trim()), ...extras.filter((x) => x.trim()).sort()], id);
  rights.forEach((r, i) => {
    if (!r.trim() || a[i] !== r) return;
    const from = a.findIndex((_, k) => a[(i + 1 + k) % a.length] !== r && r !== rights[(i + 1 + k) % a.length]), j = (i + 1 + from) % a.length;
    if (from >= 0) [a[i], a[j]] = [a[j], a[i]];
  });
  return a;
};

export function hasUnresolvedActivities(content?: JSONContent | null): boolean {
  return !!content && ((['communicativeActivity','pdfBox'].includes(content.type??'')&&!!content.attrs?.sealed)||!!content.content?.some(hasUnresolvedActivities));
}

/** A box on a PDF's page that is part of the answer key. */
const teachersBox = (n: JSONContent) => n.type === 'pdfBox' && !!n.attrs?.key && !n.attrs.sealed;
/** Such a box is still in what learners' browsers are sent: a task saved before these boxes were kept apart. */
export const showsTeachersBox = (n?: JSONContent | null): boolean => !!n && (teachersBox(n) || !!n.content?.some(showsTeachersBox));
/** The same content without the boxes kept apart, for a place with nowhere to keep them (a chat). */
export const withoutSealedBoxes = (n: JSONContent): JSONContent => n.content ? { ...n, content: n.content.filter((c) => !(c.type === 'pdfBox' && c.attrs?.sealed)).map(withoutSealedBoxes) } : n;
const printOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + s.length.toString(36); };
export const splitWords = (s: string) => s.trim().split(/\s+/).filter(Boolean);
/** How many words someone wrote. A dash or another mark on its own is not one. */
export const countWords = (s: string) => splitWords(s).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

// Splitting: editor content (with answers) -> public content + key ------------------

// A Calendar question set up as Find a time together (weeks set aside with off stay with the teacher).
const pairOn = (a: Record<string, any>) => a.mode === 'slots' && !!a.pair && typeof a.pair === 'object' && a.pair.off !== true; // eslint-disable-line @typescript-eslint/no-explicit-any

/** `before`: the learners' copy saved now, when this is saved over it. Its answers keep meaning what they did (keptPlaces.ts). */
export function splitKey(content: JSONContent, keepActivities = false, before?: JSONContent | null, reworded = false): { content: JSONContent; key: AnswerKey; activities: Record<string, JSONContent> } {
  const key: AnswerKey = {};
  const activities: Record<string, JSONContent> = {};
  const dropAnswers: string[] = [];

  const walk = (n: JSONContent): JSONContent => {
    const out: JSONContent = { ...n };
    const a = n.attrs ?? {};
    const id = a.id as string | undefined;
    if (n.type === 'communicativeActivity' && id && !keepActivities) {
      activities[id] = structuredClone(n);
      // All cards and picture versions remain in a teacher-only document. The live
      // service distributes only the version each learner is allowed to receive.
      return { type: n.type, attrs: { id, kind: a.kind, instruction: a.instruction ?? '', sealed: true }, content: [] };
    }
    // “Only teachers see it”: the box stays in the teachers' document. Learners' browsers are only told that one is there.
    if (teachersBox(n) && !keepActivities) {
      const sealed = 'box-' + printOf(JSON.stringify(n));
      activities[sealed] = structuredClone(n);
      return { type: n.type, attrs: { page: a.page ?? 0, key: true, sealed }, content: [{ type: 'paragraph' }] };
    }
    // An asset still to be made: learners get nothing of the brief (the placeholder shows nothing to them).
    if (n.type === 'mediaBrief' && id) {
      key[id] = { kind: 'brief', brief: structuredClone((a.brief ?? {}) as Record<string, unknown>) };
      return { type: n.type, attrs: { id } };
    }
    if (n.type === 'picture' && a.generatedBrief) {
      const assetId = id || 'brief-' + Math.random().toString(36).slice(2, 12);
      key[assetId] = { kind: 'brief', brief: structuredClone(a.generatedBrief) };
      out.attrs = { ...a, id: assetId };
      delete out.attrs.generatedBrief;
    }
    // An example keeps its answer in the task: learners see it straight away.
    if (id && !a.example) {
      if (n.type === 'gap') {
        const also = (a.also ?? []).filter((x: string) => x.trim() && a.answers?.includes(x));
        key[id] = { kind: 'gap', answers: (a.answers ?? []).filter((x: string) => x.trim()), ...(also.length ? { also } : {}), ...(a.caseSensitive ? { cs: true } : {}), ...(a.exactForms ? { exact: true } : {}) };
        out.attrs = { ...a, answers: [] };
        delete (out.attrs as Record<string, unknown>).caseSensitive;
        delete (out.attrs as Record<string, unknown>).exactForms;
        delete (out.attrs as Record<string, unknown>).also;
      } else if (n.type === 'mcq' || n.type === 'choice') {
        const optFb = (a.optFeedback ?? []).some((x: string) => x?.trim()) ? (a.optFeedback as string[]) : undefined;
        if (a.multi) {
          key[id] = { kind: 'multi', correct: Array.isArray(a.correct) ? a.correct : [], ...(optFb ? { optFb } : {}) };
          out.attrs = { ...a, correct: [] };
        } else {
          key[id] = { kind: 'mcq', correct: typeof a.correct === 'number' ? a.correct : -1, ...(optFb ? { optFb } : {}) };
          out.attrs = { ...a, correct: -1 };
        }
        delete (out.attrs as Record<string, unknown>).optFeedback;
      } else if (n.type === 'match') {
        const pairs: { left: string; right: string }[] = (a.pairs ?? []).filter((p: { left: string; right: string }) => p.left.trim() || p.right.trim());
        const extras: string[] = (a.extras ?? []).filter((x: string) => x.trim());
        // A source worksheet can list the options without supplying its key. Keep
        // those options visible, but never turn a blank match into a scored guess.
        const rights = matchOptions(pairs.map((p) => p.right), extras, id);
        const used = new Set<number>();
        const map = pairs.map((p) => {
          if (!p.right.trim()) return -1;
          const i = rights.findIndex((r, k) => r === p.right && !used.has(k));
          used.add(i);
          return i;
        });
        key[id] = { kind: 'match', map, ...sameWords(rights) };
        out.attrs = { id, left: pairs.map((p) => p.left), right: rights, ...(a.richWords ? { richWords: a.richWords } : {}) };
      } else if (n.type === 'dropgap') {
        key[id] = { kind: 'drop', answer: (a.answer ?? '').trim() };
        if ((a.answer ?? '').trim()) dropAnswers.push(a.answer.trim());
        out.attrs = { id };
      } else if (n.type === 'order') {
        const sentence = (a.sentence ?? '').trim();
        key[id] = { kind: 'order', answer: sentence };
        out.attrs = { id, words: mixed(splitWords(sentence), id) };
      } else if (n.type === 'pq') {
        const { pub, key: k } = splitPack(a.kind as PackKind, a.data ?? {}, id);
        if (k) key[id] = { kind: 'pack', t: a.kind, k };
        out.attrs = { id, kind: a.kind, data: pub, ...(a.kind === 'odd' && a.data?.reason ? { reason: true } : {}), ...(a.richWords ? { richWords: a.richWords } : {}) };
      } else if (n.type === 'calendar' && (a.mode ?? 'read') !== 'read') {
        // Learners see the times, the locked events and the choices; the answers stay in the key.
        const slots = (a.slots ?? []) as CalSlot[];
        key[id] = calKeyOf(calAttrs(a));
        const examples = slots.filter(slot => slot.blank && slot.example && slot.answers);
        if (examples.length) {
          const entry = key[id] as CalKey;
          entry.examples = Object.fromEntries(examples.map(slot => [slot.id, { text: slot.text, answers: slot.answers! }]));
        }
        out.attrs = { ...a, slots: slots.map(slot => {
          if (!slot.blank) return slot;
          const { answers, ...visible } = slot;
          if (slot.example && answers?.length) visible.text = answers[0];
          return visible;
        }), expect: [] };
        if (pairOn(a)) (key[id] as CalKey).pair = true;
      } else if (n.type === 'clock' && a.mode !== 'show') {
        // Set the time: learners get the clock; the time they should set stays in the key.
        key[id] = { kind: 'clock', answer: normaliseTime(a.answer) };
        // The hands never start at the answer (a clock that once showed that time starts at twelve).
        out.attrs = { ...a, answer: '', ...(normaliseTime(a.time) === normaliseTime(a.answer) ? { time: '12:00' } : {}) };
      } else if (n.type === 'writing') {
        key[id] = { kind: 'writing', model: a.model ?? '' };
        out.attrs = { id, minWords: a.minWords ?? null, maxWords: a.maxWords ?? null, rich: !!a.rich, spellcheck: !!a.spellcheck, points: a.points ?? 5, genre: a.genre ?? '', rubric: a.rubric ?? 'none', criteria: a.criteria ?? [], ...(a.getsBack ? { getsBack: a.getsBack } : {}) };
        // Feedback without a mark: nothing about it is scored, and it still waits for the teacher.
        if (a.getsBack && !givesMark(a.getsBack)) Object.assign(key[id], { ungraded: true, practise: true });
      }
      if (key[id]) {
        if (a.noCorrectAnswer === true) {
          key[id].ungraded = true;
          out.attrs = { ...out.attrs, noCorrectAnswer: true };
        }
        if (a.spellingOverride === true) out.attrs = { ...out.attrs, spellingOverride: true };
        if (a.feedback?.trim()) key[id].feedback = a.feedback.trim();
        if (a.hint?.trim()) key[id].hint = a.hint.trim();
        const heard = heardOf(a.heard);
        if (heard) key[id].heard = heard;
        // Fields with their marks: the key's own (hint, feedback, model) stay with the key; the rest stay
        // in the task (matching keeps its sides' marks), unless the task's copy is made afresh (word order), when all stay in the key.
        if (a.richWords && typeof a.richWords === 'object') {
          const kept = !!out.attrs && 'richWords' in (out.attrs as Record<string, unknown>);
          const { learner, key: inKey } = splitRichWords(a);
          const toKey = kept ? inKey : (a.richWords as Record<string, JSONContent>);
          if (Object.keys(toKey).length) key[id].richWords = toKey;
          if (kept && out.attrs) {
            if (learner) out.attrs = { ...out.attrs, richWords: learner };
            else { const { richWords: _r, ...rest } = out.attrs as Record<string, unknown>; void _r; out.attrs = rest; }
          }
        }
        if (out.attrs) {
          const { feedback: _f, hint: _h, heard: _at, ...rest } = out.attrs as Record<string, unknown>;
          void _f;
          void _h;
          void _at;
          out.attrs = rest;
        }
      }
    }
    // Find a time together: both weeks go to the teacher-only activities document, never the key,
    // which learners can read after checking. Each learner's device is sent only their own week.
    // Weeks set aside (another calendar mode) are kept there too, so switching back keeps them.
    if (n.type === 'calendar' && id && a.pair && typeof a.pair === 'object' && !keepActivities) {
      activities['cal-' + id] = { type: 'calendarPair', attrs: { id, free: { A: [...(a.pair.free?.A ?? [])], B: [...(a.pair.free?.B ?? [])] }, ...(pairOn(a) ? {} : { off: true }) } };
      out.attrs = { ...(out.attrs ?? a), pair: pairOn(a) ? {} : null };
    }
    if (n.content) out.content = n.content.map(walk);
    return out;
  };
  const pub = walk(content);

  // Word banks show every drag-and-drop answer in the task plus extra words, in alphabetical order. Which
  // words are extra stays out of the learners' copy: they are the ones that are nobody's answer (mergeKey).
  const fillBanks = (n: JSONContent): JSONContent => {
    const out: JSONContent = { ...n };
    if (n.type === 'wordbank') {
      const extras = (n.attrs?.extras ?? []).filter((x: string) => x.trim());
      const { extras: _extras, ...rest } = n.attrs ?? {};
      void _extras;
      out.attrs = { ...rest, words: [...dropAnswers, ...extras].sort() };
    }
    if (n.content) out.content = n.content.map(fillBanks);
    return out;
  };
  return { ...keepPlaces(fillBanks(pub), key, before, reworded), activities };
}

// Merging: public content + key -> editor content ---------------------------------

/** A task as learners see it, with its key, from what is saved and the key saved with it. A question the key holds is
 *  the learners' copy already: split once more, a matching or a sorting would lose its rows. */
export function openCopy(saved: JSONContent, savedKey: AnswerKey, keepActivities = false): { content: JSONContent; key: AnswerKey } {
  const asSaved = new Map<string, JSONContent>();
  const note = (n: JSONContent) => { if (isQuestion(n) && savedKey[n.attrs!.id]) asSaved.set(n.attrs!.id, n); n.content?.forEach(note); };
  note(saved);
  const split = splitKey(saved, keepActivities);
  const walk = (n: JSONContent): JSONContent => asSaved.get(n.attrs?.id) ?? (n.content ? { ...n, content: n.content.map(walk) } : n);
  return { content: walk(split.content), key: { ...split.key, ...savedKey } };
}

export function mergeKey(saved: JSONContent, savedKey: AnswerKey): JSONContent {
  const content = shownContent(saved, { key: savedKey }), key = shownKey(savedKey);
  const dropped: string[] = [];
  const findDrops = (n: JSONContent) => { const k = n.type === 'dropgap' ? key[n.attrs?.id] : undefined; if (k?.kind === 'drop' && k.answer.trim()) dropped.push(k.answer.trim()); n.content?.forEach(findDrops); };
  findDrops(content);
  // Older copies say which words are extra; the others hold only the whole list.
  const extrasOf = (a: Record<string, unknown>): string[] => {
    if (Array.isArray(a.extras)) return a.extras as string[];
    const left = [...dropped];
    return ((a.words ?? []) as string[]).filter((w) => { const at = left.indexOf(w); if (at >= 0) left.splice(at, 1); return at < 0; });
  };
  const walk = (n: JSONContent): JSONContent => {
    const out: JSONContent = { ...n };
    const a = n.attrs ?? {};
    const k = a.id ? key[a.id] : undefined;
    if (n.type === 'communicativeActivity' && k?.kind === 'activity') return structuredClone(k.node);
    if (n.type === 'pdfBox' && a.sealed) { const box = key[a.sealed]; return box?.kind === 'activity' ? structuredClone(box.node) : out; }
    if (n.type === 'mediaBrief') return k?.kind === 'brief' ? { type: n.type, attrs: { id: a.id, brief: structuredClone(k.brief) } } : out;
    if (n.type === 'picture' && k?.kind === 'brief') out.attrs = { ...a, generatedBrief: structuredClone(k.brief) };
    if (k) {
      if (n.type === 'gap' && k.kind === 'gap') out.attrs = { ...a, answers: k.answers, ...(k.also?.length ? { also: k.also } : {}), caseSensitive: !!k.cs, ...(k.exact ? { exactForms: true } : {}) };
      if ((n.type === 'mcq' || n.type === 'choice') && (k.kind === 'mcq' || k.kind === 'multi')) out.attrs = { ...a, correct: k.correct, optFeedback: k.optFb ?? [] };
      if (n.type === 'match' && k.kind === 'match') {
        const right: string[] = a.right ?? [];
        const usedIdx = new Set(k.map);
        out.attrs = {
          id: a.id,
          pairs: (a.left ?? []).map((l: string, i: number) => ({ left: l, right: right[k.map[i]] ?? '' })),
          extras: right.filter((_, i) => !usedIdx.has(i)),
        };
      }
      if (n.type === 'dropgap' && k.kind === 'drop') out.attrs = { ...a, answer: k.answer };
      if (n.type === 'order' && k.kind === 'order') out.attrs = { id: a.id, sentence: k.answer };
      if (n.type === 'writing' && k.kind === 'writing') out.attrs = { ...a, model: k.model };
      if (n.type === 'calendar' && k.kind === 'calendar') out.attrs = { ...a, slots: ((a.slots ?? []) as CalSlot[]).map((x) => (k.examples?.[x.id] ? { ...x, ...k.examples[x.id] } : k.slots[x.id] ? { ...x, answers: k.slots[x.id] } : x)), expect: k.expect, review: k.review };
      if (n.type === 'clock' && k.kind === 'clock') out.attrs = { ...a, answer: k.answer };
      if (n.type === 'pq' && k.kind === 'pack') out.attrs = { id: a.id, kind: a.kind, data: mergePack(a.kind as PackKind, a.data ?? {}, k.k) };
      out.attrs = { ...out.attrs, feedback: k.feedback ?? '', hint: k.hint ?? '', ...(k.heard ? { heard: k.heard } : {}) };
      // The task's own marks (a matching side, a word to sort) and the key's (hint, feedback, model).
      const richWords = { ...((a.richWords as Record<string, JSONContent> | undefined) ?? {}), ...(k.richWords ?? {}) };
      if (Object.keys(richWords).length) out.attrs.richWords = richWords;
      if (k.ungraded === true && !k.practise) out.attrs.noCorrectAnswer = true;
      if (a.spellingOverride === true) out.attrs.spellingOverride = true;
    }
    if (n.type === 'wordbank') out.attrs = { extras: extrasOf(a), ...(a.richWords ? { richWords: a.richWords } : {}) };
    if (n.type === 'calendar' && a.id) { const p = key['cal-' + a.id]; if (p?.kind === 'activity' && p.node.attrs?.free) out.attrs = { ...(out.attrs ?? a), pair: { free: structuredClone(p.node.attrs.free), ...(p.node.attrs.off ? { off: true } : {}) } }; }
    if (n.content) out.content = n.content.map(walk);
    return out;
  };
  return walk(content);
}

// Questions in reading order --------------------------------------------------------

export type QRef = { id: string; type: string; rows: number };

// Cards a learner has drawn in a "draw a card" activity, in the order first drawn.
// The response is the full draw history (a card can come up more than once).
export type PickState = { h: number[]; b: number[] }; // h: cards in draw order, b: boxes opened
export function pickState(r: Response): PickState {
  if (Array.isArray(r)) return { h: r.filter((x): x is number => typeof x === 'number'), b: [] };
  if (r && typeof r === 'object' && Array.isArray((r as PickState).h)) return { h: (r as PickState).h, b: (r as PickState).b ?? [] };
  return { h: [], b: [] };
}
export function drawnCards(r: Response): number[] {
  const out: number[] = [];
  for (const x of pickState(r).h) if (!out.includes(x)) out.push(x);
  return out;
}

// Questions in reading order. With responses, a "draw a card" activity only counts the
// questions on cards the learner has drawn; without them (teacher views) it counts all.
export function questionIds(content: JSONContent | null, responses?: Responses): QRef[] {
  const out: QRef[] = [];
  const walk = (n: JSONContent) => {
    if (isQuestion(n)) out.push({ id: n.attrs!.id, type: n.type === 'pq' ? 'pq:' + n.attrs!.kind : n.type!, rows: n.type === 'match' ? (n.attrs?.kept?.rows?.at ?? n.attrs?.left ?? []).length || 1 : 1 });
    if (n.type === 'randomPick' && responses) {
      for (const i of drawnCards(responses[n.attrs?.id])) if (n.content?.[i]) walk(n.content[i]);
      return;
    }
    n.content?.forEach(walk);
  };
  if (content) walk(content);
  return out;
}

// Checking ------------------------------------------------------------------------

// Punctuation at the end doesn't count, unless the answer is only punctuation.
const noEndStop = (s: string) => s.replace(/[.!?,;:]+$/, '').trim() || s;
export function normalise(s: string) {
  return noEndStop(plainI(s.normalize('NFKC'))
    .replace(/[‘’‚‛′`´ʼʹ＇]/g, "'")
    .replace(/[“”„‟″«»＂]/g, '"')
    .replace(/[‐-―]/g, '-')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim());
}

// Same as normalise, but capital letters still count.
export function normaliseKeepCase(s: string) {
  return noEndStop(plainI(s.normalize('NFKC'))
    .replace(/[‘’‚‛′`´ʼʹ＇]/g, "'")
    .replace(/[“”„‟″«»＂]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim());
}

// Plain text of a rich-text answer.
export function textOf(r: Response): string {
  if (r && typeof r === 'object' && !Array.isArray(r) && 'fields' in (r as object)) return Object.values((r as unknown as { fields: Record<string, string> }).fields ?? {}).filter((x) => typeof x === 'string' && x.trim()).join(' · ');
  if (r && typeof r === 'object' && !Array.isArray(r)) {
    const parts: string[] = [];
    const walk = (n: JSONContent) => {
      if (n.text) parts.push(n.text);
      n.content?.forEach((c) => {
        walk(c);
        if (c.type === 'paragraph' || c.type === 'listItem') parts.push(' ');
      });
    };
    walk(r as JSONContent);
    return parts.join('').trim();
  }
  return r === undefined || r === null ? '' : String(r);
}

const reflectAnswered = (r: Response) => {
  const v = r as { ratings?: Record<string, unknown> };
  return !!v.ratings && Object.values(v.ratings).some((x) => (typeof x === 'number' ? x > 0 || x === 0 : Array.isArray(x) ? x.length > 0 : typeof x === 'string' && !!x.trim()));
};
/** Nothing to check by itself: writing, opinions and forms go to the teacher. Their button says “Hand in”. */
export const isHandedIn = (q: { type: string }) => isMarkedByHand(q) || q.type === 'reflect' || q.type === 'tt';
/** The teacher reads or opens it and gives it a mark: writing, and files handed in. */
export const isMarkedByHand = (q: { type: string }) => q.type === 'writing' || q.type === 'upload' || q.type === 'pronunciation';

/** A crossword's answer: the letters by square, "row,column". */
const isLetters = (r: Response) => !!r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).some((k) => /^\d+,\d+$/.test(k));
export const isAnswered = (r: Response): boolean =>
  unheard(r) ? true :
  !!r && typeof r === 'object' && !Array.isArray(r) && 'files' in (r as object) ? ((r as { files: unknown[] }).files?.length ?? 0) > 0 :
  !!r && typeof r === 'object' && !Array.isArray(r) && 'pick' in (r as object) ? (Array.isArray((r as { pick: unknown }).pick) ? ((r as { pick: unknown[] }).pick.length > 0) : typeof (r as { pick: unknown }).pick === 'number') :
  !!r && typeof r === 'object' && !Array.isArray(r) && 'mini' in (r as object) ? hasPlayed(r) :
  !!r && typeof r === 'object' && !Array.isArray(r) && 'cal' in (r as object) ? calAnswered(r) :
  isLetters(r) ? Object.values(r as object).some((x) => String(x ?? '').trim()) :
  !!r && typeof r === 'object' && !Array.isArray(r) && 'ratings' in (r as object) ? reflectAnswered(r) : !!(
  r !== undefined && !(r && typeof r === 'object' && !Array.isArray(r) && !textOf(r)) &&
  r !== undefined && r !== null && r !== '' && !(Array.isArray(r) && (r.length === 0 || r.every((x) => x === -1 || x === null))));

/** A game marks itself, with a score that is never a mark: there is nothing to check or hand in. */
export const isGame = (q: { type: string }) => q.type === 'miniGame';
/** Answered, and nothing left to do in it: a game is done when it has been played to its end. */
export const isDone = (r: Response): boolean => isAnswered(r) && (!r || typeof r !== 'object' || Array.isArray(r) || !('mini' in (r as object)) || hasFinished(r));

/** The right option for each row of a matching set, given what was chosen: with two in the same words, either is right. */
export const matchWant = (entry: { map: number[]; same?: number[] }, r: Response): number[] => {
  const { map, same } = entry, a = Array.isArray(r) ? (r as number[]) : [];
  return same ? map.map((m, i) => (m >= 0 && a[i] >= 0 && same[a[i]] === same[m] ? a[i] : m)) : map;
};

export function scoreQuestion(entry: KeyEntry | undefined, r: Response): { got: number; max: number } {
  if (!entry || entry.ungraded) return { got: 0, max: 0 };
  if (entry.kept) return scoreQuestion(shownEntry(entry), shownByEntry(entry, r));
  switch (entry.kind) {
    case 'activity':
    case 'brief':
      return { got: 0, max: 0 };
    case 'gap':
      if (!entry.answers.some((a) => a.trim())) return { got: 0, max: 0 };
      return { got: isAnswered(r) && entry.answers.some((a) => {
        const plain = entry.cs ? normaliseKeepCase : normalise, right = plain(a), said = plain(String(r));
        return right === said || (!!entry.around && sameForms(right, said, entry.around));
      }) ? 1 : 0, max: 1 };
    case 'mcq':
      if (entry.correct < 0) return { got: 0, max: 0 };
      return { got: isAnswered(r) && Number(r) === entry.correct ? 1 : 0, max: 1 };
    case 'multi': {
      // Partial credit: right picks minus wrong picks, out of the number of right answers.
      const picked = Array.isArray(r) ? (r as number[]) : [];
      if (!entry.correct.length) return { got: 0, max: 0 };
      const right = picked.filter((x) => entry.correct.includes(x)).length;
      const wrong = picked.length - right;
      return { got: Math.max(0, Math.round(((right - wrong) / entry.correct.length) * 100) / 100), max: 1 };
    }
    case 'match': {
      const arr = Array.isArray(r) ? r : [];
      return { got: matchWant(entry, r).filter((m, i) => m >= 0 && arr[i] === m).length, max: entry.map.filter((m) => m >= 0).length };
    }
    case 'drop':
      if (!entry.answer.trim()) return { got: 0, max: 0 };
      return { got: isAnswered(r) && normalise(String(r)) === normalise(entry.answer) ? 1 : 0, max: 1 };
    case 'order':
      if (!entry.answer.trim()) return { got: 0, max: 0 };
      return { got: isAnswered(r) && normalise(String(r)) === normalise(entry.answer) ? 1 : 0, max: 1 };
    case 'writing':
      return { got: 0, max: 0 }; // marked by the teacher
    case 'pack':
      return scorePack(entry, r as never);
    case 'calendar':
      return scoreCalendar(entry, r);
    case 'clock':
      return scoreClock(entry, r);
  }
}

export const isCorrect = (entry: KeyEntry | undefined, r: Response) => {
  const s = scoreQuestion(entry, r);
  return s.max > 0 && s.got === s.max;
};

// Writing and files the teacher still has to read: answered and not set as "no correct
// answer". The assessment service keeps these ids on the answer when a learner checks.
export function toMarkIds(qs: QRef[], key: AnswerKey, responses: Responses): string[] {
  return qs.filter((q) => isMarkedByHand(q) && (!key[q.id]?.ungraded || !!key[q.id]?.practise) && isAnswered(responses[q.id])).map((q) => q.id);
}

export function scoreTask(qs: QRef[], key: AnswerKey, responses: Responses) {
  let got = 0;
  let max = 0;
  for (const q of qs) {
    const s = scoreQuestion(key[q.id], responses[q.id]);
    got += s.got;
    max += s.max;
  }
  return { score: got, total: max, hasWriting: qs.some((q) => isMarkedByHand(q) || q.type === 'reflect') };
}

/** A piece of writing that is clearly shorter than its teacher asked for (under four fifths), if there is one. */
export function shortWriting(content: JSONContent | null | undefined, responses: Record<string, Response>): { words: number; min: number } | null {
  return wordsShort(content, responses, 0.8);
}
/** The first piece of writing with some words, but fewer than `part` of what the teacher asked for. */
export function wordsShort(content: JSONContent | null | undefined, responses: Record<string, Response>, part = 1): { words: number; min: number } | null {
  let found: { words: number; min: number } | null = null;
  const walk = (n: JSONContent) => {
    const min = Number(n.attrs?.minWords) || 0;
    if (!found && n.type === 'writing' && min) {
      const words = countWords(textOf(responses[n.attrs!.id as string]));
      if (words && words < min * part) found = { words, min };
    }
    n.content?.forEach(walk);
  };
  if (content) walk(content);
  return found;
}
