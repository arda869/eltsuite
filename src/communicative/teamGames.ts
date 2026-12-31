import { plainI } from '../lib/plainI';
import type { ActivityConfig, Participant } from './model';
import { ALPHABET, crosswordLetters, crosswordOf, hangmanPattern, hangmanSolved, letterKey, lettersIn, livesOf, sideOf, slotCells, wordOf, type CrosswordLayout, type CrosswordSlot, type GameKind } from './gameModel';
import type { ActivityActor, ActivityState } from './state';

// The rules of back to the board, paired crossword and hangman. Like pairActivities.ts, they run inside
// the live service's transaction, in previews and in the offline copy. A learner's device only gets what
// gameStateForLearner and gameConfigForLearner keep: the guesser never gets the word, learner A never
// gets the down words (nor B the across words) before the reveal, and nobody gets a hangman word
// before it is finished.

export type BoardTurn = { item: string; guesser: string; team: string; result: 'got' | 'skipped' };
/**
 * Back to the board: the word now on the board (`at`), who is guessing, every word so far and the points.
 * `total`: how many words there are, since a learner's device holds only the word on the board.
 * `shown`: false while the word is covered: at the start, after each word that is guessed and whenever the
 * teacher changes the guesser, so no word goes up before the guesser has turned away. A skip keeps the same
 * guesser, so the next word shows straight away. Games started before this have no `shown`, and their word is showing.
 */
export type BoardGame = { at: number; guesser: string; turns: BoardTurn[]; scores: Record<string, number>; done: boolean; total?: number; shown?: boolean };
/** Paired crossword: the grid (no letters) and each learner's half. A learner's own view keeps only their own half and who has the other one. */
export type CrosswordGame = CrosswordLayout & { roles: Record<string, 'a' | 'b'>; partners?: string[] };
export type HangmanResult = { item: string; result: 'won' | 'lost' | 'shown' | 'skipped'; wrong: number };
/** Hangman: the word now (`at`, `item`), the letters tried, the word as learners see it and the words so far. `total`: how many words there are, since a learner's device never holds the words to come. */
export type HangmanGame = {
  at: number; item: string; guessed: string[]; wrong: string[]; pattern: string[]; status: 'playing' | 'won' | 'lost' | 'shown';
  suggestions: Record<string, string>; results: HangmanResult[]; done: boolean; by?: string; total?: number;
};
export type GameState = { board?: BoardGame; crossword?: CrosswordGame; hangman?: HangmanGame };

export type GameAction =
  | { type: 'boardShow' | 'boardGot' | 'boardSkip'; at: number }
  | { type: 'boardGuesser'; to?: string }
  | { type: 'cwFill'; cells: Record<string, string> }
  | { type: 'cwDone' }
  | { type: 'hangGuess' | 'hangSuggest'; letter: string; at: number }
  | { type: 'hangShow' | 'hangSkip' | 'hangNext'; at: number };
export const GAME_ACTIONS = ['boardShow', 'boardGot', 'boardSkip', 'boardGuesser', 'cwFill', 'cwDone', 'hangGuess', 'hangSuggest', 'hangShow', 'hangSkip', 'hangNext'];
/** A learner's own moves. They may come from a slightly older screen: the rules check them against the state now. */
export const GAME_PERSONAL_COMMANDS = ['cwFill', 'cwDone', 'hangGuess', 'hangSuggest', 'hangNext'];
export const GAME_REVEAL_LABEL: Partial<Record<GameKind, string>> = { pairedCrossword: 'Show both halves' };

const teamOfPerson = (s: Pick<ActivityState, 'people'>, id: string) => { const p = s.people.find(x => x.id === id); return p ? p.teamId ?? p.id : ''; };

/* ---------- Back to the board ---------- */

/** Who guesses, in turn: one learner from each team in rotation (or each learner, without teams). */
export function guesserOrder(people: readonly Participant[]): string[] {
  const teams = new Map<string, string[]>();
  for (const p of people) { const t = p.teamId ?? p.id; teams.set(t, [...teams.get(t) ?? [], p.id]); }
  const lists = [...teams.values()], out: string[] = [];
  for (let n = 0; n < Math.max(0, ...lists.map(l => l.length)); n++) for (const list of lists) if (list[n]) out.push(list[n]);
  return out;
}
export function nextGuesser(people: readonly Participant[], current: string): string {
  const order = guesserOrder(people), at = order.indexOf(current);
  return order[(at + 1) % Math.max(1, order.length)] ?? '';
}
/** Whether the word is up for the class to explain. Covered, it reaches no learner's device. */
export const boardShowing = (b: Pick<BoardGame, 'shown' | 'done'> | undefined) => !!b && !b.done && b.shown !== false;

