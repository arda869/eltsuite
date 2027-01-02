import { useEffect, useRef, useState } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { hasKeyboard, isMac, keyLabel, typingIn } from './keys';
import { COMMANDS, SHORTCUTS, choices, comboFrom, isKey, isLetterKey, keysOf, whyNot, type CmdId, type PlaceId, type Shortcut, type ShortcutId } from './shortcutTable';

// The shortcuts at work: reading a key press against the one list (lib/shortcutTable.ts), the words for a tip or a
// menu, the keys teachers chose themselves (Settings, users/{uid}.keys) and the switch for letters (users/{uid}.letterKeys).

export { COMMANDS, type Cmd, type CmdId, type PlaceId, type ShortcutId } from './shortcutTable';

export const comboOf = (e: KeyboardEvent) => comboFrom(e, isMac);
export const label = (combo: string) => combo.split(' ').map(keyLabel).join(' ');
export const keyOf = (id: ShortcutId) => keysOf(id, isMac)[0];
/** The key as people read it on this computer, for a tip or a menu. Nothing where the key wouldn't work. */
export const hintOf = (id: ShortcutId): string | undefined => (hasKeyboard() && (!learner || (SHORTCUTS[id] as Shortcut).all) && (lettersOn || !isLetterKey(keyOf(id))) ? label(keyOf(id)) : undefined);
export const tipOf = (words: string, id: ShortcutId) => { const h = hintOf(id); return h ? `${words} (${h})` : words; };

// ------------------------------------------------------------ is this key for us?

// Until we know this is a teacher, letters wait: a guest in a call or a lesson has none.
let learner = true;
export const keysForLearner = (on: boolean) => { learner = on; if (on) lettersOn = true; };
/** A window, a question or a full-page view over the page, that can be seen (some are kept behind, put away). `within`: the part that asks, which may be in one itself. */
export function covered(within?: Element | null): boolean {
  return [...document.querySelectorAll('.wn-back:not(.wn-hidden), [role="dialog"][aria-modal="true"], dialog[open], .ask-scrim')].some((x) => (!within || !x.contains(within)) && !x.closest('[data-leaving]') && x.getClientRects().length > 0);
}
const inList = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('[role="menu"], [role="listbox"], [role="combobox"], [role="menubar"]');
// Somebody typing in a window goes on for a moment when it closes under them (a space pressed a button in it). Those letters
// are no shortcuts for the page behind, until they pause. Enter and Escape end the typing: the next letter counts.
// A letter that a window used itself (the lists of G and N) was no typing. `begun`: the key went down in a window, which may have closed before the page behind hears of it.
let typed: { timeStamp: number; defaultPrevented: boolean } | null = null, runningOn = false, begun = false;
if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => {
  const inWindow = begun = covered(), letter = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
  runningOn = !inWindow && letter && !!typed && !typed.defaultPrevented && e.timeStamp - typed.timeStamp < 800;
  typed = letter && (inWindow || runningOn) ? e : e.key === 'Shift' ? typed : null;
}, true);
/** The letters just pressed were a word, not a choice in the list of G or N: the rest of it is no shortcut either. */
export const wasWord = (e: KeyboardEvent) => { typed = { timeStamp: e.timeStamp, defaultPrevented: false }; };
// G and N make things and leave the page, so they ask for more: not in the middle of a word, and not just after a click
// beside the box somebody was writing in, until they pause. “Hold the sound” with the cursor nowhere makes no document.
const PAUSE = 800, AFTER_BOX = 5000;
let lastLetter: { timeStamp: number; defaultPrevented: boolean } | null = null, left = -Infinity, inRun = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Shift') return;
    const letter = (e.key.length === 1 || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey && !e.altKey;
    inRun = letter && (e.timeStamp - left < AFTER_BOX || (!!lastLetter && !lastLetter.defaultPrevented && e.timeStamp - lastLetter.timeStamp < PAUSE));
    // Each letter of it keeps the next one waiting. Another key, or a new page, ends it.
    if (letter && e.timeStamp - left < AFTER_BOX) left = e.timeStamp - AFTER_BOX + PAUSE; else if (!letter) left = -Infinity;
    lastLetter = letter ? e : null;
  }, true);
  window.addEventListener('pointerdown', (e) => {
    const at = document.activeElement, on = e.target as Element | null;
    left = at && typingIn(at) && !at.contains(on) && !on?.closest?.('a, button, [role="button"]') ? e.timeStamp : -Infinity;
    lastLetter = null;
  }, true);
  window.addEventListener('popstate', () => { left = -Infinity; });
}
/** A letter that belongs to a word somebody is writing with the cursor nowhere. */
export const midWord = () => inRun;
/** Something is open to write in (data-writing) and the cursor isn't in another place: a letter is a word that missed it. */
const writingOpen = () => { const at = document.activeElement; return at && at !== document.body ? !!at.closest('[data-writing]') : !!document.querySelector('[data-writing]'); };
/** Letters, numbers and signs pressed alone: only where nobody writes, chooses in a list or has a window open, and not when switched off. */
export const letterFree = (e: KeyboardEvent, within?: Element | null) => lettersOn && !writingOpen() && !runningOn && !(begun && !covered()) && !typingIn(e.target) && !typingIn(document.activeElement) && !inList(e.target) && !covered(within);
/** Is this key press the shortcut? Everything the rules ask for is checked here, so no page has to. */
export function pressed(e: KeyboardEvent, id: ShortcutId, within?: Element | null): boolean {
  const s: Shortcut = SHORTCUTS[id], combo = comboOf(e);
  if (!isKey(e, id, isMac)) return false;
  if (learner && !s.all) return false;
  return !isLetterKey(combo) || letterFree(e, within);
}

