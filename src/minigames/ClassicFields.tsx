import { lazy, Suspense, useId, useState } from 'react';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { BY, CHANGE, levelOf, roundsOf, SET, TRAY, WHY } from './classicRules';
import { blocksOf, paceOf } from './dashRules';
import { aboutAt, markOdd, partsIn, pictureAt, pictureIn, withPicture, type About, type Side } from './dress';
import type { MiniGame, MiniItem, MiniKind, MiniSettings } from './model';
import { ROUNDS } from './prizeRules';
import { hasRival } from './rival';
import { MINI_SETS, setGame } from './sets';
import { loadFrom } from './voice';

// What a teacher sets for a classroom game, beside what every game has (MiniFields.tsx): a ready-made set to start from,
// which of a set is the odd one, pictures for the things, and how the game goes.

const PictureDialog = lazy(() => import('../editor/PictureDialog').then((m) => ({ default: m.PictureDialog })));

/** Ready-made sets of this game, by level. Taking one puts its lines and its name in, and what was there can come back. */
export function ReadySets({ game, onChange }: { game: MiniGame; onChange: (g: MiniGame) => void }) {
  const all = MINI_SETS.filter((s) => s.game === game.game);
  if (!all.length) return null;
  const take = (id: string) => {
    const s = all.find((x) => x.id === id); if (!s) return;
    const made = setGame(s), was = game, had = game.items.some((i) => i.w.trim() || i.c.trim() || i.p?.some(Boolean) || i.cp?.some(Boolean));
    onChange({ ...made, settings: { ...made.settings, sound: game.settings.sound }, ...(game.look ? { look: game.look } : {}) });
    if (had) showUndo(`Put in “${s.name}”.`, () => onChange(was));
  };
  return (
    <label className="field"><span>Ready-made sets</span>
      <NSelect aria-label="Ready-made sets" value="" onChange={(e) => take(e.target.value)}>
        <option value="">Choose a set to start</option>
        {all.map((s) => <option key={s.id} value={s.id}>{`${s.level} · ${s.name}`}</option>)}
      </NSelect>
    </label>
  );
}

/** The things of a set, to say which is the odd one and to give each a picture. */
export function OddMarks({ item, n, onChange, space }: { item: MiniItem; n: number; onChange: (i: MiniItem) => void; space?: string }) {
  const some = partsIn('odd', 'w', item).slice(0, SET.most), on = (k: number) => !!item.w.split(item.w.includes('|') ? '|' : ',')[k]?.trim().startsWith('*');
  if (some.length < 2) return null;
  return (
    <span className="mini-marks" role="group" aria-label={`The odd one in set ${n}`}>
      {some.map((x) => (
        <span key={x.k} className={on(x.k) ? 'on' : ''}>
          <PictureOf item={item} game="odd" side="w" k={x.k} name={x.w} space={space} onChange={onChange} />
          <button type="button" tabIndex={-1} aria-pressed={on(x.k)} aria-label={`${x.w} is the odd one`} onClick={() => onChange(markOdd(item, x.k))}>{x.w}</button>
        </span>
      ))}
    </span>
  );
}

/** The picture of a field, or of one of its parts: a small square that opens the one picture window. What it shows and whether its words stand
 * with it are said there too. */