/* ---------- Paired crossword ---------- */

/** The cells a learner fills: their partner's words, apart from letters their own words already give them. */
export function cellsToFill(cw: CrosswordLayout, role: 'a' | 'b'): string[] {
  const mine = new Set(cw.slots.filter(s => s.dir === sideOf(role)).flatMap(slotCells));
  return [...new Set(cw.slots.filter(s => s.dir !== sideOf(role)).flatMap(slotCells))].filter(k => !mine.has(k));
}
/** The letters a learner's own words put in the grid. */
export function givenCells(cw: CrosswordLayout, role: 'a' | 'b', words: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const slot of cw.slots.filter(s => s.dir === sideOf(role))) {
    const letters = [...crosswordLetters(words[slot.item] ?? '')];
    slotCells(slot).forEach((k, i) => { if (letters[i]) out[k] = letters[i]; });
  }
  return out;
}
/** Every letter of the grid, from the config's words. The teacher and the reveal use this. */
export function crosswordAnswer(c: ActivityConfig, cw: CrosswordLayout): Record<string, string> {
  const words = wordsOf(c);
  return { ...givenCells(cw, 'a', words), ...givenCells(cw, 'b', words) };
}
const sameLetter = (a = '', b = '') => !!a && !!b && (letterKey(a) || a) === (letterKey(b) || b);
const wordsOf = (c: ActivityConfig) => Object.fromEntries(c.items.map(i => [i.id, wordOf(i)]));
/** The partner's words a learner has filled in correctly. */
export function wordsRight(c: ActivityConfig, cw: CrosswordLayout, role: 'a' | 'b', cells: Record<string, string> = {}): CrosswordSlot[] {
  const key = crosswordAnswer(c, cw), given = new Set(Object.keys(givenCells(cw, role, wordsOf(c))));
  return cw.slots.filter(s => s.dir !== sideOf(role) && slotCells(s).every(k => given.has(k) || sameLetter(cells[k], key[k])));
}
function roleForJoiner(cw: CrosswordGame): 'a' | 'b' {
  const roles = Object.values(cw.roles);
  return roles.filter(r => r === 'b').length < roles.filter(r => r === 'a').length ? 'b' : 'a';
}

/* ---------- Hangman ---------- */

function hangmanAt(c: ActivityConfig, at: number, results: HangmanResult[]): HangmanGame {
  const item = c.items[at];
  return { at, item: item?.id ?? '', guessed: [], wrong: [], pattern: hangmanPattern(wordOf(item), []), status: 'playing', suggestions: {}, results, done: !item, total: c.items.length };
}
function finishWord(c: ActivityConfig, hg: HangmanGame, result: HangmanResult['result']) {
  hg.status = result === 'won' ? 'won' : result === 'lost' ? 'lost' : 'shown';
  hg.suggestions = {};
  hg.pattern = [...wordOf(c.items[hg.at]).normalize('NFC')];
  hg.results = [...hg.results.filter(r => r.item !== hg.item), { item: hg.item, result, wrong: hg.wrong.length }];
  if (hg.at >= c.items.length - 1) hg.done = true;
}

/* ---------- Start, join and moves ---------- */

export function gameStart(c: ActivityConfig, s: ActivityState): void {
  if (c.kind === 'backToBoard') s.board = { at: 0, guesser: guesserOrder(s.people)[0] ?? '', turns: [], scores: {}, done: !c.items.length, total: c.items.length, shown: false };
  if (c.kind === 'pairedCrossword') s.crossword = { ...crosswordOf(c.items), roles: Object.fromEntries(s.people.map((p, n) => [p.id, n % 2 ? 'b' : 'a'])) };
  if (c.kind === 'hangman') s.hangman = hangmanAt(c, 0, []);
}

/** A learner who joins after the start takes the half fewer learners have. */
export function gameJoin(c: ActivityConfig, s: ActivityState, person: Participant): void {
  if (c.kind === 'pairedCrossword' && s.crossword && !s.crossword.roles[person.id]) s.crossword.roles[person.id] = roleForJoiner(s.crossword);
  if (c.kind === 'backToBoard' && s.board && !s.board.guesser) s.board.guesser = person.id;
}

