import type { ReactNode } from 'react';
import { aboutOf, type Block, type Board, type Reading } from '../../functions/surveys/board.js';
import { answeredBy, Chart, nameOfBlock } from './charts';
import './charts.css';
import './dash.css';

// A dashboard as it is read: its blocks in order, on four columns (two on a phone). The page it is made on, the page somebody
// else is shown and its paper all draw a block with BlockIn.

export const BlockIn = ({ b, reading, colour, more, most }: { b: Block; reading: Reading | null; colour: string; more?: ReactNode; most?: number }) => (b.kind === 'text'
  ? b.big ? <h2 className="dsh-big">{b.text}</h2> : <p className="dsh-text">{b.text}</p>
  : <><header className="dsh-head"><h3>{reading ? nameOfBlock(reading.form, b) : ''}</h3>{reading && answeredBy(reading, b) && <small>{answeredBy(reading, b)}</small>}</header><div className="svd">{reading ? <Chart block={b} reading={reading} colour={colour} most={most ?? 4 + b.h * 2} more={more} /> : null}</div></>);

const WHY: Record<string, string> = {
  one: 'Only one round can be shown so far, so there is nothing to compare yet.',
  open: 'An anonymous survey is compared after the round has closed. This is everyone together.',
  few: 'There aren’t enough answers to compare without showing who said what. This is everyone together.',
  small: 'Some parts have fewer than five people, so they aren’t compared here. This is everyone together.',
  none: 'There is nothing to compare in this round. This is everyone together.',
};
/** People who are in no part, because they didn't answer the question the parts are made from. */
function leftOut(r: Reading) {
  const n = r.compare === 'parts' && r.all && r.from ? r.n - r.groups.reduce((a, g) => a + g.n, 0) : 0;
  return n > 0 && `${n === 1 ? 'One person' : `${n} people`} didn’t answer “${r.from}”, so they are left out.`;
}
/** What is said over the blocks: what is compared, and what isn't shown. */
export function sayOf(reading: Reading | null, board: Pick<Board, 'compare'>): string[] {
  if (!reading) return [];
  return [
    !reading.all?.n && !reading.groups.length && (reading.why === 'few' ? 'Results show when five people have answered.' : 'No answers yet. The charts fill as people answer.'),
    reading.all && board.compare && WHY[reading.compare],
    reading.hidden ? 'Parts with fewer than five people are left out.' : leftOut(reading),
    reading.waiting > 0 && `${reading.waiting === 1 ? '1 new answer is' : `${reading.waiting} new answers are`} waiting. New answers join the results five or more at a time, so nobody can be picked out.`,
  ].filter(Boolean) as string[];
}
export function ReadBlocks({ board, reading, colour }: { board: Board; reading: Reading; colour: string }) {
  return <div className="dsh-grid" style={{ ['--svd-own' as string]: colour }}>{board.blocks.filter((b) => b.kind === 'text' || aboutOf(reading.form, b)).map((b) => <section key={b.id} className="dsh-block" data-kind={b.kind} style={{ ['--w' as string]: b.w, ['--h' as string]: b.h }} data-w={b.w}><BlockIn b={b} reading={reading} colour={colour} /></section>)}</div>;
}