export function PictureOf({ item, game, side, k = 0, name, space, onChange }: { item: MiniItem; game: MiniKind; side: Side; k?: number; name: string; space?: string; onChange: (i: MiniItem) => void }) {
  const [open, setOpen] = useState(false), src = pictureAt(item, side, k), about = aboutAt(item, side, k), [next, setNext] = useState<About>({}), id = useId();
  if (space === undefined) return null;
  const place = pictureIn(game, side), said = { ...about, ...next }, words = said.words ?? !place?.alone, clue = side === 'c' && !place?.cut, late = game === 'drums' || game === 'bugs';
  // Said about a picture that is there: kept at once. Before one is chosen: kept with it.
  const say = (a: About) => { const all = { ...said, ...a }; if (!all.alt) delete all.alt; setNext((n) => ({ ...n, ...a })); if (src) onChange(withPicture(item, side, k, src, all)); };
  const close = () => { setOpen(false); setNext({}); };
  return <>
    <button type="button" tabIndex={-1} className={'mini-pic' + (src ? ' has' : '')} aria-label={src ? `Change the picture of ${name}` : `Add a picture of ${name}`} data-tip={src ? 'Change the picture' : 'Add a picture'} onClick={() => setOpen(true)}>{src ? <Thumb src={src} space={space} /> : <UiIcon name="picture" size={16} />}</button>
    {open && <Suspense fallback={null}><PictureDialog classId={space} onClose={close} pick={{
      title: `Picture of ${name}`, open: true,
      options: <div className="mini-about">
        {src && <span className="mini-about-now"><Thumb src={src} space={space} /><button type="button" className="btn small-btn" onClick={() => { onChange(withPicture(item, side, k, '')); close(); }}>Remove the picture</button></span>}
        <label className="field"><span>What the picture shows</span><input type="text" value={next.alt ?? about.alt ?? ''} maxLength={200} placeholder={clue ? 'An animal asleep on a chair' : name} aria-describedby={id} onChange={(e) => say({ alt: e.target.value })} /></label>
        <p className="hint" id={id}>{clue ? 'This description is read to learners who can’t see the picture. Don’t include the answer.' : 'This description is read to learners who can’t see the picture.'}</p>
        {!late && <label className="field"><span>Learners see</span><NSelect aria-label="Learners see" value={words ? '1' : '0'} onChange={(e) => say({ words: e.target.value === '1' })}><option value="1">The picture and the words</option><option value="0">The picture only</option></NSelect></label>}
      </div>,
      onPick: (got, from) => { const all: About = { ...said, ...next }; delete all.credit; if (from.credit) all.credit = from.credit; if (!all.alt && from.alt && !clue) all.alt = from.alt.slice(0, 200); if (!all.alt) delete all.alt; onChange(withPicture(item, side, k, got, all)); close(); },
    }} /></Suspense>}
  </>;
}
function Thumb({ src, space }: { src: string; space: string }) {
  const [url, setUrl] = useState(''), [was, setWas] = useState('');
  if (was !== src) { setWas(src); if (src.startsWith('media:')) void loadFrom(space)(src.slice(6)).then(setUrl, () => setUrl('')); else setUrl(src); }
  return url ? <img src={url} alt="" /> : <UiIcon name="picture" size={16} />;
}

const SEE: [number, string][] = [[0, 'More time for more things'], [5, '5 seconds'], [8, '8 seconds'], [10, '10 seconds'], [15, '15 seconds'], [20, '20 seconds'], [30, '30 seconds']];
const EACH: [number, string][] = [[0, 'No time limit'], [10, '10 seconds'], [15, '15 seconds'], [20, '20 seconds'], [30, '30 seconds'], [45, '45 seconds'], [60, '1 minute']];
/** Sentences to start from. The … is the thing; a second one is what stood next to it. */
export const FRAMES = ['There was/were … on the table.', 'There was/were … next to the …', 'There isn’t/aren’t … now.', 'Somebody has taken the …', 'Where is/are my …?', 'I can’t see the …'];

type Whole = { game: MiniGame; onChange: (g: MiniGame) => void };
/** How good the computer is, the same in every game. */
function ComputerLevel({ game, onChange, hint }: Whole & { hint?: string }) {
  return <div><label className="field"><span>The computer</span>
    <NSelect aria-label="The computer" value={levelOf(game.settings)} onChange={(e) => onChange({ ...game, settings: { ...game.settings, level: Number(e.target.value) } })}><option value={0}>Easy</option><option value={1}>Fair</option><option value={2}>Hard</option></NSelect>
  </label>{hint && <p className="hint">{hint}</p>}</div>;
}
/** The computer a learner plays against (rival.ts), one switch for every game that has it. */
export function ComputerFields({ game, onChange }: Whole) {
  const id = useId(); if (!hasRival(game.game)) return null;
  return <>
    <div><label className="switch-row"><span>Play against the computer</span><input type="checkbox" role="switch" checked={!!game.settings.computer} aria-describedby={id} onChange={(e) => onChange({ ...game, settings: { ...game.settings, computer: e.target.checked } })} /></label>
      <p className="hint" id={id}>For a learner on their own. The computer answers the same questions. The computer’s points never count as the learner’s.</p></div>
    {game.settings.computer && <ComputerLevel game={game} onChange={onChange} />}
  </>;
}

