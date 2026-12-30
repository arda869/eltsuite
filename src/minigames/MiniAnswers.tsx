import { kindOf } from './kinds';
import type { MiniGame } from './model';
import { many, miniProgress } from './report';
import { ClosetFor, Worn } from './Worn';
import { COMPUTER, rowsOf, type MiniPlay, type MiniRow } from './rules';
import './mini-answers.css';

// What was answered in a minigame, for a teacher while it is played and for anyone who looks back at it. It reads the
// same facts for every game (rules.ts, kinds.ts), so a new game needs nothing here.

export { miniProgress };
const STATE: Record<MiniRow['state'], string> = { right: 'Right', wrong: 'Not right', now: 'On this one now', waiting: 'Not reached yet' };
/** How a word stands, in the colours of the dots: right first time, right after more tries, not got. */
const lookOf = (r: MiniRow) => (r.state === 'right' && r.tries > 1 ? 'later' : r.state);

/** One dot a word, in the order they are asked. The computer's goes and the teacher's have none. */
export function MiniDots({ game, play }: { game: MiniGame; play: MiniPlay | null }) {
  return <span className="mini-dots" aria-hidden="true">{rowsOf(game, play).filter((r) => !r.theirs).map((r, i) => <i key={i} className={'is-' + lookOf(r)} />)}</span>;
}

/** Each word with how it went. `who`: somebody's name from their account, where several people play one game. */
export function MiniAnswers({ game, play, who, space }: { game: MiniGame; play: MiniPlay | null; /** Where its pictures are kept (media.ts). */ space?: string; who?: (uid: string) => string }) {
  const rows = rowsOf(game, play), said = miniProgress(game, play), { talk, noun } = kindOf(game.game), asks = noun[0] === 'question';
  return (
    <ClosetFor game={game} space={space}><div className="mini-answers">
      {said && <p className="mini-sum">{said}{play!.go > 1 ? ` · Game ${play!.go}` : ''}</p>}
      <ol>{rows.map((r, i) => {
        const by = r.by === COMPUTER || r.saidBy.includes(COMPUTER) ? 'the computer' : (r.by && who?.(r.by)) || (r.theirs ? 'the teacher' : '');
        const more = [
          talk && r.placed ? many(r.placed, talk) : '',
          r.state === 'now' && r.parts > 1 && r.placed ? `${r.placed} of ${r.parts} in place` : '',
          r.tries > 1 ? `${r.tries} tries` : '',
          r.caught ? `caught ${r.caught === 1 ? 'once' : `${r.caught} times`}` : '',
          r.late ? 'ran out of time' : '',
          by ? `by ${by}` : '',
        ].filter(Boolean).join(' · ');
        // A quiz: the question first, then what was chosen, and the right answer where that was wrong. One not reached has no answer yet.
        const quiz = asks && !!r.clue.trim(), answered = r.state === 'right' || r.state === 'wrong';
        return (
          <li key={i} className={'is-' + lookOf(r) + (quiz ? ' is-quiz' : '')}>
            <i className="mini-mark" role="img" aria-label={talk && r.state === 'right' ? 'Played' : STATE[r.state]}>{r.state === 'right' ? <Tick /> : r.state === 'wrong' ? <Cross /> : null}</i>
            {quiz && <span className="mini-asked"><Worn text={r.clue} over /></span>}
            {quiz ? answered && <span className="mini-word">{r.state === 'wrong' && <small>Right answer: </small>}<Worn text={r.word} over /></span> : <span className="mini-word">{r.word ? <Worn text={r.word} over /> : 'Choosing a square'}</span>}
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
