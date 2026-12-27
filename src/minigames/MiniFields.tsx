import { useContext, useEffect, useId, useRef, useState, type ClipboardEvent, type ReactNode } from 'react';
import { CardField } from '../editor/RichAttrField';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { changeGame, changeSays, meant, unmeant } from './change';
import { ClassicOptions, OddMarks, PictureOf, ReadySets } from './ClassicFields';
import { gatesOf } from './dashRules';
import { docWords, keptDoc, partsIn, pictureIn, shortDoc, UNFAIR, unfair, withWords, type Side } from './dress';
import { QuizFields } from './QuizFields';
import { kindOf } from './kinds';
import { MiniSentenceFields, MiniSentenceNotes } from './MiniSentenceFields';
import { MINI_GAMES, MINI_LOOKS, MINI_SETTINGS, miniGroup, miniGroups, miniLabels, playable, type MiniGame, type MiniItem, type MiniLook } from './model';
import { pastedRows, useOneStep } from './pasted';
import { cleared, isSample, samplesLeft, theirs, typedOver } from './samples';
import { MiniStyle } from './together';
import { pictureOf } from './worlds';
import './mini-fields.css';

// Everything a teacher sets for a minigame, on the right wherever one is made: its words and clues, then
// which game they play in and how. Both take a whole game and hand back a whole game.

type Fields = { game: MiniGame; onChange: (g: MiniGame) => void };
export const MOST_WORDS = 40;

/** Says what a game still needs before it can be played, or nothing. */
export function miniNeeds(g: Pick<MiniGame, 'game' | 'items'>) {
  const need = MINI_GAMES.find((x) => x.k === g.game)!, have = playable(g.items, g.game).length;
  const [word, clue] = miniLabels(g.game).map((l) => l.toLowerCase());
  if (g.game === 'odd' && have < need.min) return g.items.some((i) => i.w.trim()) ? 'Each set needs three things or more, with the odd one marked.' : 'Odd one out needs a set of three things or more.';
  if (kindOf(g.game).card && have < need.min) return `${need.name} needs ${need.min} questions, each with its right answer.${have ? ` You have ${have}.` : ''}`;
  if (need.one && have < need.min) return `${need.name} needs ${need.min} ${word}s or more.${have ? ` You have ${have}.` : ''}`;
  if (have < need.min) return `${need.name} needs ${need.min === 1 ? need.optional ? `a ${word}` : `a ${word} with its ${clue}` : `${need.min} ${word}s, each with ${clue.endsWith('s') ? '' : /^[aeiou]/.test(clue) ? 'an ' : 'a '}${clue}`}.${have ? ` You have ${have}.` : ''}`;
  if (g.game === 'track') { const one = playable(g.items, 'track').find((i) => gatesOf({ ...g, title: '', settings: MINI_SETTINGS }, i, '').filter(Boolean).length < 2); if (one) return `Give “${one.w}” a wrong answer too, like this: ${one.w} | …`; }
  // What this game asks of the list as a whole (Speed sort: two to four groups).
  return kindOf(g.game).problem?.(g.items) ?? '';
}

/** Lines that are begun but can't be played as they are, in words; or ''. */
export function leftOut({ game, items }: Pick<MiniGame, 'game' | 'items'>): string {
  if (miniGroup(game) === 'sentences' || MINI_GAMES.find((g) => g.k === game)!.one) return ''; // said under the sentences, line by line
  const [a, b] = miniLabels(game).map((l) => l.toLowerCase()), quiz = !!kindOf(game).card, out = items.filter((i) => !playable([i], game).length);
  const say = (n: number, what: string, no: string) => (n ? `${n} ${what}${n === 1 ? ' has' : 's have'} no ${no}, so ${n === 1 ? 'it' : 'they'} won’t be in the game.` : '');
  const second = (i: MiniItem) => !!i.c.trim() || !!i.cp?.some(Boolean), first = (i: MiniItem) => !!(quiz ? i.w.split('|')[0] : i.w).trim();
  if (game === 'odd') { const n = out.filter((i) => i.w.trim()).length; return n ? `${n} ${n === 1 ? 'set needs' : 'sets need'} three things or more, with the odd one marked. ${n === 1 ? 'It' : 'They'} won’t be in the game yet.` : ''; }
  return [say(out.filter((i) => first(i) && !second(i)).length, a, b), say(out.filter((i) => !first(i) && second(i)).length, b.split(' or ')[0].replace(/s$/, ''), quiz ? 'right answer' : a)].filter(Boolean).join(' ');
}