/** How one of the classroom games goes. */
export function ClassicOptions({ game, onChange }: { game: MiniGame; onChange: (g: MiniGame) => void }) {
  const s = game.settings, id = useId(), set = (patch: Partial<MiniSettings>) => onChange({ ...game, settings: { ...s, ...patch } });
  const pick = (label: string, value: number, all: [number, string][], put: (n: number) => void, hint = '') => (
    <div><label className="field"><span>{label}</span>
      <NSelect aria-label={label} value={value} onChange={(e) => put(Number(e.target.value))}>{(all.some(([n]) => n === value) ? all : [...all, [value, String(value)] as [number, string]]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NSelect>
    </label>{hint && <p className="hint">{hint}</p>}</div>
  );
  if (game.game === 'noughts') return <>
    {pick('Board', s.size === 4 ? (s.row === 4 ? 44 : 43) : 33, [[33, '3 by 3, three in a row'], [43, '4 by 4, three in a row'], [44, '4 by 4, four in a row']], (n) => set({ size: Math.floor(n / 10), row: n % 10 }))}
    {pick('Games', s.best ?? 1, [[1, 'One game'], [3, 'Best of three'], [5, 'Best of five']], (n) => set({ best: n }))}
    <label className="switch-row"><span>A wrong answer loses the square</span><input type="checkbox" role="switch" checked={!!s.give} aria-describedby={id + 'g'} onChange={(e) => set({ give: e.target.checked })} /></label>
    <p className="hint" id={id + 'g'}>{s.give ? 'The other side gets the square.' : 'The square stays open, and it is the other side’s turn.'}</p>
    <ComputerLevel game={game} onChange={onChange} hint="The computer plays when a learner is alone." />
  </>;
  if (game.game === 'track') return <>
    {pick('Speed', paceOf(s), [[0, 'Calm'], [1, 'Normal'], [2, 'Fast']], (n) => set({ pace: n }), 'There’s always time to read. The game gets a little faster after right answers.')}
    {pick('Obstacles', blocksOf(s), [[0, 'None'], [1, 'Some'], [2, 'Many']], (n) => set({ blocks: n }), 'Obstacles come between the questions. If learners hit one, they lose stars but not a life.')}
    {pick('Questions', s.rounds ?? 0, [[0, 'All'], ...[5, 8, 10, 12, 15, 20].map((n): [number, string] => [n, String(n)])], (n) => set({ rounds: n }), 'If a learner gets a question wrong, they see it again later.')}
  </>;
  if (game.game === 'ladder') return <p className="hint">Each game has up to ten questions. If you have more, learners get the others in the next game. Turn off shuffle to keep your order, so you can start easy and end hard.</p>;
  if (game.game === 'double') return <>
    {pick('Questions', s.rounds || ROUNDS.usual, [5, 8, 10, 12].map((n): [number, string] => [n, String(n)]), (n) => set({ rounds: n }), 'If you have more, learners get the others in the next game. If they get a question wrong, they see it again later.')}
    <label className="switch-row"><span>Learners can keep the money</span><input type="checkbox" role="switch" checked={s.keep !== false} aria-describedby={id + 'k'} onChange={(e) => set({ keep: e.target.checked })} /></label>
    <p className="hint" id={id + 'k'}>{s.keep !== false ? 'Learners can save their coins before a hard question and start a new pile.' : 'A wrong answer always loses the whole pile. The biggest pile counts.'}</p>
  </>;
  if (game.game === 'odd') return <>
    {pick('Time for each set', s.each ?? 20, EACH, (n) => set({ each: n }), (s.each ?? 20) ? 'Learners get a little less time with each set.' : '')}
    {pick('The reason', s.why ?? WHY.choose, [[WHY.choose, 'Choose it from three'], [WHY.say, 'Say the reason'], [WHY.none, 'Don’t ask for a reason']], (n) => set({ why: n }), (s.why ?? WHY.choose) === WHY.choose ? 'Wrong reasons come from your other sets.' : s.why === WHY.say ? 'In a group, the others decide if the reason is good.' : '')}
  </>;
  const by = s.by ?? BY.choose, frame = s.frame ?? '';
  return <>
    {pick('What changes', s.change ?? CHANGE.goes, [[CHANGE.goes, 'One thing disappears'], [CHANGE.two, 'Two things go'], [CHANGE.moves, 'One thing moves'], [CHANGE.swapped, 'One thing is swapped'], [CHANGE.mix, 'A mix, harder each time']], (n) => set({ change: n }))}
    {pick('Maximum number of things', Math.min(TRAY.most, s.things ?? 10), Array.from({ length: TRAY.most - TRAY.min + 1 }, (_, i): [number, string] => [TRAY.min + i, String(TRAY.min + i)]), (n) => set({ things: n }), 'It starts with a few and adds more.')}
    {pick('Time to look', s.see ?? 0, SEE, (n) => set({ see: n }))}
    {pick('Rounds', roundsOf(s), [3, 4, 5, 6, 8, 10, 12].map((n): [number, string] => [n, String(n)]), (n) => set({ rounds: n }))}
    {pick('Learners answer by', by, [[BY.choose, 'Choosing'], [BY.type, 'Typing'], [BY.say, 'Saying it']], (n) => set({ by: n }))}
    <div><label className="field"><span>Sentence</span><input type="text" aria-label="Sentence" value={frame} maxLength={90} placeholder="No sentence, just the word" aria-describedby={id + 'f'} onChange={(e) => set({ frame: e.target.value })} /></label>
      <p className="hint" id={id + 'f'}>Learners answer in this sentence. Write … for the thing and a second … for the thing next to it. If you write “was/were”, the right one is used.</p>
      <div className="mini-frames">{FRAMES.filter((f) => f !== frame).slice(0, 4).map((f) => <button key={f} type="button" className="btn small-btn" onClick={() => set({ frame: f })}>{f}</button>)}</div></div>
  </>;
}
