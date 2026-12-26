import { kindOf } from './kinds';
import type { MiniGame } from './model';
import { ClosetFor, Worn } from './Worn';
import { COMPUTER, hasPlayed, rightCount, rowsOf, scoreOf, wordsOf, type MiniPlay, type MiniRow } from './rules';
import './mini-answers.css';

// What was answered in a minigame, for a teacher while it is played and for anyone who looks back at it. It reads the
// same facts for every game (rules.ts, kinds.ts), so a new game needs nothing here.

const STATE: Record<MiniRow['state'], string> = { right: 'Right', wrong: 'Not right', now: 'On this one now', waiting: 'Not reached yet' };
/** “3 rounds”. */
const many = (n: number, [one, more]: [string, string]) => `${n} ${n === 1 ? one : more}`;
/** How a word stands, in the colours of the dots: right first time, right after more tries, not got. */
const lookOf = (r: MiniRow) => (r.state === 'right' && r.tries > 1 ? 'later' : r.state);

/** “5 of 8 · 90 points”: how far they are and what they have. */
export function miniProgress(game: MiniGame, play: MiniPlay | null): string {
  if (!play || !hasPlayed({ mini: play })) return '';
  const n = scoreOf(play, game), { talk, noun, progress } = kindOf(game.game);
  if (progress) return `${play.d ? 'Finished: ' : ''}${progress(game, play)}`;
  // People talk and nothing is right or wrong: how far they are, and how often it went round.
  if (talk) return `${play.d ? 'Finished: ' : ''}${rightCount(play)} of ${many(wordsOf(game).length, noun)} · ${many(rowsOf(game, play).reduce((s, r) => s + r.placed, 0), talk)}`;
  return `${play.d ? 'Finished: ' : ''}${rightCount(play)} of ${wordsOf(game).length} right · ${n} ${n === 1 ? 'point' : 'points'}`;
}

/** One dot a word, in the order they are asked. */
export function MiniDots({ game, play }: { game: MiniGame; play: MiniPlay | null }) {
  return <span className="mini-dots" aria-hidden="true">{rowsOf(game, play).map((r, i) => <i key={i} className={'is-' + lookOf(r)} />)}</span>;
}

/** Each word with how it went. `who`: somebody's name from their account, where several people play one game. */
export function MiniAnswers({ game, play, who, space }: { game: MiniGame; play: MiniPlay | null; /** Where its pictures are kept (media.ts). */ space?: string; who?: (uid: string) => string }) {
  const rows = rowsOf(game, play), said = miniProgress(game, play), { talk } = kindOf(game.game);
  return (
    <ClosetFor game={game} space={space}><div className="mini-answers">
      {said && <p className="mini-sum">{said}{play!.go > 1 ? ` · Game ${play!.go}` : ''}</p>}
      <ol>{rows.map((r, i) => {
        const by = r.by === COMPUTER || r.saidBy.includes(COMPUTER) ? 'the computer' : r.by && who?.(r.by);
        const more = [
          talk && r.placed ? many(r.placed, talk) : '',
          r.state === 'now' && r.parts > 1 && r.placed ? `${r.placed} of ${r.parts} in place` : '',
          r.tries > 1 ? `${r.tries} tries` : '',
          r.caught ? `caught ${r.caught === 1 ? 'once' : `${r.caught} times`}` : '',
          r.late ? 'ran out of time' : '',
          by ? `by ${by}` : '',
        ].filter(Boolean).join(' · ');
        return (
          <li key={i} className={'is-' + lookOf(r)}>
            <i className="mini-mark" role="img" aria-label={talk && r.state === 'right' ? 'Played' : STATE[r.state]}>{r.state === 'right' ? <Tick /> : r.state === 'wrong' ? <Cross /> : null}</i>
            <span className="mini-word">{r.word ? <Worn text={r.word} over /> : 'Choosing a square'}</span>
            {more && <span className="mini-more">{more}</span>}
            {r.said.length > 0 && <span className="mini-tried">{r.said.map((w, k) => { const name = r.saidBy[k] && r.saidBy[k] !== COMPUTER && who?.(r.saidBy[k]); return <s key={k} title={name || undefined}><Worn text={w} over />{name ? <em> {name}</em> : null}</s>; })}</span>}
          </li>
        );
      })}</ol>
    </div></ClosetFor>
  );
}
const Tick = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg>;
const Cross = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>;