/** Runs one of these games' own moves on `s` (already a copy of `state`). False when the move is not one of theirs. */
export function gameTransition(c: ActivityConfig, state: ActivityState, s: ActivityState, a: { type: string }, actor: ActivityActor): boolean {
  if (!GAME_ACTIONS.includes(a.type)) return false;
  const act = a as GameAction, member = state.people.some(p => p.id === actor.id);
  const running = () => { if (state.phase !== 'running') throw new Error('Wait for your teacher to start.'); };
  const only = (kind: GameKind) => { if (c.kind !== kind) throw new Error('Use the controls for this activity.'); };
  const teacher = (message: string) => { if (!actor.teacher) throw new Error(message); };
  const learner = () => { if (actor.teacher || !member) throw new Error('Only learners in this activity can do this.'); };
  switch (act.type) {
    case 'boardShow': {
      only('backToBoard'); teacher('Your teacher shows the word.'); running();
      const b = s.board;
      if (!b) throw new Error('Start the activity first.');
      if (b.done) throw new Error('That was the last word.');
      if (act.at !== b.at) throw new Error('The board has moved on to another word.');
      b.shown = true;
      return true;
    }
    case 'boardGot': case 'boardSkip': {
      only('backToBoard'); teacher('Your teacher keeps the score.'); running();
      const b = s.board;
      if (!b) throw new Error('Start the activity first.');
      if (b.done) throw new Error('That was the last word.');
      if (act.at !== b.at) throw new Error('The board has moved on to another word.');
      const item = c.items[b.at], team = teamOfPerson(state, b.guesser) || b.guesser, got = act.type === 'boardGot';
      if (!item) throw new Error('That was the last word.');
      if (got && b.shown === false) throw new Error('Show the word first.');
      b.turns.push({ item: item.id, guesser: b.guesser, team, result: got ? 'got' : 'skipped' });
      if (got) b.scores[team] = (b.scores[team] ?? 0) + 1;
      b.at++;
      if (b.at >= c.items.length) b.done = true;
      else if (got) {
        // After a word is guessed the next one waits, covered: the next learner turns away, or the teacher chooses someone else.
        if (c.settings.guesserChange !== 'teacher') b.guesser = nextGuesser(state.people, b.guesser);
        b.shown = false;
      }
      return true;
    }
    case 'boardGuesser': {
      only('backToBoard'); teacher('Your teacher chooses who guesses.'); running();
      const b = s.board;
      if (!b) throw new Error('Start the activity first.');
      if (act.to !== undefined && !state.people.some(p => p.id === act.to)) throw new Error('Choose a learner in this activity.');
      const to = act.to ?? nextGuesser(state.people, b.guesser);
      if (to === b.guesser || b.done) { b.guesser = to; return true; }
      // The new guesser has seen a word that is showing, so it is skipped and the next one waits, covered.
      if (b.shown !== false) {
        const item = c.items[b.at];
        if (item) b.turns.push({ item: item.id, guesser: b.guesser, team: teamOfPerson(state, b.guesser) || b.guesser, result: 'skipped' });
        b.at++;
        if (b.at >= c.items.length) b.done = true;
      }
      b.guesser = to;
      if (!b.done) b.shown = false;
      return true;
    }
    case 'cwFill': case 'cwDone': {
      only('pairedCrossword'); running(); learner();
      const cw = s.crossword, role = cw?.roles[actor.id];
      if (!cw || !role) throw new Error('Wait for your teacher to give you your half.');
      if (act.type === 'cwFill') {
        if (!act.cells || typeof act.cells !== 'object' || Array.isArray(act.cells)) throw new Error('Type a letter in a square.');
        const open = new Set(cellsToFill(cw, role)), cells: Record<string, string> = {};
        for (const [k, v] of Object.entries(act.cells)) {
          if (!open.has(k)) continue;
          const letter = typeof v === 'string' ? plainI(v.normalize('NFC')).toUpperCase().slice(0, 1) : '';
          if (/^[A-ZÀ-ÖØ-Þ]$/.test(letter)) cells[k] = letter;
        }
        s.answers[actor.id] = cells;
      } else s.completed = [...new Set([...(s.completed ?? []), actor.id])];
      return true;
    }
    case 'hangGuess': case 'hangSuggest': {
      only('hangman'); running();
      const hg = s.hangman, mode = c.settings.mode;
      if (!hg) throw new Error('Wait for your teacher to start.');
      if (act.type === 'hangGuess' && !actor.teacher) { learner(); if (mode === 'class') throw new Error('Suggest a letter. Your teacher chooses which one to play.'); }
      if (act.type === 'hangSuggest') { learner(); if (mode !== 'class') throw new Error('Choose a letter to play it.'); }
      if (act.at !== hg.at) throw new Error('The word has changed. Look at the new word.');
      if (hg.status !== 'playing') throw new Error('This word is finished. Wait for the next one.');
      const letter = letterKey(String(act.letter ?? ''));
      if (!ALPHABET.includes(letter)) throw new Error('Choose a letter from A to Z.');
      if (act.type === 'hangSuggest') {
        if (hg.guessed.includes(letter)) throw new Error('That letter has been tried. Choose another one.');
        if (hg.suggestions[actor.id] === letter) delete hg.suggestions[actor.id]; else hg.suggestions[actor.id] = letter;
        return true;
      }
      if (hg.guessed.includes(letter)) return true; // tried already: nothing changes
      const word = wordOf(c.items[hg.at]);
      hg.guessed.push(letter); hg.by = actor.id; hg.suggestions = {};
      if (!lettersIn(word).includes(letter)) hg.wrong.push(letter);
      hg.pattern = hangmanPattern(word, hg.guessed);
      if (hangmanSolved(word, hg.guessed)) finishWord(c, hg, 'won');
      else if (hg.wrong.length >= livesOf(c)) finishWord(c, hg, 'lost');
      return true;
    }
    case 'hangShow': case 'hangSkip': {
      only('hangman'); teacher('Your teacher runs the game.'); running();
      const hg = s.hangman;
      if (!hg) throw new Error('Start the activity first.');
      if (act.at !== hg.at) throw new Error('The word has changed. Look at the new word.');
      if (hg.status !== 'playing') throw new Error('This word is finished. Choose Next word.');
      finishWord(c, hg, act.type === 'hangShow' ? 'shown' : 'skipped');
      // Skip goes straight on to the next word.
      if (act.type === 'hangSkip' && hg.at < c.items.length - 1) s.hangman = hangmanAt(c, hg.at + 1, hg.results);
      return true;
    }
    case 'hangNext': {
      only('hangman'); running();
      if (!actor.teacher) { learner(); if (c.settings.mode === 'class') throw new Error('Your teacher moves on to the next word.'); }
      const hg = s.hangman;
      if (!hg) throw new Error('Start the activity first.');
      if (act.at !== hg.at) return true; // someone in the group has already moved on
      if (hg.status === 'playing') throw new Error('Finish this word first.');
      if (hg.at >= c.items.length - 1) { hg.done = true; return true; }
      s.hangman = hangmanAt(c, hg.at + 1, hg.results);
      return true;
    }
  }
  return false;
}

