import type { ReactNode } from 'react';
import { aboutOf, type Block, type Board, type Reading } from '../../functions/surveys/board.js';
import { answeredBy, Chart, nameOfBlock, starOf } from './charts';
import { saidLines } from './Translated';
import './charts.css';
import './dash.css';

// A dashboard as it is read: its blocks in order, on four columns (two on a phone). The page it is made on, the page somebody
// else is shown and its paper all draw a block with BlockIn.

export const BlockIn = ({ b, reading, colour, more, most, fine }: { /** On a dashboard on the screen. */ fine?: boolean; b: Block; reading: Reading | null; colour: string; more?: ReactNode; most?: number }) => (b.kind === 'text'
  ? b.big ? <h2 className="dsh-big">{b.text}</h2> : <p className="dsh-text">{b.text}</p>
  : <><header className="dsh-head"><h3>{reading ? nameOfBlock(reading.form, b) : ''}</h3>{reading && answeredBy(reading, b) && <small>{answeredBy(reading, b)}</small>}</header><div className="svd">{reading ? <Chart block={b} reading={reading} colour={colour} fine={fine} most={most ?? (fine ? 2 : 4) + b.h * 2} more={more} /> : null}</div></>);

const WHY: Record<string, string> = {
  one: 'Only one round can be shown so far, so there is nothing to compare yet.',
  few: 'There aren’t enough answers to compare without showing who said what. This is everyone together.',
  small: 'Some parts have fewer than five people, so they aren’t compared here. This is everyone together.',
  none: 'There is nothing to compare in this round. This is everyone together.',
};
/** Answers to an anonymous survey that are never shown, and why: for its maker, and for whoever they show the dashboard to. */
export const LEFT = {
  in: 'Fewer than five of the people asked by name or in a class answered, so what they said isn’t shown. These are the answers from the link.',
  late: 'A few people answered after the last results were shown. Their answers aren’t shown, because somebody could work out who wrote them.',
};
/** People who are in no part, because they didn't answer the question the parts are made from. */
function leftOut(r: Reading) {
  const n = r.compare === 'parts' && r.all && r.from ? r.n - r.groups.reduce((a, g) => a + g.n, 0) : 0;
  return n > 0 && `${n === 1 ? 'One person' : `${n} people`} didn’t answer “${r.from}”, so they are left out.`;
}
/** What is said over the blocks: what is compared, and what isn't shown. */
export function sayOf(reading: Reading | null, board: Pick<Board, 'compare' | 'same'>): string[] {
  if (!reading) return [];
  return [
    !reading.all?.n && !reading.groups.length && (reading.why === 'open' ? 'This survey is anonymous. The results show when it closes, if five people or more have answered.' : reading.why === 'few' ? 'Fewer than five people answered, so there are no results to show.' : 'No answers yet. The charts fill as people answer.'),
    reading.all && board.compare && WHY[reading.compare],
    board.compare === 'rounds' && reading.anonymous && 'The survey is anonymous, so nobody can say who answered both rounds. This compares everyone in each round.',
    board.compare === 'rounds' && board.same && !reading.anonymous && reading.compare === 'rounds' && (reading.all?.n ? `Only the ${reading.n === 1 ? 'one person' : `${reading.n} people`} who answered every round shown. Answers from the link are left out, because we can’t match them.` : 'Nobody has answered every round shown. Answers from the link are left out, because we can’t match them.'),
    reading.hidden ? 'Parts with fewer than five people are left out.' : leftOut(reading),
    reading.left && LEFT[reading.left],
    ...saidLines(reading),
  ].filter(Boolean) as string[];
}
export function ReadBlocks({ board, reading, colour }: { board: Board; reading: Reading; colour: string }) {
  const star = starOf(board.blocks, reading.form, reading);
  return <div className="dsh-grid" style={{ ['--svd-own' as string]: colour }}>{board.blocks.filter((b) => b.kind === 'text' || aboutOf(reading.form, b)).map((b) => <section key={b.id} className="dsh-block" data-kind={b.kind} data-is={aboutOf(reading.form, b)?.type} data-star={b.id === star || undefined} style={{ ['--w' as string]: b.w, ['--h' as string]: b.h }} data-w={b.w}><BlockIn fine b={b} reading={reading} colour={colour} /></section>)}</div>;
}