/** Print and Save are the page's, wherever in it the person is: a box or a setting that keeps its keys to itself lets these through. */
export const pagesKey = (e: { nativeEvent: KeyboardEvent }) => pressed(e.nativeEvent, 'print') || pressed(e.nativeEvent, 'save');

/** The number of an answer, 1 to 4, or 0. The cards may fill the window themselves. */
export const numberPressed = (e: KeyboardEvent) => (pressed(e, 'answer', document.querySelector('.fl-full')) ? Number(comboOf(e)) : 0);

// ------------------------------------------------------------ where the person is

let places: { at: PlaceId[]; beside: boolean }[] = [];
/** A page says which place it is, for the ? panel: the last one to come is where the person is. `beside`: it goes with any page (a call). */
export function useShortcutPlace(at: PlaceId[] | null, beside = false) {
  const key = at?.join(' ') ?? '';
  useEffect(() => {
    if (!key) return;
    const mine = { at: key.split(' ') as PlaceId[], beside };
    places = [...places, mine];
    return () => { places = places.filter((x) => x !== mine); };
  }, [key, beside]);
}
export const placeNow = (): PlaceId[] => [...new Set([...(places.filter((x) => !x.beside).at(-1)?.at ?? (['start'] as PlaceId[])), ...places.filter((x) => x.beside).flatMap((x) => x.at)])];

/** The rows of one place, as this person has them: none they can't use, and no letters when letters are off. */
export function rowsOf(place: PlaceId, search = keyFor('search')): { id: string; keys: string[]; what: string }[] {
  return (Object.keys(SHORTCUTS) as ShortcutId[]).filter((id) => { const s: Shortcut = SHORTCUTS[id]; return s.places.includes(place) && (!learner || s.all); })
    .map((id) => ({ id, keys: (id === 'search' && search ? [search] : keysOf(id, isMac)).filter((k) => lettersOn || (SHORTCUTS[id].places as PlaceId[]).includes('writing') || !isLetterKey(k)), what: SHORTCUTS[id].label }))
    .filter((r) => r.keys.length);
}