/** space: where the game's pictures are kept (media.ts). Without it, none can be added. */
export function MiniWords(p: Fields & { space?: string }) {
  return <><SampleNote {...p} />{kindOf(p.game.game).card ? <QuizFields {...p} most={MOST_WORDS} left={leftOut(p.game)} /> : <WordList key={p.game.sample ? 'sample' : 'own'} {...p} />}</>;
}
/** Says which lines are samples, for as long as there are any. */
function SampleNote({ game, onChange }: Fields) {
  const left = samplesLeft(game), all = left === game.items.length, now = useRef(game); now.current = game;
  if (!left) return null;
  const clear = () => { const was = game; onChange(cleared(game)); showUndo('Cleared the samples.', () => onChange({ ...now.current, items: was.items, sample: was.sample })); };
  return (
    <div className="mini-sample">
      <p>{all ? 'These are samples, so you can try the game. Type over them, or clear them and start your own list.' : left === 1 ? 'One of these is still a sample.' : `${left} of these are still samples.`}</p>
      <span><button type="button" className="btn small-btn" onClick={clear}>Clear the samples</button><button type="button" className="btn small-btn" onClick={() => onChange(theirs(game))}>Keep them</button></span>
    </div>
  );
}
/** A sample is chosen whole when its field is opened, so typing takes its place. */
const chooseAll = (el: EventTarget) => window.setTimeout(() => {
  const box = (el as HTMLElement).closest?.('.mini-box') ?? document.activeElement?.closest('.mini-box'), field = document.activeElement as HTMLElement | null;
  if (field?.isContentEditable && (!box || box.contains(field))) window.getSelection()?.selectAllChildren(field);
}, 60);
function WordList({ game: given, onChange, space }: Fields & { space?: string }) {
  // Lines saved for another game are shown as they are meant. What is typed here now stays as it is typed.
  const [old] = useState(() => new Set(given.items.filter((i) => unmeant(i, given.game)).map((i) => i.w)));
  const game = old.size && given.items.some((i) => old.has(i.w)) ? { ...given, items: given.items.flatMap((i) => (old.has(i.w) ? meant([i], given.game) : [i])) } : given;
  const { items } = game;
  const [word, clue] = miniLabels(game.game), low = word.toLowerCase();
  // A sentence needs more room than a word.
  const { one } = MINI_GAMES.find((g) => g.k === game.game)!, odd = game.game === 'odd', prompts = game.game === 'noughts', track = game.game === 'track';
  const long = miniGroup(game.game) === 'sentences' || odd || prompts || track, most = long ? 160 : 40;
  const list = useRef<HTMLOListElement>(null);
  const now = useRef(game);
  now.current = game;
  // The box to go to once its row is there.
  const goTo = useRef<[row: number, part: 'w' | 'c'] | null>(null);
  const focus = (row: number, part: 'w' | 'c') => list.current?.children[row]?.querySelector<HTMLElement>(`[data-part='${part}']`)?.focus();
  useEffect(() => { if (goTo.current) { focus(...goTo.current); goTo.current = null; } }, [items.length]);
  const put = (next: MiniItem[]) => onChange({ ...now.current, items: next.slice(0, MOST_WORDS) });
  const once = useOneStep(() => now.current.items, put);
  const swap = (i: number, it: MiniItem) => put(now.current.items.map((x, k) => (k === i ? it : x)));
  // The words of a field stay plain, and its formatting is kept beside them (dress.ts).
  const set = (i: number, part: Side, doc: Parameters<typeof withWords>[3], text: string) => {
    const it = now.current.items[i], long = part === 'w' ? most : 160; if (!it) return;
    const kept = doc && docWords(doc).length > long ? shortDoc(doc, long) : doc;
    const next = withWords(it, part, kept ? docWords(kept) : text.slice(0, long), kept);
    swap(i, part === 'w' ? typedOver(now.current, it, next) : next);
  };
  const add = () => { goTo.current = [items.length, 'w']; put([...items, { w: '', c: '' }]); };
  const remove = (i: number) => {
    const gone = items[i];
    goTo.current = items.length > 1 ? [Math.min(i, items.length - 2), 'w'] : null;
    put(items.filter((_, k) => k !== i));
    if (gone.w.trim() || gone.c.trim() || gone.p || gone.cp) showUndo(`Deleted “${gone.w.trim() || gone.c.trim() || `${low} ${i + 1}`}”.`, () => put([...now.current.items.slice(0, i), gone, ...now.current.items.slice(i)]));
  };
  // “ticket, platform, luggage” is a list of words, so each one gets its own line. Not where commas are the content.
  const listed = (text: string) => (odd || prompts || track ? [] : text.split(',').map((x) => x.trim()).filter(Boolean));
  const key = (e: KeyboardEvent, i: number, part: Side) => {
    if (e.key !== 'Enter' || e.isComposing) return false;
    e.preventDefault();
    const words = part === 'w' ? listed(items[i].w) : [];
    if (words.length > 2) fill(words.map((w) => [w]), i, 'w');
    else if (part === 'w' && !one) focus(i, 'c');
    else if (i < items.length - 1) focus(i + 1, 'w');
    else if (items.length < MOST_WORDS) add();
    return true;
  };
  // Rows from a spreadsheet, or a list of lines, fill the words from here on.
  const fill = (rows: string[][], i: number, part: 'w' | 'c') => {
    // A list of words pasted into the samples takes their place.
    const next = part === 'w' && samplesLeft(game) === items.length ? [] : [...items];
    if (!next.length) i = 0;
    rows.forEach((r, k) => {
      const was = next[i + k] ?? { w: '', c: '' };
      next[i + k] = r.length > 1 && part === 'w' && !one ? withWords(withWords(was, 'w', r[0].slice(0, most)), 'c', r[1].slice(0, 160)) : withWords(was, part, r[0].slice(0, part === 'w' ? most : 160));
    });
    once.step(next.slice(0, MOST_WORDS));
  };
  const paste = (e: ClipboardEvent, i: number, part: 'w' | 'c') => {
    const text = e.clipboardData.getData('text/plain'), words = part === 'w' && !text.trim().includes('\n') ? listed(text) : [];
    const rows = words.length > 2 ? words.map((w) => [w]) : part === 'w' && !one ? pastedRows(text) : text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t').map((x) => x.trim()));
    if (rows.length < 2 && (one || (rows[0]?.length ?? 0) < 2)) return;
    e.preventDefault();
    fill(rows, i, part);
  };
  // Where each of its parts can have a picture (went | goed | gone), they stand under the field; else the field has one button.
  const many = (x: MiniItem, part: Side) => { const all = partsIn(game.game, part, x); return all.length > 1 ? all : null; };
  const nameOf = (x: MiniItem, i: number, part: Side) => (part === 'w' ? x.w.trim() || `${low} ${i + 1}` : `${clue.toLowerCase()} ${i + 1}`);
  const field = (x: MiniItem, i: number, part: Side) => {
    const name = part === 'w' ? word : clue;
    return (
      <span className="mini-box" data-side={part} data-sample={isSample(game, x) || undefined} onFocusCapture={isSample(game, x) ? (e) => chooseAll(e.target) : undefined} onPasteCapture={(e) => paste(e, i, part)}>
        <CardField tools="marks" lazy ownUndo label={`${name} ${i + 1}`} placeholder={name} name={`${name.toLowerCase()} ${i + 1}`} fieldAttrs={{ 'data-part': part, 'data-one-line': '' }} doc={keptDoc(x, part)} text={x[part]} onChange={(doc, text) => set(i, part, doc, text)} onKey={(e) => key(e, i, part)} />
        {space !== undefined && !(odd && part === 'w') && pictureIn(game.game, part) && !many(x, part) && <PictureOf item={x} game={game.game} side={part} k={partsIn(game.game, part, x)[0]?.k ?? 0} name={nameOf(x, i, part)} space={space} onChange={(it) => swap(i, it)} />}
      </span>
    );
  };
  const parts = (x: MiniItem, i: number, part: Side) => {
    const all = space !== undefined && !odd && pictureIn(game.game, part) && many(x, part); if (!all) return null;
    return <span className="mini-marks" role="group" aria-label={`Pictures for ${(part === 'w' ? word : clue).toLowerCase()} ${i + 1}`}>{all.map((y) => <span key={y.k}><PictureOf item={x} game={game.game} side={part} k={y.k} name={y.w} space={space} onChange={(it) => swap(i, it)} /><i>{y.w}</i></span>)}</span>;
  };
  return (
    <div className="mini-words" data-rows="" onKeyDownCapture={once.onKeyDownCapture}>
      <ReadySets game={game} onChange={onChange} />
      <p className="hint">{one ? 'Type the things, one on each line. You can also paste a list.'
        : odd ? 'Type three to five things with commas between them. Then choose the odd one, and give a reason. You can also paste two columns from a spreadsheet.'
          : prompts ? 'Type a prompt, then its answer. Two right answers: went / had gone. Choices, the right one first: went | goed | gone. No answer: learners say it. You can also paste two columns from a spreadsheet.'
            : track ? 'Type the right answer, then its question or clue. Add wrong answers after it: went | goed | gone. Without them, answers from your other lines are used. You can also paste two columns from a spreadsheet.'
            : <>Type a {low}, then {clue === 'Clue' ? 'a clue for it' : clue === 'Similar words' ? 'words that sound like it, with commas between them' : `its ${clue.toLowerCase()}`}. You can also paste two columns from a spreadsheet.</>}</p>
      <ol ref={list}>
        {items.map((x, i) => (
          <li key={i} data-row="">
            <span className="mini-n" aria-hidden="true">{i + 1}</span>
            <span className="mini-pair">
              {field(x, i, 'w')}
              {odd ? <OddMarks item={x} n={i + 1} space={space} onChange={(it) => swap(i, it)} /> : parts(x, i, 'w')}
              {!one && <>{field(x, i, 'c')}{parts(x, i, 'c')}</>}
              {UNFAIR[unfair(game.game, x)] && <span className="mini-unfair" role="status">{UNFAIR[unfair(game.game, x)]}</span>}
            </span>
            <button type="button" className="mini-x" data-row-remove="" tabIndex={-1} aria-label={`Delete ${low} ${i + 1}`} data-tip="Delete" onClick={() => remove(i)}><UiIcon name="trash" size={16} /></button>
          </li>
        ))}
      </ol>
      <MiniSentenceNotes game={game} />
      <button type="button" className="btn small-btn" data-row-add="" disabled={items.length >= MOST_WORDS} onClick={add}><UiIcon name="plus" size={14} /> Add {/^[aeiou]/.test(low) ? 'an' : 'a'} {low}</button>
      {items.length >= MOST_WORDS && <p className="hint">A game holds {MOST_WORDS} {long ? 'sentences' : 'words'}.</p>}
      {leftOut(game) && <p className="hint mini-left">{leftOut(game)}</p>}
    </div>
  );
}

