// Who chose a task's Interaction, and what the task's own words say it should be. A task made now starts with none
// (`interactionBy: 'open'`): the teacher chooses it, or ELT Suite does. A task saved before this has no `interactionBy`
// and works as it always did. Everything here is plain code; the AI part is only asked when this has no answer.
import type { JSONContent } from '@tiptap/core';
import type { Interaction } from '../communicative/interactionRules';
import { activitiesIn, communicativeIn, interactionRule, ownVersionsLine } from './interaction';
import { picksIn, spacesIn } from './followWay';
import { forPartners, isPairs, offersInteraction } from './taskPane';
import type { Dist, GroupSet } from './groups';

export type InteractionBy = 'open' | 'auto' | 'teacher';
export type InteractionNote = {
  /** Why it was chosen for the teacher. */ why?: string;
  /** The task's words when it was chosen or last checked (sketchOf). */ of?: string;
  /** Another way that may work better than the teacher's, and why. */ to?: Interaction; toWhy?: string; pairs?: boolean;
  /** The task's words when the teacher kept their own choice. */ kept?: string;
};
export type Chosen = { interaction?: Interaction | null; interactionBy?: InteractionBy | null; interactionNote?: InteractionNote | null };

/** Nobody has chosen yet, and the task was made since choosing became open. */
export const isOpen = (t: Chosen | null | undefined) => t?.interactionBy === 'open' && !t.interaction;
/** An older activity, pack of cards or board keeps the choice inside it. */
const choseInside = (content: JSONContent | null | undefined) => activitiesIn(content).some((a) => !!a.mode) || picksIn(content).some((p) => !!p.attrs?.play) || spacesIn(content).some((s) => !!s.attrs?.scope);
/** What a new task is saved with: the way it brings, or nothing chosen. A copy of an older task whose activity says its own way keeps that. */
export function newInteraction(t?: Chosen & { content?: JSONContent | null; kind?: string; id?: string; family?: string | null } | null): Chosen {
  // A version is done the way its task is.
  if (t?.kind === 'section' || (t?.family && t.id !== t.family)) return {};
  if (t?.interaction) return { interaction: t.interaction, interactionBy: t.interactionBy === 'auto' ? 'auto' : 'teacher', ...(t.interactionBy === 'auto' && t.interactionNote ? { interactionNote: t.interactionNote } : {}) };
  return t && t.interactionBy !== 'open' && choseInside(t.content) ? {} : { interactionBy: 'open' };
}

// What the instruction says -----------------------------------------------------------------------

