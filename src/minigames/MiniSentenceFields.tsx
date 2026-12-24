import { useId } from 'react';
import { NSelect } from '../components/Select';
import { MiniSounds } from './MiniSounds';
import type { MiniGame, MiniKind, MiniSettings } from './model';
import { isSentenceGame, lineProblem, MOST_WORDS, PLAYS } from './sentences';
import './mini-sounds.css';

// What a teacher reads under the sentences of a game made of them (what to type, and what has to change before one can
// be played), and the settings only these games have. Any other game shows nothing.

const TIPS: Partial<Record<MiniKind, string>> = {
  train: `Up to ${MOST_WORDS} words in a sentence. If the words can go in another order too, write it after a slash: “She often reads at home. / At home she often reads.”`,
  bugs: 'Write the correct sentence, then the same one with the mistakes in it. Learners choose the right words, and some bugs sit on words that are fine.',
  echo: `Up to ${MOST_WORDS} words in a sentence. Learners hear it, then build it from bubbles as the words fade. If another order is right too, write it after a slash. A clue is optional.`,
};
const TIMES = ['Once', 'Twice', '3 times', '4 times', '5 times'];

export function MiniSentenceNotes({ game }: { game: MiniGame }) {
  if (!isSentenceGame(game.game)) return null;
  const wrong = game.items.map((i, n) => ({ n: n + 1, w: i.w.trim() || i.c.trim(), what: lineProblem(game.game, i) })).filter((x) => x.what);
  return <>
    <p className="hint">{TIPS[game.game]}</p>
    {wrong.length > 0 && <ul className="mini-wrong" aria-label="Sentences to change">{wrong.map((x) => <li key={x.n}><b>{x.n}. {x.w}</b> {x.what}</li>)}</ul>}
  </>;
}

/** space: where the game's media are kept (media.ts): a class's id, "user:…", "share:…" or "doc:…". With it, each
 * sentence can have a recording; without one the device's own voice reads it. */
export function MiniSentenceFields({ game, onChange, space }: { game: MiniGame; onChange: (g: MiniGame) => void; space?: string }) {
  const id = useId(), s = game.settings;
  if (!isSentenceGame(game.game)) return null;
  const set = (patch: Partial<MiniSettings>) => onChange({ ...game, settings: { ...s, ...patch } });
  return <>
    {game.game === 'echo' && <label className="field"><span>Times it can be heard</span>
      <NSelect aria-label="Times it can be heard" value={s.plays ?? PLAYS} onChange={(e) => set({ plays: Number(e.target.value) })}>{TIMES.map((t, n) => <option key={t} value={n + 1}>{t}</option>)}</NSelect>
    </label>}
    {game.game !== 'bugs' && <div><label className="switch-row"><span>Keep the first capital</span><input type="checkbox" role="switch" checked={!!s.capitals} aria-describedby={id} onChange={(e) => set({ capitals: e.target.checked })} /></label><p className="hint" id={id}>It shows learners which word comes first.</p></div>}
    {space && <MiniSounds game={game} onChange={onChange} space={space} />}
  </>;
}
