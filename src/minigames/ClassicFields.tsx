import { lazy, Suspense, useId, useState } from 'react';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { BY, CHANGE, levelOf, roundsOf, SET, TRAY, WHY } from './classicRules';
import { blocksOf, paceOf } from './dashRules';
import type { MiniGame, MiniItem, MiniSettings } from './model';
import { ROUNDS } from './prizeRules';
import { MINI_SETS, setGame } from './sets';
import { loadFrom } from './voice';

// What a teacher sets for a classroom game, beside what every game has (MiniFields.tsx): a ready-made set to start from,
// which of a set is the odd one, pictures for the things, and how the game goes.

const PictureDialog = lazy(() => import('../editor/Picture').then((m) => ({ default: m.PictureDialog })));

/** Ready-made sets of this game, by level. Taking one puts its lines and its name in, and what was there can come back. */
export function ReadySets({ game, onChange }: { game: MiniGame; onChange: (g: MiniGame) => void }) {
  const all = MINI_SETS.filter((s) => s.game === game.game);
  if (!all.length) return null;
  const take = (id: string) => {
    const s = all.find((x) => x.id === id); if (!s) return;
    const made = setGame(s), was = game, had = game.items.some((i) => i.w.trim() || i.c.trim() || i.p?.some(Boolean));
    onChange({ ...made, settings: { ...made.settings, sound: game.settings.sound }, ...(game.look ? { look: game.look } : {}) });
    if (had) showUndo(`Put in “${s.name}”.`, () => onChange(was));
  };
  return (
    <label className="field"><span>Ready-made sets</span>
      <NSelect aria-label="Ready-made sets" value="" onChange={(e) => take(e.target.value)}>
        <option value="">Choose a set to start from</option>
        {all.map((s) => <option key={s.id} value={s.id}>{`${s.level} · ${s.name}`}</option>)}
      </NSelect>
    </label>
  );
}

/** A set as it is typed, in its parts, each with whether it is the odd one. The parts keep their places, empty ones too. */
const partsOf = (w: string) => { const by = w.includes('|') ? '|' : ','; return { by, parts: w.split(by) }; };
const bare = (x: string) => x.trim().replace(/^\*\s*/, '');
/** Marks or unmarks one thing of a set as the odd one. */
export function markOdd(w: string, k: number) {
  const { by, parts } = partsOf(w);
  return parts.map((x, i) => (i === k ? (x.trim().startsWith('*') ? '' : '*') + bare(x) : x.trim())).join(by === '|' ? ' | ' : ', ');
}

/** The things of a set, to say which is the odd one and to give each a picture. */
export function OddMarks({ item, n, onChange, space }: { item: MiniItem; n: number; onChange: (i: MiniItem) => void; space?: string }) {
  const { parts } = partsOf(item.w), some = parts.map((x, k) => ({ w: bare(x), odd: x.trim().startsWith('*'), k })).filter((x) => x.w).slice(0, SET.most);
  if (some.length < 2) return null;
  const setPicture = (k: number, src: string) => { const p = Array.from({ length: Math.max(k + 1, item.p?.length ?? 0) }, (_, i) => (i === k ? src : item.p?.[i] ?? '')); onChange(withPictures(item, p)); };
  return (
    <span className="mini-marks" role="group" aria-label={`The odd one in set ${n}`}>
      {some.map((x) => (
        <span key={x.k} className={x.odd ? 'on' : ''}>
          <PictureOf src={item.p?.[x.k]} name={x.w} space={space} onChange={(src) => setPicture(x.k, src)} />
          <button type="button" aria-pressed={x.odd} aria-label={`${x.w} is the odd one`} onClick={() => onChange({ ...item, w: markOdd(item.w, x.k) })}>{x.w}</button>
        </span>
      ))}
    </span>
  );
}
export const withPictures = (item: MiniItem, p: string[]): MiniItem => { const { p: _, ...rest } = item; return p.some(Boolean) ? { ...rest, p } : rest; };