/* ---------- What a learner's device receives ---------- */

export function gameStateForLearner(c: ActivityConfig, s: ActivityState, learnerId: string, out: ActivityState): void {
  if (c.kind === 'pairedCrossword' && s.crossword) {
    const role = s.crossword.roles[learnerId];
    out.crossword = { rows: s.crossword.rows, cols: s.crossword.cols, slots: s.crossword.slots.map(x => ({ ...x })), roles: role ? { [learnerId]: role } : {},
      partners: role ? Object.entries(s.crossword.roles).filter(([id, r]) => id !== learnerId && r !== role).map(([id]) => id) : [] };
  }
  if (c.kind === 'hangman' && s.hangman) out.hangman = { ...structuredClone(s.hangman), suggestions: s.hangman.suggestions[learnerId] ? { [learnerId]: s.hangman.suggestions[learnerId] } : {} };
}

export function gameConfigForLearner(c: ActivityConfig, s: ActivityState, learnerId: string, out: ActivityConfig): void {
  if (s.phase === 'revealed') return;
  if (c.kind === 'backToBoard') {
    const b = s.board;
    if (b?.done) return;
    // The guesser gets no word at all. Everyone else gets only the word on the board now, once it is showing.
    const now = c.items[b?.at ?? 0]?.id;
    // Teams on the class board: the team that is guessing may have a phone among them, so none of them holds the word.
    out.items = !b || !boardShowing(b) || b.guesser === learnerId || c.settings.playTeams ? [] : out.items.filter(item => item.id === now);
  }
  if (c.kind === 'pairedCrossword') {
    const cw = s.crossword, role = cw?.roles[learnerId];
    const own = new Set(cw && role ? cw.slots.filter(x => x.dir === sideOf(role)).map(x => x.item) : []);
    out.items = out.items.filter(item => own.has(item.id));
  }
  if (c.kind === 'hangman') {
    const hg = s.hangman, finished = new Set((hg?.results ?? []).map(r => r.item));
    if (hg && hg.status !== 'playing') finished.add(hg.item);
    // Finished words in full; the word now as its clue and picture only; later words not at all.
    out.items = out.items.filter(item => finished.has(item.id) || item.id === hg?.item)
      .map(item => finished.has(item.id) ? item : { id: item.id, title: '', content: [], ...(item.clue ? { clue: item.clue } : {}), ...(item.picture ? { picture: item.picture } : {}) });
  }
}