const TIMES: [number, string][] = [[0, 'No time limit'], [60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes'], [600, '10 minutes']];
const LIVES: [number, string][] = [[0, 'As many tries as they like'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']];

/** Which game, and how it is played. `first` goes above it, for a file's title. */
export function MiniOptions({ game, onChange, first }: Fields & { first?: ReactNode }) {
  const s = game.settings, line = useId(), usual = useContext(MiniStyle), { rush, talk, hide, plain, each } = kindOf(game.game), long = miniGroup(game.game) === 'sentences';
  const set = (patch: Partial<MiniGame['settings']>) => onChange({ ...game, settings: { ...s, ...patch } });
  const listed = (all: [number, string][], v: number, say: (n: number) => string) => (all.some(([n]) => n === v) ? all : [...all, [v, say(v)] as [number, string]]);
  return (
    <div className="mini-opts">
      {first}
      <fieldset className="mini-pick">
        <legend>Game</legend>
        {miniGroups().map((s, _, all) => (
          <div key={s.k} role="group" aria-label={s.name}>
            {all.length > 1 && <h4>{s.name}</h4>}
            <div className="mini-games">
              {s.games.map((g) => (
                <label key={g.k} className={game.game === g.k ? 'on' : ''}>
                  <input type="radio" name="mini-game" checked={game.game === g.k} aria-describedby={game.game === g.k ? line : undefined} onChange={() => { const next = changeGame(game, g.k), said = changeSays(game, next); onChange(next); if (said) showUndo(said, () => onChange(game)); }} />
                  <img src={pictureOf(g.k, game.look ?? usual)} alt="" />
                  <b>{g.name}</b>
                </label>
              ))}
            </div>
          </div>
        ))}
        <p className="hint" id={line}>{MINI_GAMES.find((g) => g.k === game.game)?.line}</p>
      </fieldset>
      {MINI_GAMES.find((g) => g.k === game.game)?.looks && <label className="field"><span>Look</span>
        <NSelect aria-label="Look" value={game.look ?? ''} onChange={(e) => { const { look, ...rest } = game; onChange(e.target.value ? { ...rest, look: e.target.value as MiniLook } : rest); }}><option value="">The same as the class</option>{MINI_LOOKS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</NSelect>
      </label>}
      {plain === 'classic' && <ClassicOptions game={game} onChange={onChange} />}
      {!hide?.includes('time') && <label className="field"><span>{rush || each ? 'Time for the whole game' : 'Time'}</span>
        <NSelect aria-label="Time" value={s.time} onChange={(e) => set({ time: Number(e.target.value) })}>{listed(TIMES, s.time, (n) => `${n} seconds`).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NSelect>
      </label>}
      {each && <p className="hint">{each}</p>}
      {/* The game's own hurry (Word bridge crumbles), where it has one: beside the time, as it goes on with no limit for the whole game. */}
      {rush && <div><label className="switch-row"><span>{rush.name}</span><input type="checkbox" role="switch" checked={s.rush !== false} aria-describedby={line + 'r'} onChange={(e) => set({ rush: e.target.checked })} /></label><p className="hint" id={line + 'r'}>{rush.hint}</p></div>}
      {!talk && !hide?.includes('lives') && <label className="field"><span>Lives</span>
        <NSelect aria-label="Lives" value={s.lives} onChange={(e) => set({ lives: Number(e.target.value) })}>{listed(LIVES, s.lives, String).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NSelect>
      </label>}
      <MiniSentenceFields game={game} onChange={onChange} />
      {!hide?.includes('shuffle') && <label className="switch-row"><span>{game.game === 'odd' ? 'Shuffle the sets' : game.game === 'track' || kindOf(game.game).card ? 'Shuffle the questions' : `Shuffle the ${long ? 'sentences' : 'words'}`}</span><input type="checkbox" role="switch" checked={s.shuffle} onChange={(e) => set({ shuffle: e.target.checked })} /></label>}
      <label className="switch-row"><span>Sound</span><input type="checkbox" role="switch" checked={s.sound} onChange={(e) => set({ sound: e.target.checked })} /></label>
    </div>
  );
}