/** One thing's picture: a small square that opens the picture window. */
export function PictureOf({ src, name, space, onChange }: { src?: string; name: string; space?: string; onChange: (src: string) => void }) {
  const [open, setOpen] = useState(false);
  if (space === undefined) return null;
  return <>
    <button type="button" className={'mini-pic' + (src ? ' has' : '')} aria-label={src ? `Change the picture of ${name}` : `Add a picture of ${name}`} data-tip={src ? 'Change the picture' : 'Add a picture'} onClick={() => setOpen(true)}>{src ? <Thumb src={src} space={space} /> : <UiIcon name="picture" size={16} />}</button>
    {open && <Suspense fallback={null}><PictureDialog classId={space} onClose={() => setOpen(false)} pick={{ title: `Picture of ${name}`, open: true, options: src ? <button type="button" className="btn small-btn" onClick={() => { onChange(''); setOpen(false); }}>Remove the picture</button> : null, onPick: (got) => { onChange(got); setOpen(false); } }} /></Suspense>}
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

/** How one of the classroom games goes. */
export function ClassicOptions({ game, onChange }: { game: MiniGame; onChange: (g: MiniGame) => void }) {
  const s = game.settings, id = useId(), set = (patch: Partial<MiniSettings>) => onChange({ ...game, settings: { ...s, ...patch } });
  const pick = (label: string, value: number, all: [number, string][], put: (n: number) => void, hint = '') => (
    <div><label className="field"><span>{label}</span>
      <NSelect aria-label={label} value={value} onChange={(e) => put(Number(e.target.value))}>{(all.some(([n]) => n === value) ? all : [...all, [value, String(value)] as [number, string]]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NSelect>
    </label>{hint && <p className="hint">{hint}</p>}</div>
  );
  const level = (hint: string) => pick('The computer', levelOf(s), [[0, 'Easy'], [1, 'Fair'], [2, 'Hard']], (n) => set({ level: n }), hint);
  if (game.game === 'noughts') return <>
    {pick('Board', s.size === 4 ? (s.row === 4 ? 44 : 43) : 33, [[33, '3 by 3, three in a row'], [43, '4 by 4, three in a row'], [44, '4 by 4, four in a row']], (n) => set({ size: Math.floor(n / 10), row: n % 10 }))}
    {pick('Games', s.best ?? 1, [[1, 'One game'], [3, 'Best of three'], [5, 'Best of five']], (n) => set({ best: n }))}
    <label className="switch-row"><span>A wrong answer gives the square away</span><input type="checkbox" role="switch" checked={!!s.give} aria-describedby={id + 'g'} onChange={(e) => set({ give: e.target.checked })} /></label>
    <p className="hint" id={id + 'g'}>{s.give ? 'The other side gets the square.' : 'The square stays open, and it is the other side’s turn.'}</p>
    {level('It plays when a learner is on their own.')}
  </>;
  if (game.game === 'track') return <>
    {pick('Speed', paceOf(s), [[0, 'Calm'], [1, 'Normal'], [2, 'Fast']], (n) => set({ pace: n }), 'There is always time to read. It gets a little quicker after right answers.')}
    {pick('Obstacles', blocksOf(s), [[0, 'None'], [1, 'Some'], [2, 'Many']], (n) => set({ blocks: n }), 'They come between the questions. Running into one costs stars, never a life.')}
    {pick('Questions', s.rounds ?? 0, [[0, 'All of them'], ...[5, 8, 10, 12, 15, 20].map((n): [number, string] => [n, String(n)])], (n) => set({ rounds: n }), 'One that goes wrong comes back later.')}
  </>;
  if (game.game === 'ladder') return <p className="hint">A go has up to ten questions. If you have more, the others come in the next go. Turn off shuffle to go from the first question to the last, so you can start easy and end hard.</p>;
  if (game.game === 'double') return <>
    {pick('Questions', s.rounds || ROUNDS.usual, [5, 8, 10, 12].map((n): [number, string] => [n, String(n)]), (n) => set({ rounds: n }), 'If you have more, the others come in the next go. One that goes wrong comes back later.')}
    <label className="switch-row"><span>Learners can keep the money</span><input type="checkbox" role="switch" checked={s.keep !== false} aria-describedby={id + 'k'} onChange={(e) => set({ keep: e.target.checked })} /></label>
    <p className="hint" id={id + 'k'}>{s.keep !== false ? 'They can put their coins away before a hard question, and start a new pile.' : 'A wrong answer always takes the whole pile. The biggest pile counts.'}</p>
  </>;
  if (game.game === 'odd') return <>
    {pick('Time for each set', s.each ?? 20, EACH, (n) => set({ each: n }), (s.each ?? 20) ? 'It gets a little shorter with each set.' : '')}
    {pick('The reason', s.why ?? WHY.choose, [[WHY.choose, 'Choose it from three'], [WHY.say, 'Say it'], [WHY.none, 'Don’t ask for one']], (n) => set({ why: n }), (s.why ?? WHY.choose) === WHY.choose ? 'The wrong reasons come from your other sets.' : s.why === WHY.say ? 'In a group, the others decide if it is a good reason.' : '')}
    <label className="switch-row"><span>Play against the computer</span><input type="checkbox" role="switch" checked={!!s.computer} aria-describedby={id + 'c'} onChange={(e) => set({ computer: e.target.checked })} /></label>
    <p className="hint" id={id + 'c'}>For a learner on their own.</p>
    {s.computer && level('')}
  </>;
  const by = s.by ?? BY.choose, frame = s.frame ?? '';
  return <>
    {pick('What changes', s.change ?? CHANGE.goes, [[CHANGE.goes, 'One thing goes'], [CHANGE.two, 'Two things go'], [CHANGE.moves, 'One thing moves'], [CHANGE.swapped, 'One thing is swapped'], [CHANGE.mix, 'A mix, harder each time']], (n) => set({ change: n }))}
    {pick('Most things to look at', Math.min(TRAY.most, s.things ?? 10), Array.from({ length: TRAY.most - TRAY.min + 1 }, (_, i): [number, string] => [TRAY.min + i, String(TRAY.min + i)]), (n) => set({ things: n }), 'It starts with a few and adds more.')}
    {pick('Time to look', s.see ?? 0, SEE, (n) => set({ see: n }))}
    {pick('Rounds', roundsOf(s), [3, 4, 5, 6, 8, 10, 12].map((n): [number, string] => [n, String(n)]), (n) => set({ rounds: n }))}
    {pick('Learners answer by', by, [[BY.choose, 'Choosing'], [BY.type, 'Typing'], [BY.say, 'Saying it']], (n) => set({ by: n }))}
    <div><label className="field"><span>Sentence</span><input type="text" aria-label="Sentence" value={frame} maxLength={90} placeholder="No sentence, just the word" aria-describedby={id + 'f'} onChange={(e) => set({ frame: e.target.value })} /></label>
      <p className="hint" id={id + 'f'}>Learners answer inside it. Use … for the thing, and a second … for what was next to it. With “was/were” the right one is used.</p>
      <div className="mini-frames">{FRAMES.filter((f) => f !== frame).slice(0, 4).map((f) => <button key={f} type="button" className="btn small-btn" onClick={() => set({ frame: f })}>{f}</button>)}</div></div>
  </>;
}