/**
 * Why one learner's screen can't be shown to the whole class yet, or null when it can. Sharing a screen
 * sends that learner's own view to every device, so it must hold nothing the others may not see.
 */
export function gameShareBlocked(c: ActivityConfig, s: ActivityState, learnerId: string): string | null {
  if (s.phase === 'revealed') return null;
  if (c.kind === 'backToBoard' && boardShowing(s.board) && s.board!.guesser !== learnerId) return 'This screen shows the word, so the guesser would see it. Share the guesser’s screen instead.';
  if (c.kind === 'pairedCrossword' && s.crossword?.roles[learnerId]) return 'This screen shows one learner’s half of the crossword. Choose Show both halves first.';
  return null;
}

/* ---------- Teacher progress ---------- */

export function gameResult(c: ActivityConfig, s: ActivityState, person: string, title: (id: string | undefined) => string) {
  const details: { label: string; value: string; correct?: boolean }[] = [];
  let done = 0, total = c.items.length || 1, finished = false, correct: boolean | null = null;
  if (c.kind === 'backToBoard') {
    const b = s.board, team = teamOfPerson(s, person);
    done = b?.turns.length ?? 0; finished = !!b?.done;
    if (c.settings.teamNames?.[team]) details.push({ label: 'Team', value: c.settings.teamNames[team] });
    details.push({ label: 'Points', value: String(b?.scores[team] ?? 0) });
    for (const t of b?.turns ?? []) if (t.guesser === person) details.push({ label: title(t.item), value: t.result === 'got' ? 'Guessed it' : 'Skipped', correct: t.result === 'got' });
  }
  if (c.kind === 'pairedCrossword') {
    const cw = s.crossword, role = cw?.roles[person];
    if (cw && role) {
      const theirs = cw.slots.filter(x => x.dir !== sideOf(role)), right = wordsRight(c, cw, role, s.answers[person]), given = givenCells(cw, role, wordsOf(c)), cells = s.answers[person] ?? {};
      total = theirs.length || 1; done = right.length; finished = !!s.completed?.includes(person) || done === theirs.length;
      correct = finished ? done === theirs.length : null;
      details.push({ label: 'Half', value: role === 'a' ? 'Learner A: the across words' : 'Learner B: the down words' });
      for (const slot of theirs) {
        const typed = slotCells(slot).map(k => given[k] ?? cells[k] ?? '·').join('');
        details.push({ label: `${slot.n} ${slot.dir}`, value: typed, correct: right.includes(slot) });
      }
    }
  }
  if (c.kind === 'hangman') {
    const hg = s.hangman;
    done = hg?.results.length ?? 0; finished = !!hg?.done && hg.status !== 'playing';
    const label = { won: 'Guessed', lost: 'Not guessed', shown: 'Shown', skipped: 'Skipped' } as const;
    for (const r of hg?.results ?? []) details.push({ label: title(r.item), value: `${label[r.result]}${r.wrong ? ` · ${r.wrong} wrong` : ''}`, correct: r.result === 'won' });
    const tried = hg?.results ?? [];
    if (tried.length) correct = finished ? tried.every(r => r.result === 'won') : null;
  }
  return { done, total, finished, correct, details };
}