export type Said = { way: Interaction; pairs?: boolean; words: string };
const SAID: [Interaction, boolean, string, RegExp][] = [
  ['groups', true, 'in pairs', /\bin (?:your |the same |new |different )?pairs\b/gi],
  ['groups', true, 'with a partner', /\bwith (?:a|your|a new|another|a different) partner\b/gi],
  ['groups', false, 'in groups', /\bin (?:your |small |the same |new |different )?groups\b/gi],
  ['class', false, 'as a class', /\b(?:together )?as a (?:whole )?class\b|\bwith the whole class\b/gi],
  ['own', false, 'on their own', /\bindividually\b|\bwork alone\b|\b(?:on your own|by yourself)(?=\s*(?:[.,;:!?)]|$|first\b|and\b|then\b|before\b|to\b))/gi],
];
const NOT = /\b(?:don[’']?t|do not|not|never|without|instead of)\b[^.!?]{0,30}$/i;
/** Comparing or checking with a partner comes after work on their own as often as not. */
const AFTER = /\b(?:compare|check|share)\b[^.!?]{0,40}$/i;
/** The way an instruction asks for in so many words; nothing when it asks for two ways, or says not to. */
export function saidIn(instruction: string | null | undefined): Said | null {
  const text = String(instruction ?? '').replace(/\s+/g, ' '), found: (Said & { at: number })[] = [];
  for (const [way, pairs, words, find] of SAID) for (const m of text.matchAll(find)) {
    const before = text.slice(0, m.index);
    if (NOT.test(before) || (words === 'with a partner' && AFTER.test(before))) return null;
    found.push({ way, ...(pairs ? { pairs } : {}), words, at: m.index });
  }
  if (!found.length || found.some((f) => f.way !== found[0].way)) return null;
  const { way, pairs, words } = found.sort((a, b) => a.at - b.at)[0];
  return { way, ...(pairs ? { pairs } : {}), words };
}
/** Whether a sentence about the groups says pairs: the groups in use are pairs or, with none in use, the instruction says so. */
export const saysPairs = (inUse: GroupSet | null | undefined, instruction: string | null | undefined) => (inUse ? isPairs(inUse) : !!saidIn(instruction)?.pairs);
export const saidWhy = (s: Said) => `The instruction asks learners to work ${s.words}.`;

export type Choice = { way: Interaction; why: string; pairs?: boolean };
/** What can be chosen at once, with no AI: an activity with one way, or an instruction that says it. */
export const PARTNERS_WHY = 'Partners have different versions, so they need each other.';
/** A game of cards or squares (Go fish, Battleships): people play it against each other, or one learner plays the computer. Its
 *  own rule says what is best, so nobody is asked, and a teacher who chose another way is told nothing. */
const GAMES = ['goFish', 'ships', 'secretPicture'];
export const isGame = (content: JSONContent | null | undefined) => communicativeIn(content).some((a) => GAMES.includes(a.kind));
const GAME_WHY = 'It’s a game, and learners play it against each other.';
type Versions = { dist?: Dist | null; variants?: string[] | null; variant?: string | null };
export function chooseByWords(content: JSONContent | null | undefined, instruction: string | null | undefined, main?: Versions | null): Choice | null {
  const rule = interactionRule(content);
  if (forPartners(main) && rule.allowed.includes('groups')) return { way: 'groups', why: PARTNERS_WHY, ...(saidIn(instruction)?.pairs ? { pairs: true } : {}) };
  if (rule.allowed.length === 1) return { way: rule.allowed[0], why: rule.fixed ?? 'This task always works this way.' };
  const said = saidIn(instruction);
  if (said && rule.allowed.includes(said.way)) return { way: said.way, why: saidWhy(said), ...(said.pairs ? { pairs: true } : {}) };
  if (isGame(content) && rule.allowed.includes('groups')) return { way: 'groups', why: GAME_WHY };
  // An activity that gives each partner a different part.
  const own = ownVersionsLine(content);
  return own && rule.allowed.includes('groups') ? { way: 'groups', why: own } : null;
}

// Whether a task's words have changed a lot -------------------------------------------------------

export function wordsIn(content: JSONContent | null | undefined): string {
  const out: string[] = [];
  const walk = (n: JSONContent) => { if (n.text) out.push(n.text); for (const k of ['prompt', 'title', 'instruction', 'question']) if (typeof n.attrs?.[k] === 'string') out.push(n.attrs[k] as string); n.content?.forEach(walk); if (n.type === 'paragraph') out.push('\n'); };
  if (content) walk(content);
  return out.join(' ').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const plain = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}’']+/gu) ?? [];
/** A small print of a task's words: no words can be read from it, but two prints say how alike two texts are. The
 *  way its instruction asks for and its kinds of activity come first, because a change there always counts. */
export function sketchOf(t: { title?: string; instructions?: string; content?: JSONContent | null }): string {
  const words = new Set(plain(`${t.title ?? ''} ${t.instructions ?? ''} ${wordsIn(t.content)}`)), said = saidIn(t.instructions);
  const kinds = activitiesIn(t.content).map((a) => a.kind).join('+');
  return `${said ? said.way + (said.pairs ? '2' : '') : ''}|${kinds}|${[...words].map(hash).sort((a, b) => a - b).slice(0, 40).map((n) => (n % 46656).toString(36)).join(' ')}`;
}
/** Whether the task's words are much the same as when this print was made. */
export function muchTheSame(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [aw, ak, at] = a.split('|'), [bw, bk, bt] = b.split('|');
  if (aw !== bw || ak !== bk) return false;
  const x = new Set(at.split(' ')), y = new Set(bt.split(' ')), both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, Math.min(40, x.size + y.size - both)) >= 0.5;
}
/** Enough written to choose from: an activity, or an instruction or a text of a few words. */
export const enoughToChoose = (t: { title?: string; instructions?: string; content?: JSONContent | null }) =>
  offersInteraction(t.content) && (activitiesIn(t.content).length > 0 || plain(`${t.instructions ?? ''} ${wordsIn(t.content)}`).length >= 5);

// What the pane says ------------------------------------------------------------------------------

export type Suggestion = { way: Interaction; why: string; pairs?: boolean };
/** Another way that may work better, or nothing: never when the teacher has kept their choice for these words, and
 *  never when the way can't be used. `now` is how the task is done now. */
export function suggestionFor(t: Chosen & Versions & { title?: string; instructions?: string; content?: JSONContent | null }, now: Interaction): Suggestion | null {
  // What was chosen for the teacher follows the task by itself.
  if (isOpen(t) || t.interactionBy === 'auto') return null;
  const sketch = sketchOf(t), note = t.interactionNote;
  if (note?.kept && muchTheSame(note.kept, sketch)) return null;
  const rule = interactionRule(t.content);
  if (rule.allowed.length === 1) return null;
  if (forPartners(t)) return now !== 'groups' && rule.allowed.includes('groups') ? { way: 'groups', why: PARTNERS_WHY } : null;
  const said = saidIn(t.instructions);
  if (said) return said.way !== now && rule.allowed.includes(said.way) ? { way: said.way, why: saidWhy(said), ...(said.pairs ? { pairs: true } : {}) } : null;
  if (t.interactionBy === 'teacher' && !isGame(t.content) && note?.to && note.to !== now && rule.allowed.includes(note.to) && muchTheSame(note.of, sketch)) return { way: note.to, why: note.toWhy ?? '' };
  return null;
}
