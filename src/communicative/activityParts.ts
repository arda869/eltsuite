import { useSyncExternalStore } from 'react';
import { gridColumns, type GridColumn } from './ItemGrid';
import { configForLearner, currentPerson, initialActivity, stateForLearner, transition, type ActivityState } from './state';
import type { ActivityConfig, ActivityKind } from './model';

// Editing an activity never changes its look: the lesson editor draws it as a learner sees it, at rest and
// while editing (ActivityTyping.tsx), and the edit window beside it (ActivityPanel.tsx) holds the rest.
// This file is what the two share: which kinds work this way, the look, the part that is chosen, and where
// each part is on the screen.

/** The kinds edited on their own look. The others still open the older form. */
export const TYPED_KINDS: readonly ActivityKind[] = ['bingo', 'taboo', 'dominoes', 'memory'];
export const isTypedKind = (kind: ActivityKind) => TYPED_KINDS.includes(kind);

/** Kinds that show a learner one card at a time: the look shows the card that is chosen. */
export const ONE_CARD_KINDS: readonly ActivityKind[] = ['taboo', 'cue'];

/** What one item is called: “This word”, “Add a card”, “See all 24 words as a list”. */
const NOUNS: Partial<Record<ActivityKind, [string, string]>> = {
  bingo: ['word', 'words'], taboo: ['card', 'cards'], dominoes: ['pair', 'pairs'], memory: ['pair', 'pairs'], findPartner: ['pair', 'pairs'], tiles: ['pair', 'pairs'],
  findSomeone: ['prompt', 'prompts'], survey: ['question', 'questions'], cue: ['card', 'cards'], strips: ['strip', 'strips'], ranking: ['item', 'items'],
  opinion: ['statement', 'statements'], guessChart: ['prompt', 'prompts'], formFill: ['field', 'fields'], logicGrid: ['clue', 'clues'], counters: ['space', 'spaces'],
  passWrite: ['opening line', 'opening lines'], snap: ['card', 'cards'], hangman: ['word', 'words'], backToBoard: ['word', 'words'], pairedCrossword: ['word', 'words'],
};
export const partNoun = (kind: ActivityKind, many = false) => (NOUNS[kind] ?? ['item', 'items'])[many ? 1 : 0];

/** The columns a teacher types words into (the others are choices). */
export const textColumns = (kind: ActivityKind): GridColumn[] => gridColumns(kind).filter(col => !col.options && col.key !== 'move');

export type Part = { row: number; key: string };
const chosen = new Map<string, Part | null>(), listeners = new Set<() => void>();
/** The part of an activity the teacher is working on (by the activity's id), shared with its edit window. */
export function choosePart(id: string, part: Part | null) {
  const now = chosen.get(id) ?? null;
  if (now?.row === part?.row && now?.key === part?.key) return;
  chosen.set(id, part); listeners.forEach(fn => fn());
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useChosenPart = (id: string): Part | null => useSyncExternalStore(subscribe, () => chosen.get(id) ?? null);

export const LOOK_PEOPLE = [{ id: 'preview-a', name: 'Learner A' }, { id: 'preview-b', name: 'Learner B' }];
export type Look = { config: ActivityConfig; state: ActivityState; selfId: string; teacher: boolean };

/** The activity as a learner sees it once it has started. `row` is the card to show where learners see one at a
 * time; `half` is Learner A or B where each has their own. Before it can start, the teacher's ready screen. */
export function learnerLook(c: ActivityConfig, opts: { half?: 'A' | 'B'; row?: number } = {}): Look | null {
  let ready: ActivityState;
  // The same shuffle every time, so nothing moves while the teacher types.
  let seed = 20261222;
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { ready = initialActivity(c, LOOK_PEOPLE, random); } catch { return null; }
  try {
    const run = transition(c, ready, { type: 'start' }, { id: 'teacher', teacher: true }, Date.now(), random);
    const seat = opts.half === 'B' ? 'preview-b' : 'preview-a';
    const row = Math.max(0, Math.min(c.items.length - 1, opts.row ?? 0));
    // Pelmanism: the cards face up, so the words can be read and typed on.
    if (c.kind === 'memory') run.faceUp = [...run.deck];
    // A still picture: no clock counts down while the teacher types.
    run.endsAt = null;
    if (c.kind === 'cue' && c.items[row]) run.assignments = { ...run.assignments, [seat]: [c.items[row].id] };
    // Taboo: the card as the learner describing it sees it.
    if (c.kind === 'taboo') { run.cardIndex = row; const describer = currentPerson(run)?.id ?? seat; return { config: configForLearner(c, run, describer), state: stateForLearner(c, run, describer), selfId: describer, teacher: false }; }
    return { config: configForLearner(c, run, seat), state: stateForLearner(c, run, seat), selfId: seat, teacher: false };
  } catch {
    return { config: c, state: ready, selfId: 'teacher', teacher: true };
  }
}

// Words are compared without spaces, commas or capitals: a list drawn one word a line is still its field.
const norm = (s: string) => s.replace(/[\s,;]+/g, '').toLowerCase();
export type Wanted = Part & { text: string };
export type Found = Part & { rect: () => DOMRect; words: HTMLElement };

/** Finds where each part's words are drawn. `rect` is the largest box that holds only those words (the square,
 * the card half); `words` is the element whose type the typing box copies. A part whose words are not on
 * the look (empty, or on another learner's card) is not found: it is edited in the list. */
export function locateParts(root: HTMLElement, wanted: Wanted[]): Found[] {
  const need = new Map<string, Wanted[]>();
  for (const w of wanted) { const t = norm(w.text); if (!t) continue; need.set(t, [...(need.get(t) ?? []), w]); }
  if (!need.size) return [];
  const longest = Math.max(...[...need.keys()].map(t => t.length));
  const out: Found[] = [], used = new Set<Element>();
  const hidden = (el: Element) => !!el.closest('[aria-hidden="true"], .sr-only, select, option');
  for (const node of root.querySelectorAll<HTMLElement>('*')) {
    const raw = node.textContent ?? '';
    if (!raw || raw.length > longest * 3 + 40) continue;
    const t = norm(raw), list = need.get(t);
    if (!list?.length) continue;
    // The smallest element with these words: none of its children has them all.
    if ([...node.children].some(ch => norm(ch.textContent ?? '') === t)) continue;
    if ([...used].some(u => u.contains(node)) || hidden(node)) continue;
    let box = node;
    while (box.parentElement && box.parentElement !== root && !used.has(box.parentElement) && norm(box.parentElement.textContent ?? '') === t) box = box.parentElement;
    const r = box.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const w = list.shift()!;
    used.add(box);
    out.push({ row: w.row, key: w.key, rect: () => box.getBoundingClientRect(), words: node });
  }
  // Words that share their element with something else (a small label above them): the words alone.
  if ([...need.values()].some(list => list.length)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let text = walk.nextNode(); text; text = walk.nextNode()) {
      const parent = text.parentElement, list = need.get(norm(text.textContent ?? ''));
      if (!parent || !list?.length || hidden(parent) || [...used].some(u => u.contains(parent))) continue;
      const range = document.createRange(); range.selectNodeContents(text);
      const r = range.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const w = list.shift()!;
      out.push({ row: w.row, key: w.key, rect: () => range.getBoundingClientRect(), words: parent });
    }
  }
  return out;
}