/** What N offers here besides the four that are everywhere. `when`: inside a file, where N works at all (the lesson's task list). */
export type NewHere = { label: string; letter: string; icon?: string; run: () => void };
type Here = { items: () => NewHere[]; when?: (e: KeyboardEvent) => boolean };
let heres: Here[] = [];
export function useNewHere(items: NewHere[], when?: Here['when']) {
  const now = useRef({ items, when });
  now.current = { items, when };
  useEffect(() => {
    const mine: Here = { items: () => now.current.items, when: (e) => now.current.when?.(e) ?? false };
    heres = [...heres, mine];
    return () => { heres = heres.filter((x) => x !== mine); };
  }, []);
}
export const newHere = () => heres.at(-1);
/** A page's own things in N's list, each with a letter that is free: the teacher may have given theirs to something else. `only`: nothing else is in the list. */
export function withLetters(items: NewHere[], only = false): NewHere[] {
  const { letter } = choicesNow(), used = new Set(only ? [] : COMMANDS.filter((c) => c.group === 'New').map((c) => letter[c.id]));
  return items.map((h) => {
    const l = [h.letter, ...h.label.toUpperCase().replace(/[^A-Z]/g, ''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((x) => !used.has(x)) ?? '';
    used.add(l);
    return { ...h, letter: l };
  });
}

// Pages where something is written, marked, taught or played: a lesson, a document or file, a recording, a game. A letter
// pressed there with the cursor nowhere is nearly always writing, so G and N don't open their lists. A part of another
// page says the same with data-own-keys.
const WORK = [/^\/class\/[^/]+\/lesson\/./, /^\/(doc|s|g|play|call|game|quiz|game-host|quiz-host)\/./, /^\/studio\/task\/./, /^\/media\/(recording|video|together)\/(?!new\/?$)./, /^\/resource-hub\/admin\/./, /^\/(writing-feedback\/read|pronunciation\/check|ai-conversation\/check)\/./, /^\/language-feedback\/(recordings|texts|conversations)\/./];
export const isWorkPage = (path: string) => WORK.some((r) => r.test(path));

// ------------------------------------------------------------ a teacher's own keys

export type Keys = Record<string, string>;
const localKey = (uid: string) => `ll.keys.${uid}`, localLetters = (uid: string) => `ll.keys.letters.${uid}`;
let activeUid = '', mine: Keys = {}, lettersOn = true;
const listeners = new Set<() => void>();
let worked: ReturnType<typeof choices> | null = null; // what they come to, until they change
const publish = () => {
  worked = null;
  try { if (activeUid) { localStorage.setItem(localKey(activeUid), JSON.stringify(mine)); localStorage.setItem(localLetters(activeUid), lettersOn ? '1' : '0'); } } catch { /* fine */ }
  listeners.forEach((f) => f());
};
export const choicesNow = () => (worked ??= choices(mine, isMac));
export const keyFor = (id: CmdId) => choicesNow().combo[id] ?? '';
/** The saved keys and what they mean, kept up to date. */
export function useKeys() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => void listeners.delete(f); }, []);
  return { saved: mine, ...choicesNow(), letters: lettersOn };
}
export async function loadKeys(uid: string) {
  activeUid = uid;
  try { mine = JSON.parse(localStorage.getItem(localKey(uid)) || '{}') ?? {}; lettersOn = localStorage.getItem(localLetters(uid)) !== '0'; } catch { mine = {}; lettersOn = true; }
  publish();
  try {
    const d = (await getDoc(doc(db, 'users', uid))).data();
    if (activeUid !== uid || !d) return;
    if (d.keys && typeof d.keys === 'object') mine = { ...d.keys };
    lettersOn = d.letterKeys !== false;
    publish();
  } catch { /* the device's copy will do */ }
}
const keep = async (part: { keys?: Keys; letterKeys?: boolean }) => {
  publish();
  const uid = auth.currentUser?.uid;
  if (uid) await updateDoc(doc(db, 'users', uid), part).catch(() => {});
};
/** `combo` as it is kept: "G H" for a letter in a list, "Mod+J" for a combination. Nothing puts back ours. */
export function setKey(id: CmdId, combo: string | null) {
  mine = { ...mine };
  if (!combo || combo === COMMANDS.find((c) => c.id === id)!.def) delete mine[id];
  else mine[id] = combo;
  return keep({ keys: mine });
}
export function resetKeys() { mine = {}; return keep({ keys: {} }); }
export function setLetterKeys(on: boolean) { lettersOn = on; return keep({ letterKeys: on }); }

/** Why these keys can't be used for this, in words. */
export function problemWith(id: CmdId, combo: string): string {
  const cmd = COMMANDS.find((c) => c.id === id)!, now = choicesNow();
  if (cmd.group !== 'Everywhere') {
    if (!/^[A-Z0-9]$/.test(combo)) return 'Press one letter or number.';
    const other = COMMANDS.find((c) => c.id !== id && c.group === cmd.group && now.letter[c.id] === combo);
    return other ? `${combo} is already ${other.label}. Press another letter, or change ${other.label} first.` : '';
  }
  const why = whyNot(combo, isMac, id === 'search');
  if (why === 'browser') return `${label(combo)} belongs to your browser. Try another key.`;
  if (why === 'typing') return `${label(combo)} types a letter on some keyboards. Try another key.`;
  if (why === 'letter') return `A letter alone would get in the way of writing. Add ${isMac ? '⌘' : 'Ctrl'}.`;
  if (why === 'ours') return `${label(combo)} already does something else. Try another key.`;
  const other = COMMANDS.find((c) => c.id !== id && now.combo[c.id] === combo);
  return other ? `${label(combo)} is already ${other.label}. Try another key.` : '';
}
